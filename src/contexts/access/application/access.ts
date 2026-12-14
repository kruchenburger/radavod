import { isId, type MemberId, type PersonId } from "../../../kernel/id";
import { type Duplicate, type Missing, missing } from "../../../kernel/refusal";
import type { Result } from "../../../kernel/result";
import {
  addCredential,
  addPasskey,
  provers,
  type Credential,
  type CredentialError,
  type NewCredential,
  revokeCredential,
} from "../domain/credential";
import {
  type Challenge,
  type Expired,
  openChallenge,
  type Purpose,
  takeChallenge,
} from "../domain/challenge";
import {
  type Invitation,
  invite,
  isNameOptional,
  liveInvitation,
  maySetUp,
  newcomerOf,
  type MemberLink,
  memberLink,
  redeem,
  type RedeemError,
  revokeInvitation,
  type SetUp,
  setUp,
} from "../domain/invitation";
import {
  allowed,
  type Change,
  isLive,
  changeRole,
  deleteAccount,
  type Forbidden,
  type PasskeyRequired,
  isSetUp,
  keepsAKeeper,
  type LastKeeper,
  lastKeeper,
  type Member,
  type NewMember,
  revokeMember,
  type NameRequired,
  rename,
  withoutPeople,
} from "../domain/member";
import type { NicknamesSpent } from "../domain/nickname";
import { can, type Role } from "../domain/rights";
import {
  devices,
  revokeSession,
  type Signed,
  signIn,
  signOut,
  slide,
  type StaleCounter,
} from "../domain/session";
import {
  allowance,
  type Limit,
  longestWindow,
  type RateLimited,
  windowStart,
} from "../domain/limits";
import { countryOf, type LogEntry } from "../domain/log";
import type { AccessStore } from "./ports";

/** What a member saw: "member/<id>" and its version, 0 for one not there. */
export type Expected = Record<string, number>;

export type StaleVersion = { code: "stale-version"; aggregate: string; current: number };
/** A version of something that is not a member. */
export type UnknownAggregate = { code: "unknown-aggregate"; aggregate: string };

export type AccessError =
  | RateLimited
  | Forbidden
  | PasskeyRequired
  | LastKeeper
  | SetUp
  | Missing
  | Duplicate
  | CredentialError
  | RedeemError
  | Expired
  | StaleCounter
  | NameRequired
  | NicknamesSpent;

/**
 * A live invitation as it is opened: whether whom it lets in may link a browser, and may join without
 * writing a name.
 */
export type Inspected = Invitation & { canLink: boolean; nameOptional: boolean };

/** A member as they see themselves. */
export type Account = {
  sessions: ReturnType<typeof devices>;
  member: Omit<Member, "version">;
  credentials: Omit<Credential, "publicKey" | "counter">[];
  /** A member may add a first passkey or prove an existing one to add another. */
  canAddPasskey: boolean;
};

/** The members as one of them sees them. */
export type Roster = {
  members: (Pick<Member, "id" | "name" | "nickname" | "role"> &
    Partial<Member> & {
      sessions?: ReturnType<typeof devices>;
      credentials?: Omit<Credential, "publicKey" | "counter">[];
    })[];
  invitations?: Omit<Invitation, "hash">[];
};

/** A step of signing in as it begins. */
export type NewChallenge = Parameters<typeof openChallenge>[0];

/**
 * Members, invitations, credentials and sessions of a family. A command that is refused or changes
 * nothing is not stored, and none leaves a set-up family without a keeper who can sign in.
 */
