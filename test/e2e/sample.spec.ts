import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import type { TreeSample } from "../../src/shared/tree.ts";
import { cases } from "../web/layout/cases.ts";
import { type FamilySpec, familyOf } from "../web/layout/family.ts";
import { expect, expectAccessible, expectNoSideScroll, test, theme } from "./page.ts";

test.use({ isQuiet: true });

const sample = JSON.parse(readFileSync("dist/client/sample/tree.json", "utf8")) as TreeSample;
const { start, snapshot } = sample;
const nameOf = (id: string): string => {
  const form = snapshot.people.find((person) => person.id === id)?.name;
  return `${form?.given} ${form?.surname}`;
};
const father = snapshot.people.find(({ id }) => id === start)?.parents[0]?.parent ?? "";
/** Three unions, so one of them is open; see examples/hard-cases.ts. */
const manyUnions = "p28";
const childrenOf = (id: string) =>
  snapshot.people.filter(({ parents }) => parents.some(({ parent }) => parent === id));
const unionsOf = (id: string) =>
  snapshot.unions.filter(({ partners }) => partners.includes(id) && !partners.includes(null));
/** Somebody with a parent and two partners, and the parent with the most children. */
const twoUnions =
  snapshot.people.find(({ id, parents }) => parents.length > 0 && unionsOf(id).length === 2)?.id ??
  "";
const manyChildren = [...snapshot.people].sort(
  (a, b) => childrenOf(b.id).length - childrenOf(a.id).length,
)[0]?.id;

const screens = [
  ["around a person", "/sample"],
  ["several unions", `/sample/tree/${manyUnions}?siblings=open`],
  ["a repeated ancestor", "/sample/tree/p162"],
  ["a person", `/sample/person/${manyUnions}`],
  ["the branch index", "/sample/branches?person=p9"],
  ["one branch", "/sample/branches?as=members&person=p9&branch=b1"],
  ["the pages of branches", `/sample/list/${start}`],
  ["the tree by generations", `/sample/generations/${twoUnions}`],
  ["the fan of ancestors", "/sample/branches?as=fan"],
] as const;

/** Everything has come that will come. */
async function ready(page: Page): Promise<void> {
  await expect(page.locator("[data-screen]")).toBeVisible();
  await expect(page.locator("[data-screen] [role=status]").filter({ hasText: /^.+/ })).toHaveCount(
    0,
  );
  await page.evaluate("document.fonts.ready");
}

const centre = (page: Page): Locator => page.locator("[data-focus]");

