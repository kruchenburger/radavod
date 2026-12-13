# Design

How Radavod looks and behaves. The values live in `web/app/tokens.ts` and `web/app/theme.ts`; `test/web/tokens.test.ts` keeps the contrast. Words come from `docs/glossary.md` and the catalogs, so this file describes texts and does not set them.

## Idea

The site is set like a book about a family. A person is a line of type, not a card. Curly braces carry kinship, the ink of a surname carries the branch, and one dark line runs through the direct ancestors. Every branch has a page of its own, and all pages together are the map. Nothing decorates: a line on the screen always means something.

## Colors

Use the token, never the value. In styles a token is a variable: `paper` is `--paper`, `onAction` is `--on-action`.

| Token      | Light     | Dark      | For                                                                          |
| ---------- | --------- | --------- | ---------------------------------------------------------------------------- |
| `paper`    | `#faf8f1` | `#201b16` | The page                                                                     |
| `surface`  | `#f2eee3` | `#29231c` | The strip of the chosen person, a page of the map, the span of a life, menus |
| `hover`    | `#e9e4d6` | `#302c25` | Under the pointer                                                            |
| `ink`      | `#211d18` | `#ece5d8` | Text, the direct line, caps of the years strip                               |
| `muted`    | `#615a4e` | `#aca293` | Years, captions, references                                                  |
| `action`   | `#2c5a48` | `#9fcab2` | Buttons, links, the focus ring, the line of today                            |
| `onAction` | `#fdfcf8` | `#14231b` | Text on a filled button                                                      |
| `warning`  | `#8f3a20` | `#e8a98a` | Contradiction, unresolved, a refusal                                         |
| `rule`     | `#8a8172` | `#80776a` | Lines that mean something: kinship, a couple's join, the border of an input  |
| `edge`     | `#cdc5b5` | `#403a31` | Lines that only divide. Never the only sign of anything                      |
| `noBranch` | `#696156` | `#a0978a` | The surname of a person without a branch                                     |

Text is at least 4.5:1 on every background it stands on, meaningful lines at least 3:1. The theme follows the browser until the visitor picks one, and is light where the browser says nothing. The dark theme is warm, never blue.

### Branch inks

Twelve inks, numbered the same way in both themes, so a branch keeps its number when the theme changes. In styles: `--branch-1` to `--branch-12`. Contrast is against `paper` and `surface`.

| No. | Light     | Paper | Surface | Dark      | Paper | Surface |
| --- | --------- | ----- | ------- | --------- | ----- | ------- |
| 1   | `#8f3f33` | 6.75  | 6.19    | `#ecaea3` | 9.07  | 8.25    |
| 2   | `#7f6247` | 5.28  | 4.84    | `#ae8663` | 5.20  | 4.73    |
| 3   | `#634b00` | 7.79  | 7.14    | `#ccad61` | 7.90  | 7.19    |
| 4   | `#885a00` | 5.63  | 5.16    | `#ba985b` | 6.29  | 5.72    |
| 5   | `#455d3e` | 6.84  | 6.27    | `#8ba981` | 6.58  | 5.99    |
| 6   | `#4a7361` | 5.05  | 4.63    | `#679782` | 5.14  | 4.68    |
| 7   | `#216761` | 6.22  | 5.70    | `#4eb0a6` | 6.57  | 5.98    |
| 8   | `#335266` | 7.78  | 7.13    | `#78c1ef` | 8.68  | 7.90    |
| 9   | `#3d69b0` | 5.14  | 4.71    | `#7fa9eb` | 7.14  | 6.49    |
| 10  | `#573e8b` | 8.01  | 7.34    | `#9a8cc4` | 5.63  | 5.12    |
| 11  | `#925494` | 5.04  | 4.62    | `#c993cb` | 6.93  | 6.30    |
| 12  | `#89417e` | 6.33  | 5.80    | `#dab3d2` | 9.24  | 8.41    |

Distance of the closest pair, OKLab times 100: 5.4 light and 5.7 dark for ordinary vision, 4.1 and 4.1 protan, 4.1 and 4.9 deutan, 3.8 and 4.3 tritan. No ink is closer than 19 to the text ink in the light theme and 11 in the dark one, so a surname in small type never passes for plain text.