export interface Access {
  isSetUp(): boolean;
  member(id: MemberId): Member | null;
  members(): Member[];
  credentialsOf(id: MemberId): Credential[];
  setUp(input: {
    member: NewMember;
    credential: NewCredential;
    now: number;
    /** The hash of the setup code: a new one lets in one more keeper, each only once. */
    code: string;
    /** The name of the family, kept when it is set up first. */
    family?: string;
  }): Result<Change, AccessError>;
  /** The name of the family, null until it is set up. */
  family(): string | null;
  /** A live credential, with what checks a signature by it. */
  credential(id: string): Credential | null;
  invitation(id: string): Invitation | null;
  /** Whether a setup code, by its hash, may still let a keeper in. */
  maySetUp(code: string): boolean;
  /** Who a live invitation lets in. */
  newcomer(
    hash: string,
    now: number,
    fresh: { id: MemberId; name?: string | undefined },
  ): Result<NewMember, AccessError>;
  /** The passkeys of an account that may prove it, to add one more. */
  provers(id: MemberId): Result<string[], AccessError>;
  /** A member's own account: who they are and what they sign in with, without keys. */
  account(id: MemberId, now: number, current: string): Result<Account, AccessError>;
  /** The members as a member may see them: names for all, credentials and invitations for keepers. */
  roster(by: MemberId, now: number, current: string): Result<Roster, AccessError>;
  /** What a live invitation is, without spending it, and whether whom it lets in may link a browser. */
  inspect(hash: string, now: number): Result<Inspected, AccessError>;
  /** Begins a step of signing in. */
  openChallenge(input: NewChallenge, now: number): void;
  /** Ends a step of signing in: it is answered once, whatever the answer. */
  takeChallenge<P extends Purpose>(
    hash: string,
    purpose: P,
    now: number,
  ): Result<Extract<Challenge, { purpose: P }>, AccessError>;
  invite(
    by: MemberId,
    input: {
      id: string;
      hash: string;
      role: Role;
      person: PersonId | null;
      now: number;
      /** What to call whom the link lets in; without it, a nickname nobody in the family has. */
      name?: string | null;
      /** A random number made outside, to pick the nickname. */
      seed: number;
    },
  ): Result<Change, AccessError>;
  /** A member writes the name they go by, in place of a nickname or of the old name. */
  rename(id: MemberId, name: string): Result<Change, AccessError>;
  signInLink(by: MemberId, input: MemberLink, days?: number): Result<Change, AccessError>;
  recover(
    by: MemberId,
    input: { id: string; hash: string; member: MemberId; now: number },
  ): Result<Change, AccessError>;
  revokeInvitation(by: MemberId, id: string): Result<Change, AccessError>;
  /** Spends an invitation: a new member, or a credential of the account it recovers. */
  redeem(input: {
    hash: string;
    now: number;
    member?: NewMember;
    credential: NewCredential;
  }): Result<MemberId, AccessError>;
  addCredential(id: MemberId, credential: NewCredential, now: number): Result<Change, AccessError>;
  /** One more passkey, proven by a passkey of the same account just now. */
  addPasskey(
    id: MemberId,
    credential: NewCredential,
    now: number,
    proof?: { credential: string; counter: number },
  ): Result<Change, AccessError>;
  revokeCredential(by: MemberId, id: string, now: number): Result<Change, AccessError>;
  changeRole(by: MemberId, id: MemberId, role: Role, now: number): Result<Change, AccessError>;
  revoke(by: MemberId, id: MemberId, now: number): Result<Change, AccessError>;
  deleteAccount(id: MemberId): Result<Change, AccessError>;
  /** A sign-in, written in the log with the country it came from, if any. */
  revokeSession(by: MemberId, member: MemberId, id: string): Result<Change, AccessError>;
  signIn(input: {
    label?: string;
    hash: string;
    credential: string;
    now: number;
    country?: unknown;
    counter?: number;
  }): Result<Change, AccessError>;
  /** Who a session is, its end moved on; null for one that is over. */
  session(hash: string, now: number): Signed | null;
  signOut(hash: string): Result<Change, AccessError>;
  /**
   * Counts a try of a key, an address by its hash; one too many is refused with when to try again.
   * Invitations and recovery links count themselves.
   */
  attempt(limit: Exclude<Limit, "invite">, key: string, now: number): Result<null, RateLimited>;
  /** The sign-in log, for a keeper. */
  log(by: MemberId): Result<LogEntry[], AccessError>;
  /** People erased from the tree are tied to no member and no invitation. */
  forget(people: readonly PersonId[]): void;
  /** The first version a member saw that is not the one kept, or null. */
  stale(expected: Expected): StaleVersion | UnknownAggregate | null;
  /** Takes away what is over. */
  clean(now: number): void;
  /** Whether anything is kept that will be over some day. */
  isWaiting(): boolean;
}