for (const locale of ["ru", "en"] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    const mark = { ru: "Пример", en: "Example" }[locale];
    const leave = { ru: "Закрыть пример", en: "Close example" }[locale];

    for (const width of [360, 1280]) {
      test("branch index and places at " + width, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme });
          await page.goto("/sample/branches");
          await ready(page);
          expect(await theme(page)).toBe(colorScheme);
          await expectAccessible(page, true);
          await expectNoSideScroll(page);
          await page
            .getByRole("button", {
              name: locale === "ru" ? "Места и переезды" : "Places and moves",
            })
            .click();
          await expect(
            page.getByRole("button", { name: locale === "ru" ? "Открыть карту" : "Open map" }),
          ).toBeVisible();
          await expectAccessible(page, true);
          await expectNoSideScroll(page);
        }
      });
      test(
        "archive queries stay on the card until a link is followed at " + width,
        async ({ page }) => {
          await page.setViewportSize({ width, height: 800 });
          const person = snapshot.people.find(
            (p) => p.name?.surname && p.living !== "yes" && (p.living === "no" || p.death),
          );
          if (!person) throw new Error("no deceased person");
          for (const colorScheme of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme });
            await page.goto(`/sample/person/${person.id}`);
            await ready(page);
            const toggle = page.getByRole("button", {
              name: locale === "ru" ? "Искать в архивах" : "Search archives",
            });
            await toggle.press("Enter");
            const place = page.getByLabel(locale === "ru" ? "Место" : "Place", { exact: true });
            await place.fill("Ж & + #");
            await place.press("Tab");
            const link = page.getByRole("link", {
              name: locale === "ru" ? "Открытый список" : "Open List",
            });
            await expect(link).toBeFocused();
            await expect(link).toHaveAttribute("rel", /noreferrer/);
            expect(
              new URL((await link.getAttribute("href")) ?? "").searchParams.get("search"),
            ).toContain("Ж & + #");
            await expectNoSideScroll(page);
            await expectAccessible(page, true);
            await toggle.press("Space");
            await expect(link).toHaveCount(0);
          }
        },
      );
    }

    test("mobile text zoom keeps tree labels separate", async ({ page, isMobile }) => {
      test.skip(!isMobile, "phone layout");
      await page.emulateMedia({ colorScheme: "dark" });
      for (const path of ["/sample", `/sample/generations/${start}`]) {
        await page.goto(path);
        await ready(page);
        const parts = "[data-press] > span[aria-hidden] span:not(:has(svg, span))";
        const given = centre(page).locator(parts).first();
        const before = await given.boundingBox();
        expect(before).not.toBeNull();
        // First enlarge rem, then the glyphs independently, as in a WebView with text zoom.
        await page.evaluate(`(() => {
          const sheet = document.createElement("style");
          sheet.nonce = document.getElementById("theme")?.nonce ?? "";
          sheet.textContent =
            "html { font-size: 130% !important } body span { font-size-adjust: 0.6 !important }";
          document.head.append(sheet);
        })()`);
        await expect
          .poll(async () => (await given.boundingBox())?.width)
          .toBeGreaterThan((before?.width ?? 0) * 1.4);
        await expect
          .poll(async () => (await given.boundingBox())?.height)
          .toBeGreaterThan((before?.height ?? 0) * 1.4);
        await expect(centre(page).locator(parts)).toHaveCount(4);
        expect(await page.locator(`[data-key]:not([data-focus]) ${parts}`).count()).toBeGreaterThan(
          4,
        );
        const collisions = await page.evaluate(`
          [...document.querySelectorAll("[data-key]")].flatMap(card => {
            const bounds = card.getBoundingClientRect();
            const runs = [...card.querySelectorAll("${parts}")].map(span => ({
              text: span.textContent, ...span.getBoundingClientRect().toJSON()
            }));
            return runs.flatMap((a, i) => {
              const errors = [];
              if (a.left < bounds.left - 0.5 || a.right > bounds.right + 0.5 ||
                  a.top < bounds.top - 0.5 || a.bottom > bounds.bottom + 0.5)
                errors.push(a.text + " outside card");
              for (const b of runs.slice(i + 1)) {
                if (a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5 &&
                    a.left <= b.right && b.left <= a.right)
                  errors.push(a.text + " touches " + b.text);
              }
              return errors;
            });
          })
        `);
        expect.soft(collisions, path).toEqual([]);
      }
    });

    test("opens from the start page and is left again", async ({ page }) => {
      await page.goto("/");
      await page
        .getByRole("link", { name: { ru: "Открыть пример", en: "Open the example" }[locale] })
        .click();
      await expect(page).toHaveURL("/sample");
      await expect(page.getByText(mark, { exact: true })).toBeVisible();
      await expect(centre(page)).toBeVisible();
      await page.getByRole("link", { name: leave }).click();
      await expect(page).toHaveURL("/");
    });

    for (const scheme of ["light", "dark"] as const) {
      for (const [name, path] of screens) {
        test(`${name} in the ${scheme} theme`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem("radavod.theme", value), scheme);
          await page.goto(path);
          await ready(page);
          expect(await theme(page)).toBe(scheme);
          await expect(page.getByText(mark, { exact: true }).filter({ visible: true })).toHaveCount(
            1,
          );
          await expectAccessible(page);
        });
      }
    }

    test.describe("at 360 px", () => {
      test.use({ viewport: { width: 360, height: 740 } });
      for (const [name, path] of screens) {
        test(`${name} has no horizontal scroll`, async ({ page }) => {
          await page.goto(path);
          await ready(page);
          await expectNoSideScroll(page);
        });
      }
    });

    test.describe("at 1280 px and 400% text", () => {
      test.use({ viewport: { width: 1280, height: 900 } });
      for (const [name, path] of screens) {
        test(`${name} has no horizontal scroll`, async ({ page }) => {
          const session = await page.context().newCDPSession(page);
          await session.send("Page.setFontSizes", { fontSizes: { standard: 64, fixed: 52 } });
          await page.goto(path);
          await ready(page);
          const size = await page.evaluate("getComputedStyle(document.documentElement).fontSize");
          expect(size).toBe("64px");
          await expectNoSideScroll(page);
        });
      }
    });
  });
}

test("has no side scroll between the phone and the spread", async ({ page }) => {
  for (const width of [720, 800, 1000, 1399, 1400]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/sample", `/sample/tree/${manyUnions}?half=descendants`]) {
      await page.goto(path);
      await ready(page);
      await expectNoSideScroll(page);
    }
  }
});

