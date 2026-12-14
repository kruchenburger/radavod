import { Button, TextInput, Title } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { SessionAnswer } from "../../src/shared/access";
import { useArrival } from "../app/arrival";
import { Halves } from "../app/halves";
import { useLanguage } from "../app/language";
import { go, Link } from "../app/router";
import {
  type Answer,
  call,
  canUsePasskeys,
  type Refusal,
  secretOfLink,
  sessionQuery,
  signInWithPasskey,
} from "./api";
import classes from "./entry.module.css";
import { textOf } from "./errors";

/** Where a member goes once signed in. */
const home = "/family";

/** First run: the code of the installation, the name of the family and of its first keeper. */
export function Setup() {
  const { t } = useLanguage();
  const [code, setCode] = useState("");
  const [family, setFamily] = useState("");
  const [name, setName] = useState("");
  const signed = useSignedIn();
  return (
    <Halves family={family.trim() || null}>
      <Heading>{t("setup.title")}</Heading>
      <p className={classes.about}>{t("setup.about")}</p>
      <Form
        submit={t("home.signIn")}
        onSubmit={() =>
          call<SessionAnswer>("POST", "/api/setup", {
            code,
            family: family.trim(),
            name: name.trim(),
          })
        }
        onDone={signed}
        isReady={code !== "" && family.trim() !== "" && name.trim() !== ""}
        working={t("join.checkingSetup")}
      >
        <TextInput
          label={t("setup.code")}
          value={code}
          onChange={(event) => setCode(event.currentTarget.value)}
          autoComplete="off"
          spellCheck={false}
          required
        />
        <TextInput
          label={t("setup.family")}
          description={t("setup.familyHint")}
          value={family}
          onChange={(event) => setFamily(event.currentTarget.value)}
          maxLength={200}
          required
        />
        <NameInput value={name} onChange={setName} />
      </Form>
    </Halves>
  );
}

/** Read the fragment once, even when React repeats effects during development. */
export function Join() {
  const { t } = useLanguage();
  const signed = useSignedIn();
  const [secret] = useState(() => secretOfLink(window.location.hash));
  const started = useRef(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<Refusal | null>(null);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (secret === null) return;
    void call<SessionAnswer>("POST", "/api/device/bind", { secret, label: "" }).then((answer) => {
      if (answer.ok) signed(answer.value);
      else setError(answer.error);
    });
  }, [secret, signed]);
  if (secret === null) return <Notice text={t("join.empty")} />;
  // Old invitations made before nicknames may still need a name.
  if (error?.code === "bad-request")
    return (
      <Halves>
        <Heading>{t("signIn.title")}</Heading>
        <Form
          submit={t("home.signIn")}
          working={t("join.checking")}
          isReady={name.trim() !== ""}
          onDone={signed}
          onSubmit={() =>
            call<SessionAnswer>("POST", "/api/device/bind", {
              secret,
              label: "",
              name: name.trim(),
            })
          }
        >
          <NameInput value={name} onChange={setName} />
        </Form>
      </Halves>
    );
  if (error) return <Notice text={textOf(t, error)} />;
  return <Notice text={t("join.checking")} isWaiting />;
}

/**
 * A browser that cannot use passkeys: the link goes to a real one, whole. Where the clipboard is
 * closed too, the link stands in a field to copy by hand.
 */
