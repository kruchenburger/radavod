import { Connect } from "./research";
import type { AccessPage } from "../../src/shared/access";
import { lazy } from "react";
import { Account } from "./account";
import { Join, Setup, SignIn } from "./entry";
import { Members } from "./members";

const HistoryScreen = lazy(async () => ({ default: (await import("./history")).HistoryScreen }));

/** The pages of signing in and of the members, by their addresses. */
export function AccessScreen({ path }: { path: AccessPage }) {
  switch (path) {
    case "/setup":
      return <Setup />;
    case "/join":
      return <Join />;
    case "/connect":
      return <Connect />;
    case "/sign-in":
      return <SignIn />;
    case "/family":
      return <Members />;
    case "/history":
      return <HistoryScreen />;
    case "/account":
      return <Account />;
  }
}
