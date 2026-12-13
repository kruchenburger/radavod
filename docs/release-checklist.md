# Release candidate checklist

Use invented records throughout. Record the tested commit, date and result of each check. Leave the candidate unpublished until the owner approves it.

- [ ] **Candidate.** Confirm the intended commit on `main` has passed CI. Compare `package.json` and the [changelog](../CHANGELOG.md). Check that the [third-party notices](../NOTICE) match the installed dependencies.
- [ ] **Clean account.** Follow the [English](self-deploy.md) or [Russian](self-deploy.ru.md) guide from a fresh checkout. Use a new Worker and hostname. Set `APP_VERSION` to `1.0.0-rc.1`. Verify HTTPS, both objects in `/health`, passkey setup and sign-in. Check that the public example can be disabled and signed-out requests cannot read the tree.
- [ ] **Family workflow.** Invite a reader and an editor. Check keyboard navigation on a phone in both languages and passkeys on a physical device. Add a relative and a sourced date, undo a change and restore it. Review GEDCOM omissions before import and export.
- [ ] **Recovery.** Download a copy and keep it in encrypted storage. Restore it to a second, empty installation. Compare people, links, sources, trash and previous versions. Verify that old credentials do not open the new site and invite a member again. Confirm a permanently erased person stays absent from a newer copy.
- [ ] **Test stand.** Confirm deployment automation is available and the intended revision is running. Check the version, sign-in, permissions and persistence across an update. Verify how to recover if an update fails. Record any account or billing blocker privately.
- [ ] **Owner decision.** Review the tested limits, remaining issues and public documentation. Decide separately on tagging, publication and any catalogue submission.
