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
import type { AccessStore } from "./ports";

export interface Grants {
  sharing(): Sharing;
  configure(settings: Sharing): void;
  find(by: "code" | "token" | "refresh", hash: string): Grant | null;
  list(member: MemberId): Grant[];
  save(grant: Grant): void;
  remove(member: MemberId, id: string): void;
}

export function researchOver(store: AccessStore, grants: Grants) {
  return {
    configure(member: MemberId, settings: Sharing) {
      if (
        !allowed(store, member, "manage-members").ok ||
        (!settings.enabled && settings.includeLiving)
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
      if (!grant || !permission(store, grants.sharing(), grant, now)) return false;
      const next = exchange(grant, input, pair, now);
      if (!next) return false;
      grants.save(next);
      return true;
    },
    use(token: string, now: number) {
      const grant = grants.find("token", token);
      if (!grant || grant.tokenExpires <= now) return null;
      const access = permission(store, grants.sharing(), grant, now);
      if (!access) return null;
      grants.save({ ...grant, lastUsed: now });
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
