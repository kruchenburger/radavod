import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

// Generate only the invented example. No Worker or configured installation is contacted.
function invented() {
  const scratch = mkdtempSync(join(tmpdir(), "radavod-sample-"));
  try {
    execFileSync(process.execPath, ["examples/write-sample.ts", scratch]);
    return {
      data: readFileSync(join(scratch, "sample/tree.json"), "utf8"),
      places: readFileSync(join(scratch, "sample/places.json"), "utf8"),
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const { data, places } = invented();
const { start } = JSON.parse(data) as { start: string };
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false, open: false },
});
const output = "docs/screenshots";
mkdirSync(output, { recursive: true });
try {
  await server.listen();
  const origin = server.resolvedUrls?.local[0];
  if (!origin) throw new Error("Missing local sample server");
  const browser = await chromium.launch();
  try {
    for (const locale of ["en", "ru"]) {
      for (const [name, path, colorScheme, width, height, selector] of [
        ["pedigree", "sample", "light", 1440, 960, "[data-focus]"],
        ["fan", "sample/branches?as=fan", "dark", 1440, 960, '[data-screen="branches"] svg path'],
        [
          "branches",
          "sample/generations?scale=all",
          "dark",
          1280,
          800,
          '[data-screen="generations"] [data-focus]',
        ],
        [
          "places",
          "sample/generations",
          "light",
          1280,
          800,
          '[data-screen="generations"] [data-focus]',
        ],
        ["phone", "sample", "dark", 360, 780, "[data-focus]"],
        ["card", "sample/person/" + start, "light", 360, 780, "article h1"],
      ] as const) {
        const page = await browser.newPage({
          locale,
          colorScheme,
          viewport: { width, height },
          reducedMotion: "reduce",
        });
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== new URL(origin).origin || url.pathname.startsWith("/api/"))
            return route.abort();
          if (url.pathname === "/sample/tree.json")
            return route.fulfill({ contentType: "application/json", body: data });
          if (url.pathname === "/sample/places.json")
            return route.fulfill({ contentType: "application/json", body: places });
          if (url.pathname === "/config") return route.fulfill({ json: { sample: true } });
          return route.continue();
        });
        await page.goto(new URL(path, origin).href);
        await page.locator(selector).first().waitFor();
        if (name === "places") {
          await page
            .getByRole("button", {
              name: locale === "ru" ? "Места и переезды" : "Places and moves",
            })
            .click();
          await page
            .getByRole("button", { name: locale === "ru" ? "Открыть карту" : "Open map" })
            .waitFor();
        }
        await page.waitForFunction(
          "document.fonts.status === 'loaded' && document.title.endsWith('. Radavod')",
        );
        await page.waitForLoadState("networkidle");
        if (
          (await page.locator("html").getAttribute("lang")) !== locale ||
          (await page.locator("html").getAttribute("data-mantine-color-scheme")) !== colorScheme
        )
          throw new Error("Unexpected language or theme");
        await page.evaluate("document.activeElement?.blur()");
        await page.screenshot({
          path: join(output, locale + "-" + name + ".png"),
          animations: "disabled",
        });
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
