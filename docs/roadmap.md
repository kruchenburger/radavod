# First release

A family should be able to leave a paid tree service, keep working together on its own Cloudflare account and take its records with it again. The release test is to do the following with invented people.

1. **Read the family tree.** Sign in, import a table and find a relative in the same views as the example. Follow a private link on a phone. Check that signing out closes access and that the public example never loads family records.
2. **Build a tree together.** Start with one person or import. Invite a reader and an editor. Add relatives, correct names, record events and cite sources. Check permissions on the server and handle conflicting edits without silently losing work.
3. **Recover from mistakes.** Inspect an earlier version, undo an edit and restore a person from the trash. Explain permanent erasure before confirmation and check that history cannot bring the person back.
4. **Move the records.** Preview a GEDCOM import and report what cannot travel through GEDCOM on export. Restore a full tree copy with its history into an empty installation. Compare the result and invite members again. Sign-in credentials stay behind.
5. **Run an independent copy.** Follow the English or Russian guide from a fresh checkout through setup, updates and recovery. Verify the guide on a clean account before recommending the release. Publish the tested limits and link the example from both READMEs.

Each step ships in small reviewed changes with automated checks. The release also needs a keyboard and narrow-screen walkthrough in both languages. Maps, public archive search and automated deployment can wait until families can complete these tasks.

## Sign in with a family link

1. Let every role join directly from an invitation. The setup code signs the first keeper in too. Keep existing passkeys working and offer to add one in Account. Protect the last keeper's role even when nobody has a passkey.
2. Let a keeper make a sign-in link for a member and a signed-in member make one for themselves. Show the link once with Copy and a QR code drawn in the browser. Use the same path for recovery, keeping a separate explicit choice to revoke lost devices and keys. Ordinary links leave other devices signed in.
3. Give each browser a sliding year. Show its label and last use to the member and keepers. Either can end that session. Signing out ends only the current session. Deleting a member invalidates their sessions and links.

Use a random 256-bit secret in the fragment, strip it before posting it from the page and keep only its hash. Rate-limit attempts, compare in constant time and spend the link with the new session in one access transaction. Default sign-in links to seven days. Explain used and expired links in both languages. Cover these paths in domain, HTTP and browser tests and update both installation guides and READMEs.

Consider Google sign-in later. Each installation would need its own OAuth client and secret.

## Stage 2: places and maps

Start on a relative's card, find every place in their life and follow their branch across the years.

