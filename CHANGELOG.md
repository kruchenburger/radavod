# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A bilingual tour of the invented family with reproducible desktop and phone screenshots.

- Third-party notices for production packages in the repository and built site, checked against installed licences in CI.

- Keyboard walkthroughs in Russian and English at 360 px exercise invitations, editing, recovery and transfers between isolated local installations.

- Regression checks for private browser titles and named example pages.

- Move a person from a private card to the trash and preview restoration or confirm permanent erasure in the edit history.

- Editors can preview and restore trashed people through the API. Only keepers can erase them permanently.

- English and Russian installation, update and recovery instructions.

- Editors and keepers can list versions, preview a past tree and undo a change over HTTP. Keepers can restore a version as a new entry.
- The API accepts a new version of a birth or death date with an optional source. Readers can inspect earlier dates with the sources behind each one.
- Signed-in family members can read the current tree at `GET /api/tree`. The response tells browsers and shared caches not to store it.
- Members can open the family pedigree, generations, branch pages, fan, search and person cards after signing in. The example stays separate.
- A Worker with two Durable Objects, one for the tree and one for sign-in, and `/health`, which reports both.
- A start page in Russian and English, in a light and a dark theme.
- The look of the site, described in `docs/design.md`.
- An invented family of 300 for tests and screenshots.
- The layout of the tree: around a person, as a list for a phone, and the map of all branches.
- The tree of the invented family, read only: around a person, all branches, the card of a person, the same people as a list, and a search by any spelling of a name. An installation opens it with `SAMPLE`.
- Dates as families, archives and GEDCOM write them, in Russian, Belarusian, Polish and English, and names compared across spellings. The search uses the names, no screen the dates yet.
- The rules of kinship: parents, unions, branches and the order of children. No screen uses them yet.
- Places with names and affiliations by period, sources and citations, events with versions of a birth and a death, and warnings about odd dates. No screen uses them yet.
- The database of the tree: every edit in one transaction with one entry of the journal, and steps that bring an older database up to date.
- The history of versions: undoing an edit, looking at any past state and returning to it, starting over, the trash, and erasing a person for ever. No screen uses them yet.
- Adding a relative, editing a person, citing a fact and saying how well it is known, giving a branch, and the snapshot of the tree with what changed since a version. No screen uses them yet; the example is made by the same code.
- The rules of access: roles and what each may do, invitations, recovery links, passkeys, a bound device for a reader, sliding sessions, and a keeper who can always sign in. They are kept in the object of sign-in with a sign-in log and limits of tries; nothing serves them over HTTP yet.
- Signing in over HTTP: setting a family up with a code, invitations and recovery links, passkeys, a bound device for a reader, sessions in a cookie, and the routes of members, each admitting the roles of the table. No screen uses them yet.
- The screens of signing in: the first run, an invitation with a passkey or a linked browser, a recovery link, sign-in, the members of the family with invitations and the sign-in log, and one's own account.
- The import of a family table: a keeper chooses a CSV file, sees everybody it adds, the unions, parents, births, deaths and sources, and every problem with its row, then adds it all to a tree without people as one entry of the edit history.
- Guards for the architecture, the texts, licenses and a real family's data. The last one reads every commit of a pull request and, with the hook turned on, every commit before a push.
- Checks on every pull request: browser tests, accessibility, secrets and known vulnerabilities.
- The tree by generations («Древо»), a view of its own between the pedigree and all branches: ancestors three generations up, descendants two down, siblings and partners in the row of the person, a couple side by side with children hanging from one bar. The chosen person stands in the middle of the window, the arrows walk up, down and along a row, and it reads on a phone. The places come from relatives-tree (MIT).

- Editors and keepers can start a tree, add parents, partners and children, and choose a new spelling through the API. Earlier names keep their citations.
- Edit history lists earlier versions with a preview of the people and their years. An editor can undo one change and a keeper can restore the whole tree.

- Editors and keepers can start with one person, add relatives on a person card and change the name shown while keeping the previous spelling.

- Person cards show dates of birth and death with their sources. A new date becomes the main version and earlier versions stay visible.

- Keepers can transfer the tree and its version history to a fresh installation in a JSON copy up to 16 MB. Authors are numbered within the copy. Membership and sign-in stay behind.

- Keepers can download and restore a tree copy from the import page. The selected file stays in the browser until confirmation.

- Exchange reads a subset of GEDCOM 5.5.1 and 7 and writes a GEDCOM 7 family file. The parser refuses conflicting parent links and counts skipped details.

- Keepers can preview GEDCOM files and import into an empty tree or export the supported records over HTTP.

- Keepers can choose a GEDCOM file on the import page, see skipped lines and download the supported family records.

### Changed

- The language is chosen with RU and EN, the same in either language. A first visit takes the first language of the browser that the site speaks; Belarusian and Ukrainian get Russian, anything else English. The theme follows the browser too until the visitor picks one.
- The view around a person is called the pedigree.
- A middle dot separates the years, a note and the branch under a name, so a date written in words no longer runs into the text after it.
- The list of everybody is now the branches page by page: every branch an outline of its families in plain lists, the pages side by side in the order the direct line goes through them, and the direct line drawn between them. On a phone a page fills the screen.
- All branches open as the branches page by page, with the fan of ancestors as the other way. The map with its three levels and its wait is gone, and so is the wide canvas that came after it; their old addresses open the pages on the same person.
- All branches have a second way: the fan of ancestors of a person or a couple, every branch a spoke of its colour. It opens on the couple where the branches meet; the centre can be chosen above it, and the pedigree leads to the fan of its person. The keys walk it, and a phone shows a quarter.

### Fixed

- A reader following a history link is directed to a keeper for help. Editors also have access.

- The site has an icon, and `/favicon.ico` no longer returns 404.
- A union whose partners stand apart no longer draws a line that runs into the braces between them; each partner names the other instead. The invented family no longer marries anybody to a parent of a partner.
- The arrow keys work as soon as the tree opens: the person in the centre takes the focus.