test("the Worker serves the screens and no other page", async ({ page, request }) => {
  await page.goto("/");
  for (const [, path] of screens) {
    const answer = await request.get(path);
    expect([answer.status(), answer.headers()["content-type"]], path).toEqual([
      200,
      expect.stringContaining("text/html"),
    ]);
  }
  for (const path of [
    "/sample/people",
    "/sample/",
    "/sample/tree",
    "/people",
    "/sample/tree/a/b",
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  expect((await request.get("/api/people")).status()).toBe(401);
  expect(await (await request.get("/config")).json()).toEqual({ sample: true });
});

test("is unknown where the installation does not allow it", async ({ page }) => {
  await page.route("/config", (route) => route.fulfill({ json: { sample: false } }));
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Version dev");
  await expect(page.getByRole("link", { name: "Open the example" })).toHaveCount(0);
  await page.goto("/sample");
  await expect(page.getByText("There's no such page")).toBeVisible();
});

test.describe("around a person", () => {
  test("a press moves the names to their places, and a new press interrupts", async ({ page }) => {
    await page.goto("/sample");
    await ready(page);
    const before = await page.locator(`[data-key="p:${start}"]`).boundingBox();
    await page.locator(`[data-press="p:${father}"]`).click();
    await expect(page).toHaveURL(`/sample/tree/${father}`);
    const running = () =>
      page.evaluate(
        "document.getAnimations().filter((one) => one.effect.getTiming().duration === 240).length",
      );
    expect(await running()).toBeGreaterThan(0);
    // In the middle of the way it is neither here nor there, and a press takes it from where it is.
    await page.locator(`[data-press="p:${start}"]`).first().dispatchEvent("click");
    await expect(page).toHaveURL(`/sample/tree/${start}`);
    await expect.poll(running).toBe(0);
    const after = await page.locator(`[data-key="p:${start}"]`).boundingBox();
    expect(after).toEqual(before);
  });

  test("nothing moves where motion is not wanted", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/sample");
    await ready(page);
    await page.locator(`[data-press="p:${father}"]`).click();
    expect(await page.evaluate("document.getAnimations().length")).toBe(0);
  });

  test("opens with the chosen person in the middle", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 500 });
    await page.goto(`/sample/tree/${father}`);
    await ready(page);
    const box = await centre(page).boundingBox();
    expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) / 2 - 250)).toBeLessThan(60);
  });

  test("back and forward work, and a link opens the same view", async ({ page, context }) => {
    await page.goto("/sample");
    await ready(page);
    await page.locator(`[data-press="p:${father}"]`).click();
    await page.getByRole("link", { name: /^Siblings/ }).click();
    const { href } = new URL(page.url());
    expect(href).toContain("siblings=open");
    const texts = () => centre(page).evaluate((card) => card.textContent);
    const seen = await texts();
    await page.goBack();
    await page.goBack();
    await expect(page).toHaveURL("/sample");
    await expect(centre(page)).toHaveAttribute("data-key", `p:${start}`);
    await page.goForward();
    await page.goForward();
    await expect(page).toHaveURL(href);
    const other = await context.newPage();
    await other.goto(href);
    await ready(other);
    expect(await centre(other).evaluate((card) => card.textContent)).toBe(seen);
  });

  test("is walked by the keys, with the focus in sight", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto("/sample");
    await ready(page);
    await page.locator(`[data-press="p:${start}"]`).focus();
    for (const key of ["ArrowLeft", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(key);
    const focused = page.locator("[data-press]:focus");
    await expect(focused).toBeInViewport({ ratio: 1 });
    // A tint with an `action` bar, under the lines and the text: no ring, and nothing moves.
    const mark = () => page.evaluate(markOfFocus);
    expect(await mark()).toEqual({
      outline: "none",
      content: '""',
      tint: true,
      bar: true,
      under: "-1",
    });
    const box = await focused.boundingBox();
    await page.evaluate(
      "document.documentElement.setAttribute('data-mantine-color-scheme', 'dark')",
    );
    expect(await mark()).toMatchObject({ tint: true, bar: true });
    expect(await focused.boundingBox()).toEqual(box);
    const key = await focused.getAttribute("data-press");
    await page.keyboard.press("Enter");
    await expect(centre(page)).toHaveAttribute("data-key", key ?? "");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/sample\/person\//);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

  test("Backspace goes back one step at a time, and never off the site", async ({ page }) => {
    const grandfather = snapshot.people.find(({ id }) => id === father)?.parents[0]?.parent ?? "";
    await page.goto("/sample");
    await ready(page);
    await page.keyboard.press("Backspace");
    await expect(page).toHaveURL("/sample");
    await page.locator(`[data-press="p:${father}"]`).click();
    await expect(page).toHaveURL(`/sample/tree/${father}`);
    await page.locator(`[data-press="p:${grandfather}"]`).click();
    await expect(page).toHaveURL(`/sample/tree/${grandfather}`);
    await page.keyboard.press("Backspace");
    await expect(page).toHaveURL(`/sample/tree/${father}`);
    await expect(centre(page)).toHaveAttribute("data-key", `p:${father}`);
    await page.keyboard.press("Backspace");
    await expect(page).toHaveURL("/sample");
    // The first page of the visit: nothing behind it inside the app.
    await page.keyboard.press("Backspace");
    await page.waitForTimeout(300);
    await expect(page).toHaveURL("/sample");
  });

  test("Backspace in the search box only deletes", async ({ page }) => {
    await page.goto("/sample");
    await ready(page);
    await page.locator(`[data-press="p:${father}"]`).click();
    await expect(page).toHaveURL(`/sample/tree/${father}`);
    const button = page.getByRole("button", { name: "Name or place" });
    if (await button.isVisible()) await button.click();
    const field = page.getByRole("combobox", { name: "Name or place" });
    await field.fill("Ab");
    await field.press("Backspace");
    await expect(field).toHaveValue("A");
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(`/sample/tree/${father}`);
  });

  test("the keys work at once, with no mark until one is pressed", async ({ page, isMobile }) => {
    await page.goto("/sample");
    await ready(page);
    const pressed = () => page.evaluate("document.activeElement?.dataset?.press ?? null");
    expect(await pressed()).toBe(`p:${start}`);
    expect(
      await page.evaluate("getComputedStyle(document.activeElement, '::before').content"),
    ).toBe("none");
    // On the phone the people are a list, walked up and down.
    await page.keyboard.press(isMobile ? "ArrowUp" : "ArrowLeft");
    expect(await pressed()).not.toBe(`p:${start}`);
    const parent = await pressed();
    await page.keyboard.press("Enter");
    await expect(centre(page)).toHaveAttribute("data-key", String(parent));
    expect(await pressed()).toBe(parent);
    await page.keyboard.press("Backspace");
    await expect(centre(page)).toHaveAttribute("data-key", `p:${start}`);
    expect(await pressed()).toBe(`p:${start}`);
  });

  test("a press of the mouse shows no mark of the keys", async ({ page }) => {
    await page.goto("/sample");
    await ready(page);
    const state = () =>
      page.evaluate(
        "[document.activeElement.dataset.press, getComputedStyle(document.activeElement, '::before').content]",
      );
    await page.locator(`[data-press="p:${father}"]`).hover();
    await page.mouse.down();
    const pressed = await state();
    await page.mouse.up();
    expect(pressed).toEqual([`p:${father}`, "none"]);
    // The keys first, then the mouse: the centre that comes back takes the focus without a mark.
    await expect(page).toHaveURL(`/sample/tree/${father}`);
    const grandfather = snapshot.people.find(({ id }) => id === father)?.parents[0]?.parent ?? "";
    await page.keyboard.press("ArrowLeft");
    await page.locator(`[data-press="p:${grandfather}"]`).click();
    await expect(page).toHaveURL(`/sample/tree/${grandfather}`);
    await page.goBack();
    await expect(centre(page)).toHaveAttribute("data-key", `p:${father}`);
    expect(await state()).toEqual([`p:${father}`, "none"]);
  });

  test("the lines of kinship stay over the mark of focus", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto("/sample");
    await ready(page);
    await page.locator(`[data-press="p:${start}"]`).focus();
    await page.keyboard.press("ArrowLeft");
    // Points of the lines that pass over the tint of the entry: each must be seen, not hidden.
    const seen = await page.evaluate<boolean[]>(`(() => {
      const entry = document.activeElement.getBoundingClientRect();
      const svg = document.querySelector("svg[data-late]");
      const matrix = svg.getScreenCTM();
      // The lines let presses through; for this look they are hit like anything else.
      svg.style.pointerEvents = "visiblePainted";
      const found = [];
      for (const path of svg.querySelectorAll("path")) {
        const length = path.getTotalLength();
        for (let at = 0; at <= length; at += 2) {
          const { x, y } = path.getPointAtLength(at).matrixTransform(matrix);
          const inside = x >= entry.left - 8 && x <= entry.left && y > entry.top && y < entry.bottom;
          if (inside) found.push(document.elementFromPoint(x, y)?.closest("svg") === svg);
        }
      }
      svg.style.pointerEvents = "";
      return found;
    })()`);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(Boolean)).toBe(true);
  });
});