- These inks can be told apart side by side, not from memory. **The name of the branch stands with every person**, except inside that branch's own page of the map.
- On a surname, a branch name, a head of a page, a bar of the strip. Never as a background.
- New branches take the inks in the order 6, 1, 9, 3, 11, 7, 2, 5, 8, 10, 4, 12.
- From the thirteenth branch on the inks repeat and the head of the page gets a double rule (5 px, `double`). Pages side by side never share an ink.

## Type

Alegreya (variable, upright and italic) for names, headings, dates of events, quotations and references. Alegreya Sans (400 and 500) for the interface, years, captions. Both are served from the installation, cover Russian, Belarusian, Polish, Lithuanian and the old Russian spelling, and ship with their OFL-1.1 text. Figures are old-style, as the fonts have them.

| Role                          | Size, px     | Line height | Face                            |
| ----------------------------- | ------------ | ----------- | ------------------------------- |
| Name of the site, start page  | 72, phone 54 | 1.05        | Alegreya 700                    |
| Name on the person card       | 46, phone 32 | 1.1         | Alegreya 700                    |
| The chosen person in the tree | 37, phone 30 | 1.02        | Alegreya 700                    |
| ... with a double surname     | 30           | 1.02        | Alegreya 700                    |
| Head of a page by branch      | 24           | 1           | Alegreya 700                    |
| Section heading               | 22           | 1.2         | Alegreya italic 400             |
| Event                         | 20           | 1.25        | Alegreya 600                    |
| Person in the tree            | 17           | 1.2         | Alegreya 400, direct line 700   |
| Text of the interface         | 16           | 1.45        | Alegreya Sans 400, stressed 500 |
| Years and branch under a name | 14 to 15     | 1.25        | Alegreya Sans 400, branch 500   |

Nothing a person must read is below 14 px. Headings of rows ("Parents", "Children") are italic, in `muted`, sentence case. No capitals for labels, no letter-spacing except the site name (-0.015em).

## Space and shape

Spacing steps: 4, 8, 12, 20, 32 px (`xs` to `xl`). Page margin 28 px on the desktop, 16 px on the phone. Corners are 3 px on controls and square everywhere else; only the round "+" is round. No shadows, no gradients. A target is at least 44 by 44 px on the phone and 24 px on the desktop.

Widths: the phone is below 720 px (`sm`), the spread needs 1400 px (`lg`). Between them the spread shows one half at a time, ancestors or descendants, with the strip of the chosen person.

## Screen frame

A single row: the name of the family in Alegreya italic, the three views (the pedigree, the tree, all branches) as words underlined when current, then search, language and theme. The language is two marks, RU and EN, the same in both languages. The current one is marked as a chosen word (see States). Each mark is a radio button named by its mark and its language, "RU, Русский". On the phone the views take a second row. Under the tree a running foot lists the branches in their inks with the number of people; the branch of the chosen person is underlined; the foot opens the map.

## The pedigree: the tree around a person

```
 great-grand-    grand-       parents    | the strip |   children      grand-        great-
 parents         parents                 |           |                 children      grandchildren

 Given Surname  ╮
 1822–1891 br.  ├ Given Surname ╮        |           |  ╭ Given Surname ╶ Given Surname
 Given Surname  ╯               │        |           |  │ ⚭ Given Surname
                                ├ Given  |  Given    |  │
 Given Surname  ╮               │ Surname|  Surname  |──┼ Given Surname ╶╮
 Given Surname  ├ Given Surname ╯        ┿  years    |  │               ├ Given Surname
                ╯                        |  branch   |  ╎               ╰ Given Surname
                                         |  siblings |  ╰ Given Surname   (dashes: adopted)
                                         |  ⚭ spouse |
```