export function accessOver(store: AccessStore): Access {
  const saved = <E extends { code: string }>(
    result: Result<Change, E>,
  ): Result<Change, E | LastKeeper> => {
    if (!result.ok || result.value.length === 0) return result;
    if (!keepsAKeeper(store, result.value)) return lastKeeper;
    store.save(result.value);
    return result;
  };
  const issue = (by: MemberId, now: number, make: () => Result<Change, AccessError>) => {
    const room = allowance("invite", store.triesOf("invite", by, windowStart("invite", now)), now);
    if (!room.ok) return room;
    const done = saved(make());
    if (done.ok) store.tried("invite", by, now);
    return done;
  };
  return {
    isSetUp: () => isSetUp(store),
    member: (id) => store.member(id),
    members: () => store.members(),
    credentialsOf: (id) => store.credentialsOf(id),
    family: () => store.family()?.name ?? null,
    credential(id) {
      const found = store.credential(id);
      return isLive(found) ? found : null;
    },
    invitation: (id) => store.invitation(id),
    maySetUp: (code) => maySetUp(store, code),
    newcomer(hash, now, fresh) {
      const live = liveInvitation(store, hash, now);
      if (!live.ok) return live;
      const member = newcomerOf(store, live.value, fresh);
      return member === null ? missing("member") : { ok: true, value: member };
    },
    provers: (id) => provers(store, id),
    account(id, now, current) {
      const self = allowed(store, id, "own-account");
      if (!self.ok) return self;
      const { version: _version, ...member } = self.value;
      const credentials = store
        .credentialsOf(id)
        .filter((one) => isLive(one))
        .map(({ publicKey: _key, counter: _counter, ...credential }) => credential);
      const canAddPasskey = true;
      return {
        ok: true,
        value: { member, credentials, canAddPasskey, sessions: devices(store, id, now, current) },
      };
    },
    roster(by, now, current) {
      const reader = allowed(store, by, "see-members");
      if (!reader.ok) return reader;
      const members = store.members();
      if (!can(reader.value.role, "manage-members")) {
        const names = members
          .filter((one) => isLive(one))
          .map(({ id, name, nickname, role }) => ({ id, name, nickname, role }));
        return { ok: true, value: { members: names } };
      }
      return {
        ok: true,
        value: {
          members: members.map((one) => ({
            ...one,
            sessions: devices(store, one.id, now, current),
            credentials: store
              .credentialsOf(one.id)
              .filter((credential) => isLive(credential))
              .map(({ publicKey: _key, counter: _counter, ...credential }) => credential),
          })),
          invitations: store.invitations().map(({ hash: _hash, ...one }) => one),
        },
      };
    },
    inspect(hash, now) {
      const live = liveInvitation(store, hash, now);
      return live.ok
        ? {
            ok: true,
            value: {
              ...live.value,
              canLink: true,
              nameOptional: isNameOptional(store, live.value),
            },
          }
        : live;
    },
    openChallenge: (input, now) => store.save(openChallenge(input, now)),
    takeChallenge(hash, purpose, now) {
      const { change, taken } = takeChallenge(store, hash, purpose, now);
      if (change.length > 0) store.save(change);
      return taken;
    },
    setUp: (input) => saved(setUp(store, input)),
    invite: (by, input) => issue(by, input.now, () => invite(store, by, input)),
    signInLink: (by, input, days) =>
      issue(by, input.now, () => memberLink(store, by, input, "sign-in", days)),
    rename: (id, name) => saved(rename(store, id, name)),
    recover(by, input) {
      const done = issue(by, input.now, () => memberLink(store, by, input, "recovery"));
      if (done.ok) {
        const { member, now: at } = input;
        store.log({ at, kind: "recovery", member, credential: null, by, country: null });
      }
      return done;
    },
    revokeInvitation: (by, id) => saved(revokeInvitation(store, by, id)),
    redeem(input) {
      const redeemed = redeem(store, input);
      if (!redeemed.ok) return redeemed;
      const done = saved<AccessError>({ ok: true, value: redeemed.value.change });
      return done.ok ? { ok: true, value: redeemed.value.member } : done;
    },
    addCredential: (id, credential, now) => saved(addCredential(store, id, credential, now)),
    addPasskey: (id, credential, now, proof) =>
      saved(addPasskey(store, id, credential, now, proof)),
    revokeCredential: (by, id, now) => saved(revokeCredential(store, by, id, now)),
    changeRole: (by, id, role) => saved(changeRole(store, by, id, role)),
    revoke: (by, id, now) => saved(revokeMember(store, by, id, now)),
    deleteAccount: (id) => saved(deleteAccount(store, id)),
    revokeSession: (by, member, id) => saved(revokeSession(store, by, member, id)),
    signIn(input) {
      const done = saved(signIn(store, { ...input, id: store.sessionId() }));
      const member = store.credential(input.credential)?.member;
      if (done.ok && member !== undefined) {
        const { now: at, credential, country } = input;
        store.log({
          at,
          kind: "sign-in",
          member,
          credential,
          by: null,
          country: countryOf(country),
        });
      }
      return done;
    },
    session(hash, now) {
      const live = slide(store, hash, now);
      if (live === null) return null;
      if (live.change.length > 0) store.save(live.change);
      return live.signed;
    },
    signOut: (hash) => saved(signOut(store, hash)),
    attempt(limit, key, now) {
      const room = allowance(limit, store.triesOf(limit, key, windowStart(limit, now)), now);
      if (room.ok) store.tried(limit, key, now);
      return room;
    },
    log(by) {
      const keeper = allowed(store, by, "manage-members");
      return keeper.ok ? { ok: true, value: store.logged() } : keeper;
    },
    forget(people) {
      const change = withoutPeople(store, people);
      if (change.length > 0) store.save(change);
    },
    stale(expected) {
      for (const [aggregate, seen] of Object.entries(expected)) {
        const [kind, id, more] = aggregate.split("/");
        if (kind !== "member" || more !== undefined || !isId("member", id)) {
          return { code: "unknown-aggregate", aggregate };
        }
        const current = store.member(id)?.version ?? 0;
        if (current !== seen) return { code: "stale-version", aggregate, current };
      }
      return null;
    },
    clean: (now) => store.clean(now, now - longestWindow),
    isWaiting: () => store.isWaiting(),
  };
}