test.describe("the search", () => {
  test("finds by an old spelling and leads there", async ({ page }) => {
    await page.goto("/sample");
    await ready(page);
    const button = page.getByRole("button", { name: "Name or place" });
    if (await button.isVisible()) await button.click();
    const field = page.getByRole("combobox", { name: "Name or place" });
    await field.fill(nameOf(father).toUpperCase().replaceAll("И", "І"));
    const option = page.getByRole("option").first();
    await expect(option).toContainText(nameOf(father).split(" ")[1] ?? "");
    await expectAccessible(page);
    await expectNoSideScroll(page);
    await field.press("Enter");
    await expect(page).toHaveURL(/\/sample\/tree\//);
  });
});

test("walk the branch index, open a person and return", async ({ page }) => {
  await page.goto("/sample/branches?person=p9");
  const rows = page.locator("[data-index] a");
  await expect(rows.first()).toBeFocused();
  await expect(page.locator("[data-index] svg circle[data-chosen]")).toHaveCount(1);
  await expect(rows.first()).toHaveAccessibleName(/30 people.*Generation 4/);
  const detail = page.locator("[data-branch-detail]");
  await expect(detail).toContainText("30 people");
  await rows.nth(1).hover();
  await expect(detail).toContainText("88 people");
  await page.mouse.move(0, 0);
  await expect(detail).toContainText("30 people");
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await expect(detail).toContainText("88 people");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(30);
  await expect(page.getByRole("link", { name: "By branch", exact: true })).toHaveAttribute(
    "href",
    "/sample/list/p9#page-b1",
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/sample/person/p9");
  await page.keyboard.press("Backspace");
  await expect(rows).toHaveCount(30);
  await page.keyboard.press("Backspace");
  await expect(rows.first()).toBeFocused();
});

test("old canvas addresses open the pages by branch", async ({ page }) => {
  await page.goto(`/sample/branches?level=near&person=${father}&at=p1.0.0`);
  await expect(page).toHaveURL(`/sample/list/${father}`);
  await ready(page);
  await expect(page.locator('[data-page] a[aria-current="true"]')).toHaveAttribute(
    "href",
    `/sample/list/${father}`,
  );
  const ways = page.getByRole("navigation", { name: "Show as" });
  await ways.getByRole("link", { name: "Fan" }).click();
  await expect(page).toHaveURL(`/sample/branches?as=fan&person=${father}`);
});

test("everything to press on a phone is as large as a finger", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a mouse is finer");
  for (const path of [
    "/",
    "/sample",
    `/sample/tree/${manyUnions}?siblings=open`,
    `/sample/person/${start}`,
    `/sample/list/${start}`,
    "/sample/branches?person=p9",
    "/sample/branches?as=fan",
  ]) {
    await page.goto(path);
    await page.waitForTimeout(600);
    const small = await page.evaluate(`
      [...document.querySelectorAll("a[href], button, summary")]
        .map((one) => [one.textContent, one.getBoundingClientRect()])
        .filter(([, box]) => box.width > 0 && (box.height < 43.5 || box.width < 43.5))
        .map(([text, box]) => [text, box.width, box.height].join(" "))
    `);
    expect(small, path).toEqual([]);
  }
});

test("the mark and a way out stay when the tree does not come", async ({ page }) => {
  await page.route("/sample/tree.json", (route) => route.fulfill({ body: "nothing" }));
  for (const path of ["/sample", "/sample/branches"]) {
    await page.goto(path);
    await expect(page.getByRole("alert")).toContainText("The server answered with an error.");
    await expect(page.getByText("Example", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Close example" })).toBeVisible();
  }
});

test.describe("screens whose code does not come", () => {
  test.use({ isQuiet: false });

  test("say so", async ({ page }) => {
    await page.route(/assets\/sample-.*\.js/, (route) => route.abort());
    await page.goto("/sample");
    await expect(page.getByRole("alert")).toContainText("The page didn't open.");
    await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  });
});

test.describe("the fan of ancestors", () => {
  test("is walked by the keys, with the mark of the tree, and Enter puts one in the centre", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/sample/branches?as=fan");
    await ready(page);
    const fan = page.locator("[data-fan] svg");
    await expect(fan.locator("[data-key]").first()).toBeAttached();
    await fan.locator('[data-key][tabindex="0"]').focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowRight");
    const focused = page.locator("[data-fan] [data-key]:focus");
    await expect(focused).toBeInViewport();
    const mark = await page.evaluate(`(() => {
      const cell = document.activeElement;
      const [ground, bar] = cell.querySelectorAll("path");
      return {
        outline: getComputedStyle(cell).outlineStyle,
        tint: getComputedStyle(ground).fill,
        bar: getComputedStyle(bar).stroke,
      };
    })()`);
    const tokens: { hover: string; action: string } = await page.evaluate(`(() => {
      const probe = document.createElement("i");
      document.body.append(probe);
      probe.style.color = "var(--hover)";
      const hover = getComputedStyle(probe).color;
      probe.style.color = "var(--action)";
      const action = getComputedStyle(probe).color;
      probe.remove();
      return { hover, action };
    })()`);
    expect(mark).toEqual({ outline: "none", tint: tokens.hover, bar: tokens.action });
    const href = (await focused.getAttribute("href")) ?? "";
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(href);
    await expect(page.getByRole("group", { name: /^Ancestors of / })).toBeVisible();
    // The keys go on from the new fan, not from the top of the page.
    await expect(page.locator("[data-fan] [data-key]:focus")).toHaveCount(1);
  });

  test("fits a wide window across with the centre in sight, no text below 14 px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/sample/branches?as=fan");
    await ready(page);
    const stage = page.locator("[data-fan]");
    expect(await stage.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    await expect(page.locator("[data-fan] svg a").last()).toBeInViewport();
    // Every text is drawn at its size times the scale of the drawing.
    const sizes: number[] = await page.evaluate(`(() => {
      const svg = document.querySelector("[data-fan] svg");
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      return [...svg.querySelectorAll("text tspan, text")]
        .filter((one) => getComputedStyle(one).opacity !== "0" && one.textContent.trim() !== "")
        .map((one) => parseFloat(getComputedStyle(one).fontSize) * scale);
    })()`);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(13.9);
  });

  test("opens at its centre on the phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/sample/branches?as=fan");
    await ready(page);
    await expect(page.locator("[data-fan] svg a").last()).toBeInViewport();
  });
});