- Columns: an entry is 152 px wide, a gap of 34 px holds the brace; the strip is 236 px on `surface`, full height.
- An entry is the given name in `ink` and the surname in its branch ink, then years and the branch. A middle dot stands between the years and the branch, held to the years by a no-break space, because dates told in words would run into the branch; the same dot parts years, a note and a branch wherever they share a line. A spouse is a second entry under the first with ⚭ before it.
- Couples stand on the left of a brace, their child at its tip. On the right the tip is at the couple and every child has an arm.
- Lines: `rule` 1.1 px; adoption and guardianship 1.8 px dashed 5 4; a version of the parents that contradicts the main one 1.4 px dotted 1.4 3.6; the direct line `ink` 2.6 px, and the names on it are 700. The arm to a child on the line is dark, its neighbours stay thin. If the centre is not on the direct line, there is no dark line on the screen. Under the tree a legend explains the lines that are on it.
- Brace: `web/app/brace.ts`, corners of 11 px, less when the arms are short.
- **Pressing a name** puts the person in the centre, pressing the centre opens the card. The "+" beside the chosen person adds a parent, a spouse or a child.
- **Unknown parent**: a place in italic `muted` with a "+". If both are unknown, one place for the two.
- **Repeated ancestor**: the couple is set once, at the first place. At the second a reference says that these are the same parents and gives their given names, and a line runs along the left margin to the couple. On the phone the line runs along the right margin.
- **Partners who stand apart**: a union whose partners stand in other places (a man married to a daughter and later to her mother) has no line, since any way from one to the other crosses the braces between them. Under each partner a reference in italic `muted` names the other and puts that person in the centre. A line of a union never meets the stem of a brace.
- **Several unions**: all spouses stand in the strip, in order of time. Up to two, every union is open. From three on one is open, the rest show the children as one line each with the number of descendants. Every union has a vertical lane of its own, 6 px apart, so children are never ambiguous.
- **Siblings** are a word with a number in the strip. Unfolded, the older ones stand above the person and the younger below, joined by a thin line; spouses and children of siblings stay folded.
- **Long names**: columns never widen. A name breaks between given name and surname, a double surname after the hyphen; the entry grows down.
- **No name**: the words for it in italic. **No years**: the words for it in place of the years. A year that is not known is "?", an approximate one has "about", "before" or "after" before it. Living people have no second year.
- Children stand in order of birth; without a year, last.

### Phone

The same entries as an indented outline, ancestors above and descendants below. One step of indent is 19 px. The years and the branch stand at the right end of the line and drop to a second line when they do not fit. The page opens with the chosen person in the middle. The fan opens as a sheet over the tree.

```
      ┌ Given Surname          1822–1891  Branch
      ├ Given Surname          1828–1899  Branch
    ┌ Given Surname            1851–1918  Branch
  ┌ Given Surname              1880–1949  Branch
  ├ Given Surname              1884–1961  Branch
  Given Surname   (the chosen person, on surface, "+")
  ⚭ Given Surname              1904–1943  Branch
  ├ Given Surname              1931–2004  Branch
  │ ⚭ Given Surname            1934–2011  Branch
  │ └ Given Surname            1961–      Branch
```

## The tree by generations

The family as a relative draws it with a pencil: older generations above, each in a row of its own.

```
        ┌──────────────┐  ┌──────────────┐
        ▌Given Surname │──│Given Surname │
        ▌1845–1905 · Br│  │1847–1929 · Br│
        └──────────────┘┬ └──────────────┘
        ┌───────────────┴──────────┬───────────────────┐
┌─────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│Second wife  │──│ the chosen   │──│ First wife   │  │ Brother      │
└─────────────┘  └──────────────┘  └──────────────┘  └──────────────┘
```

- **Who stands there**: the chosen person, three generations of ancestors by the parents that decide where a person stands, the siblings, two generations of descendants, the partners of all of them, and the other parent of every child. The address names the person; without one it is the person the example begins with.
- **A person is a box**, 176 px wide on the desktop and 148 px on the phone, all boxes of one screen as high as the tallest: the given name in `ink` and the surname in the branch ink (17 px), years and the branch below (14 px), a 3 px rule of the branch ink on the left, a 1 px border of `edge`, square corners, `paper` inside. People of the direct line are set in 700 with a border of `ink`. The chosen person stands in `ink` with the text in `paper`.
- **A couple** stands side by side, joined by a `rule` line at the middle of their height. Two partners of one person stand on either side of them; a line runs over empty room to a partner who stands further off. A partner with somebody between is named under the years, as in the pedigree, and the name leads there.
- **Children** hang from one bar, 28 px above them; the line to the bar leaves the middle of the couple's line, or the bottom of a parent who has no partner of record beside. Bars of different families in one gap lie 6 px apart. Adoption and guardianship are dashed, as in the pedigree.
- **The direct line** is `ink` 2.6 px from a child of the line up to the couple and along the line of a couple on it, whoever is in the centre.
- **relatives-tree** (MIT) says in which row and column every box stands. Everything else, the boxes, texts, lines and keys, is ours. The layout is fed a tree: a family that loops (a man married to the mother of his wife, an ancestor by two lines) has every person once, and the tie that would cross the drawing is left to the pedigree.
- **The window**: the tree scrolls inside its window both ways, the page never sideways. The chosen person stands in the middle of the window however far the family reaches to one side; there is room left around the drawing for it.
- **Pressing a box** puts the person in the centre; pressing the centre opens the card. Under the window stand the legend, links to the pedigree and to all branches of the same person, and the keys.
- **Keys**: the person in the centre takes the focus, as in the pedigree. Up leads to a parent (the one on the direct line first, then the nearest), down to a child (back where up came from), left and right along the row. Enter puts a person in the centre, Backspace goes back. The mark of focus is the tint with the `action` bar, as in the pedigree.
- **Phone**: the same tree with narrower boxes and gaps of 20 and 48 px; the window takes the height of the screen under the frame.

