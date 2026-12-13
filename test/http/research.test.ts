import { expect, it } from "vitest";
import { client } from "./mcp-client";
import { readTree } from "./read-tree";

it("returns visible relatives, evidence and gaps without leaking a younger child", async () => {
  const { keeper, rpc } = await client();
  const { epoch, version } = await readTree(keeper);
  const name = { given: "Elm", surname: "Grove", patronymic: "" };
  const added = await keeper.json("POST", "/api/people", {
    body: { action: "first", epoch, version, name },
  });
  const person = added.body.person;
  const child = await keeper.json("POST", "/api/people", {
    body: {
      action: "child",
      of: person,
      epoch,
      version: version + 1,
      name: { ...name, given: "Hidden" },
    },
  });
  expect(child.status).toBe(201);
  expect(
    (
      await keeper.call("POST", "/api/records", {
        body: {
          person,
          epoch,
          version: version + 2,
          kind: "birth",
          date: "1890",
          source: "Gazette",
        },
      })
    ).status,
  ).toBe(201);
  const tool = async (name: string, args: unknown) =>
    JSON.stringify((await rpc("tools/call", { name, arguments: args })).result);
  const details = await tool("get_person", { person });
  expect(details).toContain("Gazette");
  expect(details).not.toContain(String(child.body.person));
  expect(await tool("get_person", { person: child.body.person })).not.toContain("Hidden");
  const gaps = await tool("list_research_gaps", {});
  expect(gaps).toContain("missing-parents");
  expect(gaps).not.toContain("Hidden");
  expect(await tool("get_person", { person, limit: 1 })).toContain("next");
});

it("offers writes only to editors and keepers, guards versions and attributes each call", async () => {
  const reader = await client();
  expect(JSON.stringify(await reader.rpc("tools/list"))).not.toContain("record_finding");
  const { keeper, rpc } = await client("editor");
  const tools = JSON.stringify(await rpc("tools/list"));
  expect(tools).toContain("record_finding");
  expect(tools).toContain("add_note");
  const { epoch, version } = await readTree(keeper);
  const added = await keeper.json("POST", "/api/people", {
    body: { action: "first", epoch, version, name: null },
  });
  const person = added.body.person;
  const write = (name: string, args: unknown) => rpc("tools/call", { name, arguments: args });
  const note = { person, epoch, version: version + 1, note: "Check the spelling." };
  expect((await write("add_note", note)).result).toMatchObject({ isError: true });
  await keeper.call("POST", "/api/records", {
    body: { person, epoch, version: version + 1, kind: "birth", date: "1890", source: "Gazette" },
  });
  const finding = {
    epoch,
    person,
    version: version + 2,
    kind: "birth",
    date: "1891",
    place: "Rose Valley",
    source: "Register",
    repository: "Archive",
    page: "12/45/78",
    accessed: "2025-03-07",
    note: "margin",
    assessment: "corroborated",
  };
  expect((await write("record_finding", finding)).result).toMatchObject({ isError: false });
  expect((await write("record_finding", finding)).result).toMatchObject({ isError: true });
  expect((await write("add_note", { ...note, version: version + 3 })).result).toMatchObject({
    isError: false,
  });
  const read = await keeper.json("GET", "/api/records/" + String(person));
  expect(read.body).toContainEqual(
    expect.objectContaining({ date: "1891", main: false, certainty: "hypothesis" }),
  );
  const history = await keeper.json<{ entries: { scenario: string }[] }>("GET", "/api/history");
  expect(history.body.entries.slice(0, 2).map((e) => e.scenario)).toEqual([
    "claude-note",
    "claude-finding",
  ]);
  const details = await write("get_person", { person });
  expect(JSON.stringify(details)).toContain(note.note);
  expect(JSON.stringify(details)).toContain("corroborated");
  const place = /place_[A-Za-z0-9]+/.exec(JSON.stringify(details))?.[0];
  expect(place).toBeTruthy();
  expect(JSON.stringify(await write("get_place_history", { place }))).toContain("Rose Valley");
  const keeperTools = await client("keeper");
  expect(JSON.stringify(await keeperTools.rpc("tools/list"))).toContain("record_finding");
  expect(
    JSON.stringify(await reader.rpc("tools/call", { name: "add_note", arguments: note })),
  ).toContain("error");
  expect((await readTree(keeper)).version).toBe(version + 4);
});