1. **Keep one place through changes of name.** `places` already owns names by language and period, historical affiliations and optional coordinates. Keep the link on the event in `life`. Read the name and affiliation at the event date, so the same town can appear differently in 1890 and 1990. Show all events on the card, including variants and undated records. Keep “somewhere near Minsk” as written, without inventing a point.
2. **Enter a place with an event.** Search the family's own names, reuse or edit a shared place, type coordinates or pick a point on the map. Show who else uses a place before changing it. Journal the edit with the event. Test undo, restoration from trash and permanent erasure through history, removing places unique to the erased person and preserving shared ones.
3. **Explore a period.** Filter by branch and a year range slider. Distinguish residences from other events. Draw dated stops in order for one person or for each person in a branch. Lines show a sequence, never a known route. Keep uncertain order, missing points and undated events visible in a list. Try the views with invented settlements and journeys in the example.
4. **Keep the map optional.** Load MapLibre GL only on demand. Offer [OpenFreeMap](https://openfreemap.org/) without an account or key and let the installer change the tile URL. Explain viewport requests before loading tiles. Keep family overlays local. Record terms and attribution in NOTICE and the guides. Check keyboard use, both themes and both languages at 360 px, including without tiles.
5. **Take places along.** Preview GEDCOM event `PLAC` and `MAP` coordinates, export the name at the time and report losses such as other names and periods. Check round trips and full copies.

Leave out external geocoding, automatic guesses about where people lived, street routes and historical border reconstruction.

## Stage 3: archive search

Start on a person's card and come back with a record the family can check.

1. **Offer public searches.** Use the [Open List](https://ru.openlist.wiki/index.php) for Soviet repression records and the [US National Archives Catalog](https://catalog.archives.gov/search) for migration and other records. Their public searches accept a name, years and place as words (`search` and `q` respectively), with no guarantee that a year means birth. Link to the sites directly, following the [Open List terms](https://ru.openlist.wiki/Открытый_список:Условия_использования) and [NARA linking guidance](https://www.archives.gov/research/start/faqs.html). Test encoding with invented queries and generated strings.
2. **Try another spelling.** Start with names the family wrote, including the birth surname. Try with and without a patronymic. Offer editable Cyrillic, modernized Russian, Belarusian Latin and Polish-style spellings. Keep Yiddish and German forms as written. A spelling suggestion never changes a name in the tree.
3. **Keep the choice private.** Build plain links only in the browser. Show the exact query and explain who receives it before opening a new tab without a referrer. No background requests, accounts or keys. Unless death is recorded or birth is more than 100 years ago, warn that the person may be alive and wait for consent before showing links.
4. **Cite a find.** Let an editor record a birth or death with a source title, archive, fond/opis/delo or URL, access date and note. Use the existing evidence source and citation in one journal entry. Test undo and erasure through history. Show invented finds in the example and cover keyboard use at 360 px in both languages and themes. Update both guides and READMEs.

[Immortal Barrack](https://bessmertnybarak.com/search/) searches records of Soviet repression. Its own search puts the words in the URL fragment. Keep a direct link to the project under its [terms](https://bessmertnybarak.com/terms/).

The [US Holocaust Memorial Museum collections](https://collections.ushmm.org/search/) accept search terms in `q`. The [Museum’s terms](https://www.ushmm.org/copyright-and-legal-information/terms-of-use) permit links without implying endorsement.

[ePaveldas](https://www.epaveldas.lt/search) searches Lithuanian heritage collections with `term`. Section 5.1 of its [portal rules](https://www.epaveldas.lt/assets/other/PORTALO%20NAUDOJIMO%20TAISYKLES_LT_final.pdf) includes anonymous search and sharing. Link to the search only. Section 10 restricts redistributing content.

### Checking a new destination

Use only invented terms. Repeat the search in a fresh browser session, check the words that actually arrive and review the site's terms. A link leading to sign-in needs a repeatable query and a warning on the card. Never sign in on a relative's behalf.

These searches need another check before they can appear on the card.

| Site                                                                                        | Result of the trial                                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [FamilySearch](https://developers.familysearch.org/main/docs/linking-to-familysearch-pages) | The linking guide describes unsupported page links. Both record search URLs returned HTTP 403 in Chromium, so query retention through sign-in remains unverified. |
| [JewishGen Belarus](https://www.jewishgen.org/databases/Belarus/)                           | The form posts to the results page. No repeatable search link verified.                                                                                           |
| [Geneteka](https://geneteka.genealodzy.pl/index.php?op=se)                                  | The surname and year fields travel in the address. No permission for direct links verified.                                                                       |
| [Memory of the People](https://pamyat-naroda.ru/how-to-search/)                             | The search led to a human verification challenge.                                                                                                                 |
| [Ellis Island](https://www.statueofliberty.org/arrival-search/)                             | The address stayed unchanged after searching.                                                                                                                     |
| [Archives of Belarus](https://archives.gov.by/?page_id=12)                                  | The genealogy page directs readers to archives. The site search did not establish a person index.                                                                 |
| [Polish State Archives](https://www.szukajwarchiwach.gov.pl/en/wyszukiwarka)                | The search page returned no usable form in the trial browser.                                                                                                     |

## Stage 4: your own Claude

Ask Claude to investigate a gap in the tree and bring back a record the family can check. The relative installs the [ex-USSR research skill](https://github.com/DenisSergeevitch/ex-ussr-kinship-research) in their own Claude account. The skill guides the research. The first tools read the tree and record findings.

1. **Choose what to share.** Keep access off until a keeper enables it. Explain that information Claude reads goes to Anthropic. By default omit people who may be alive by the archive search rule, including details in related records. Give the keeper a separate choice to include them.
2. **Connect one account.** Serve Streamable HTTP at `/mcp`. Support OAuth 2.1 discovery, dynamic client registration and PKCE. Ask each relative to sign in by passkey and approve the permissions shown. List connections with last use and revocation on their account. Check current permissions, limit calls per token and log each call in the sign-in log.
3. **Research a person.** Give readers small, paginated results for name, year and place searches, relatives, events, sources, research gaps and place history. Offer a prompt to compare spellings, distinguish namesakes and check whether records are independent.
4. **Bring back evidence.** Editors and keepers can add notes and cite events or relationships with an archive reference or URL, access date and evidence assessment. Keep each finding a hypothesis until a person confirms it. Use existing scenarios for one undoable journal entry per write, credited to the member via Claude. Test permanent erasure. Offer no deletion tools.
5. **Try the invented family.** Test the protocol, consent, revocation, roles, privacy and limits against the local Worker. Walk through Claude on the web, Claude Code and a sample investigation in both guides.

### Stage 4 follow-up: search archives from Claude

1. **Check the sources.** Start with Russian and Belarusian records. Document each endpoint, terms, limits and result fields. Use documented public APIs or explicitly permitted searches. Leave sign-in and challenges to a person. Keep the US National Archives optional and off without a key.
2. **Give the keeper a separate switch.** Leave archive tools off by default. Check permission on every call. Turning them off leaves tree access alone. Warn against searching for living people in both the tool description and the research prompt.
3. **Search on request.** List available sources with `list_archive_sources`. Only `search_archives` may send the requested words, years and place to selected archives. Offer Cyrillic, Belarusian Latin and Polish spellings. Never attach a tree record. Log member, source and time for each outbound request. Keep query text only for the call.
4. **Return leads to check.** Identify Radavod to each archive. Limit requests per token and source, time, response size and cache lifetime. Return short plain text and record links by page. Treat results as untrusted evidence. Test with invented offline responses and the MCP client. Explain the controls and recipients in both guides.