## All branches

The overview opens first. Fan stays alongside it for tracing the ancestors of one person or couple. Open a branch to read its members by generation, then follow By branch to the outline on that page. Older links with a map level, position or branch still open the detailed pages.

### Branch bands

- Set the names in branch ink, Alegreya 700, 22 px on the wide page and 17 px on the phone. Right-align counts. Each person counts once in their own branch. People without a branch share one band. Put the branches of the chosen person's direct line together first, keeping family order within each group.
- Read from the oldest generation at the left. Each connected family starts at one, so two people in the same column can have different dates. Thin the numbers when the scale gets crowded. The band tapers beyond its first and last generations. Its half-width at a generation is 2 px plus 16 px times the square root of that generation's population relative to the fullest single generation of any branch. The curve between counts shows the span. The links read out the occupied generations individually.
- A ringed dot marks the chosen person. Follow their main blood parents through the bands in 3 px of `ink` on a 6 px ground of `paper`. The branch list underlines their branch and the member list sets that same direct line in bold. Multiple links between the same two positions share a stroke.
- Thin arcs join named branches with recorded unions. Hover or focus to bring out those joins and read the count, span and related branches. These facts are also in the accessible names of the links. The SVG is silent.
- The whole band and name form one link at least 44 px high. Arrows move between links, Enter opens and Backspace returns. The phone keeps the same reading direction and a narrower column of names.

[Compare the invented family at two widths in both themes](branches/README.md).

### Keyboard and reading aloud

The person in the centre takes the focus when the tree opens and after every move, so the arrows and Backspace work at once; the focus stays where the visitor put it (the search, a link of the page). It shows no mark until a key is pressed. Focus moves the view with it. Beside the tree a link opens **the branches page by page**, the same people in plain headings and lists. It is complete, so a screen reader never needs the drawing.

## The fan of ancestors

The ancestors of one person, or of a couple, as rings of generations around the centre. Without a choice it shows the couple of the person the direct line begins with, where the branches meet. The two of a couple share the half circle, the first on the left; on the phone one of them has a quarter, the corner of the window.

```
                 Myatliks │          │ Lazdutises
          ╲ ╲ ╲ ╲   ╲      │  ╱   ╱ ╱ ╱
   Kalinens ╲ ╲ ╲ ╲ ╲  ring of great-grandparents ╱ ╱
         ╲ ╲ ╲ ╲ ╲ ╲   ring of grandparents   ╱ ╱ ╱
          ╲  ╲  ╲    parents along the arc   ╱  ╱
           ╲  ╲  ╲  Given      ⚭    Given  ╱  ╱
  ──────────────────  Surname      Surname  ─────────────────
   1810s  1840s  1870s  1900s  1930s  1960s   1960s  1930s ...
```