test.describe("the pages of branches", () => {
  test("have everybody once", async ({ page }) => {
    await page.goto(`/sample/list/${start}`);
    await ready(page);
    const names = page.locator('[data-key^="p:"] > a');
    expect(await names.count()).toBe(snapshot.people.length);
    await expect(page.locator('[data-page] a[aria-current="true"]')).toHaveAttribute(
      "href",
      `/sample/list/${start}`,
    );
  });

  test("are walked by the keys: a branch, then its people", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto(`/sample/list/${start}`);
    await ready(page);
    await page.getByRole("navigation", { name: "Branches" }).getByRole("link").nth(1).focus();
    await page.keyboard.press("Enter");
    const second = page.locator("[data-page]").nth(1);
    await expect(second.getByRole("heading", { level: 2 })).toBeFocused();
    await page.keyboard.press("Tab");
    const focused = page.locator("[data-page] a:focus");
    await expect(focused).toBeInViewport();
    expect(await page.evaluate(markOfFocus)).toEqual({
      outline: "none",
      content: '""',
      tint: true,
      bar: true,
      under: "-1",
    });
    const href = (await focused.getAttribute("href")) ?? "";
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(href);
    await expect(page.locator('[data-page] a[aria-current="true"]')).toBeFocused();
    await expect(page.locator('[data-page] a[aria-current="true"]')).toBeInViewport();
  });

  test("draw the direct line between pages, over no text, on a wide window only", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto(`/sample/list/${start}`);
    await ready(page);
    await expect(page.locator("[data-row] > svg path").first()).toBeAttached();
    // No point of the line lies on a name, a reference or the sign of a union.
    const crossed = await page.evaluate(`
      (() => {
        const texts = [...document.querySelectorAll("[data-page] [data-key] > *")]
          .map((one) => one.getBoundingClientRect());
        const hits = [];
        for (const path of document.querySelectorAll("[data-row] > svg path")) {
          const matrix = path.getScreenCTM();
          for (let at = 0; at <= path.getTotalLength(); at += 2) {
            const point = path.getPointAtLength(at).matrixTransform(matrix);
            const on = texts.find((box) =>
              point.x > box.left + 1 && point.x < box.right - 1 &&
              point.y > box.top + 1 && point.y < box.bottom - 1);
            if (on) hits.push([Math.round(point.x), Math.round(point.y)]);
          }
        }
        return hits;
      })()
    `);
    expect(crossed).toEqual([]);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator("[data-row] > svg path")).toHaveCount(0);
  });
});

