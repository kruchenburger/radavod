import { mayBeAlive } from "../../src/shared/search";
import fc from "fast-check";
import { expect, it } from "vitest";
import { archiveLinks, spellings } from "../../web/sample/archives";

it("keeps every query inside a single search field on the chosen host", () => {
  fc.assert(
    fc.property(fc.string(), (name) => {
      const query = name + " &q=+?#/ Ж 1890";
      const links = archiveLinks(query);
      expect(links.map(({ href }) => new URL(href).origin)).toEqual([
        "https://ru.openlist.wiki",
        "https://catalog.archives.gov",
        "https://bessmertnybarak.com",
        "https://collections.ushmm.org",
        "https://www.epaveldas.lt",
      ]);
      for (const { id, href } of links) {
        const url = new URL(href);
        if (id === "barak") {
          expect(url.pathname).toBe("/search/");
          expect(url.search).toBe("");
          expect(url.hash).toBe("#query=" + encodeURIComponent(query) + "&section=stories");
          continue;
        }
        expect([...url.searchParams]).toEqual([
          [id === "openList" ? "search" : id === "epaveldas" ? "term" : "q", query],
        ]);
        expect(url.hash).toBe("");
      }
    }),
  );
});

it("offers editable alternatives without losing a written spelling", () => {
  expect(spellings("Іванъ")).toContain("Иван");
  expect(spellings("Жукевіч")).toEqual(expect.arrayContaining(["Žukievič", "Żukiewicz"]));
  expect(spellings("Яўген")).toContain("Jaŭhien");
  expect(spellings("Schwarz ייִדיש")).toEqual(["Schwarz ייִדיש"]);
  fc.assert(
    fc.property(fc.string(), (name) => {
      const forms = spellings(name);
      expect(forms[0]).toBe(name);
      expect(new Set(forms).size).toBe(forms.length);
    }),
  );
});

it("gives a living flag priority and treats uncertain dates conservatively", () => {
  const year = { text: "1925", sort: null, qualifier: "exact" as const };
  const person = { living: "unknown" as const, birth: year, death: null };
  expect(mayBeAlive(person, 2026)).toBe(false);
  expect(mayBeAlive({ ...person, living: "yes", death: year }, 2026)).toBe(true);
  expect(mayBeAlive({ ...person, birth: null }, 2026)).toBe(true);
  expect(mayBeAlive({ ...person, birth: null, living: "no" }, 2026)).toBe(false);
  expect(mayBeAlive({ ...person, birth: null, death: year }, 2026)).toBe(false);
  expect(mayBeAlive({ ...person, birth: { ...year, text: "1926" } }, 2026)).toBe(true);
  expect(mayBeAlive({ ...person, birth: { ...year, qualifier: "after" } }, 2026)).toBe(true);
});
