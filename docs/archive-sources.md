# Archive searches from Claude

The keeper can turn archive searches off independently of tree access. Only `search_archives` contacts an archive. Each outgoing request, including an alternate spelling or a failed request, costs one of six per token and ten per source per family in a rolling minute. The Worker refuses redirects and stops after 4.5 seconds or 64 KiB per response. Cache keys are token-specific digests. Only normalized results are reused for up to 30 seconds.

## Open List

- `openList` searches [Russian-language titles](https://ru.openlist.wiki/api.php?action=help&modules=opensearch) about Soviet repression, including people from Belarus. Send a surname first. The public MediaWiki endpoint is `GET https://ru.openlist.wiki/api.php?action=opensearch`. It accepts a prefix. A manual invented query returned a valid empty array of matches. The full-text module returned `search-text-disabled`.
- `openListBy` searches [Belarusian titles](https://by.openlist.wiki/api.php?action=help&modules=opensearch) at `GET https://by.openlist.wiki/api.php?action=opensearch` with the same prefix, fields and local filters. An invented prefix returned HTTP 200 with no matches. [Terms](https://by.openlist.wiki/Адкрыты_спіс:Умовы_выкарыстання) require attribution and share-alike under CC BY-SA 3.0. No numeric service limit found. Each edition has its own family limit and audit entry.
- The title sometimes includes a year in parentheses. The description can be empty. Link to the original page. No separate place field is available. The Worker filters each page locally, so an empty page can precede a match.
- [Open List terms](https://ru.openlist.wiki/Открытый_список:Условия_использования) require attribution and share-alike for reused text under CC BY-SA 3.0. No numeric service limit found. Use the family limit above.

The [genealogy-mcp adapters](https://github.com/igormel81/genealogy-mcp/blob/main/src/genealogy_mcp/online.py) informed source selection. Radavod implements its own requests and parsers.

## Further public APIs

| Source and endpoint                                                                                                                              | Terms and limits                                                                                                                                                                                                                         | Returned leads                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Open Archives](https://www.openarchieven.nl/api/docs/records/search.php) · `GET https://api.openarchieven.nl/1.1/records/search.json`           | [API conditions](https://www.openarchieven.nl/help/item.php/387?lang=en) require attribution to the contributing archive and an identifiable application. Four requests per second per IP. Radavod also applies that ceiling per family. | Name, archive, role, event, date, place and record URL. Dutch and Belgian civil and church records among others. A manual invented search returned zero results without a docs array. |
| [Internet Archive](https://archive.org/advancedsearch.php) · `GET https://archive.org/advancedsearch.php`                                        | [Automated access](https://archive.org/developers/bots.html) and [terms](https://archive.org/about/terms.php). No fixed search quota found. Respect throttling.                                                                          | Metadata for texts, including title, description, date, coverage and identifier for the item URL. A manual invented search returned an empty list. No beta full-text endpoint.        |
| [Chronicling America](https://www.loc.gov/collections/chronicling-america/) · `GET https://www.loc.gov/collections/chronicling-america/?fo=json` | [API rules](https://www.loc.gov/apis/json-and-yaml/working-within-limits/) set 20 JSON requests per minute. See [rights and access](https://www.loc.gov/collections/chronicling-america/about-this-collection/rights-and-access/).       | Newspaper title, description, publication date, location and URL. A manual check reached a challenge. The adapter stops on a challenge. Live results remain unverified.               |

Chronicling America is absent from both tools unless `CHRONICLING_AMERICA` is `on`. An invented query reached a human check again. Leave it off where the check persists.

Requests run sequentially. The Worker stops on a failure for that source. On HTTP 429 or 503, the current Worker instance backs off for at least a minute and observes a longer Retry-After. Shared egress addresses can hit upstream limits even when a family stays below its own.

## Optional US National Archives

`nara` uses [GET https://catalog.archives.gov/api/v2/records/search](https://www.archives.gov/research/catalog/help/api-getting-started). The [terms](https://www.archives.gov/research/catalog/help/api) require an API key on each request. The default quota is 10,000 queries per key per month. Only this endpoint receives the read-only `NARA_API_KEY` value in the `x-api-key` header. Results include the title, scope note and production date where present and a link by National Archives Identifier. Tests use an invented response. No authenticated live search was made.

## Sources left out

The links in the guides open the sites without sending a surname. None of the following sites receives an MCP query.

- [Žnivo](https://db.zhnivo.com/by/belarus-genealogical-databases/) provides a surname form for Belarusian indexes. No documented public search API or permission to submit that form automatically was verified.
- [Geneteka](https://geneteka.genealodzy.pl/), [Immortal Barrack](https://bessmertnybarak.com/terms/), [JewishGen Belarus](https://www.jewishgen.org/databases/Belarus/) and [Archives of Belarus](https://archives.gov.by/?page_id=12) have no verified public person-search API or permission for automated form searches in this review. A link from a person’s card grants no permission to automate a form. [Memory of the People](https://pamyat-naroda.ru/how-to-search/) presented a human check.
- [FamilySearch](https://developers.familysearch.org/) requires developer credentials. No keyless public record search verified.
- [WikiTree](https://api.wikitree.com/api.php) uses a surname and structured profile fields in the reference implementation. The API returned 502 during review. Public access conditions and limits remain unverified.
- [Gallica SRU](https://api.bnf.fr/api-gallica-de-recherche) offers catalogue and OCR searches. The documentation timed out during review. Verify reuse conditions and XML handling before enabling it.
