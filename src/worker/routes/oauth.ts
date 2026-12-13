import type { Hono } from "hono";
import { z } from "zod";
import { tokenSeconds } from "../../contexts/access";
import { secretSchema } from "../../shared/access";
import { accessOf, addressOf, allow, type Api, badRequest, bodyOf, refused, textOf } from "../auth";
import { base64url, hashOf, newSecret } from "../secrets";

const settings = z.strictObject({
  enabled: z.boolean(),
  archives: z.boolean().optional(),
  includeLiving: z.boolean(),
});
const callback = z
  .string()
  .max(200)
  .refine((uri) => {
    if (uri === "https://claude.ai/api/mcp/auth_callback") return true;
    return (
      /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):[1-9]\d{0,4}\/callback$/u.test(uri) &&
      URL.canParse(uri)
    );
  });
const registration = z.object({
  redirect_uris: z.tuple([callback]),
  token_endpoint_auth_method: z.literal("none").optional(),
});
const authorization = z.object({
  response_type: z.literal("code"),
  redirect_uri: callback,
  client_id: z.string().length(64),
  code_challenge_method: z.literal("S256"),
  code_challenge: secretSchema,
  state: z.string().max(2048).optional(),
  resource: z.string().optional(),
  scope: z.enum(["", "research"]).optional(),
});
const decision = z.strictObject({
  request: authorization,
  approve: z.boolean(),
  write: z.boolean(),
  includeLiving: z.boolean(),
});
const grantRequest = z.discriminatedUnion("grant_type", [
  z.object({
    grant_type: z.literal("authorization_code"),
    client_id: z.string().length(64),
    code: secretSchema,
    redirect_uri: callback,
    code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/u),
    resource: z.string().optional(),
  }),
  z.object({
    grant_type: z.literal("refresh_token"),
    client_id: z.string().length(64),
    refresh_token: secretSchema,
    resource: z.string().optional(),
  }),
]);

// Public clients have one fixed callback. Bind it into the identifier so registration
// needs no unbounded directory of anonymous clients or client-supplied display names.
const clientId = (origin: string, uri: string) => hashOf(JSON.stringify([origin, uri]));
async function valid(request: z.infer<typeof authorization>, origin: string) {
  return (
    (!request.resource || request.resource === origin + "/mcp") &&
    request.client_id === (await clientId(origin, request.redirect_uri))
  );
}

export function oauthRoutes(app: Hono<Api>) {
  app.get("/api/research/sharing", allow("own-account"), async (c) =>
    c.json(await accessOf(c).sharing()),
  );
  app.post("/api/research/sharing", allow("manage-members"), async (c) => {
    const input = await bodyOf(c, settings);
    if (!input) return badRequest(c);
    return (await accessOf(c).configureSharing(c.get("signed").member, input))
      ? c.json(input)
      : badRequest(c);
  });
  app.get("/api/research/connections", allow("own-account"), async (c) =>
    c.json(await accessOf(c).connections(c.get("signed").member, Date.now())),
  );
  app.delete("/api/research/connections/:id", allow("own-account"), async (c) => {
    await accessOf(c).disconnect(c.get("signed").member, c.req.param("id"));
    return c.body(null, 204);
  });
  app.post("/api/research/consent", allow("own-account"), async (c) => {
    const input = await bodyOf(c, decision);
    const origin = c.env.ORIGIN;
    if (!input || !origin || !(await valid(input.request, origin))) return badRequest(c);
    const { request } = input;
    const target = new URL(request.redirect_uri);
    if (request.state !== undefined) target.searchParams.set("state", request.state);
    if (input.approve) {
      const code = newSecret();
      const approved = await accessOf(c).approveResearch(
        {
          session: await hashOf(c.get("token")),
          id: crypto.randomUUID(),
          client: request.client_id,
          redirect: request.redirect_uri,
          challenge: request.code_challenge,
          code: await hashOf(code),
          write: input.write,
          includeLiving: input.includeLiving,
        },
        Date.now(),
      );
      if (!approved) return refused(c, { code: "forbidden" });
      target.searchParams.set("code", code);
    } else target.searchParams.set("error", "access_denied");
    return c.json({ redirect: target.href });
  });

  const metadata = [
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
  ];
  for (const path of [...metadata, "/.well-known/oauth-authorization-server", "/oauth/*"]) {
    app.use(path, async (c, next) => {
      c.header("cache-control", "no-store");
      if (!c.env.ORIGIN || !(await accessOf(c).sharing()).enabled) return c.notFound();
      if (c.req.method === "POST") {
        const attempt = await accessOf(c).attempt("oauth", await addressOf(c), Date.now());
        if (!attempt.ok) return refused(c, attempt.error);
      }
      return next();
    });
  }
  app.on("GET", metadata, (c) =>
    c.json({
      resource: c.env.ORIGIN + "/mcp",
      authorization_servers: [c.env.ORIGIN],
      scopes_supported: ["research"],
    }),
  );
  app.get("/.well-known/oauth-authorization-server", (c) => {
    const issuer = c.env.ORIGIN;
    return c.json({
      issuer,
      authorization_endpoint: issuer + "/oauth/authorize",
      token_endpoint: issuer + "/oauth/token",
      registration_endpoint: issuer + "/oauth/register",
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["research"],
    });
  });
  app.post("/oauth/register", async (c) => {
    const input = await bodyOf(c, registration);
    if (!input || !c.env.ORIGIN) return c.json({ error: "invalid_client_metadata" }, 400);
    return c.json(
      {
        client_id: await clientId(c.env.ORIGIN, input.redirect_uris[0]),
        redirect_uris: input.redirect_uris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      201,
    );
  });
  app.get("/oauth/authorize", async (c) => {
    const request = authorization.safeParse(c.req.query());
    if (!request.success || !c.env.ORIGIN || !(await valid(request.data, c.env.ORIGIN)))
      return badRequest(c);
    return c.redirect("/connect#" + encodeURIComponent(JSON.stringify(request.data)));
  });
  app.post("/oauth/token", async (c) => {
    if (c.req.header("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded")
      return badRequest(c);
    const raw = await textOf(c, 256 * 1024);
    if (raw === null) return refused(c, { code: "too-large" });
    const form = new URLSearchParams(raw);
    const fields = Object.fromEntries(form);
    const parsed = grantRequest.safeParse(fields);
    if (!parsed.success || Object.keys(fields).length !== form.size)
      return c.json({ error: "invalid_request" }, 400);
    const input = parsed.data;
    if (input.resource !== undefined && input.resource !== c.env.ORIGIN + "/mcp")
      return c.json({ error: "invalid_target" }, 400);
    const access_token = newSecret(),
      refresh_token = newSecret();
    const client = input.client_id;
    const exchange =
      input.grant_type === "refresh_token"
        ? { client, refresh: await hashOf(input.refresh_token) }
        : {
            client,
            code: await hashOf(input.code),
            redirect: input.redirect_uri,
            challenge: base64url(
              new Uint8Array(
                await crypto.subtle.digest(
                  "SHA-256",
                  new TextEncoder().encode(input.code_verifier),
                ),
              ),
            ),
          };
    const accepted = await accessOf(c).exchangeResearch(
      exchange,
      { token: await hashOf(access_token), refresh: await hashOf(refresh_token) },
      Date.now(),
    );
    if (!accepted) return c.json({ error: "invalid_grant" }, 400);
    return c.json({
      access_token,
      refresh_token,
      expires_in: tokenSeconds,
      token_type: "Bearer",
      scope: "research",
    });
  });
}