test.describe("the tree by generations", () => {
  const middleOf = async (page: Page) => {
    const [box, window] = await Promise.all([
      centre(page).boundingBox(),
      page.locator("[data-focus]").locator("xpath=ancestor::*[@role='group']").boundingBox(),
    ]);
    return {
      x: (box?.x ?? 0) + (box?.width ?? 0) / 2 - ((window?.x ?? 0) + (window?.width ?? 0) / 2),
      y: (box?.y ?? 0) + (box?.height ?? 0) / 2 - ((window?.y ?? 0) + (window?.height ?? 0) / 2),
    };
  };

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    for (const scheme of ["light", "dark"] as const) {
      test(`stands the chosen person in the middle at ${width} px, ${scheme}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.addInitScript((value) => localStorage.setItem("radavod.theme", value), scheme);
        // The youngest of the family stands at the edge of the drawing.
        for (const person of [twoUnions, manyChildren, snapshot.people.at(-1)?.id]) {
          await page.goto(`/sample/generations/${person}`);
          await ready(page);
          expect(await theme(page)).toBe(scheme);
          await expect(centre(page)).toHaveAttribute("data-key", `p:${person}`);
          const { x, y } = await middleOf(page);
          // Within the bar of the scroll, which the box of the window counts.
          expect(Math.abs(x)).toBeLessThan(10);
          expect(Math.abs(y)).toBeLessThan(10);
          await expect(centre(page)).toBeInViewport({ ratio: 1 });
          // The tree scrolls in its window; the page does not.
          await expectNoSideScroll(page);
          const fonts: number[] = await page.evaluate(`[...document.querySelectorAll(
            "[data-focus] span, [data-press] span")].map((one) => parseFloat(getComputedStyle(one).fontSize))`);
          expect(Math.min(...fonts)).toBeGreaterThanOrEqual(14);
        }
      });
    }
  }

  test("puts both partners beside the person, and the children of each under them", async ({
    page,
  }) => {
    await page.goto(`/sample/generations/${twoUnions}`);
    await ready(page);
    const row = await page.evaluate(`(() => {
      const top = document.querySelector("[data-focus]").getBoundingClientRect().top;
      return [...document.querySelectorAll("[data-key]")]
        .filter((card) => Math.abs(card.getBoundingClientRect().top - top) < 1)
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((card) => card.dataset.key);
    })()`);
    const partners = unionsOf(twoUnions).map(({ partners }) =>
      partners.find((one) => one !== twoUnions),
    );
    const at = (row as string[]).indexOf(`p:${twoUnions}`);
    // One on either side, the person once.
    const beside = [(row as string[])[at - 1], (row as string[])[at + 1]].sort();
    expect(beside).toEqual(partners.map((one) => `p:${one}`).sort());
    expect((row as string[]).filter((key) => key === `p:${twoUnions}`)).toHaveLength(1);
    for (const { id } of childrenOf(twoUnions)) {
      await expect(page.locator(`[data-key="p:${id}"]`)).toHaveCount(1);
    }
  });

  test("hangs many children from one bar under their parents", async ({ page }) => {
    await page.goto(`/sample/generations/${manyChildren}`);
    await ready(page);
    const children = childrenOf(manyChildren ?? "");
    expect(children.length).toBeGreaterThan(5);
    const tops = await Promise.all(
      children.map(({ id }) =>
        page.locator(`[data-key="p:${id}"]`).evaluate((card) => card.getBoundingClientRect().top),
      ),
    );
    expect(new Set(tops.map(Math.round)).size).toBe(1);
    const parent = await centre(page).evaluate((card) => card.getBoundingClientRect().bottom);
    expect(tops[0]).toBeGreaterThan(parent);
  });

  test("is walked by the keys, with the mark of the tree, and Backspace goes back", async ({
    page,
  }) => {
    await page.goto(`/sample/generations/${twoUnions}`);
    await ready(page);
    const pressed = () => page.evaluate("document.activeElement?.dataset?.press ?? null");
    await expect.poll(pressed).toBe(`p:${twoUnions}`);
    await page.keyboard.press("ArrowUp");
    const parent = await pressed();
    const parents = snapshot.people
      .find(({ id }) => id === twoUnions)
      ?.parents.map(({ parent: one }) => `p:${one}`);
    expect(parents).toContain(parent);
    expect(await page.evaluate(markOfFocus)).toEqual({
      outline: "none",
      content: '""',
      tint: true,
      bar: true,
      under: "-1",
    });
    await page.keyboard.press("ArrowDown");
    await expect.poll(pressed).toBe(`p:${twoUnions}`);
    await page.keyboard.press("ArrowRight");
    const right = await pressed();
    expect(right).not.toBe(`p:${twoUnions}`);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(pressed).toBe(`p:${twoUnions}`);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/sample/generations/${String(parent).slice(2)}`);
    await expect(centre(page)).toHaveAttribute("data-key", String(parent));
    await expect.poll(pressed).toBe(parent);
    await page.keyboard.press("Backspace");
    await expect(page).toHaveURL(`/sample/generations/${twoUnions}`);
    await expect(centre(page)).toHaveAttribute("data-key", `p:${twoUnions}`);
    await expect.poll(pressed).toBe(`p:${twoUnions}`);
  });

  test("leads to the pedigree and to all branches of the same person", async ({ page }) => {
    await page.goto(`/sample/generations/${twoUnions}`);
    await ready(page);
    const group = page.locator("section", { has: centre(page) });
    await group.getByRole("link", { name: "Pedigree" }).click();
    await expect(page).toHaveURL(`/sample/tree/${twoUnions}`);
    await page.goBack();
    await group.getByRole("link", { name: "All branches" }).click();
    await expect(page).toHaveURL(`/sample/branches?person=${twoUnions}`);
  });
});

