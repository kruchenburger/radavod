import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { App } from "../../web/app/app";

it.each([true, false])("offers a first person only to those who can edit (%s)", async (mayEdit) => {
  localStorage.setItem("radavod.language", "en");
  window.history.replaceState(null, "", "/family/tree");
  const posted: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url === "/api/session")
      return Response.json({
        member: "member_Ann1111111111111111111",
        name: "Ann",
        nickname: null,
        person: null,
        family: "Oaks",
        via: "passkey",
        mayImport: false,
        role: mayEdit ? "editor" : "reader",
        mayEdit,
      });
    if (url === "/api/tree")
      return Response.json({
        version: 0,
        epoch: "current",
        format: 1,
        people: [],
        branches: [],
        places: [],
        unions: [],
      });
    if (url === "/api/people") {
      posted.push(JSON.parse(String(init.body)));
      return Response.json({ error: "stale-version" }, { status: 409 });
    }
    return Response.json({ sample: false });
  });
  render(<App />);
  await screen.findByText("There's nobody in the tree yet.", {}, { timeout: 5000 });
  const open = screen.queryByRole("button", { name: "Add the first person" });
  if (!mayEdit) {
    expect(open).toBeNull();
    return;
  }
  if (!open) throw new Error("no-editor");
  fireEvent.click(open);
  const submit = screen.getByRole("button", { name: "Save" });
  expect(submit.hasAttribute("disabled")).toBe(true);
  fireEvent.change(screen.getByLabelText("Given name"), { target: { value: "Fern" } });
  fireEvent.change(screen.getByLabelText("Name language"), { target: { value: "en" } });
  fireEvent.change(screen.getByLabelText("Script"), { target: { value: "Latn" } });
  fireEvent.click(submit);
  expect((await screen.findByRole("alert")).textContent).toContain("tree has changed");
  expect(posted).toEqual([
    {
      action: "first",
      epoch: "current",
      version: 0,
      name: { language: "en", script: "Latn", given: "Fern", patronymic: "", surname: "" },
    },
  ]);
  expect(screen.getByDisplayValue("Fern")).toBeTruthy();
});
