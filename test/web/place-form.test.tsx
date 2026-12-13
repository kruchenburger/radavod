import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { generateFamily } from "../../examples/generate.ts";
import { sampleOf } from "../../examples/snapshot.ts";
import { App } from "../../web/app/app";

const { snapshot, start } = sampleOf(generateFamily(1, 300));
const place = {
  id: "p",
  names: [{ text: "Osochye", language: "en", period: null }],
  affiliations: [],
  coordinates: null,
};
const stop = {
  id: "event",
  kind: "residence",
  people: [start],
  date: null,
  main: true,
  place: "p",
  name: { ru: "Осочье", en: "Osochye" },
  affiliation: null,
};
async function open(mayEdit: boolean) {
  localStorage.setItem("radavod.language", "en");
  window.history.replaceState(null, "", "/family/person/" + start);
  const posts: unknown[] = [];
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
    if (url === "/api/tree") return Response.json(snapshot);
    if (url === "/api/records" && init.method === "POST") {
      posts.push(JSON.parse(String(init.body)));
      return Response.json({ error: "stale-version" }, { status: 409 });
    }
    if (url.startsWith("/api/records/")) return Response.json([]);
    if (url === "/api/places") {
      if (init.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return Response.json({ error: "stale-version" }, { status: 409 });
      }
      return Response.json({
        epoch: snapshot.epoch,
        version: snapshot.version,
        places: [place],
        events: [stop],
      });
    }
    return Response.json({ sample: false });
  });
  render(<App />);
  await screen.findByText("Osochye", {}, { timeout: 5000 });
  return posts;
}
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

vi.mock("../../web/maps/tiles", () => ({
  default: ({ pick }: { pick: (p: { lat: number; lon: number }) => void }) => (
    <button type="button" onClick={() => pick({ lat: 51, lon: 23 })}>
      Pick
    </button>
  ),
}));
it("submits an archive find with the date and keeps it after a conflict", async () => {
  const posts = await open(true);
  click("Record an archive find");
  change("Date", "1891");
  change("Source title", "Register");
  change("Archive", "Paper archive");
  change("Call number or link", "12/3/45");
  change("Date accessed", "2026-03-01");
  change("Note", "In the margin");
  click("Save");
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]).toMatchObject({
    person: start,
    date: "1891",
    source: "Register",
    archive: {
      repository: "Paper archive",
      page: "12/3/45",
      accessed: "2026-03-01",
      note: "In the margin",
    },
  });
  expect(screen.getByDisplayValue("12/3/45")).toBeTruthy();
});
it("fills both fields from a pick without submitting", async () => {
  const posts = await open(true);
  click("Record a place");
  fireEvent.click(await screen.findByText("Open map"));
  fireEvent.click(await screen.findByText("Pick"));
  expect(screen.getByDisplayValue("51")).toBeTruthy();
  expect(screen.getByDisplayValue("23")).toBeTruthy();
  expect(posts).toHaveLength(0);
});

it("keeps a reader's places read-only", async () => {
  await open(false);
  expect(screen.queryByText("Record a place")).toBeNull();
  expect(screen.queryByText("Change place")).toBeNull();
});

it("keeps a draft on conflict and sends complete coordinates only", async () => {
  const posts = await open(true);
  click("Record a place");
  change("Place name", "By the woods");
  change("Latitude", "0");
  click("Save");
  await screen.findByText(/Enter both coordinates/);
  expect(posts).toHaveLength(0);
  change("Longitude", "-15.25");
  click("Save");
  await screen.findByText(/Copy your edits/);
  expect(posts).toMatchObject([
    {
      action: "record",
      person: start,
      event: { kind: "residence", date: "" },
      place: {
        names: [{ text: "By the woods", language: "en" }],
        coordinates: { lat: 0, lon: -15.25 },
      },
    },
  ]);
  expect(screen.getByDisplayValue("By the woods")).toBeTruthy();
});

it("distinguishes editing a shared place from reusing one", async () => {
  const posts = await open(true);
  click("Change place");
  expect(screen.getByText(/every event here/)).toBeTruthy();
  change("Place name", "By the river");
  click("Save");
  await waitFor(() =>
    expect(posts).toMatchObject([
      { action: "edit", id: "p", place: { names: [{ text: "By the river" }] } },
    ]),
  );
  click("Cancel");
  click("Record a place");
  change("What to do", "reuse");
  change("Search by name", "osoch");
  click("Save");
  await waitFor(() => expect(posts[1]).toMatchObject({ action: "record", place: "p" }));
});
