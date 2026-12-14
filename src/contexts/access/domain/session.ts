import { writes } from "../../../kernel/change";
import type { MemberId, PersonId } from "../../../kernel/id";
import { type Duplicate, duplicate, type Missing, missing } from "../../../kernel/refusal";
import type { Result } from "../../../kernel/result";
import { type Credential, countsOn, type StaleCounter } from "./credential";

export type { StaleCounter };
import { type AccessReader, type Change, isLive, allowed, type Forbidden } from "./member";
import type { Role } from "./rights";

/** A signed-in browser, known by the hash of its token. */
export type Session = {
  id: string;
  label: string;
  lastUsedAt: number;
  hash: string;
  member: MemberId;
  credential: string;
  expiresAt: number;
};

const day = 86_400_000;
const lifetime = 365 * day;

/** Who a session is. */
export type Signed = {
  member: MemberId;
  role: Role;
  person: PersonId | null;
  expiresAt: number;
  /** What signed in: a member's linked browser cannot come back without a new link. */
  via: Credential["kind"];
};

export function signIn(
  reader: AccessReader,
  input: {
    id: string;
    label?: string;
    hash: string;
    credential: string;
    now: number;
    /** What a passkey counts its uses at now, as it said when it signed. */
    counter?: number;
  },
): Result<Change, Missing | Duplicate | StaleCounter> {
  const { hash, now } = input;
  if (reader.session(hash) !== null) return duplicate;
  const credential = reader.credential(input.credential);
  if (!isLive(credential) || !isLive(reader.member(credential.member))) {
    return missing(input.credential);
  }
  const { counter } = input;
  if (counter !== undefined && !countsOn(credential, counter)) {
    return { ok: false, error: { code: "stale-counter" } };
  }
  const session: Session = {
    id: input.id,
    label: input.label || credential.label,
    lastUsedAt: now,
    hash,
    member: credential.member,
    credential: credential.id,
    expiresAt: now + lifetime,
  };
  return {
    ok: true,
    value: [
      ...writes("credential", credential.id, credential, {
        ...credential,
        lastUsedAt: now,
        ...(input.counter === undefined ? {} : { counter: input.counter }),
      }),
      ...writes("session", hash, null, session),
    ],
  };
}

/**
 * Who a live session is, with its end moved on. The end is written again at most once a day, so not
 * every request costs a write.
 */
export function slide(
  reader: AccessReader,
  hash: string,
  now: number,
): { signed: Signed; change: Change } | null {
  const session = reader.session(hash);
  if (session === null || now >= session.expiresAt) return null;
  const credential = reader.credential(session.credential);
  const member = reader.member(session.member);
  if (!isLive(credential) || !isLive(member)) return null;
  const end = now + lifetime;
  const moved =
    end - session.expiresAt >= day ? { ...session, expiresAt: end, lastUsedAt: now } : session;
  const { id, role, person } = member;
  return {
    signed: { member: id, role, person, expiresAt: moved.expiresAt, via: credential.kind },
    change: writes("session", hash, session, moved),
  };
}

/** The revocation handle is independent of the cookie and its hash. */
export function devices(reader: AccessReader, member: MemberId, now: number, current: string) {
  return reader
    .sessionsOf(member)
    .filter((one) => one.expiresAt > now)
    .map(({ id, hash, label, lastUsedAt }) => ({
      id,
      label,
      lastUsedAt,
      current: hash === current,
    }));
}

export function revokeSession(
  reader: AccessReader,
  by: MemberId,
  member: MemberId,
  id: string,
): Result<Change, Forbidden | Missing> {
  const actor = allowed(reader, by, by === member ? "own-account" : "manage-members");
  if (!actor.ok) return actor;
  const found = reader.sessionsOf(member).find((one) => one.id === id);
  return found ? signOut(reader, found.hash) : missing("session");
}

export function signOut(reader: AccessReader, hash: string): Result<Change, Missing> {
  const session = reader.session(hash);
  return session === null
    ? missing("session")
    : { ok: true, value: writes("session", hash, session, null) };
}
