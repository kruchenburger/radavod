# First release

A family should be able to leave a paid tree service, keep working together on its own Cloudflare account and take its records with it again. The release test is to do the following with invented people.

1. **Read the family tree.** Sign in, import a table and find a relative in the same views as the example. Follow a private link on a phone. Check that signing out closes access and that the public example never loads family records.
2. **Build a tree together.** Start with one person or import. Invite a reader and an editor. Add relatives, correct names, record events and cite sources. Check permissions on the server and handle conflicting edits without silently losing work.
3. **Recover from mistakes.** Inspect an earlier version, undo an edit and restore a person from the trash. Explain permanent erasure before confirmation and check that history cannot bring the person back.
4. **Move the records.** Preview a GEDCOM import and report what cannot travel through GEDCOM on export. Restore a full tree copy with its history into an empty installation. Compare the result and invite members again. Sign-in credentials stay behind.
5. **Run an independent copy.** Follow the English or Russian guide from a fresh checkout through setup, updates and recovery. Verify the guide on a clean account before recommending the release. Publish the tested limits and link the example from both READMEs.

Each step ships in small reviewed changes with automated checks. The release also needs a keyboard and narrow-screen walkthrough in both languages. Maps, public archive search and automated deployment can wait until families can complete these tasks.

## Stage 2: places and maps

Start on a relative's card, find every place in their life and follow their branch across the years.

1. **Keep one place through changes of name.** `places` already owns names by language and period, historical affiliations and optional coordinates. Keep the link on the event in `life`. Read the name and affiliation at the event date, so the same town can appear differently in 1890 and 1990. Show all events on the card, including variants and undated records. Keep “somewhere near Minsk” as written, without inventing a point.
2. **Enter a place with an event.** Search the family's own names, reuse or edit a shared place, type coordinates or pick a point on the map. Show who else uses a place before changing it. Journal the edit with the event. Test undo, restoration from trash and permanent erasure through history, removing places unique to the erased person and preserving shared ones.
3. **Explore a period.** Filter by branch and a year range slider. Distinguish residences from other events. Draw dated stops in order for one person or for each person in a branch. Lines show a sequence, never a known route. Keep uncertain order, missing points and undated events visible in a list. Try the views with invented settlements and journeys in the example.
4. **Keep the map optional.** Load MapLibre GL only on demand. Offer [OpenFreeMap](https://openfreemap.org/) without an account or key and let the installer change the tile URL. Explain viewport requests before loading tiles. Keep family overlays local. Record terms and attribution in NOTICE and the guides. Check keyboard use, both themes and both languages at 360 px, including without tiles.
5. **Take places along.** Preview GEDCOM event `PLAC` and `MAP` coordinates, export the name at the time and report losses such as other names and periods. Check round trips and full copies.

Leave out external geocoding, automatic guesses about where people lived, street routes and historical border reconstruction.
