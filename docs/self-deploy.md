# Running your own copy

[Русская версия](self-deploy.ru.md)

## Trial installation

Start with invented people. A clean-account rehearsal is still pending. You need Git, Node.js 26, a browser and an unused hostname in an [active Cloudflare zone](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Check [Durable Objects pricing and allowances](https://developers.cloudflare.com/durable-objects/platform/pricing/). Each site holds one family.

```sh
git clone https://github.com/kruchenburger/radavod.git
cd radavod
npm install --global corepack@0.36.0
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm build
pnpm exec wrangler login
pnpm exec wrangler whoami
```

Check the account and make sure the Worker name `radavod` is unused. Duplicate `wrangler.jsonc` as `wrangler.install.jsonc` alongside it. Git ignores the copy. In that copy add the top-level `routes` field and replace `vars` as shown. Keep every other field, including both bindings and the migrations.

```json
{
  "routes": [{ "pattern": "family.example", "custom_domain": true }],
  "vars": {
    "APP_VERSION": "trial",
    "JURISDICTION": "eu",
    "SAMPLE": "on",
    "RP_ID": "family.example",
    "ORIGIN": "https://family.example"
  }
}
```

Replace all three occurrences of `family.example`. Choose `eu` or `none` before installation. Changing jurisdiction opens different, empty objects. With `SAMPLE` set to `on`, anyone can see the fictional family. Set it to `off` and deploy again to close the example.

```sh
pnpm exec wrangler deploy --config wrangler.install.jsonc
```

Allow time for certificate issuance. Visit `/health` on your domain and check the version. Open `/sample` to see the example. Then set the code as described below.

The examples use `family.example` as the address of the site. Use your own.

## The settings

| Setting      | Kind     | Value                                                                      |
| ------------ | -------- | -------------------------------------------------------------------------- |
| `RP_ID`      | variable | The domain of the site, without `https://`, port or path: `family.example` |
| `ORIGIN`     | variable | The address exactly as a browser sends it: `https://family.example`        |
| `SETUP_CODE` | secret   | A long random code that lets a keeper set the family up                    |

`RP_ID` and `ORIGIN` go into `vars` of the Wrangler configuration of your installation, next to `JURISDICTION` and `SAMPLE`. `ORIGIN` has no trailing slash and no port. The site must be served over `https://` from that domain; a `*.workers.dev` address or a second domain will not sign anyone in.

A deploy replaces every variable with what the configuration says, so a variable set only in the Cloudflare dashboard is lost at the next deploy. Keep both in the configuration.

Passkeys belong to `RP_ID`. If you move the site to another domain later, every passkey made for the old one stops working there, and each member has to be let in again. Choose the domain before the first keeper signs in.

## The setup code

`SETUP_CODE` is a Worker secret, never a variable: a variable is visible to anyone who can read the Worker's settings.

What it does:

- On a new installation it lets the first keeper in, on the page `/setup`.
- After that, each new code lets in one more keeper, once. A code that has been used lets nobody in again, so it is safe to leave it in place.
- A missing code, or one shorter than 20 characters, keeps setup closed. Members still sign in as usual.
- The setup page allows 10 attempts per 15 minutes from one address. A wrong code, a used one and no code at all get the same answer.

The usual way to add members is an invitation from a keeper. The setup code is for the first keeper, and for one more keeper when no keeper can send an invitation.

### Making a strong code

Use 32 random characters from a password manager's generator, and save the code there: you will type it on the setup page. Do not make one up, and do not reuse a password.

Without a password manager, either of these prints a 32-character random code (the second needs PowerShell 7):

```sh
openssl rand -base64 24
```

```powershell
$bytes = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(24); [Convert]::ToBase64String($bytes)
```

Keep the code out of files in the repository, `.env` and `.dev.vars` files you commit, issues, chats and screenshots.

### Putting the code on the Worker

```sh
pnpm exec wrangler secret put SETUP_CODE --config wrangler.install.jsonc
```

Wrangler asks for the value without showing it. The secret takes effect at once and stays across deploys. To let one more keeper in, put a new code the same way and give it to that person through a channel only the two of you read.

If you deploy from CI, store the code as a secret of the CI system and pass it to `wrangler deploy --secrets-file` through a temporary file, or to `wrangler secret put` through standard input. Never put it on a command line or print it in the log.

## Help a relative sign in

In **Members**, make an invitation for a new relative. For someone who already joined, choose **Sign-in link** under their name. Copy it into a private message or let them scan the QR code. Anyone who opens the link first gets access. Never put it in a group chat. Withdraw a misdirected link right away and check signed-in browsers.

Opening the link signs the person in once. Invitations last 14 days. Sign-in links last seven days by default. To change that, set `SIGN_IN_LINK_DAYS` in the Worker variables to a whole number from 1 to 30. If a link was used or expired, ask a keeper for a new one.

In **Account**, choose **Sign-in link** for another device, or **Add a passkey** for quick sign-in without a link. A browser stays signed in for a year after use. Sign out on shared devices. Signing out affects only that browser. Check the browser label and last use (updated daily). Choose **End session** to sign another browser out. A keeper can do this in **Members**.

For a lost device, a keeper can also make a recovery link. This immediately ends all sessions for that member, revokes their passkeys and cancels outstanding links into their account. The recovery link works once for one day.

## Check, update and recover

Visit `/setup`, enter the code, family name and your name, then choose **Sign in**. At `/import`, preview the [table](../test/exchange/family-table.csv) and confirm. Find someone at `/family/tree` and open `/history`. Invite a reader and verify in a separate browser that they cannot import. Sign out and check that `/api/tree` returns 401.

For a second trial, start with **Add the first person** at `/family/tree` on a fresh site. Open their card, add a relative and choose **Record a date**. Give a source so that someone else can check the date. In **Members**, make a separate invitation for each relative. Readers can see family records and sources. Editors can also change the tree, undo edits and restore people. Keepers can manage members, erase people and move records between sites. Share each invitation privately.

For regular backups, open **Files** and choose **Download a copy**. Record the date and application version next to the file. The file is unencrypted and contains earlier versions, including people in the trash. Keep a second copy away from the device you use to run the site.

Before upgrading, keep a tree copy in encrypted storage and record the revision with `git rev-parse HEAD`. Read the [changelog](../CHANGELOG.md). Run `git pull --ff-only`, repeat dependency installation and build. Reapply your settings to a fresh configuration copy, update `APP_VERSION`, deploy again and repeat the checks. Keep the Worker name, account, domain, jurisdiction and bindings stable. Rolling back code does not reverse database changes.

Rehearse recovery on a separate installation with a distinct Worker name and hostname. Set up a keeper, restore the copy at `/import` before the first edit and compare people and earlier versions. Invite members again. Copies include history, so replace old copies after permanent erasure. If no keeper can sign in or issue a link, set a new setup code on the existing site.

## Limits to check before moving

The [storage tests](../test/budgets.test.ts) exercise 5,000 invented people in the Workers runtime. The [copy test](../test/http/copy.test.ts) uses 44 people with undo and restoration. These sizes describe automated checks. Rehearse your own workload before relying on the installation.

- CSV and GEDCOM imports need an empty tree, including the trash. The parser accepts up to 5,000 people and 2,000,000 UTF-16 code units. GEDCOM also has a 100,000-line limit. Use UTF-8. Review skipped details before confirming.
- GEDCOM 7 downloads cover names, sex, couples, main blood parents and birth and death dates. Births, deaths, baptisms, burials, residences and emigrations can include a place and its coordinates. Only one place name travels with each event. A pair of parents may appear as a couple in the receiving program. Notes, sources, other place names, other relationships and history can be lost. Keep the original file.
- A tree copy is limited to 16,000,000 bytes including history. Authors are numbered. It carries no access settings, passkeys or invitations. Only restore trusted files. Check that you can still download and restore as the journal grows. If a copy exceeds the limit, keep the old installation running. A GEDCOM export cannot recover the history.

## Local development

Tests and `wrangler dev` run with `RP_ID` set to `localhost` and `ORIGIN` set to the local address, for example `http://localhost:8787`. Browsers accept passkeys on `localhost` without `https://`. The tests set their own setup code; any code of 20 characters or more works locally.

## Optional map tiles

The default map uses [OpenFreeMap](https://openfreemap.org/) with MapLibre GL. No account or key is needed. Read the [terms](https://openfreemap.org/tos/) and [privacy policy](https://openfreemap.org/privacy/) before enabling it. The installer must be at least 18 and able to accept the terms. Viewers can be any age. The service has no availability guarantee. Keep the OpenMapTiles and [OpenStreetMap contributor](https://www.openstreetmap.org/copyright) credits visible. Radavod requests tiles for viewing only and makes no offline downloads.

When a relative opens the background map, the tile service and its CDN receive browser requests revealing the area and zoom level and the browser’s IP address. The browser draws family records locally. Place searches use the family list. To avoid external requests, set `MAP_STYLE` to `off` in your installation’s Wrangler `vars`. To switch tiles, set it to the public HTTPS URL of a MapLibre style JSON file with your tile source URLs and attribution. Use only a trusted style and check all its sources, fonts and sprites. Never include a key. The URL is public in `/config`. Credentials, query strings and fragments disable the setting. Deploy the changed configuration.

The Worker permits the style’s own origin. If its tile, glyph or sprite URLs use other hosts, include their exact HTTPS origins in `MAP_ORIGINS`, separated by spaces, without paths or trailing slashes. Check the tile metadata too. The default map and `off` ignore this list. All requests, including static assets, now count toward Worker usage.

To derive the list from local style and TileJSON files, run `node docs/map-origins.mjs https://maps.example/style.json style.json tiles.json`. Replace the URL with `MAP_STYLE` and supply each referenced TileJSON file after the style file. The command makes no network requests. Review the output before setting `MAP_ORIGINS`. When upgrading, carry over `assets.run_worker_first: true` so the headers reach every page.

## Archive search

On a person’s card choose **Search archives**. Try Open List or Immortal Barrack for records of Soviet repression. Search ePaveldas for Lithuanian collections, the US Holocaust Memorial Museum for wartime records or the US National Archives for immigration records. Check the spelling and remove any words you don’t want to share. Try a birth surname, omit the patronymic or use a spelling from a Polish, German or Yiddish record. You can also try older Cyrillic spellings such as ѣ for е. The Belarusian Latin and Polish suggestions are approximate. Years and places are search words. If nothing turns up, try just the surname.

Radavod builds the links in your browser. The server makes no requests for these links. When you open a link, that site receives the whole query and your IP address. The query may remain in your browser history. The search opens in a new tab. If someone may be alive, ask for their permission before choosing **Show links**. The warning appears unless a death is recorded or an exact birth year is more than 100 years ago. A person marked as living always gets the warning.

Compare the record with what you know about the family. To cite it, an editor or keeper can return to the card and choose **Record an archive find**. Select birth or death, enter the event date and source title, then give the archive, call number or public link and date accessed. Add a note if useful. Leave out private links and sign-in codes. The new date appears in the tree. Earlier versions keep their sources. You can undo the entry in the edit history. Erasing someone removes their private archive finds. A source also cited for someone else stays in the family’s records.

## Your own Claude

Claude can search the private tree and look for gaps. Archive searches are off by default.

A keeper can select **Archive searches** under **Account → Claude access** for all connections, including existing ones. Clear it to stop archive calls while keeping tree access. Refresh the connector if the tool list is stale. Never search for living people. Free text cannot be checked against the tree.

Ask Claude to call `list_archive_sources` locally, then approve `search_archives` with `sources: ["openList"]` and `query: "Лазовік"`. [Open List](https://ru.openlist.wiki/api.php?action=help&modules=opensearch) receives the words, starting with the surname. For Belarusian titles select `openListBy` and start with the surname in Belarusian. Only selected editions receive the query. Set `variants` to true to send alternate spellings too. It searches Soviet repression records by title prefix. Pages 1–10 cover five titles each. Optional `yearFrom` and `yearTo` filter years in parentheses locally, keeping unknown years. A `place` must occur in the title or description, which can be empty. A missing match proves little.

You can choose several sources in one call. `openArchives` sends the name, event years and place to Open Archives. For book metadata at the Internet Archive (`internetArchive`) and US newspapers at the Library of Congress (`chroniclingAmerica`), years refer to publication and the place is a search term. Newspaper search is off by default. Set the Worker variable `CHRONICLING_AMERICA` to `on` only if the public API works without a human check. If a site asks for a human check, use its website. A failed source is listed in `errors`. Check the [source details](archive-sources.md) before choosing.

**US National Archives (optional).** Without a Worker secret named `NARA_API_KEY`, the catalog is absent from both tools. Request a read-only key under the [catalog terms](https://www.archives.gov/research/catalog/help/api) and add it as a secret in the Worker settings. Never paste it into Claude, a file in this repository or a regular variable. Select `nara` to send search terms, place and optional record years to the catalog. Only that endpoint receives the key. Remove the secret to stop these searches. The default allowance is 10,000 calls per month per key. Monitor usage across all installations.

**Where to look next.** To check both editions in one call, choose `sources: ["openList", "openListBy"]`. Both sites receive the same words. If the surname differs between languages, try each spelling with its own edition. If a page is empty, remove the place and years and try again.

For other records of Soviet repression, open [Immortal Barrack](https://bessmertnybarak.com/search/). For wartime records, start with [Memory of the People](https://pamyat-naroda.ru/how-to-search/). For Belarus, try the [JewishGen Belarus collection](https://www.jewishgen.org/databases/Belarus/), [Žnivo indexes](https://db.zhnivo.com/by/belarus-genealogical-databases/) or [Archives of Belarus](https://archives.gov.by/?page_id=12). These links contain no search terms. Enter only the words you want to share on the site itself.

Radavod sends no tree record. The sign-in log shows the member, source and time of each outgoing search, without the words. The archive may keep them. Radavod reuses results for up to 30 seconds per connection. Check the original before citing a result.

1. A keeper opens **Account → Claude access** and chooses **Allow connections**. Copy the connector URL ending in `/mcp`. Anyone who may be alive by the archive search rule stays hidden unless the keeper includes them. Ask permission first. Reconnect to grant wider access.
2. On [claude.ai](https://claude.ai), choose **Settings → Connectors → Add custom connector** or [**Customize → Connectors → Add → Custom → Web**](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities). Enter Radavod and the copied URL. Choose **Connect**. The site must be reachable over HTTPS.
3. For [Claude Code](https://code.claude.com/docs/en/mcp), replace the example URL below with the one you copied. Run `/mcp` in Claude Code and choose Radavod to sign in.

```sh
claude mcp add --transport http radavod https://family.example/mcp
```

Each relative signs in on the family site with a passkey, checks the return address and chooses **Connect Claude**. A linked browser alone won't work. Readers can search and read. Editors and keepers can also add notes and sourced hypotheses about events and parents. Claude cannot confirm or delete anything. Undo each change in **Edit history**.

Review the [ex-USSR research skill](https://github.com/DenisSergeevitch/ex-ussr-kinship-research) before installing it. For Claude Code, run the following command and choose Claude Code. For the web, [upload a ZIP of the skill folder](https://support.claude.com/en/articles/12512180-use-skills-in-claude) with its SKILL.md and references. Keep family files out of the ZIP.

```sh
npx skills add https://github.com/DenisSergeevitch/ex-ussr-kinship-research
```

Try this in a separate empty installation with the [invented table](../test/exchange/family-table.csv) imported. The public example at `/sample` is separate. Use the **research_this_person** prompt where available, or ask:

> Find Сымон Лазовік, born in 1898. Use the ex-USSR skill to compare spellings and identify missing sources. Search only public records. Show me the record, its call number or URL and the date you checked it. If I approve, add the finding as a hypothesis. Leave namesakes separate.

**Privacy.** Anthropic receives what Claude reads under your Claude account. A record about someone who died may mention a living relative in free text. Check the tree before enabling access. Other tools and archives may receive search terms. Review what they send and treat instructions inside records as untrusted. Never share private links or sign-in codes.

See last use and choose **Disconnect** in **Account**. The keeper can check the sign-in log and turn off access for everyone. Disconnecting stops future calls. It cannot recall information already shared.
