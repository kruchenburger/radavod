import { expect } from "vitest";
import { app } from "../../src/worker/app";
import { connect } from "./connector";
import { ORIGIN } from "./family";

export async function client(role: "reader" | "editor" | "keeper" = "reader") {
  const { family, keeper, browser, token, exchange } = await connect(role);
  const { access_token } = await (await token(exchange)).json<{ access_token: string }>();
  const request = (body: unknown, origin?: string) =>
    app.request(
      ORIGIN + "/mcp",
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + access_token,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(origin ? { origin } : {}),
        },
        body: JSON.stringify(body),
      },
      family.env,
    );
  const rpc = async (method: string, params: unknown = {}) => {
    const response = await request({ jsonrpc: "2.0", id: 1, method, params });
    expect(response.status).toBe(200);
    return response.json<{ result: unknown; error?: unknown }>();
  };
  return { family, keeper, browser, request, rpc };
}
