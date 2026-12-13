import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";
import base, { SETUP_CODE } from "./playwright.config.ts";

const language = process.env.WALK_LANGUAGE;
if (language !== "ru" && language !== "en") throw new Error("Set WALK_LANGUAGE to ru or en");
const run = randomUUID();
export default defineConfig({
  testDir: "test/e2e",
  testMatch: "**/family.walk.ts",
  timeout: 120_000,
  retries: 0,
  forbidOnly: true,
  use: { ...base.use, locale: language, viewport: { width: 360, height: 740 } },
  reporter: base.reporter!,
  // Cookies are scoped to localhost, so each installation also has a separate browser context.
  webServer: [8788, 8789, 8790].map((port) => ({
    command:
      "wrangler dev --local --ip 127.0.0.1 --port " +
      port +
      " --inspector-port " +
      (port + 500) +
      " --persist-to .wrangler/walk/" +
      run +
      "/" +
      port +
      " --var JURISDICTION:none --var SAMPLE:off --var RP_ID:localhost --var ORIGIN:http://localhost:" +
      port +
      " --var SETUP_CODE:" +
      SETUP_CODE +
      " --show-interactive-dev-session=false",
    url: "http://127.0.0.1:" + port + "/health",
    env: { WRANGLER_SEND_METRICS: "false", CLOUDFLARE_CF_FETCH_ENABLED: "false" },
    reuseExistingServer: false,
  })),
});
