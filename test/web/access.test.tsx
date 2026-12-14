import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../web/app/app";

const webauthn = vi.hoisted(() => ({
  supports: true,
  startRegistration: vi.fn(),
  startAuthentication: vi.fn(),
}));
vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: () => webauthn.supports,
  startRegistration: webauthn.startRegistration,
  startAuthentication: webauthn.startAuthentication,
}));

const secret = "A".repeat(43);
const ann = {
  member: "member_Ann1111111111111111111",
  name: "Ann",
  nickname: null,
  role: "keeper",
  person: null,
  family: "Oaks",
  via: "passkey",
  mayImport: true,
  mayEdit: true,
};

type Route = { status?: number; body?: unknown; headers?: Record<string, string> };

/** The server, by "METHOD /path": anything else is a server that does not answer. */
function serve(routes: Record<string, Route | ((body: unknown) => Route)>) {
  const asked: { key: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${url}`;
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body));
    asked.push({ key, body });
    const found = routes[key];
    if (found === undefined) {
      if (url === "/health")
        return Response.json({ status: "ok", version: "1", tree: "ok", access: "ok" });
      if (key === "GET /api/research/sharing")
        return Response.json({ enabled: false, includeLiving: false });
      if (url === "/config") return Response.json({ sample: false });
      // Nobody is signed in, and the server says so.
      if (key === "GET /api/session") return Response.json(null);
      throw new TypeError("Failed to fetch");
    }
    const {
      status = 200,
      body: answer = null,
      headers = {},
    } = typeof found === "function" ? found(body) : found;
    return status === 204
      ? new Response(null, { status })
      : Response.json(answer, { status, headers });
  });
  return asked;
}

function open(path: string, hash = "") {
  window.history.replaceState(null, "", `${path}${hash}`);
  render(<App />);
}

const field = (name: RegExp | string) => screen.getByRole("textbox", { name });
const type = (name: RegExp | string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));
const alert = () => screen.findByRole("alert");

// The screens load lazily: the first test would pay for their first load within the one second a
// query waits, which a busy machine spends before anything renders. They load here instead.
beforeAll(async () => {
  await import("../../web/access/screens");
});

beforeEach(() => {
  webauthn.supports = true;
  webauthn.startRegistration.mockReset().mockResolvedValue({ id: "made" });
  webauthn.startAuthentication.mockReset().mockResolvedValue({ id: "signed" });
  localStorage.setItem("radavod.language", "ru");
});

describe("the first run", () => {
  it("uses the code, the family and the name, and opens the members", async () => {
    const asked = serve({
      "POST /api/setup": { body: ann },
      "GET /api/members": { body: { members: [], invitations: [] } },
      "GET /api/members/log": { body: { log: [] } },
    });
    open("/setup");
    const button = await screen.findByRole("button", { name: "Войти" });
    expect(button).toHaveProperty("disabled", true);
    type(/Код установки/u, "a code of the installation");
    type(/Название семьи/u, "Oaks");
    type(/Ваше имя/u, "Ann");
    press("Войти");
    await waitFor(() => expect(window.location.pathname).toBe("/family"));
    expect(asked.find(({ key }) => key === "POST /api/setup")?.body).toEqual({
      code: "a code of the installation",
      family: "Oaks",
      name: "Ann",
    });
    expect(webauthn.startRegistration).not.toHaveBeenCalled();
  });

  it("says why a code is refused, and that a closed window is no failure", async () => {
    serve({ "POST /api/setup": { status: 403, body: { error: "setup-refused" } } });
    open("/setup");
    type(
      await screen.findByRole("textbox", { name: /Код установки/u }).then(() => /Код установки/u),
      "x",
    );
    type(/Название семьи/u, "Oaks");
    type(/Ваше имя/u, "Ann");
    press("Войти");
    expect((await alert()).textContent).toBe(
      "Код не подошёл. Проверьте его у того, кто установил сайт.",
    );
  });

  it("asks for a name once the field is left empty", async () => {
    serve({});
    open("/setup");
    const name = await screen.findByRole("textbox", { name: /Ваше имя/u });
    fireEvent.blur(name);
    expect(await screen.findByText("Напишите ваше имя.")).toBeTruthy();
  });
});

describe("an invitation", () => {
  it("needs its secret, and says when a link is cut off", async () => {
    serve({});
    open("/join");
    expect((await alert()).textContent).toBe(
      "Ссылка открылась не полностью. Скопируйте её из сообщения целиком и откройте снова.",
    );
  });

  it("says why a used link does not work", async () => {
    serve({ "POST /api/device/bind": { status: 410, body: { error: "spent" } } });
    open("/join", `#${secret}`);
    expect((await alert()).textContent).toBe(
      "Ссылка уже использована. Попросите новую у хранителя.",
    );
  });

  it("opens once in a messenger without WebAuthn and removes the fragment", async () => {
    webauthn.supports = false;
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("WhatsApp");
    const asked = serve({ "POST /api/device/bind": { body: { ...ann, via: "device" } } });
    open("/join", "#" + secret);
    await waitFor(() => expect(window.location.pathname).toBe("/family"));
    expect(window.location.hash).toBe("");
    expect(asked.filter(({ key }) => key === "POST /api/device/bind")).toEqual([
      { key: "POST /api/device/bind", body: { secret, label: "" } },
    ]);
    expect(webauthn.startRegistration).not.toHaveBeenCalled();
  });

  it("asks for a name only for a legacy invitation without a nickname", async () => {
    serve({
      "POST /api/device/bind": (body) =>
        (body as { name?: string }).name === "Gran"
          ? { body: ann }
          : { status: 400, body: { error: "bad-request" } },
    });
    open("/join", "#" + secret);
    await screen.findByRole("textbox", { name: /Ваше имя/u });
    type(/Ваше имя/u, "Gran");
    press("Войти");
    await waitFor(() => expect(window.location.pathname).toBe("/family"));
  });

  it("explains an expired link without leaving it in history", async () => {
    serve({ "POST /api/device/bind": { status: 410, body: { error: "expired" } } });
    open("/join", "#" + secret);
    expect((await alert()).textContent).toContain("истёк");
    expect(window.location.hash).toBe("");
  });
});