test("the card leads back to the place one came from", async ({ page }) => {
  await page.goto(`/sample/tree/${father}`);
  await ready(page);
  await page.getByRole("link", { name: "About this person" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    nameOf(father).split(" ")[0] ?? "",
  );
  await page.getByRole("link", { name: "Back to the tree" }).click();
  await expect(page).toHaveURL(`/sample/tree/${father}`);
});

/** How the entry with the focus is marked, its two colours compared with the tokens. */
const markOfFocus = `(() => {
  const element = document.activeElement;
  const before = getComputedStyle(element, "::before");
  const root = getComputedStyle(document.documentElement);
  const colorOf = (value) => {
    const probe = document.createElement("i");
    probe.style.color = value;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  };
  return {
    outline: getComputedStyle(element).outlineStyle,
    content: before.content,
    tint: before.backgroundColor === colorOf(root.getPropertyValue("--hover")),
    bar: before.borderLeftColor === colorOf(root.getPropertyValue("--action")),
    under: before.zIndex,
  };
})()`;

// A man married first to a daughter, then to her mother: no way from one to the other misses
// the braces between them, so each names the other instead of a line.
const apart = {
  snapshot: familyOf(cases["a man married to the mother of his wife"] as FamilySpec),
  start: "x",
  line: "x",
};

for (const [view, width] of [
  ["wide", 1440],
  ["phone", 393],
] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`partners who stand apart name each other, ${view}, ${colorScheme}`, async ({ page }) => {
      await page.route("**/sample/tree.json", (route) => route.fulfill({ json: apart }));
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/sample/tree/x");
      await ready(page);
      // The lines of the three braces, and none between the partners.
      await expect(page.locator("svg[data-late] path")).toHaveCount(6);
      const husband = page.getByRole("link", { name: "Also in a union with mother Example" });
      await expect(husband).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Also in a union with husband Example" }),
      ).toBeVisible();
      await expectNoSideScroll(page);
      await husband.click();
      await expect(page).toHaveURL("/sample/tree/mother");
    });
  }
}

