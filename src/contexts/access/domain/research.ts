import type { MemberId } from "../../../kernel/id";
import { allowed, type AccessReader, isLive } from "./member";
import { can } from "./rights";

export type Sharing = { enabled: boolean; archives?: boolean | undefined; includeLiving: boolean };
export type Permission = { write: boolean; includeLiving: boolean };
export type Approval = Permission & {
  session: string;
  id: string;
  client: string;
  redirect: string;
  challenge: string;
  code: string;
};
export type Exchange =
  | Pick<Approval, "client" | "redirect" | "challenge" | "code">
  | { client: string; refresh: string };
export type Pair = { token: string; refresh: string };
export type Grant = Omit<Approval, "session" | "code"> & {
  member: MemberId;
  credential: string;
  code: string | null;
  token: string | null;
  refresh: string | null;
  expires: number;
  tokenExpires: number;
  lastUsed: number | null;
};

const minute = 60_000;
export const tokenSeconds = 3600;

export function approve(
  reader: AccessReader,
  sharing: Sharing,
  request: Approval,
  now: number,
): Grant | null {
  const { session: hash, ...input } = request;
  const session = reader.session(hash);
  if (
    !session ||
    session.expiresAt <= now ||
    !sharing.enabled ||
    sharing.includeLiving !== input.includeLiving
  )
    return null;
  const grant = {
    ...input,
    member: session.member,
    credential: session.credential,
    expires: now + 5 * minute,
    token: null,
    refresh: null,
    tokenExpires: 0,
    lastUsed: null,
  };
  return permission(reader, sharing, grant, now)?.write === input.write ? grant : null;
}

export function permission(reader: AccessReader, sharing: Sharing, grant: Grant, now: number) {
  if (!sharing.enabled || grant.expires <= now) return null;
  const key = reader.credential(grant.credential);
  const member = allowed(reader, grant.member, "read-tree");
  if (!member.ok || !isLive(key) || key.member !== grant.member || key.kind !== "passkey")
    return null;
  return {
    member: grant.member,
    archives: sharing.archives === true,
    write: grant.write && can(member.value.role, "edit-tree"),
    includeLiving: sharing.includeLiving && grant.includeLiving,
  };
}

export function exchange(
  grant: Grant,
  input: Exchange,
  pair: Pair,
  now: number,
  equal: (left: string, right: string) => boolean,
): Grant | null {
  if (!equal(grant.client, input.client) || grant.expires <= now) return null;
  if ("code" in input) {
    if (
      !grant.code ||
      !equal(grant.code, input.code) ||
      !equal(grant.challenge, input.challenge) ||
      grant.redirect !== input.redirect
    )
      return null;
  } else if (!grant.refresh || !equal(grant.refresh, input.refresh)) return null;
  return {
    ...grant,
    ...pair,
    code: null,
    tokenExpires: now + tokenSeconds * 1000,
    expires: grant.code === null ? grant.expires : now + 30 * 1440 * minute,
  };
}