export function NoPasskeys({ text }: { text?: string }) {
  const { t } = useLanguage();
  const said = text ?? t(isInApp() ? "passkey.inApp" : "passkey.noBrowser");
  const [state, setState] = useState<"copied" | "by-hand" | null>(null);
  const link = window.location.href;
  return (
    <div className={classes.form}>
      <p role="alert" className={classes.problem}>
        {said}
      </p>
      <Button
        size="md"
        onClick={() =>
          // An old browser has no clipboard at all.
          void (navigator.clipboard?.writeText(link) ?? Promise.reject(new Error("none"))).then(
            () => setState("copied"),
            () => setState("by-hand"),
          )
        }
      >
        {t("link.copy")}
      </Button>
      {state === "copied" && <p role="status">{t("link.copied")}</p>}
      {state === "by-hand" && (
        <TextInput
          label={t("invite.link")}
          value={link}
          readOnly
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </div>
  );
}

export function SignIn({ onSigned }: { onSigned?: (session: SessionAnswer) => void }) {
  const { t } = useLanguage();
  const signed = useSignedIn();
  return (
    <Halves>
      <Heading>{t("signIn.title")}</Heading>
      <p className={classes.about}>{t(onSigned ? "signIn.proof" : "signIn.about")}</p>
      {canUsePasskeys() && !isInApp() ? (
        <Form
          submit={t("signIn.button")}
          onSubmit={signInWithPasskey}
          onDone={onSigned ?? signed}
          isReady
          working={t("passkey.working")}
        />
      ) : (
        onSigned && <NoPasskeys text={t(isInApp() ? "passkey.inApp" : "signIn.noBrowser")} />
      )}
      {!onSigned && (
        <p className={classes.note}>
          {t("signIn.installing")} <Link href="/setup">{t("signIn.setup")}</Link>
        </p>
      )}
    </Halves>
  );
}

/** Once a member is in: the session is known, and the family opens. */
function useSignedIn() {
  const client = useQueryClient();
  return (session: SessionAnswer) => {
    client.clear();
    client.setQueryData(sessionQuery.queryKey, session);
    go(home, "replace");
  };
}

type FormProps<T> = {
  submit: string;
  onSubmit: () => Promise<Answer<T>>;
  onDone: (value: T) => void;
  isReady: boolean;
  /** What the button says while the step goes on. */
  working: string;
  variant?: "filled" | "outline";
  children?: ReactNode;
};

/** Fields and one button. While the phone makes the key, the button says so; a refusal stays. */
function Form<T>({
  submit,
  onSubmit,
  onDone,
  isReady,
  working,
  variant = "filled",
  children,
}: FormProps<T>) {
  const { t } = useLanguage();
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  // A refusal takes the focus the busy button lost, so the keys and a reader find it.
  const problem = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (refusal !== null) problem.current?.focus();
  }, [refusal]);
  const [isWorking, setWorking] = useState(false);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!isReady || isWorking) return;
    setWorking(true);
    setRefusal(null);
    const answer = await onSubmit();
    setWorking(false);
    if (answer.ok) onDone(answer.value);
    else setRefusal(answer.error);
  };
  return (
    <form className={classes.form} onSubmit={(event) => void send(event)} noValidate>
      {children}
      <Button type="submit" size="md" variant={variant} disabled={!isReady} loading={isWorking}>
        {isWorking ? working : submit}
      </Button>
      {refusal !== null && (
        <p ref={problem} role="alert" tabIndex={-1} className={classes.problem}>
          {textOf(t, refusal)}
        </p>
      )}
    </form>
  );
}

/** The name one goes by. It may stay empty only where a link already has a name or a nickname. */
export function NameInput({
  value,
  onChange,
  isOptional = false,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  isOptional?: boolean;
  hint?: string;
}) {
  const { t } = useLanguage();
  const [isTouched, setTouched] = useState(false);
  const isMissing = !isOptional && isTouched && value.trim() === "";
  return (
    <TextInput
      label={t("field.name")}
      description={hint ?? t("field.nameHint")}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
      onBlur={() => setTouched(true)}
      error={isMissing ? t("field.nameRequired") : undefined}
      autoComplete="name"
      maxLength={200}
      required={!isOptional}
    />
  );
}

/** What the member calls the phone or computer the passkey is on. It may stay empty. */
export function LabelInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <TextInput
      label={t("passkey.label")}
      description={t("passkey.labelHint")}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
      maxLength={100}
    />
  );
}

/** Messengers open links in a browser of their own, which often cannot make passkeys. */
export function isInApp(): boolean {
  return /Telegram|WhatsApp|Instagram|FBAN|FBAV|Line\/|Viber|VKClient|MicroMessenger/u.test(
    navigator.userAgent,
  );
}

function Heading({ children }: { children: ReactNode }) {
  const heading = useArrival<HTMLHeadingElement>();
  return (
    <Title ref={heading} tabIndex={-1} className={classes.title}>
      {children}
    </Title>
  );
}

/** A page with nothing to do yet but read: a link being checked, or why it does not work. */
function Notice({ text, isWaiting = false }: { text: string; isWaiting?: boolean }) {
  const { t } = useLanguage();
  return (
    <Halves>
      <Heading>{t("app.name")}</Heading>
      <p
        role={isWaiting ? "status" : "alert"}
        className={isWaiting ? classes.about : classes.problem}
      >
        {text}
      </p>
    </Halves>
  );
}
