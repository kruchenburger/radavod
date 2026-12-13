# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

## 1.1.0-rc.1 - 2026-12-13

### Added

- All branches index with links to members and branch pages.
- Archive searches from a person’s card, with editable search terms and a privacy warning. Editors can cite an archive find on a birth or death date.
- Historical place names, affiliations and coordinates on events, with shared edits and undo.
- Optional maps of individual and branch journeys with year and residence filters. The sample includes invented moves.
- Preview, import and export of GEDCOM event places and coordinates.

### Changed

- The tree loads person cards, archive search and editing tools when needed. The history page loads separately.
- Screen readers can distinguish the sample notice from the page header and the places dialog.

### Security

- The Worker sets a Content Security Policy and privacy headers on pages, static assets and API responses. Review Worker usage and the origins required by custom map styles before upgrading.
- Ordinary JSON edits and sign-in requests are limited to 256 KiB. Invitation lookup and registration options share a separate budget of ten attempts per address in 15 minutes. CSV and copy checks bound oversized tables and deeply nested values.

## 1.0.0-rc.1 - 2026-12-13

### Added

- A private family tree on Cloudflare Workers, with separate SQLite Durable Objects for genealogy and sign-in. The health endpoint reports the installation version and both objects.
- English and Russian interfaces with light and dark themes. An optional public example contains 300 invented people and stays separate from family records.
- Passkeys, single-use invitations, recovery links, reader devices, member roles, account controls and a sign-in log.
- A searchable pedigree, generation view, branch pages, ancestor fan and person cards. Editors can start a tree, add parents, partners and children, preserve earlier spellings and cite sources for birth and death dates.
- A version journal with previews, undo, restoration, trash and permanent erasure. Restoring a version records a new change.
- CSV and GEDCOM import previews for empty trees. The supported GEDCOM subset accepts UTF-8 versions 5.5.1 and 7 and exports version 7. A separate tree copy carries history up to 16 MB to a fresh installation. Members must be invited again.
- English and Russian installation and recovery guides, a reproducible sample gallery and third-party notices for production packages.
- Automated checks for family data, permissions, architecture, interface text, licences, accessibility and keyboard navigation at 360 px.

### Changed

- The branch pages and fan replace the experimental map. Old branch addresses open the corresponding pages.
- A private person page uses a generic tab title. The public example can show an invented name.

### Fixed

- A reader following a history link is directed to a keeper for help. Editors also have access.
- The site has an icon, and `/favicon.ico` no longer returns 404.
- A union whose partners stand apart no longer draws a line that runs into the braces between them. Each partner names the other instead. The invented family no longer marries anybody to a parent of a partner.
- The arrow keys work as soon as the tree opens. The person in the centre takes the focus.
