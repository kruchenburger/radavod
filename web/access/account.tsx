import { Research } from "./research";
import { Button } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type AccountAnswer, accountAnswer, type SessionAnswer } from "../../src/shared/access";
import { useLanguage } from "../app/language";
import { go } from "../app/router";
import { call, canUsePasskeys, makePasskey, type Refusal, sessionQuery } from "./api";
import { isInApp, LabelInput, NameInput } from "./entry";
import { asRefusal } from "./errors";
import { SignedIn } from "./frame";
import { Confirm, CredentialLine, Sessions, SignInLink, Problem, Section, Title } from "./members";
import { read } from "./session";
import classes from "./members.module.css";
import { nameOf } from "./nickname";

const accountKey = ["account"];

/** One's own account: what one signs in with, more of it, the data of it, and leaving. */
export function Account() {
  return <SignedIn current="account">{(session) => <Own session={session} />}</SignedIn>;
}

function Own({ session }: { session: SessionAnswer }) {
  const { t } = useLanguage();
  const account = useQuery({
    queryKey: accountKey,
    queryFn: () => read("/api/account", accountAnswer),
  });
  return (
    <>
      <Title>{t("account.title")}</Title>
      {account.isPending && <p role="status">{t("page.loading")}</p>}
      {account.isError && <Problem refusal={asRefusal(account.error)} />}
      {account.data !== undefined && <Details account={account.data} session={session} />}
    </>
  );
}

function Details({ account, session }: { account: AccountAnswer; session: SessionAnswer }) {
  const { t } = useLanguage();
  const { member, credentials, canAddPasskey } = account;
  const passkeys = credentials.filter(({ kind }) => kind === "passkey");
  // Said here, not in the form: the form goes once the nickname does.
  const [renamed, setRenamed] = useState<string | null>(null);
  return (
    <>
      <p className={classes.who}>
        <span className={classes.name}>{nameOf(t, member)}</span>
        <span className={classes.meta}>{t(`role.${member.role}`)}</span>
      </p>
      {member.nickname !== null && <Rename onDone={setRenamed} />}
      {renamed !== null && <p role="status">{t("account.renamed", { name: renamed })}</p>}
      <Section title={t("account.credentials")}>
        <SignInLink />
        <Sessions member={member.id} sessions={account.sessions} />
        <ul className={classes.credentials}>
          {passkeys.map((credential) => (
            <CredentialLine
              key={credential.id}
              credential={credential}
              // Without a passkey, the next sign-in needs a link.
              {...(credential.kind === "passkey" && passkeys.length === 1
                ? { cost: t("account.revokeLastCost") }
                : {})}
            />
          ))}
        </ul>
        {!canAddPasskey && <p className={classes.meta}>{t("account.addNeedsLink")}</p>}
        {canAddPasskey &&
          (canUsePasskeys() && !isInApp() ? (
            <AddPasskey />
          ) : (
            <p className={classes.meta}>{t("account.noBrowser")}</p>
          ))}
      </Section>
      <Research session={session} />
      <Section title={t("account.data")}>
        <p>{t("account.downloadAbout")}</p>
        <Button
          variant="outline"
          size="md"
          onClick={() => download(account, t("account.fileName"))}
        >
          {t("account.download")}
        </Button>
      </Section>
      <Leave session={session} hasKey={passkeys.length > 0} />
    </>
  );
}

function AddPasskey() {
  const { t } = useLanguage();
  const client = useQueryClient();
  const [label, setLabel] = useState("");
  const [state, setState] = useState<{ isWorking?: boolean; isDone?: boolean; refusal?: Refusal }>(
    {},
  );
  const add = async () => {
    setState({ isWorking: true });
    const answer = await makePasskey(
      "/api/passkey/add/options",
      "/api/passkey/add/verify",
      {},
      label.trim(),
    );
    setState(answer.ok ? { isDone: true } : { refusal: answer.error });
    if (answer.ok) {
      setLabel("");
      await client.invalidateQueries({ queryKey: accountKey });
    }
  };
  return (
    <div className={classes.add}>
      <p className={classes.meta}>{t("account.quick")}</p>
      <LabelInput value={label} onChange={setLabel} />
      <Button
        size="md"
        variant="outline"
        loading={state.isWorking === true}
        onClick={() => void add()}
      >
        {state.isWorking === true ? t("passkey.working") : t("account.add")}
      </Button>
      {state.isDone === true && <p role="status">{t("account.added")}</p>}
      {state.refusal !== undefined && <Problem refusal={state.refusal} />}
    </div>
  );
}

