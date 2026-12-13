import { Button, Checkbox } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import type { SessionAnswer } from "../../src/shared/access";
import { Halves } from "../app/halves";
import { useLanguage } from "../app/language";
import { SignIn } from "./entry";
import { dateOf, Problem, Section, Title } from "./members";
import classes from "./members.module.css";
import { nameOf } from "./nickname";
import { call, read, type Refusal, sessionQuery } from "./session";

const sharing = z.strictObject({
  enabled: z.boolean(),
  archives: z.boolean().optional(),
  includeLiving: z.boolean(),
});
const connections = z.array(
  z.strictObject({
    id: z.string(),
    redirect: z.string(),
    lastUsed: z.number().nullable(),
    write: z.boolean(),
    includeLiving: z.boolean(),
  }),
);
function useSharing(member: string | undefined) {
  return useQuery({
    queryKey: ["sharing", member],
    enabled: !!member,
    queryFn: () => read("/api/research/sharing", sharing),
    retry: false,
  });
}

export function Research({ session }: { session: SessionAnswer }) {
  const { t, locale } = useLanguage();
  const settings = useSharing(session.member);
  const active = useQuery({
    queryKey: ["connections", session.member],
    enabled: !!settings.data?.enabled,
    queryFn: () => read("/api/research/connections", connections),
  });
  const [error, setError] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);
  const keeper = session.role === "keeper";
  const endpoint = new URL("/mcp", window.location.origin).href;
  const enabled = settings.data?.enabled;
  const update = async (input: z.infer<typeof sharing> | string) => {
    setBusy(true);
    const answer =
      typeof input === "string"
        ? await call("DELETE", "/api/research/connections/" + input)
        : await call("POST", "/api/research/sharing", input);
    setError(answer.ok ? null : answer.error);
    await settings.refetch();
    await active.refetch();
    setBusy(false);
  };
  if (!keeper && !enabled) return null;
  return (
    <Section title={t("claude.title")}>
      <p>{t("claude.privacy")}</p>
      {(settings.isError || active.isError) && <p role="alert">{t("claude.invalid")}</p>}
      {error && <Problem refusal={error} />}
      {enabled && (
        <p>
          {t("claude.address")} <bdi style={{ overflowWrap: "anywhere" }}>{endpoint}</bdi>
        </p>
      )}
      {keeper && settings.data && (
        <div className={classes.actions}>
          {enabled && (
            <>
              <Checkbox
                label={t("claude.living")}
                checked={settings.data.includeLiving}
                disabled={busy}
                onChange={(event) =>
                  void update({
                    ...settings.data!,
                    enabled: true,
                    includeLiving: event.currentTarget.checked,
                  })
                }
              />
              <p>{t(settings.data.includeLiving ? "claude.shown" : "claude.hidden")}</p>
              <Checkbox
                label={t("claude.archives")}
                checked={!!settings.data.archives}
                disabled={busy}
                onChange={(event) =>
                  void update({ ...settings.data!, archives: event.currentTarget.checked })
                }
              />
              <p>{t("claude.outbound")}</p>
              <p>{t("claude.cost")}</p>
            </>
          )}
          <Button
            size="md"
            variant="outline"
            disabled={busy}
            onClick={() => void update({ enabled: !enabled, includeLiving: false })}
          >
            {t(enabled ? "claude.off" : "claude.on")}
          </Button>
        </div>
      )}
      {enabled &&
        active.data?.map((item) => (
          <div key={item.id} className={classes.actions}>
            <bdi style={{ overflowWrap: "anywhere" }}>{item.redirect}</bdi>
            <span>{t(item.write ? "claude.write" : "claude.only")}</span>
            <span>{t(item.includeLiving ? "claude.shown" : "claude.hidden")}</span>
            <span className={classes.meta}>
              {item.lastUsed === null
                ? t("claude.never")
                : t("members.lastUsed", { date: dateOf(locale, item.lastUsed) })}
            </span>
            <Button variant="outline" disabled={busy} onClick={() => void update(item.id)}>
              {t("claude.disconnect")}
            </Button>
          </div>
        ))}
    </Section>
  );
}

function requestOfLink() {
  try {
    const value: unknown = JSON.parse(decodeURIComponent(window.location.hash.slice(1)));
    return z.looseObject({ redirect_uri: z.string().max(200) }).parse(value);
  } catch {
    return null;
  }
}

export function Connect() {
  const { t } = useLanguage();
  const client = useQueryClient();
  const [request] = useState(requestOfLink);
  const [session, setSession] = useState<SessionAnswer | null>(null);
  const settings = useSharing(session?.member);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Refusal | null>(null);
  if (!request)
    return (
      <Halves>
        <p role="alert">{t("claude.invalid")}</p>
      </Halves>
    );
  if (!session)
    return (
      <SignIn
        onSigned={(value) => {
          client.setQueryData(sessionQuery.queryKey, value);
          setSession(value);
        }}
      />
    );
  const includeLiving = settings.data?.includeLiving;
  const decide = async (approve: boolean) => {
    setBusy(true);
    const answer = await call<{ redirect: string }>("POST", "/api/research/consent", {
      request,
      write: session.mayEdit,
      includeLiving,
      approve,
    });
    if (answer.ok) window.location.replace(answer.value.redirect);
    else {
      setError(answer.error);
      setBusy(false);
    }
  };
  return (
    <Halves family={session.family}>
      <Title>{t("claude.title")}</Title>
      {settings.isPending ? (
        <p role="status">{t("page.loading")}</p>
      ) : !settings.data?.enabled ? (
        <p role="alert">{t("claude.invalid")}</p>
      ) : (
        <>
          <p>
            {nameOf(t, session)} · {t(`role.${session.role}`)}
          </p>
          <p>{t("claude.check")}</p>
          <bdi style={{ overflowWrap: "anywhere" }}>{request.redirect_uri}</bdi>
          <p>{t("claude.privacy")}</p>
          <p>{t("claude.read")}</p>
          <p>{t(session.mayEdit ? "claude.write" : "claude.only")}</p>
          {settings.data?.archives && <p>{t("claude.outbound")}</p>}
          <p>{t(includeLiving ? "claude.shown" : "claude.hidden")}</p>
          {error && <Problem refusal={error} />}
          <div className={classes.actions}>
            <Button size="md" disabled={busy} onClick={() => void decide(true)}>
              {t("claude.approve")}
            </Button>
            <Button size="md" variant="outline" disabled={busy} onClick={() => void decide(false)}>
              {t("claude.deny")}
            </Button>
          </div>
        </>
      )}
    </Halves>
  );
}
