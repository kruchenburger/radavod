# Radavod

[Русская версия](README.ru.md) · [Installation guide](docs/self-deploy.md) · [Changelog](CHANGELOG.md)

Radavod is a private family tree you run on your own Cloudflare account. It gives families a self-hosted alternative to paid genealogy services, with a choice of English or Russian.

Send each relative a private, single-use invitation. Opening it signs them in on that device. They can ask a keeper for a new link or make one in **Account** for another device. Adding a passkey is optional.

Readers can find people and explore the branches of the tree. Editors add relatives, correct names and record birth and death dates with sources. Open an earlier version or undo a mistake in the edit history. A keeper manages access and moves records between sites.

- Open **Tree** and switch from **Around a person** to **Whole family**. Drag the sheet or use the arrow keys. Zoom with the wheel, two fingers or + and −. Select a name to open the person’s card.
- Follow moves by year and compare historical place names, with or without map tiles.
- Prepare an archive search and cite a record as the source for a birth or death date.

![Seven generations of an invented family in the pedigree view](docs/screenshots/en-pedigree.png)

<details>
<summary>See the whole family, moves, fan chart and two phone views</summary>

![Whole family in the invented example](docs/screenshots/en-branches.png)

![Places and moves with a year filter](docs/screenshots/en-places.png)

![A couple’s ancestors in the dark fan view](docs/screenshots/en-fan.png)

<img src="docs/screenshots/en-phone.png" width="300" alt="Pedigree on a phone"> <img src="docs/screenshots/en-card.png" width="300" alt="Person card with relatives’ lifespans">

</details>

## Get started

[Set up a trial installation](docs/self-deploy.md) on Cloudflare Workers. Two SQLite Durable Objects keep the tree and membership separate. Passkeys need a stable HTTPS domain.

Enable `SAMPLE` and open `/sample` to explore 300 invented people without signing in. Try the [fictional family table](test/exchange/family-table.csv) for import. Rehearse recovery on a separate installation before moving family records.

## Places and moves

Open **Tree** and choose **Places and moves**. Choose a branch and adjust the first and last years with the sliders or arrow keys. Select **Residences only** to leave out visits for other events. For one person, open **Places and moves** on their card.

The overview marks event places. Larger dots mean more distinct relatives with dated residence records there. Select a branch or person to see lines joining places of birth, residence, emigration and death in date order. The actual route is unknown. A gap can mean that the order is uncertain or that a place has no coordinates. Events without a known year stay in the list for every period. Branches show their current members.

Editors can choose **Record a place** on a card. Search the family list by any recorded name. For a renamed town, add names with their languages and periods to the same place. For a rough location such as “near Minsk”, leave both coordinates blank. Otherwise, enter latitude and longitude or open the map and click a point. With the keyboard, pan with the arrows, zoom with + and − and choose **Use map center**.

**Edit for everyone** changes a shared place wherever it appears. To correct one event, choose another place or **Remove from event**. The edit history lets you undo a mistake.

Place search stays in your browser. Opening the map reveals your IP address, the visible area and zoom to the tile provider. The list also works [with tiles switched off](docs/self-deploy.md#optional-map-tiles).

On a person’s card, [search archives](docs/self-deploy.md#archive-search) and record a find. Opening a link sends your search terms to that archive.

[Connect your own Claude](docs/self-deploy.md#your-own-claude) to research gaps and add sourced hypotheses. Access is off by default.

## Moving records and limits

- Preview CSV or GEDCOM 5.5.1 and 7 in UTF-8 before importing into an empty tree. Input limits are 5,000 people, 2 million UTF-16 code units and up to 100,000 GEDCOM lines.
- GEDCOM 7 exports include names, sex, couples, main blood relationships and birth and death dates. Births, deaths, baptisms, burials, residences and emigrations can carry a place name and coordinates. Other names for the place, periods, sources, notes and history stay behind. The file includes living people. Keep it private.
- A tree copy includes history up to a total of 16 MB. Protect the file because it is unencrypted. After restoring to a new installation, invite members again.

[Storage tests](test/budgets.test.ts) use 5,000 invented people and [copy transfer tests](test/http/copy.test.ts) use 44. Actual capacity depends on your plan and the size of the journal. A clean-account rehearsal is still pending.

## Contribute

[Contribute a change](CONTRIBUTING.md) or [report a security problem privately](SECURITY.md). Use invented records in public discussions and tests. To reproduce these screenshots after installing dependencies and Chromium, run the [capture script](test/e2e/screenshots.ts) with `pnpm screenshots`.

[MIT license](LICENSE) · [Third-party notices](NOTICE) · [Release checklist](docs/release-checklist.md)
