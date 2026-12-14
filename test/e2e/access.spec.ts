import { connectResearch } from "./research.ts";
import { withAuthenticator } from "./authenticator.ts";
import { SETUP_CODE } from "../../playwright.config.ts";
import { expect, expectAccessible, expectNoSideScroll, test } from "./page.ts";

test.describe("the pages of signing in at 360 px", () => {
  test.use({ viewport: { width: 360, height: 740 }, locale: "ru" });

  for (const [path, heading] of [
    ["/setup", "Новая семья"],
    ["/sign-in", "Вход"],
  ] as const) {
    test(`${path} reads and fits`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expectAccessible(page);
      await expectNoSideScroll(page);
    });
  }

  test("a link cut off says so", async ({ page }) => {
    await page.goto("/join");
    await expect(page.getByRole("alert")).toHaveText(
      "Ссылка открылась не полностью. Скопируйте её из сообщения целиком и откройте снова.",
    );
    await expectAccessible(page);
  });

  test("a member's page sends whoever is signed out to sign in", async ({ page }) => {
    await page.goto("/family");
    await expect(page).toHaveURL(/\/sign-in$/u);
  });
});

test.describe("a family from its first keeper", () => {
  // The family is one per Worker: it is set up once, and a retry would find it set up.
  test.describe.configure({ retries: 0 });
  // Once, on the computer: the phone project shares the same Worker, already set up by then.
  test.skip(({ isMobile }) => isMobile);
  test.use({ locale: "en" });

  test("sets up, invites, lets a relative in, signs out and back in", async ({
    browser,
    baseURL,
    context,
  }) => {
    // The keeper is the browser of the test itself, whose requests the page checks.
    const keeper = await withAuthenticator(context);
    await keeper.goto("/setup");
    await keeper.getByRole("textbox", { name: /Setup code/u }).fill(SETUP_CODE);
    await keeper.getByRole("textbox", { name: /Family name/u }).fill("Oaks");
    await keeper.getByRole("textbox", { name: /Your name/u }).fill("Ann");
    await keeper.getByRole("button", { name: "Sign in" }).click();
    await expect(keeper).toHaveURL(/\/family$/u);
    await expect(keeper.getByRole("link", { name: "Oaks" })).toBeVisible();
    await expectAccessible(keeper);

    await keeper.getByRole("link", { name: "Edit history" }).click();
    await expect(keeper.getByText("There are no edits yet.")).toBeVisible();
    await expectAccessible(keeper);
    await keeper.getByRole("link", { name: "Members" }).click();
    await keeper.getByRole("combobox", { name: "Role" }).last().selectOption("editor");
    await keeper.getByRole("textbox", { name: /Who you\x27re inviting/u }).fill("Eve");
    await keeper.getByRole("button", { name: "Create an invitation" }).click();
    const link = await keeper.getByRole("textbox", { name: "Link" }).inputValue();
    expect(link).toMatch(/\/join#[A-Za-z0-9_-]{43}$/u);

    const relativeContext = await browser.newContext({ baseURL: baseURL ?? "", locale: "en" });
    const relative = await withAuthenticator(relativeContext);
    await relative.goto(link);
    await expect(relative).toHaveURL(/\/family$/u);
    await expect(relative.getByText("Eve")).toBeVisible();

    // The link is spent: another browser gets the reason and the way out.
    const late = await (
      await browser.newContext({ baseURL: baseURL ?? "", locale: "en" })
    ).newPage();
    await late.goto(link);
    await expect(late.getByRole("alert")).toHaveText(
      "This link has been used already. Ask a keeper for a new one.",
    );

    await keeper.reload();
    await expect(keeper.getByText(/Eve signed in/u)).toBeVisible();

    await relative.getByRole("link", { name: "Account" }).click();
    await expectAccessible(relative);
    await relative.getByRole("button", { name: "Sign-in link" }).click();
    const anotherLink = await relative
      .getByRole("textbox", { name: "Link", exact: true })
      .inputValue();
    await expect(relative.getByRole("img", { name: "Sign-in QR code" })).toBeVisible();
    await late.goto("/sign-in");
    await late.goto(anotherLink);
    await expect(late).toHaveURL(/\/family$/u);
    await expect(late.getByText("Eve", { exact: true })).toBeVisible();
    await relative.getByRole("button", { name: "Add a passkey" }).click();
    await expect(relative.getByText("Passkey added")).toBeVisible();
    await relative.reload();
    await relative.getByRole("button", { name: "End session" }).click();
    await relative.getByRole("button", { name: "End session" }).click();
    await expect.poll(async () => (await late.request.get("/api/session")).json()).toBeNull();
    await relative.getByRole("button", { name: "Sign out" }).click();
    await expect(relative).toHaveURL(/\/$/u);
    await relative.goto("/sign-in");
    await relative.getByRole("button", { name: "Sign in with a passkey" }).click();
    await expect(relative).toHaveURL(/\/family$/u);

    await keeper.getByRole("link", { name: "Pedigree" }).click();
    await keeper.getByRole("button", { name: "Tree files" }).click();
    await keeper.getByLabel("Table file").setInputFiles("test/exchange/family-table.csv");
    await keeper.getByRole("button", { name: "Add to the tree" }).click();
    await expect(keeper.getByText("44 people added to the tree")).toBeVisible();
    await connectResearch(keeper, relative);
    const download = keeper.waitForEvent("download");
    await keeper.goto("/import");
    await keeper.getByRole("button", { name: "Download GEDCOM" }).click();
    expect((await download).suggestedFilename()).toBe("family.ged");
    await relative.setViewportSize({ width: 360, height: 740 });
    const copyDownload = keeper.waitForEvent("download");
    await keeper.getByRole("button", { name: "Download a copy" }).click();
    expect((await copyDownload).suggestedFilename()).toBe("radavod.json");
    await keeper.getByLabel("Copy file").setInputFiles({
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await expect(keeper.getByRole("alert")).toContainText("Choose the original file");
    await expect(keeper.getByRole("button", { name: "Restore from copy" })).toHaveCount(0);

    await relative.getByRole("link", { name: "Pedigree" }).click();
    await relative.getByRole("button", { name: "Name or place" }).click();
    await relative.getByRole("combobox", { name: "Name or place" }).fill("Сымон");
    await relative
      .getByRole("option", { name: /Лазовік/u })
      .first()
      .click();
    await expect(relative).toHaveURL(/\/family\/tree\/[\w-]+$/u);
    await expectNoSideScroll(relative);
    await relative.getByRole("link", { name: "Tree", exact: true }).click();
    await expect(relative).toHaveURL(/\/family\/generations\/[\w-]+$/u);
    await relative.reload();
    await expect(relative.getByText(/Лазовік/u).first()).toBeVisible();
    await expect(relative.locator('a[href^="/sample"]')).toHaveCount(0);
    const guest = await browser.newPage({ locale: "en" });
    await guest.goto(relative.url());
    await expect(guest).toHaveURL(/\/sign-in$/u);
    await guest.close();
    await relative
      .getByRole("navigation", { name: "Views of the tree" })
      .getByRole("link", { name: "Pedigree" })
      .click();
    await relative.getByRole("link", { name: "About this person" }).click();
    await relative.getByRole("button", { name: "Add a child" }).click();
    await relative.getByLabel("Given name").fill("Fern");
    await relative.getByRole("button", { name: "Save" }).click();
    await expect(relative.getByRole("heading", { level: 1, name: "Fern" })).toBeVisible();
    await relative.getByRole("button", { name: "Change name" }).click();
    await relative.getByLabel("Given name").fill("Leaf");
    await relative.getByRole("button", { name: "Save" }).click();
    await expect(relative.getByRole("heading", { level: 1, name: "Leaf" })).toBeVisible();
    await relative.reload();
    await expect(relative.getByRole("heading", { level: 1, name: "Leaf" })).toBeVisible();
    await expectNoSideScroll(relative);
    await expect(relative).toHaveTitle("Pedigree. Radavod");
    await relative.getByRole("button", { name: "Record a date" }).click();
    await relative.getByLabel("Date", { exact: true }).fill("about 1901");
    await relative.getByLabel("Source", { exact: true }).fill("The notebook");
    await relative.getByRole("button", { name: "Save" }).click();
    await expect(relative.getByText("The notebook")).toBeVisible();
    await relative.reload();
    await expect(relative.getByText("The notebook")).toBeVisible();
    await expectNoSideScroll(relative);
    await relative.getByRole("button", { name: "Record an archive find" }).press("Enter");
    await relative.getByLabel("Date", { exact: true }).fill("1901");
    await relative.getByLabel("Source title").fill("Invented register");
    await relative.getByLabel("Archive", { exact: true }).fill("Invented archive");
    await relative.getByLabel("Call number or link").fill("12/3/45");
    await relative.getByLabel("Date accessed").fill("2026-03-01");
    await relative.getByLabel("Note", { exact: true }).fill("In the margin");
    await expectNoSideScroll(relative);
    await relative.getByRole("button", { name: "Save" }).press("Enter");
    await expect(relative.getByText(/Invented register.*12.3.45.*In the margin/)).toBeVisible();
    await relative.reload();
    await expect(relative.getByText(/Invented register.*12.3.45.*In the margin/)).toBeVisible();
    await relative.getByRole("button", { name: "Move to trash" }).click();
    await relative.getByRole("button", { name: "Confirm move" }).click();
    await expect(relative).toHaveURL(/\/history$/u);
    await relative.getByRole("button", { name: "Trash", exact: true }).press("Enter");
    await expect(relative.getByRole("button", { name: "Preview restoration" })).toBeVisible();
    await expect(relative.getByRole("button", { name: "Erase permanently" })).toHaveCount(0);
    await relative.getByRole("button", { name: "Preview restoration" }).press("Space");
    await expect(relative.getByRole("button", { name: "Restore person" })).toBeVisible();
    await expectNoSideScroll(relative);
    await relative.getByRole("radio", { name: /English/u }).press("ArrowLeft");
    await expect(relative.getByRole("heading", { name: "Журнал правок" })).toBeVisible();
    await expectNoSideScroll(relative);
    await relative.getByRole("button", { name: "Вернуть в древо" }).press("Enter");
    await expect(
      relative.getByRole("status").filter({ hasText: "Запись вернулась в древо." }),
    ).toBeVisible();
    await expectNoSideScroll(relative);
    await relativeContext.close();
  });
});
