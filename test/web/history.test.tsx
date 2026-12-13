import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { App } from "../../web/app/app";

it("previews a version before asking to restore it and sends the head seen", async () => {
  localStorage.setItem("radavod.language", "en");
  window.history.replaceState(null, "", "/history");
  const restored: unknown[] = [];
  const erased: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url === "/api/session")
      return Response.json({
        member: "member_Ann1111111111111111111",
        name: "Ann",
        nickname: null,
        person: null,
        family: "Oaks",
        via: "passkey",
        mayImport: true,
        mayEdit: true,
        mayReadHistory: true,
        role: "keeper",
      });
    if (url === "/api/trash")
      return Response.json({
        epoch: "current",
        version: 2,
        people: [{ id: "person_Ann1111111111111111111", name: "Fern", at: 1234 }],
      });
    if (url === "/api/trash/erase") {
      erased.push(JSON.parse(String(init.body)));
      return Response.json({ mentions: 1 });
    }
    if (url === "/api/history")
      return Response.json({
        version: 2,
        epoch: "current",
        entries: [{ number: 1, scenario: "record-birth", at: 1234, title: null }],
      });
    if (url === "/api/history/preview")
      return Response.json({
        version: 1,
        epoch: "current",
        format: 1,
        people: [],
        branches: [],
        places: [],
        unions: [],
      });
    if (url === "/api/history/restore") {
      restored.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    }
    return Response.json({ sample: false });
  });
  render(<App />);
  await screen.findByText("Birth date recorded");
  fireEvent.click(await screen.findByRole("button", { name: "Version 1" }));
  fireEvent.click(await screen.findByRole("button", { name: "Restore this version" }));
  expect(restored).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Confirm restoration" }));
  await screen.findByText("Version 1 restored.");
  fireEvent.click(screen.getByRole("button", { name: "Trash" }));
  fireEvent.click(await screen.findByRole("button", { name: "Erase permanently" }));
  expect(erased).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Confirm permanent erasure" }));
  await screen.findByText(/Check other records/u);
  expect(erased).toEqual([
    { epoch: "current", version: 2, person: "person_Ann1111111111111111111" },
  ]);
  expect(restored).toEqual([{ target: 1, epoch: "current", version: 2 }]);
});
