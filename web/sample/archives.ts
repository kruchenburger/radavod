const archives = [
  { id: "openList", url: "https://ru.openlist.wiki/index.php", field: "search" },
  { id: "nara", url: "https://catalog.archives.gov/search", field: "q" },
  { id: "barak", url: "https://bessmertnybarak.com/search/", field: "query" },
  { id: "ushmm", url: "https://collections.ushmm.org/search/", field: "q" },
  { id: "epaveldas", url: "https://www.epaveldas.lt/search", field: "term" },
] as const;

export function archiveLinks(query: string) {
  return archives.map(({ id, url, field }) => {
    const destination = new URL(url);
    if (id === "barak")
      destination.hash = "query=" + encodeURIComponent(query.toWellFormed()) + "&section=stories";
    else destination.searchParams.set(field, query);
    return { id, href: destination.href };
  });
}

export { spellings } from "../../src/shared/spellings";