/** A member called by a nickname writes the name they go by. */
function Rename({ onDone }: { onDone: (name: string) => void }) {
  const { t } = useLanguage();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [state, setState] = useState<{ isWorking?: boolean; refusal?: Refusal }>({});
  const written = name.trim();
  const save = async () => {
    setState({ isWorking: true });
    const answer = await call("POST", "/api/account/name", { name: written });
    if (!answer.ok) return setState({ refusal: answer.error });
    setState({});
    onDone(written);
    // The name shows in the session and in the account: both are asked again.
    await Promise.all([
      client.invalidateQueries({ queryKey: sessionQuery.queryKey }),
      client.invalidateQueries({ queryKey: accountKey }),
    ]);
  };
  return (
    <div className={classes.add}>
      <p>{t("account.nickname")}</p>
      <NameInput value={name} onChange={setName} />
      <Button
        size="md"
        variant="outline"
        disabled={written === ""}
        loading={state.isWorking === true}
        onClick={() => void save()}
      >
        {t("account.rename")}
      </Button>
      {state.refusal !== undefined && <Problem refusal={state.refusal} />}
    </div>
  );
}

/** Signing out and deleting the account: each with what it costs beside its button, asked once more. */
function Leave({ session, hasKey }: { session: SessionAnswer; hasKey: boolean }) {
  const { t } = useLanguage();
  const client = useQueryClient();
  const [asked, setAsked] = useState<"out" | "delete" | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const isLinked = session.via === "device" && !hasKey;
  /** Only once the server says so: a page that only looks signed out leaves the session behind. */
  const leave = async (method: "POST" | "DELETE", path: string) => {
    setAsked(null);
    const done = await call(method, path);
    // A session that is over has signed out already; an account is deleted only when the server says so.
    const isOut = method === "POST" && !done.ok && done.error.code === "unauthorized";
    if (!done.ok && !isOut) return setRefusal(done.error);
    client.setQueryData(sessionQuery.queryKey, null);
    go("/", "replace");
  };
  return (
    <Section>
      <div className={classes.leave}>
        {asked === "out" ? (
          <Confirm
            cost={t("account.signOutBrowserCost")}
            action={t("account.signOut")}
            onConfirm={() => void leave("POST", "/api/logout")}
            onCancel={() => setAsked(null)}
          />
        ) : (
          <Button
            variant="outline"
            size="md"
            // A linked browser does not come back without a new link: that is asked once more.
            onClick={() => (isLinked ? setAsked("out") : void leave("POST", "/api/logout"))}
          >
            {t("account.signOut")}
          </Button>
        )}
        {asked === "delete" ? (
          <Confirm
            cost={t("account.deleteCost")}
            action={t("account.deleteConfirm")}
            onConfirm={() => void leave("DELETE", "/api/account")}
            onCancel={() => setAsked(null)}
          />
        ) : (
          <div>
            <p>{t("account.deleteCost")}</p>
            <Button variant="outline" size="md" onClick={() => setAsked("delete")}>
              {t("account.delete")}
            </Button>
          </div>
        )}
      </div>
      {refusal !== null && <Problem refusal={refusal} />}
    </Section>
  );
}

/** The account as a file the member keeps: their name, role and passkeys, without any key. */
function download(account: AccountAnswer, name: string): void {
  const file = new Blob([JSON.stringify(account, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Some browsers start the download after the click returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