describe("signing in", () => {
  it.each([
    ["ru", "Устанавливаете сайт?", "Заведите семью по коду установки", "Новая семья"],
    ["en", "Setting up the site?", "Start a family tree with your setup code", "A new family"],
  ])(
    "lets the installer reach setup without trying a passkey (%s)",
    async (locale, prompt, name, title) => {
      serve({});
      localStorage.setItem("radavod.language", locale);
      open("/sign-in");
      const link = await screen.findByRole("link", { name });
      expect(link.parentElement?.textContent).toContain(prompt);
      expect(link.getAttribute("href")).toBe("/setup");
      fireEvent.click(link);
      expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
      expect(webauthn.startAuthentication).not.toHaveBeenCalled();
    },
  );

  it("opens the members", async () => {
    serve({
      "POST /api/passkey/login/options": { body: { flow: "f", options: {} } },
      "POST /api/passkey/login/verify": { body: ann },
      "GET /api/members": { body: { members: [] } },
    });
    open("/sign-in");
    press(
      await screen
        .findByRole("button", { name: "Войти с ключом доступа" })
        .then(() => "Войти с ключом доступа"),
    );
    await waitFor(() => expect(window.location.pathname).toBe("/family"));
  });

  it("says when to try again, and why a passkey is refused", async () => {
    serve({
      "POST /api/passkey/login/options": {
        status: 429,
        body: { error: "rate-limited" },
        headers: { "retry-after": "120" },
      },
    });
    open("/sign-in");
    press(
      await screen
        .findByRole("button", { name: "Войти с ключом доступа" })
        .then(() => "Войти с ключом доступа"),
    );
    expect((await alert()).textContent).toBe("Слишком много попыток. Повторите через 2 минуты.");
  });

  it("calls a closed passkey window what it is", async () => {
    webauthn.startAuthentication.mockRejectedValue(
      Object.assign(new Error("x"), { name: "NotAllowedError" }),
    );
    serve({ "POST /api/passkey/login/options": { body: { flow: "f", options: {} } } });
    open("/sign-in");
    press(
      await screen
        .findByRole("button", { name: "Войти с ключом доступа" })
        .then(() => "Войти с ключом доступа"),
    );
    expect((await alert()).textContent).toBe(
      "Окно ключа доступа закрылось. Нажмите кнопку ещё раз.",
    );
  });

  it("sends whoever is signed out of a member's page to sign in", async () => {
    serve({});
    open("/family");
    await waitFor(() => expect(window.location.pathname).toBe("/sign-in"));
  });
});

