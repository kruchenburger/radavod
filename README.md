# Radavod

[Русская версия](README.ru.md) · [Installation guide](docs/self-deploy.md) · [Changelog](CHANGELOG.md)

Radavod is a private family tree you run on your own Cloudflare account. It gives families a self-hosted alternative to paid genealogy services, with a choice of English or Russian.

Invite relatives with single-use links. Readers can find people and explore the branches of the tree. Editors add relatives, correct names and record birth and death dates with sources. Open an earlier version or undo a mistake in the edit history. A keeper manages access and moves records between sites.

![Seven generations of an invented family in the pedigree view](docs/screenshots/en-pedigree.png)

<details>
<summary>See the fan chart and two phone views</summary>

![A couple’s ancestors in the dark fan view](docs/screenshots/en-fan.png)

<img src="docs/screenshots/en-phone.png" width="300" alt="Pedigree on a phone"> <img src="docs/screenshots/en-card.png" width="300" alt="Person card with relatives’ lifespans">

</details>

## Get started

[Set up a trial installation](docs/self-deploy.md) on Cloudflare Workers. Two SQLite Durable Objects keep the tree and membership separate. Passkeys need a stable HTTPS domain.

Enable `SAMPLE` and open `/sample` to explore 300 invented people without signing in. Try the [fictional family table](test/exchange/family-table.csv) for import. Rehearse recovery on a separate installation before moving family records.

## Moving records and limits

- Preview CSV or GEDCOM 5.5.1 and 7 in UTF-8 before importing into an empty tree. Input limits are 5,000 people, 2 million UTF-16 code units and up to 100,000 GEDCOM lines.
- GEDCOM 7 exports include names, sex, couples, main blood relationships and birth and death dates. Sources, places, notes and history stay behind.
- A tree copy includes history up to a total of 16 MB. Protect the file because it is unencrypted. After restoring to a new installation, invite members again.

[Storage tests](test/budgets.test.ts) use 5,000 invented people and [copy transfer tests](test/http/copy.test.ts) use 44. Actual capacity depends on your plan and the size of the journal. A clean-account rehearsal is still pending.

## Contribute

[Contribute a change](CONTRIBUTING.md) or [report a security problem privately](SECURITY.md). Use invented records in public discussions and tests. To reproduce these screenshots after installing dependencies and Chromium, run the [capture script](test/e2e/screenshots.ts) with `pnpm screenshots`.

[MIT license](LICENSE) · [Third-party notices](NOTICE) · [Release checklist](docs/release-checklist.md)