test.describe("map policy", () => {
  test.use({ locale: "en", mockMap: true });
  test("opens the sample map with a local stand-in for the public style", async ({ page }) => {
    const response = await page.goto("/sample/branches");
    expect(response?.headers()["content-security-policy"]).toContain("script-src 'self'");
    await ready(page);
    await page.getByRole("button", { name: "Places and moves" }).click();
    const loaded = page.waitForResponse(/^https:\/\/tiles\.openfreemap\.org\/styles\//);
    await page.getByRole("button", { name: "Open map" }).click();
    expect((await loaded).ok()).toBe(true);
    await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
  });
});

test("reports first load without the map, person, editing, import or history routes", async ({
  page,
}) => {
  const scripts = new Set<string>();
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.add(new URL(request.url()).pathname);
  });
  await page.goto("/sample");
  await ready(page);
  await expect(centre(page)).toBeVisible();
  const metrics = await page.evaluate(`(() => {
 const resources=performance.getEntriesByType("resource").filter(e=>new URL(e.name).pathname.endsWith(".js"));
 return {jsBytes:resources.reduce((sum,e)=>sum+e.decodedBodySize,0), fcpMs:performance.getEntriesByName("first-contentful-paint")[0]?.startTime, treeReadyMs:performance.now()};
 })()`);
  console.log("Sample first load", metrics, [...scripts]);
  // The kernel name-form module is needed by search on the tree itself.
  expect(scripts.size).toBeGreaterThan(0);
  expect(
    [...scripts].filter((path) =>
      /\/(tiles|maplibre-gl-worker|journey-screen|person-screen|person-form|history|import-table|trash|members)-/.test(
        path,
      ),
    ),
  ).toEqual([]);
});
