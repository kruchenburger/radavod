# Archive searches from Claude

The keeper can turn archive searches off independently of tree access. Only `search_archives` contacts an archive. Each outgoing request, including an alternate spelling or a failed request, costs one of six per token and ten per source per family in a rolling minute. The Worker refuses redirects and stops after 4.5 seconds or 64 KiB per response. Cache keys are token-specific digests. Only normalized results are reused for up to 30 seconds.

## Open List

- `openList` searches [Russian-language titles](https://ru.openlist.wiki/api.php?action=help&modules=opensearch) about Soviet repression, including people from Belarus. Send a surname first. The public MediaWiki endpoint is `GET https://ru.openlist.wiki/api.php?action=opensearch`. It accepts a prefix. A manual invented query returned a valid empty array of matches. The full-text module returned `search-text-disabled`.
- `openListBy` searches [Belarusian titles](https://by.openlist.wiki/api.php?action=help&modules=opensearch) at `GET https://by.openlist.wiki/api.php?action=opensearch` with the same prefix, fields and local filters. An invented prefix returned HTTP 200 with no matches. [Terms](https://by.openlist.wiki/Адкрыты_спіс:Умовы_выкарыстання) require attribution and share-alike under CC BY-SA 3.0. No numeric service limit found. Each edition has its own family limit and audit entry.
- The title sometimes includes a year in parentheses. The description can be empty. Link to the original page. No separate place field is available. The Worker filters each page locally, so an empty page can precede a match.
- [Open List terms](https://ru.openlist.wiki/Открытый_список:Условия_использования) require attribution and share-alike for reused text under CC BY-SA 3.0. No numeric service limit found. Use the family limit above.

The [genealogy-mcp adapters](https://github.com/igormel81/genealogy-mcp/blob/main/src/genealogy_mcp/online.py) informed source selection. Radavod implements its own requests and parsers.
