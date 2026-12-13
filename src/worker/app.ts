import { mcpRoutes } from "./routes/mcp";
import { oauthRoutes } from "./routes/oauth";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ACCESS_PAGES } from "../shared/access";
import { EXCHANGE_PAGES } from "../shared/exchange";
import { type Config, publicStyle } from "../shared/config";
import type { Health } from "../shared/health";
import {
  parseFamilyPath,
  parseSamplePath,
  SAMPLE_FILE,
  SAMPLE_PLACES,
} from "../shared/sample-path";
import { type Api, gate } from "./auth";
import type { Env } from "./env";
import { exchangeRoutes } from "./routes/exchange";
import { historyRoutes } from "./routes/history";
import { memberRoutes } from "./routes/members";
import { signInRoutes } from "./routes/sign-in";
import { treeRoutes } from "./routes/tree";
import { FAMILY_ID, stubFor } from "./stub";

import { protect } from "./policy";

export const app = new Hono<Api>();

app.use("*", protect);
app.onError((error, c) => {
  if (error instanceof HTTPException && error.status === 413) return error.getResponse();
  console.error("request failed");
  return c.json({ error: "internal" }, 500);
});

// Ahead of every route: a changing request comes from the site, and nothing but signing in is open
// without a session.
app.use("/api/*", gate);
signInRoutes(app);
memberRoutes(app);
oauthRoutes(app);
mcpRoutes(app);
exchangeRoutes(app);
treeRoutes(app);
historyRoutes(app);
// Whatever else a member asks of `/api` is not there yet.
app.all("/api/*", (c) => c.json({ error: "not-found" }, 404));

app.get("/health", async (c) => {
  const [tree, access] = await Promise.all([
    check("tree", async () => stubFor(c.env.TREE, FAMILY_ID, c.env).ping()),
    check("access", async () => stubFor(c.env.ACCESS, FAMILY_ID, c.env).ping()),
  ]);
  const ok = tree === "ok" && access === "ok";
  const health: Health = { status: ok ? "ok" : "error", version: c.env.APP_VERSION, tree, access };
  return c.json(health, ok ? 200 : 503);
});

app.get("/config", (c) => {
  const config: Config = { sample: hasSample(c.env) };
  if (c.env.MAP_STYLE !== undefined) config.mapStyle = publicStyle(c.env.MAP_STYLE);
  return c.json(config, 200, { "cache-control": "no-store" });
});

// Browsers and readers ask for the icon here whatever the page says; the icon is a drawing.
app.get("/favicon.ico", (c) => c.redirect("/favicon.svg", 301));

// The app reads the address itself; every screen is the same page. The tree itself is a file.
app.on("GET", ["/sample", "/sample/*"], (c) => {
  const url = new URL(c.req.url);
  if (!hasSample(c.env)) return c.notFound();
  if (url.pathname === SAMPLE_FILE || url.pathname === SAMPLE_PLACES)
    return c.env.ASSETS.fetch(c.req.raw);
  if (parseSamplePath(url.pathname) === null) return c.notFound();
  return c.env.ASSETS.fetch(new Request(new URL("/", url), c.req.raw));
});

// The pages of signing in and of a member are one page of the app, which reads the address itself.
app.on("GET", [...ACCESS_PAGES, ...EXCHANGE_PAGES, "/family/*"], (c) => {
  if (c.req.path.startsWith("/family/") && !parseFamilyPath(c.req.path)) return c.notFound();
  return c.env.ASSETS.fetch(new Request(new URL("/", c.req.url), c.req.raw));
});

app.on("GET", ["/", "/index.html", "/assets/*", "/favicon.svg", "/licences/*"], (c) =>
  c.env.ASSETS.fetch(c.req.raw),
);

/** Anything but "on" is off, a typo too: the example never opens by chance. */
function hasSample({ SAMPLE }: Pick<Env, "SAMPLE">): boolean {
  return SAMPLE === "on";
}

async function check(name: string, ping: () => Promise<"ok">): Promise<"ok" | "error"> {
  try {
    return await ping();
  } catch {
    console.error(`health: ${name} is down`);
    return "error";
  }
}