- Rings: the parents along the arc, 58 px; grandparents to great-great-grandparents outward from the inner edge, 112 px each; two more rings of given names only, 70 px. On the phone every ring reads outward, 130 px, the last two 70 px. A person takes the angle of the known ends of their line, so nobody nobody knows takes room; a parent nobody knows keeps an empty share. Fathers stand on the outer side.
- The words of a cell are the first form that fits: name and years, the name on two lines, the name, the given name with the initial of the surname, the given name; nothing is smaller than 14 px, the fan scrolls instead. A cell too narrow to read and to press (24 px along the middle of the ring, 44 px on the phone) is left out, and so are rings beyond the sixth: the child says that ancestors are not shown, and pressing the child puts them in the centre.
- Parents meet over the outer edge of their child as a bracket, `rule` 1.6 px, `ink` 3 px on the direct line, where the names are 700. Every branch is a spoke: each of its people has a 4 px stripe in its ink on the outer edge of the cell, and its name stands beyond the outermost of them, in its ink. Under every ring stands the decade most of its people were born in.
- A person met again (cousins who married) is named again in a `surface` cell and goes no further.
- Above the fan, "in the centre" offers the person alone, the person with each partner and the partner alone, as words on a line. Pressing a person on the fan puts them in the centre; pressing the centre opens their pedigree. The pedigree has a link to the fan of its chosen person.
- The keys walk it: up to a parent, the one on the direct line first; down to the child; left and right along the ring. Enter puts the person in the centre. One cell at a time is in the order of Tab.

## By branch

Every branch is a page of its own, the pages side by side in one row that scrolls across; on the phone one page fills the window and the next is a swipe away. It is the way through the tree for a screen reader and a keyboard: headings and lists of lists, every name a link.

```
 Lozovens 14   Kalinens 25   Olkhuniches 29          (the branches, in their inks)

 ┌───────────────────┐       ┌───────────────────────┐
 │ Kalinens 25       │       │ Olkhuniches 29        │
 │ Given Surname     │       │ Given Surname         │
 │ ⚭ Given Surname   │       │ ⚭ Given Surname       │
 │ ├ Given Surname   │       │ ┃ Given Surname       │
 │ └ Given, see Olkh.├───┐   │ ┗ Given Surname       │
 └───────────────────┘   └───┼─⚭ Given Surname       │
                             └───────────────────────┘
```

- A page is `surface`, 372 px wide, with the head of the map: the name of the branch in its ink, the number of people, a 2 px rule. The pages stand 64 px apart. Above them the names of the branches in their inks lead to the pages; they keep to the top of the window.
- Who stands where is the map's: a person once, on the page of the couple, and a reference in the birth family that leads to them. A couple whose parents are elsewhere has the reference to the parents above it.
- An entry is the name and the years at the right end of its line, and the branch when it differs from the page. A partner stands under the person with ⚭; the children of a union stand one step (19 px) in under that partner, the children of the person alone under the person. Children stand by birth.
- Lines: the trunk of a family runs down the left of its children and turns to each, `rule` 1.1 px. Down to the child on the direct line the trunk is `ink` 2.6 px and the names on the line are 700. A tie by adoption or guardianship turns in dashes, another version in dots.
- **Between pages only the direct line is drawn**, on a window wider than a phone. It leaves its reference on the side of the page it goes to and always comes in from the left, where the outline is. Into the next page it crosses the gutter between them; within a page it runs in the gutter on the left; further it goes up to a rail over the pages, along it and down the gutter left of its page. Lines in one gutter keep 8 px apart. The pages stand in the order the direct line goes through them, beginning with the page of the person the line begins with, so that most of it crosses one gutter only.
- The chosen person is set in `paper` on `ink`, and the pages open with that person in the window. Pressing a name chooses the person; pressing a reference chooses the person it names, on their page.
- On the phone a name is a target 44 px high, and the line of a family turns at the middle of it.
- A name or a reference with the focus has the tint and the bar of the tree (see States), under the lines of the outline.

## The person card

From top to bottom: back to the tree, the name with the surname in its ink, years, name at birth, branch, the direct line; the actions on the right. Then the strip of years over the full width. Then three columns: life (date, event, place), sources in the margin beside their event, names and siblings. Below 1400 px the side column goes under the life. On the phone everything is one column, the source under its event with a 2 px rule on the left.

**Certainty** has a shape and a word, never colour alone: confirmed is a full disc, one source a half disc, hypothesis a dashed ring, contradiction two facing halves, unresolved a ring with a bar. Contradiction and unresolved are in `warning`, with the margin rule in the same colour.

### The strip of years

The person first, 9 px high, with the span of the life as `surface` down through all rows; then parents, unions and children, 4.5 px high, in branch inks, names above the bars. Years of the events are dots on the person's bar.