describe("the members", () => {
  const roster = {
    members: [
      {
        id: ann.member,
        name: "Ann",
        nickname: null,
        role: "keeper",
        version: 1,
        revokedAt: null,
        credentials: [
          {
            id: "p1",
            member: ann.member,
            kind: "passkey",
            label: "phone",
            createdAt: 1_800_000_000_000,
            lastUsedAt: 1_800_000_000_000,
            revokedAt: null,
          },
        ],
      },
      {
        id: "member_Gran111111111111111111",
        name: "Gran",
        nickname: null,
        role: "reader",
        version: 1,
        revokedAt: null,
        credentials: [
          {
            id: "d1",
            member: ann.member,
            createdAt: 1_800_000_000_000,
            kind: "device",
            label: "",
            lastUsedAt: 1_800_000_000_000,
            revokedAt: null,
          },
        ],
      },
    ],
    invitations: [],
  };

  it("shows a sign-in link and local QR code for the selected member", async () => {
    serve({
      "GET /api/session": { body: ann },
      "GET /api/members": { body: roster },
      "GET /api/members/log": { body: { log: [] } },
      "POST /api/members/member_Gran111111111111111111/sign-in-link": {
        status: 201,
        body: { id: "i", secret, expiresAt: 1800000000000 },
      },
    });
    open("/family");
    const gran = await screen.findByText("Gran");
    fireEvent.click(within(gran.closest("li")!).getByRole("button", { name: "Ссылка для входа" }));
    expect(
      (await screen.findByRole("textbox", { name: "Ссылка" })) as HTMLInputElement,
    ).toHaveProperty("value", window.location.origin + "/join#" + secret);
    expect(screen.getByRole("img", { name: "QR-код для входа" }).tagName).toBe("svg");
    const field = screen.getByRole("textbox", { name: "Ссылка" }) as HTMLInputElement;
    const select = vi.spyOn(field, "select");
    press("Скопировать ссылку");
    await waitFor(() => expect(select).toHaveBeenCalled());
    press("Скрыть ссылку");
    expect(screen.queryByRole("img", { name: "QR-код для входа" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Ссылка" })).toBeNull();
  });

  it("give a keeper a link to send once, and say the cost of turning sign-in off", async () => {
    serve({
      "GET /api/session": { body: ann },
      "GET /api/members": { body: roster },
      "GET /api/members/log": {
        body: {
          log: [
            {
              at: 1_800_000_000_000,
              kind: "sign-in",
              member: ann.member,
              credential: "p1",
              by: null,
              country: null,
            },
          ],
        },
      },
      "POST /api/members/invitations": {
        status: 201,
        body: { id: "i", secret, expiresAt: 1_800_000_000_000 },
      },
    });
    open("/family");
    await screen.findByText("Gran");
    expect(screen.getByText("браузер без названия")).toBeTruthy();
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("listitem")
          .some(({ textContent }) => textContent?.endsWith("Вход: Ann, страна неизвестна")),
      ).toBe(true),
    );
    press("Создать приглашение");
    const link = await screen.findByRole("textbox", { name: "Ссылка" });
    expect((link as HTMLInputElement).value).toBe(`${window.location.origin}/join#${secret}`);
    expect(screen.getByText(/Больше она не появится, скопируйте её сейчас\./u)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Отключить вход" })[1] as HTMLElement);
    expect(
      await screen.findByText(
        "Gran больше не сможет войти. Журнал правок сохранит всё, что было сделано.",
      ),
    ).toBeTruthy();
  });

  it("invite one person by the name a keeper writes, or by a nickname when it is empty", async () => {
    const asked = serve({
      "GET /api/session": { body: ann },
      "GET /api/members": { body: roster },
      "GET /api/members/log": { body: { log: [] } },
      "POST /api/members/invitations": {
        status: 201,
        body: { id: "i", secret, expiresAt: 1_800_000_000_000 },
      },
    });
    open("/family");
    expect(await screen.findByText("Каждому родственнику нужна своя ссылка.")).toBeTruthy();
    expect(
      screen.getByText(
        "Можно не писать: тогда родственник получит шуточное имя и сможет написать своё.",
      ),
    ).toBeTruthy();
    press("Создать приглашение");
    await screen.findByRole("textbox", { name: "Ссылка" });
    type(/Кого вы приглашаете/u, "  Dina ");
    press("Создать приглашение");
    await waitFor(() =>
      expect(asked.filter(({ key }) => key === "POST /api/members/invitations")).toHaveLength(2),
    );
    const sent = asked.filter(({ key }) => key === "POST /api/members/invitations");
    expect(sent.map(({ body }) => body)).toEqual([
      { role: "reader", person: null },
      { role: "reader", person: null, name: "Dina" },
    ]);
  });

  it("call a member and a link by their nickname as by a name, and say what withdrawing costs", async () => {
    const dino = "member_Dino111111111111111111";
    const asked = serve({
      "GET /api/session": { body: ann },
      "GET /api/members": {
        body: {
          members: [
            ...roster.members,
            {
              id: dino,
              name: "",
              nickname: { adjective: "wild", creature: "owl" },
              role: "reader",
              version: 1,
              revokedAt: null,
              credentials: [],
            },
          ],
          invitations: [
            {
              id: "i1",
              role: "reader",
              person: null,
              by: ann.member,
              expiresAt: 1_800_000_000_000,
              spentAt: null,
              kind: "join",
              member: null,
              name: null,
              nickname: { adjective: "brave", creature: "hedgehog" },
            },
          ],
        },
      },
      "GET /api/members/log": {
        body: {
          log: [
            {
              at: 1_800_000_000_000,
              kind: "sign-in",
              member: dino,
              credential: "d2",
              by: null,
              country: null,
            },
          ],
        },
      },
      "DELETE /api/members/invitations/i1": { status: 204 },
    });
    open("/family");
    expect(await screen.findByText("Бешеная Сова")).toBeTruthy();
    const lines = () => screen.getAllByRole("listitem").map(({ textContent }) => textContent ?? "");
    expect(lines().some((text) => text.startsWith("Храбрый Ёж: читатель, действует до"))).toBe(
      true,
    );
    await waitFor(() =>
      expect(lines().some((text) => text.endsWith("Вход: Бешеная Сова, страна неизвестна"))).toBe(
        true,
      ),
    );
    press("Отозвать");
    expect(screen.getByText("По этой ссылке больше нельзя будет войти.")).toBeTruthy();
    const confirm = screen.getByRole("group", { name: "Отозвать" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Отозвать" }));
    expect(await screen.findByText("Приглашение отозвано")).toBeTruthy();
    expect(asked.map(({ key }) => key)).toContain("DELETE /api/members/invitations/i1");
  });

  it("call a link with neither a name nor a nickname by its role alone", async () => {
    const link = {
      role: "reader",
      person: null,
      by: ann.member,
      expiresAt: 1_800_000_000_000,
      kind: "join",
      member: null,
      // An old link, or one whose name went with the person it was for.
      name: null,
      nickname: null,
    };
    serve({
      "GET /api/session": { body: ann },
      "GET /api/members": {
        body: {
          members: roster.members,
          invitations: [
            { ...link, id: "i1", spentAt: null },
            { ...link, id: "i2", spentAt: 1_700_000_000_000 },
          ],
        },
      },
      "GET /api/members/log": { body: { log: [] } },
    });
    open("/family");
    await screen.findByText("Gran");
    const lines = screen.getAllByRole("listitem").map(({ textContent }) => textContent ?? "");
    expect(lines.some((text) => text.startsWith("читатель, действует до"))).toBe(true);
    expect(lines.some((text) => text.startsWith("читатель, ссылка использована"))).toBe(true);
    expect(lines.some((text) => text.startsWith(":"))).toBe(false);
  });

  it("show only names and roles to a reader", async () => {
    serve({
      "GET /api/session": { body: { ...ann, role: "reader" } },
      "GET /api/members": {
        body: { members: [{ id: ann.member, name: "Ann", nickname: null, role: "keeper" }] },
      },
    });
    open("/family");
    await screen.findByText("Ann");
    expect(screen.queryByText("Пригласить")).toBeNull();
    expect(screen.queryByRole("button", { name: "Отключить вход" })).toBeNull();
  });
});

describe("one's own account", () => {
  const account = {
    canAddPasskey: true,
    sessions: [{ id: "current", label: "tablet", lastUsedAt: 1800000000000, current: true }],
    member: {
      id: ann.member,
      name: "Gran",
      nickname: null,
      role: "reader",
      person: null,
      createdAt: 1_800_000_000_000,
      revokedAt: null,
    },
    credentials: [
      {
        id: "d1",
        member: ann.member,
        createdAt: 1_800_000_000_000,
        kind: "device",
        label: "tablet",
        lastUsedAt: 1_800_000_000_000,
        revokedAt: null,
      },
    ],
  };

  it("requires a separate decision to include living people and disconnects one client", async () => {
    localStorage.setItem("radavod.language", "en");
    let policy = { enabled: false, includeLiving: false };
    let revoked = false;
    const asked = serve({
      "GET /api/session": { body: ann },
      "GET /api/account": { body: account },
      "GET /api/research/sharing": () => ({ body: policy }),
      "POST /api/research/sharing": (input) => {
        policy = input as typeof policy;
        return { body: policy };
      },
      "GET /api/research/connections": () => ({
        body: revoked
          ? []
          : [
              {
                id: "one",
                redirect: "https://claude.ai/api/mcp/auth_callback",
                lastUsed: 1,
                write: true,
                includeLiving: false,
              },
            ],
      }),
      "DELETE /api/research/connections/one": () => {
        revoked = true;
        return { status: 204 };
      },
    });
    open("/account");
    fireEvent.click(await screen.findByRole("button", { name: "Allow connections" }));
    const checkbox = await screen.findByRole("checkbox", {
      name: "Include people who may be alive",
    });
    expect(checkbox).toHaveProperty("checked", false);
    await waitFor(() => expect(checkbox).toHaveProperty("disabled", false));
    fireEvent.click(checkbox);
    await waitFor(() => expect(checkbox).toHaveProperty("checked", true));
    await waitFor(() => expect(checkbox).toHaveProperty("disabled", false));
    const archives = await screen.findByRole("checkbox", { name: "Archive searches" });
    fireEvent.click(archives);
    await waitFor(() => expect(archives).toHaveProperty("checked", true));
    await waitFor(() => expect(archives).toHaveProperty("disabled", false));
    press("Disconnect");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull());
    expect(asked.filter((r) => r.key === "POST /api/research/sharing").map((r) => r.body)).toEqual([
      { enabled: true, includeLiving: false },
      { enabled: true, includeLiving: true },
      { enabled: true, includeLiving: true, archives: true },
    ]);
  });

  it("says what signing out costs a linked browser and what deleting costs anybody", async () => {
    const asked = serve({
      "GET /api/session": { body: { ...ann, name: "Gran", role: "reader", via: "device" } },
      "GET /api/account": { body: account },
      "DELETE /api/account": { status: 204 },
    });
    open("/account");
    await screen.findByText("tablet");
    expect(screen.getByText("Этот браузер")).toBeTruthy();
    // Signing out of a linked browser is asked once more, with its cost.
    press("Выйти");
    expect(
      screen.getByText("Для следующего входа в этом браузере понадобится новая ссылка."),
    ).toBeTruthy();
    press("Отмена");
    press("Удалить учётную запись");
    expect(screen.getByText(/«удалённая учётная запись»/u)).toBeTruthy();
    press("Удалить навсегда");
    await waitFor(() => expect(window.location.pathname).toBe("/"));
    expect(asked.map(({ key }) => key)).toContain("DELETE /api/account");
  });

  it("stays signed in when signing out did not reach the server, and says so", async () => {
    serve({
      "GET /api/session": { body: ann },
      "GET /api/account": { body: { ...account, canAddPasskey: true } },
    });
    open("/account");
    press(await screen.findByRole("button", { name: "Выйти" }).then(() => "Выйти"));
    expect((await alert()).textContent).toBe("Сервер не ответил. Проверьте интернет и повторите.");
    expect(window.location.pathname).toBe("/account");
  });

  it("asks a member called by a nickname to write a name, and calls them by it", async () => {
    const nickname = { adjective: "wild", creature: "owl" };
    const asked = serve({
      "GET /api/session": { body: { ...ann, name: "", nickname, role: "reader" } },
      "GET /api/account": {
        body: { ...account, member: { ...account.member, name: "", nickname } },
      },
      "POST /api/account/name": { status: 204 },
    });
    open("/account");
    expect(await screen.findByText("Бешеная Сова")).toBeTruthy();
    expect(screen.getByText("Это шуточное имя. Напишите настоящее.")).toBeTruthy();
    const save = screen.getByRole("button", { name: "Сохранить имя" });
    expect(save).toHaveProperty("disabled", true);
    type(/Ваше имя/u, " Dina ");
    press("Сохранить имя");
    expect(await screen.findByText("Теперь ваше имя: Dina")).toBeTruthy();
    expect(asked.find(({ key }) => key === "POST /api/account/name")?.body).toEqual({
      name: "Dina",
    });
    // What the page knows of the member is asked again.
    await waitFor(() => {
      const keys = asked.map(({ key }) => key);
      expect(keys.filter((key) => key === "GET /api/account").length).toBeGreaterThan(1);
      expect(keys.filter((key) => key === "GET /api/session").length).toBeGreaterThan(1);
    });
  });

  it("ends another browser without turning off a passkey", async () => {
    const asked = serve({
      "GET /api/session": { body: ann },
      "GET /api/account": {
        body: {
          ...account,
          sessions: [{ id: "old", label: "Firefox", lastUsedAt: 1800000000000, current: false }],
        },
      },
      ["DELETE /api/members/" + account.member.id + "/sessions/old"]: { status: 204 },
    });
    open("/account");
    await screen.findByText("Firefox");
    press("Завершить сеанс");
    press("Завершить сеанс");
    await waitFor(() =>
      expect(
        asked.some(
          (one) => one.key === "DELETE /api/members/" + account.member.id + "/sessions/old",
        ),
      ).toBe(true),
    );
  });

  it("is in English too", async () => {
    localStorage.setItem("radavod.language", "en");
    serve({
      "GET /api/session": { body: { ...ann, via: "passkey" } },
      "GET /api/account": { body: { ...account, credentials: [], canAddPasskey: true } },
    });
    open("/account");
    expect(await screen.findByRole("heading", { level: 1, name: "Your account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add a passkey" })).toBeTruthy();
    expect(screen.queryByText(/without a new link from a keeper/u)).toBeNull();
  });
});

it("asks for a fresh passkey and shows reader consent before sending a decision", async () => {
  const request = { redirect_uri: "https://claude.ai/api/mcp/auth_callback" };
  const asked = serve({
    "POST /api/passkey/login/options": { body: { flow: "f", options: {} } },
    "POST /api/passkey/login/verify": {
      body: { ...ann, role: "reader", mayEdit: false, mayImport: false },
    },
    "GET /api/research/sharing": { body: { enabled: true, includeLiving: false } },
    "POST /api/research/consent": { status: 403, body: { error: "forbidden" } },
  });
  open("/connect", "#" + encodeURIComponent(JSON.stringify(request)));
  fireEvent.click(await screen.findByRole("button", { name: "Войти с ключом доступа" }));
  const approve = await screen.findByRole("button", { name: "Подключить Claude" });
  expect(screen.getByText(/Anthropic/u)).toBeTruthy();
  expect(screen.getByText(/Только чтение/u)).toBeTruthy();
  expect(asked.some((r) => r.key === "POST /api/research/consent")).toBe(false);
  fireEvent.click(approve);
  await alert();
  expect(asked.at(-1)?.body).toEqual({
    request,
    write: false,
    includeLiving: false,
    approve: true,
  });
});
