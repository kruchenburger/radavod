import { recordFinding } from "../scenarios/finding";
import type { Finding } from "../shared/finding";
import { researchDetails } from "../scenarios/research";
import type { ResearchQuery, ResearchPolicy } from "../shared/research";
import { researchSearch } from "./research-search";
import { DurableObject } from "cloudflare:workers";
import { migrate } from "../contexts/history";
import { writePerson } from "../scenarios/write-person";
import type { WritePersonInput } from "../shared/people";
import { recordsOf, recordDate } from "../scenarios/records";
import type { RecordInput } from "../shared/records";
import type { MemberId, PersonId } from "../kernel/id";
import type { Result } from "../kernel/result";
import { exportGedcom } from "../scenarios/export-gedcom";
import { type ImportTableError, importTable, importGedcom } from "../scenarios/import-table";
import { restoreTo } from "../scenarios/restore-to";
import { undo } from "../scenarios/undo";
import type { HistoryInput } from "../shared/history";
import { snapshotOf } from "../shared/snapshot";
import { placesAtEvents } from "../scenarios/places-at-events";
import { writePlace } from "../scenarios/write-place";
import type { PlaceInput } from "../shared/place-input";
import { peopleInTrash, trash, restore, previewRestore } from "../scenarios/trash";
import type { TrashInput } from "../shared/trash";
import { eraseForever, type Ledger } from "../scenarios/erase";
import { treeCopy, restoreCopy } from "../scenarios/copy";
import { parseCopy, copyLimit } from "../shared/copy";

import { type Changes, type Packed, snapshotsOf, type TreeSnapshots } from "../scenarios/snapshot";
import { type UnitOfWork, unitOfWork } from "../scenarios/unit-of-work";
import { type Versions, versionsOf } from "../scenarios/versions";
import type { TablePreview } from "../shared/exchange";
import type { Env } from "./env";
import { steps } from "./schema";
import { newId } from "./secrets";
import { FAMILY_ID, stubFor } from "./stub";

/** Edits come in bursts: the snapshot is made once the tree has been still this long. */
const stillFor = 2_000;

