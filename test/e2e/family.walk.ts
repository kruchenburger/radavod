import type { BrowserContext, Locator, Page } from "@playwright/test";
import { SETUP_CODE } from "../../playwright.config.ts";
import { t, type Key } from "../../web/i18n/t.ts";
import { withAuthenticator } from "./authenticator.ts";
import { test, expect, expectNoSideScroll } from "./page.ts";

const language = process.env.WALK_LANGUAGE === "ru" ? "ru" : "en";
const label = (key: Key, params = {}) => t(language, key, params);
const button = (page: Page, key: Key, params = {}) =>
  page.getByRole("button", { name: label(key, params), exact: true });
const link = (page: Page, key: Key) => page.getByRole("link", { name: label(key), exact: true });

// Do not focus the target programmatically. A control outside the tab order must fail the walk.
async function reach(target: Locator) {
  const page = target.page();
  await expect(target).toBeVisible();
  await expect(target).toBeEnabled();
  await expectNoSideScroll(page);
  for (let step = 0; step < 100; step++) {
    if (await target.and(page.locator(":focus")).count()) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Cannot reach " + target.toString() + " by Tab");
}
async function enter(target: Locator) {
  await reach(target);
  await target.page().keyboard.press("Enter");
}
async function write(page: Page, key: Key, value: string) {
  const input = page.getByRole("textbox", {
    name: label(key),
    exact: key === "edit.given" || key === "record.date" || key === "record.source",
  });
  await reach(input);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(value);
  await expect(input).toHaveValue(value);
}
async function setup(context: BrowserContext) {
  const page = await withAuthenticator(context);
  await page.goto("/setup");
  await write(page, "setup.code", SETUP_CODE);
  await write(page, "setup.family", "Oaks");
  await write(page, "field.name", "Ann");
  await enter(button(page, "passkey.create"));
  await expect(page).toHaveURL(/\/family$/u);
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  return page;
}
async function invite(keeper: Page, context: BrowserContext, editor: boolean) {
  const role = keeper.getByRole("combobox", { name: label("role.label") }).last();
  await reach(role);
  await keeper.keyboard.press("Home");
  if (editor) await keeper.keyboard.press("ArrowDown");
  await expect(role).toHaveValue(editor ? "editor" : "reader");
  await enter(button(keeper, "invite.create"));
  const field = keeper.getByRole("textbox", { name: label("invite.link"), exact: true });
  await reach(field);
  const url = await field.inputValue();
  expect(url).toMatch(/\/join#[a-zA-Z0-9_-]{43}$/u);
  const page = await withAuthenticator(context);
  await page.goto(url);
  await write(page, "field.name", editor ? "Eve" : "Bud");
  await enter(button(page, "passkey.create"));
  await expect(page).toHaveURL(/\/family$/u);
  return page;
}
async function person(page: Page, key: Key, name: string) {
  await enter(button(page, key));
  await write(page, "edit.given", name);
  await enter(button(page, "edit.save"));
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  await expectNoSideScroll(page);
}
async function download(page: Page, key: Key) {
  const file = page.waitForEvent("download");
  await enter(button(page, key));
  return await (await file).path();
}
async function choose(page: Page, key: Key, path: string) {
  // The native file picker is outside the DOM. Open it by keyboard and supply the downloaded file.
  const picker = page.waitForEvent("filechooser");
  await enter(page.getByLabel(label(key), { exact: true }));
  await (await picker).setFiles(path);
}

test("a family by keyboard at 360 px in " + language, async ({ browser, context }) => {
  const contexts: BrowserContext[] = [];
  const fresh = async (port = 8788) => {
    const next = await browser.newContext({
      baseURL: "http://localhost:" + port,
      locale: language,
      viewport: { width: 360, height: 740 },
    });
    contexts.push(next);
    return next;
  };
  try {
    const keeper = await setup(context);
    const reader = await invite(keeper, await fresh(), false);
    await keeper.reload();
    const editor = await invite(keeper, await fresh(), true);
    await expect(link(reader, "nav.import")).toHaveCount(0);
    await expect(link(reader, "history.title")).toHaveCount(0);
    await expect(link(editor, "nav.import")).toHaveCount(0);
    await reader.goto("/history");
    await expect(reader.getByRole("alert")).toHaveText(
      language === "ru"
        ? "Читателям журнал недоступен. Попросите хранителя дать вам права редактора."
        : "Readers can't see edit history. Ask a keeper for editor access.",
    );
    await expectNoSideScroll(reader);
    await enter(link(editor, "history.title"));
    await expect(editor.getByText(label("history.empty"))).toBeVisible();
    await enter(link(editor, "view.around"));
    await person(editor, "edit.first", "Elm");
    await person(editor, "edit.child", "Fern");
    await person(editor, "edit.name", "Leaf");
    await enter(button(editor, "archive.add"));
    await write(editor, "archive.source", "Invented register");
    await write(editor, "archive.repository", "Invented holdings");
    await write(editor, "archive.page", "1/2/3");
    await reach(editor.getByLabel(label("archive.accessed"), { exact: true }));
    await write(editor, "archive.note", "In the margin");
    await enter(button(editor, "account.cancel"));
    await enter(button(editor, "record.add"));
    await write(editor, "record.date", "1901");
    await write(editor, "record.source", "Green notebook");
    await enter(button(editor, "edit.save"));
    await expect(editor.getByText("Green notebook")).toBeVisible();
    const card = editor.url();
    await reader.goto(card);
    await expect(reader.getByText("Green notebook")).toBeVisible();
    await expect(button(reader, "archive.add")).toHaveCount(0);
    await expect(button(reader, "edit.name")).toHaveCount(0);
    await expect(button(reader, "trash.move")).toHaveCount(0);
    await expectNoSideScroll(reader);

    await enter(link(keeper, "history.title"));
    await enter(button(keeper, "history.version", { number: 4 }));
    await enter(button(keeper, "history.undo"));
    await enter(button(keeper, "history.confirmUndo"));
    await expect(keeper.getByText(label("history.undone"), { exact: true }).first()).toBeVisible();
    await expect(button(keeper, "history.version", { number: 5 })).toBeVisible();
    await enter(button(keeper, "history.version", { number: 4 }));
    await enter(button(keeper, "history.restore"));
    await enter(button(keeper, "history.confirmRestore"));
    await expect(keeper.getByText(label("history.restored", { number: 4 }))).toBeVisible();
    await editor.reload();
    await expect(editor.getByText("Green notebook")).toBeVisible();
    await enter(button(editor, "trash.move"));
    await enter(button(editor, "trash.confirm"));
    await enter(button(editor, "trash.title"));
    await expect(button(editor, "trash.preview")).toBeVisible();
    await expect(button(editor, "trash.erase")).toHaveCount(0);
    await enter(button(editor, "trash.preview"));
    await enter(button(editor, "trash.restore"));
    await expect(editor.getByText(label("trash.empty"))).toBeVisible();

    await enter(link(keeper, "nav.import"));
    const ged = await download(keeper, "ged.download");
    const copy = await download(keeper, "copy.download");
    const portable = await setup(await fresh(8789));
    await enter(link(portable, "nav.import"));
    await choose(portable, "ged.file", ged);
    await enter(button(portable, "import.confirm"));
    await expect(portable.getByText(label("import.done", { count: 2 }))).toBeVisible();

    const restored = await setup(await fresh(8790));
    await enter(link(restored, "nav.import"));
    await choose(restored, "copy.file", copy);
    await enter(button(restored, "copy.restore"));
    await expect(restored.getByText(label("copy.done"))).toBeVisible();
    await enter(link(restored, "history.title"));
    await expect(button(restored, "history.version", { number: 8 })).toBeVisible();
    await restored.goto(new URL(card).pathname);
    await expect(restored.getByText("Green notebook")).toBeVisible();
    await expectNoSideScroll(restored);

    await keeper.goto(card);
    await enter(button(keeper, "trash.move"));
    await enter(button(keeper, "trash.confirm"));
    await enter(button(keeper, "trash.title"));
    await enter(button(keeper, "trash.erase"));
    await expect(keeper.getByText(label("trash.warning"))).toBeVisible();
    await enter(button(keeper, "trash.final"));
    await expect(keeper.getByText(label("trash.empty"))).toBeVisible();
    await expectNoSideScroll(keeper);
  } finally {
    for (const opened of contexts) await opened.close();
  }
});
