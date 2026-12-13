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