/** Every context but access, in one database. */
export class FamilyTree extends DurableObject<Env> {
  /** Scenarios run here. A property of an instance is not a method anybody can call from outside. */
  protected readonly unitOfWork: UnitOfWork;
  protected readonly versions: Versions;
  protected readonly ledger: Ledger;
  protected readonly snapshots: TreeSnapshots;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    migrate(ctx.storage, steps);
    // Each edit puts the alarm off, so a burst of them makes one snapshot.
    this.unitOfWork = unitOfWork(
      ctx.storage,
      () => void ctx.storage.setAlarm(Date.now() + stillFor),
    );
    this.versions = versionsOf(ctx.storage, this.unitOfWork);
    this.snapshots = snapshotsOf(ctx.storage, this.unitOfWork);
    const access = () => stubFor(env.ACCESS, FAMILY_ID, env);
    this.ledger = { remember: (ids) => access().remember(ids), all: () => access().erased() };
  }

  research(policy: ResearchPolicy, query: ResearchQuery) {
    const epoch = this.versions.epoch();
    return this.unitOfWork.read((c) => researchDetails(c, policy, epoch, query));
  }

  searchResearch(policy: { year: number; includeLiving: boolean }, input: unknown) {
    const epoch = this.versions.epoch();
    return this.unitOfWork.read((c) =>
      researchSearch(
        snapshotOf(c.history.state(), { version: c.history.last(), epoch }),
        policy,
        input,
      ),
    );
  }

  ping(): "ok" {
    return "ok";
  }

  /** The tree as the browser gets it. A snapshot the tree is past is made anew first. */
  snapshot(): Promise<Packed> {
    return this.snapshots.snapshot();
  }

  /** What a client with the snapshot of a version must ask for again, or "reload". */
  changesSince(version: number, epoch: string): Changes | "reload" {
    return this.snapshots.changesSince(version, epoch);
  }

  changePerson(input: WritePersonInput, actor: MemberId, now: number) {
    if (this.versions.epoch() !== input.epoch)
      return { ok: false, error: { code: "stale-version" } } as const;
    const result = this.unitOfWork.run(
      { actor, now, scenario: "person-" + input.action, expected: {} },
      (c) => writePerson(c, input, newId),
    );
    return result.ok ? ({ ok: true, value: result.value.value } as const) : result;
  }

  places() {
    const epoch = this.versions.epoch();
    return this.unitOfWork.read((c) => ({
      epoch,
      version: c.history.last(),
      ...placesAtEvents(c.history.state()),
    }));
  }

  changePlace(input: PlaceInput, actor: MemberId, now: number) {
    if (this.versions.epoch() !== input.epoch)
      return { ok: false, error: { code: "stale-version" } } as const;
    const result = this.unitOfWork.run(
      { actor, now, scenario: "place-" + input.action, expected: {} },
      (c) => writePlace(c, input, newId),
    );
    return result.ok
      ? ({ ok: true } as const)
      : ({ ok: false, error: { code: result.error.code } } as const);
  }

  records(person: PersonId) {
    return this.unitOfWork.read((c) => recordsOf(c, person));
  }

  finding(input: Finding, policy: ResearchPolicy, actor: MemberId, now: number) {
    if (this.versions.epoch() !== input.epoch) return { error: "stale-version" };
    const scenario = input.kind === "note" ? "claude-note" : "claude-finding";
    const result = this.unitOfWork.run({ actor, now, scenario, expected: {} }, (c) =>
      recordFinding(c, policy, input, newId),
    );
    return result.ok
      ? { version: input.version + 1, certainty: "hypothesis" }
      : { error: result.error.code };
  }

  record(input: RecordInput, actor: MemberId, now: number) {
    if (this.versions.epoch() !== input.epoch)
      return { ok: false, error: { code: "stale-version" } } as const;
    const result = this.unitOfWork.run(
      { actor, now, scenario: "record-" + input.kind, expected: {} },
      (c) => recordDate(c, input, newId),
    );
    return result.ok
      ? ({ ok: true } as const)
      : ({ ok: false, error: { code: result.error.code } } as const);
  }

  /** What a family table would add to the tree. Nothing is written. */
  previewTable(text: string): Result<TablePreview, ImportTableError> {
    return this.unitOfWork.preview((c) => importTable(c, text, newId));
  }

  /** Adds a family table to a tree without people, as one entry of the journal. */
  importTable(
    text: string,
    actor: MemberId,
    now: number,
  ): Result<TablePreview, ImportTableError | { code: "stale-version" }> {
    const done = this.unitOfWork.run({ actor, now, scenario: "import-table", expected: {} }, (c) =>
      importTable(c, text, newId),
    );
    // The aggregates it changed are thousands: the browser asks the tree again.
    return done.ok ? { ok: true, value: done.value.value } : done;
  }

  gedcom() {
    const epoch = this.versions.epoch();
    return this.unitOfWork.read((c) =>
      exportGedcom(snapshotOf(c.history.state(), { version: c.history.last(), epoch }), c),
    );
  }

  loadGedcom(text: string, actor: MemberId, now: number, preview: boolean) {
    if (preview) return this.unitOfWork.preview((c) => importGedcom(c, text, newId));
    const done = this.unitOfWork.run({ actor, now, scenario: "import-gedcom", expected: {} }, (c) =>
      importGedcom(c, text, newId),
    );
    return done.ok ? ({ ok: true, value: done.value.value } as const) : done;
  }

  historyPage(before: number | undefined) {
    const version = this.unitOfWork.read((c) => c.history.last());
    const entries = this.versions
      .entries({ before: before ?? version + 1, limit: 25 })
      .map(({ number, at, scenario, title }) => ({ number, at, scenario, title }));
    return { epoch: this.versions.epoch(), version, entries };
  }

  async previewVersion(input: HistoryInput) {
    if (!this.#isCurrent(input)) return null;
    const state = await this.versions.at(input.target);
    if (!state || !this.#isCurrent(input)) return null;
    return snapshotOf(state, { version: input.target, epoch: input.epoch });
  }

  #isCurrent(input: HistoryInput | TrashInput) {
    return (
      this.versions.epoch() === input.epoch &&
      this.unitOfWork.read((c) => c.history.last()) === input.version
    );
  }

  changeHistory(action: "undo" | "restore", input: HistoryInput, actor: MemberId, now: number) {
    if (!this.#isCurrent(input)) return { ok: false, error: { code: "stale-version" } } as const;
    const run = action === "undo" ? undo : restoreTo;
    const result = this.unitOfWork.run<object, { code: string }>(
      { actor, now, scenario: action, expected: {} },
      (c) => run(c, input.target),
    );
    return result.ok
      ? ({ ok: true } as const)
      : ({ ok: false, error: { code: result.error.code } } as const);
  }

  trashPage() {
    return this.unitOfWork.read((c) => ({
      epoch: this.versions.epoch(),
      version: c.history.last(),
      people: peopleInTrash(c),
    }));
  }

  async changeTrash(
    action: "move" | "preview" | "restore" | "erase",
    input: TrashInput,
    actor: MemberId,
    now: number,
  ) {
    const stale = { ok: false, error: { code: "stale-version" } } as const;
    const id = input.person;
    const unit = this.unitOfWork;
    if (action === "erase") {
      // Keep the checked trash entry stable while the access object records the erasure.
      return this.ctx.blockConcurrencyWhile(async () => {
        if (!this.#isCurrent(input)) return stale;
        if (!unit.read((c) => c.history.trash.get(id)))
          return { ok: false, error: { code: "missing" } } as const;
        const result = await eraseForever(this.ledger, unit, { actor, now }, id, () =>
          newId("event"),
        );
        return result.ok
          ? ({ ok: true, value: { mentions: result.value.mentions.length } } as const)
          : result;
      });
    }
    if (!this.#isCurrent(input)) return stale;
    if (action === "preview") {
      const result = previewRestore(unit, id);
      if (!result.ok) return result;
      const plan = result.value;
      return {
        ok: true,
        value: {
          dropped: plan.dropped.length,
          waiting: plan.waiting.length,
          variants: plan.becomeVersions.length,
        },
      } as const;
    }
    const result = unit.run<object, { code: string }>(
      { actor, now, scenario: "trash-" + action, expected: {} },
      (c) => (action === "move" ? trash(c, id, { actor, now }) : restore(c, id)),
    );
    return result.ok ? ({ ok: true, value: null } as const) : result;
  }

  copy() {
    return this.unitOfWork.read((c) => c.history.last()) === 0
      ? null
      : JSON.stringify(treeCopy(this.unitOfWork, this.versions));
  }

  async loadCopy(text: string) {
    if (text.length > copyLimit) return "too-large";
    const copy = parseCopy(text);
    if (!copy) return "invalid-copy";
    if ((await this.ledger.all()).length) return "tree-not-empty";
    return restoreCopy(this.ctx.storage, copy, () => newId("member"));
  }

  /** Makes the snapshot after edits, so that opening the tree only reads it. */
  override async alarm(): Promise<void> {
    await this.snapshots.snapshot();
  }
}
