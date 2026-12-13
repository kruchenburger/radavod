import type { ReactNode } from "react";
import type { TreeSample } from "../../src/shared/tree";
import { LanguageChoice, ThemeButton } from "../app/controls";
import { useLanguage } from "../app/language";
import { Link } from "../app/router";
import { Foot } from "./foot";
import classes from "./frame.module.css";
import { branchesPlace, hrefOf, inFamily, type Place, treePlace } from "./places";
import { SearchBox } from "./search-box";

type FrameProps = {
  place: Place;
  sample: TreeSample | null;
  /** The screen is the sheet of the map, with the mark and a way out of its own. */
  isSheet?: boolean;
  children: ReactNode;
};

/** What stands around every screen of the example. On the phone the map is a sheet over it. */
export function Frame({ place, sample, isSheet = false, children }: FrameProps) {
  const { t } = useLanguage();
  const person = "person" in place ? place.person : null;
  const tree = hrefOf(treePlace(person));
  const generations = hrefOf({ screen: "generations", person });
  const branches = hrefOf(branchesPlace({ person }));
  return (
    <div className={classes.frame} data-screen={place.screen} data-sheet={isSheet || undefined}>
      <aside className={classes.mark}>
        {inFamily() ? (
          <>
            <Link href="/family">{t("nav.members")}</Link>
            <Link href="/account">{t("nav.account")}</Link>
          </>
        ) : (
          <>
            <b>{t("sample.mark")}</b>
            <span>{t("sample.note")}</span>
            <Link href="/">{t("sample.leave")}</Link>
          </>
        )}
      </aside>
      <header className={classes.top}>
        <Link className={classes.brand} href={hrefOf(treePlace(null))}>
          {t("app.name")}
        </Link>
        <nav className={classes.views} aria-label={t("view.views")}>
          <Link href={tree} aria-current={place.screen === "tree" ? "page" : undefined}>
            {t("view.around")}
          </Link>
          <Link
            href={generations}
            aria-current={place.screen === "generations" ? "page" : undefined}
          >
            {t("view.generations")}
          </Link>
          <Link
            href={branches}
            aria-current={
              place.screen === "branches" || place.screen === "list" ? "page" : undefined
            }
          >
            {t("view.branches")}
          </Link>
        </nav>
        <div className={classes.tools}>
          {sample !== null && <SearchBox />}
          <LanguageChoice />
          <ThemeButton />
        </div>
      </header>
      <main className={classes.main}>{children}</main>
      {/* The map and the pages name the branches themselves; the tree by generations has no room. */}
      {sample !== null && !["branches", "list", "generations"].includes(place.screen) && (
        <Foot person={person ?? sample.start} />
      )}
    </div>
  );
}
