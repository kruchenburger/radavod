import type { MiddlewareHandler } from "hono";
import { publicStyle } from "../shared/config";
import type { Api } from "./auth";
import type { Env } from "./env";
import { newSecret } from "./secrets";

// Additional origins come from the installation's reviewed style, never a request-time fetch.
function mapHosts({ MAP_STYLE, MAP_ORIGINS }: Env): string {
  if (MAP_STYLE === undefined) return " https://tiles.openfreemap.org";
  const style = publicStyle(MAP_STYLE);
  if (!style) return "";
  const hosts = new Set([new URL(style).origin]);
  for (const value of MAP_ORIGINS?.split(/\s+/) ?? []) {
    if (publicStyle(value) && new URL(value).origin === value) hosts.add(value);
  }
  return " " + [...hosts].join(" ");
}

export const protect: MiddlewareHandler<Api> = async (c, next) => {
  await next();
  const hosts = mapHosts(c.env);
  const html = c.res.headers.get("content-type")?.startsWith("text/html");
  const nonce = html ? newSecret() : "";
  const permit = nonce ? " 'nonce-" + nonce + "'" : "";
  // The icon has its own dark-mode stylesheet.
  const icon =
    c.req.path === "/favicon.svg" ? " 'sha256-2KcdmANzJyT1vNS6HuLuNqpKUGLOQ3LekFqnJDpGF+U='" : "";
  const result =
    html && c.res.body
      ? new HTMLRewriter()
          .on("script#theme", {
            element(tag) {
              tag.setAttribute("nonce", nonce);
            },
          })
          .transform(c.res)
      : new Response(c.res.body, c.res);
  c.res = result;
  if (html) c.header("cache-control", "no-store");
  if (c.req.path === "/api" || c.req.path.startsWith("/api/"))
    c.header("cache-control", "private, no-store");
  if (html) {
    c.header("etag", undefined);
    c.header("last-modified", undefined);
    c.header("content-length", undefined);
  }
  c.header(
    "content-security-policy",
    [
      "default-src 'self'",
      "script-src 'self'" + permit,
      "style-src 'self'" + permit + icon,
      "connect-src 'self'" + hosts,
      "img-src 'self' data: blob:" + hosts,
      "worker-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ].join("; "),
  );
  c.header("x-frame-options", "DENY");
  c.header("referrer-policy", "no-referrer");
  c.header("x-content-type-options", "nosniff");
  c.header(
    "permissions-policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()",
  );
  c.header("cross-origin-opener-policy", "same-origin");
};
