import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, it } from "vitest";
import { app } from "../../src/worker/app";
import { connect } from "./connector";
import { ORIGIN } from "./family";
import { readTree } from "./read-tree";

it("connects the official client over the Worker fetch interface with an invented family", async () => {
  const { family, keeper, token, exchange } = await connect("editor");
  const { epoch, version } = await readTree(keeper);
  const added = await keeper.json("POST", "/api/people", {
    body: {
      action: "first",
      epoch,
      version,
      name: { given: "Сымон", surname: "Лазовік", patronymic: "" },
    },
  });
  const person = added.body.person;
  expect(
    (
      await keeper.call("POST", "/api/records", {
        body: {
          person,
          epoch,
          version: version + 1,
          kind: "birth",
          date: "1898",
          source: "Gazette",
        },
      })
    ).status,
  ).toBe(201);
  const { access_token } = await (await token(exchange)).json<{ access_token: string }>();
  const client = new Client({ name: "local-research", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(ORIGIN + "/mcp"), {
    requestInit: { headers: { authorization: "Bearer " + access_token } },
    fetch: async (input, init) => app.request(new Request(input, init), undefined, family.env),
  });
  try {
    await client.connect(transport);
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    expect(names).toContain("record_finding");
    const result = await client.callTool({
      name: "search_people",
      arguments: { query: "Сымон Лазовік" },
    });
    expect(JSON.stringify(result.content)).toContain("Лазовік");
    const prompt = await client.getPrompt({
      name: "research_this_person",
      arguments: { person: String(person) },
    });
    expect(JSON.stringify(prompt.messages)).toContain("ex-ussr-kinship-research");
  } finally {
    await client.close();
  }
});
