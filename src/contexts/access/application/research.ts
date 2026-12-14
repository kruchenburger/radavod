import { accessOver } from "./access";
import type { MemberId } from "../../../kernel/id";
import { allowed } from "../domain/member";
import {
  approve,
  exchange,
  permission,
  type Approval,
  type Exchange,
  type Grant,
  type Pair,
  type Sharing,
} from "../domain/research";
import type { ArchiveSource } from "../domain/log";
import type { AccessStore } from "./ports";

export interface Grants {
  equal(left: string, right: string): boolean;
  spend(hash: string, id: string): void;
  spent(hash: string): Grant | null;
  sharing(): Sharing;
  configure(settings: Sharing): void;
  find(by: "code" | "token" | "refresh", hash: string): Grant | null;
  list(member: MemberId): Grant[];
  save(grant: Grant): void;
  remove(member: MemberId, id: string): void;
}

export function researchOver(store: AccessStore, grants: Grants) {
  function current(token: string, now: number) {
    const grant = grants.find("token", token);
    if (!grant || grant.tokenExpires <= now || !grant.token || !grants.equal(grant.token, token))
      return null;
    const access = permission(store, grants.sharing(), grant, now);
    return access ? { grant, access } : null;
  }
  return {
    archive(token: string, source: ArchiveSource, now: number) {
      const session = current(token, now);
      if (!session?.access.archives) return "forbidden";
      const limits = accessOver(store);
      if (
        !limits.attempt("archive", token, now).ok ||
        !limits.attempt("source", source, now).ok ||
        (source === "openArchives" && !limits.attempt("open-archives", source, now).ok)
      )
        return "rate-limited";
      store.log({
        kind: source,
        at: now,
        member: session.access.member,
        credential: null,
        country: null,
        by: null,
      });
      return "allowed";
    },
    configure(member: MemberId, settings: Sharing) {
      if (
        !allowed(store, member, "manage-members").ok ||
        (!settings.enabled && (settings.includeLiving || settings.archives))
      )
        return false;
      grants.configure(settings);
      return true;
    },
    approve(request: Approval, now: number) {
      const grant = approve(store, grants.sharing(), request, now);
      if (!grant) return false;
      grants.save(grant);
      return true;
    },
    exchange(input: Exchange, pair: Pair, now: number) {
      const grant =
        "code" in input ? grants.find("code", input.code) : grants.find("refresh", input.refresh);
      if (!grant && "refresh" in input) {
        const replay = grants.spent(input.refresh);
        if (replay && grants.equal(replay.client, input.client))
          grants.remove(replay.member, replay.id);
        return false;
      }
      if (!grant || !permission(store, grants.sharing(), grant, now)) return false;
      const next = exchange(grant, input, pair, now, grants.equal);
      if (!next) return false;
      if ("refresh" in input) grants.spend(input.refresh, grant.id);
      grants.save(next);
      return true;
    },
    use(token: string, now: number) {
      const session = current(token, now);
      if (!session) return null;
      const { grant, access } = session;
      // The token is already a digest of a random secret. Check and count it
      // in the same transaction, before recording a call or advancing last use.
      const room = accessOver(store).attempt("mcp", token, now);
      if (!room.ok) return room.error;
      grants.save({ ...grant, lastUsed: now });
      store.log({
        kind: "mcp",
        at: now,
        member: grant.member,
        credential: grant.credential,
        country: null,
        by: null,
      });
      return access;
    },
    connections(member: MemberId, now: number) {
      const sharing = grants.sharing();
      return grants.list(member).flatMap((grant) => {
        const access = permission(store, sharing, grant, now);
        if (!access || !grant.token) return [];
        const { id, redirect, lastUsed } = grant;
        return [
          { id, redirect, lastUsed, write: access.write, includeLiving: access.includeLiving },
        ];
      });
    },
  };
}