| What is known        | How it is drawn                                            |
| -------------------- | ---------------------------------------------------------- |
| A year               | The bar ends with a cap in `ink`                           |
| About a year         | Three years of dashes at that end, no cap                  |
| Two sources disagree | Dashes between the two years, no cap, "?" after the year   |
| One end unknown      | The bar stops at the last known event with "?", no cap     |
| Living               | The bar runs to the line of today, no cap                  |
| Nothing              | No bar, the words for it at the start of the person's life |
| Before the scale     | An arrow on the edge                                       |

Under the strip a legend explains the cap, the dashes and the "?". Adoption is a dot on the child's bar.

## Other screens

- **Start, sign-in, invitation**: two halves. Left, on `surface`, the blank pedigree: lines without names, braces, the direct line. Right, the words and one filled button. Nothing about the family is shown before a sign-in except what the invitation itself says.
- **Members and account**: under the frame, one column of type, as the list of a family book. A member is a name in Alegreya and a role in `muted`; a keeper sees their passkeys and linked browser under each, and the buttons for what a keeper does. A destructive step shows its cost beside the button that takes it and asks once more. A link to send is shown once, in a field to copy.
- **Import of a table**: for keepers, a word in the head of the members' pages. One column of type: what the file must be, the file chosen with the browser's own control; then what will be added as counts, everybody in a list that opens, every problem with its row under a rule in `warning`, and the filled button with what it costs beside it.
- **Invitation**: once the link has said the name of the family, it stands at the tip of the direct line of the blank pedigree, in Alegreya italic, as if just written in.
- **Empty family**: the blank pedigree without a fill, then two ways: the first person (a name, or the mark that it is unknown) and a file.
- **Icon**: a small blank pedigree on `paper`, square: a thin line and a thick one joined by a brace to a thick line. In a dark browser it uses the dark tokens. It is `/favicon.svg`; `/favicon.ico` redirects there.
- **Example**: where the installation allows it, the start page opens an invented family. A row above the header carries the mark in an outlined label, one sentence and a link to leave. The row is on every screen of the example; in the sheet of the map on the phone the mark stands beside the heading.

## States

- Focus: 2 px `action` outline, 2 px away. Never removed, never clipped.
- Focus on an entry of the tree, reached by the arrow keys on any width, on a name or a reference of the pages by branch, reached by Tab, and on a cell of the fan: no outline. A tint of `hover` under the entry, 4 px beyond it above and below, 6 px to the right and 8 px to the left, corners of 3 px, with a 3 px bar of `action` on its left edge. A cell of the fan is the tint itself, with the bar on its inner edge; the centre has it on the base line. It lies under the lines and the text, so it covers, clips and moves nothing, and the sheet keeps room for it beside the outer columns; the bar keeps 3:1 against `paper`, `surface` and `hover` in both themes. Only the keys show it (`:focus-visible`), never a press of the mouse. Where the system forces its own colours, the plain outline comes back.
- Backspace: one step back inside the app on every screen, the person before in the centre or the screen before, so the tree can be walked by the keys alone. Never while somebody types (a field, a list to choose from, editable text, a composition in progress), never with a modifier, never for a key a screen already took. On the first page of a visit, or one reached from another site, it does nothing: it never leaves the site. The hint under the tree names it.
- Hover: `hover` under a control, an underline for a name.
- Filled button for the one main action of a screen, outlined for the rest. Disabled is `muted` text and a sentence that says why.
- Loading keeps the last picture and says so in words. An error stands where the content would be, with the reason and the way out.
- Choice among a few words (language, theme, zoom): words on a line, the chosen one 500 with a 2 px underline.

## Motion

- Changing the centre moves the names to their new places in 240 ms, `ease-out`, by `transform` only; new lines fade in over 120 ms after that. A new press interrupts the movement from where it is.
- Zooming with a button takes 200 ms. Dragging and pinching follow the finger and do not fire a press.
- Nothing moves on its own: no entrance, no loop, no parallax.
- With `prefers-reduced-motion` everything changes at once.

## Forbidden

- Coats of arms, parchment, vignettes, fake ageing, ornament, portraits made up for people without a photograph.
- Shadows, borders around people outside the tree by generations, coloured fills behind branch names, colour as the only sign of anything.
- A line over a person, a person twice on one screen, a guessed year drawn as a known one.
- Fonts, pictures or scripts from another site.
- Text in an image or a drawing that the catalogs do not know.
