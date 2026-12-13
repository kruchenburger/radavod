import { z } from "zod";
import { jsonOf } from "../../../shared/rows";
import { memberIdSchema } from "../../../shared/values";
import type { Grants } from "../application/research";
import type { Grant } from "../domain/research";

const grantSchema = z.strictObject({
  id: z.string(),
  member: memberIdSchema,
  credential: z.string(),
  client: z.string(),
  redirect: z.string(),
  write: z.boolean(),
  includeLiving: z.boolean(),
  challenge: z.string(),
  code: z.string().nullable(),
  token: z.string().nullable(),
  refresh: z.string().nullable(),
  expires: z.int(),
  tokenExpires: z.int(),
  lastUsed: z.int().nullable(),
}) satisfies z.ZodType<Grant>;

export function sqliteGrants(sql: SqlStorage): Grants {
  type Row = { data: string };
  const parse = ({ data }: Row) => grantSchema.parse(jsonOf(data));
  return {
    sharing() {
      const [row] = sql.exec<Row>("SELECT data FROM access_sharing").toArray();
      return row
        ? z
            .strictObject({
              enabled: z.boolean(),
              archives: z.boolean().optional(),
              includeLiving: z.boolean(),
            })
            .parse(jsonOf(row.data))
        : { enabled: false, includeLiving: false };
    },
    configure(settings) {
      sql.exec(
        "INSERT OR REPLACE INTO access_sharing(id,data) VALUES(1,?)",
        JSON.stringify(settings),
      );
      if (!settings.enabled) sql.exec("DELETE FROM access_grant");
    },
    equal(left, right) {
      const encoder = new TextEncoder();
      const a = encoder.encode(left),
        b = encoder.encode(right);
      return a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
    },
    spend(hash, id) {
      sql.exec("INSERT INTO access_spent_refresh(hash,grant_id) VALUES(?,?)", hash, id);
    },
    spent(hash) {
      const [row] = sql
        .exec<Row>(
          "SELECT data FROM access_grant JOIN access_spent_refresh ON grant_id=id WHERE hash=?",
          hash,
        )
        .toArray();
      return row ? parse(row) : null;
    },
    find(by, hash) {
      const [row] = (
        by === "code"
          ? sql.exec<Row>("SELECT data FROM access_grant WHERE code=?", hash)
          : by === "refresh"
            ? sql.exec<Row>("SELECT data FROM access_grant WHERE refresh=?", hash)
            : sql.exec<Row>("SELECT data FROM access_grant WHERE token=?", hash)
      ).toArray();
      return row ? parse(row) : null;
    },
    list(member) {
      return sql
        .exec<Row>("SELECT data FROM access_grant WHERE member=? ORDER BY id", member)
        .toArray()
        .map(parse);
    },
    save(grant) {
      sql.exec(
        `INSERT INTO access_grant(id,member,code,token,refresh,expires_at,data) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET code=excluded.code,token=excluded.token,refresh=excluded.refresh,
        expires_at=excluded.expires_at,data=excluded.data`,
        grant.id,
        grant.member,
        grant.code,
        grant.token,
        grant.refresh,
        grant.expires,
        JSON.stringify(grantSchema.parse(grant)),
      );
    },
    remove(member, id) {
      sql.exec("DELETE FROM access_grant WHERE member=? AND id=?", member, id);
    },
  };
}
