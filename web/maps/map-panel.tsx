import { Button, useComputedColorScheme } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { publicStyle } from "../../src/shared/config";
import classes from "./tiles.module.css";
import { configQuery } from "../app/config";
import { useLanguage } from "../app/language";

export type Point = { lat: number; lon: number };
export type Stop = Point & {
  branch?: number;
  previous?: Point;
  share?: number;
  residents?: number;
};
export type MapProps = { points: Stop[]; pick?: (point: Point) => void };

const Tiles = lazy(() => import("./tiles").catch(() => ({ default: Failed })));

function Failed() {
  const { t } = useLanguage();
  return <p role="alert">{t("tiles.failed")}</p>;
}

export function MapPanel(props: MapProps) {
  const { t } = useLanguage();
  const scheme = useComputedColorScheme("light");
  const config = useQuery(configQuery);
  const [accepted, setAccepted] = useState("");
  if (config.isPending) return <p role="status">{t("page.loading")}</p>;
  if (!config.data || config.isError) return <Failed />;
  const setting = config.data.mapStyle;
  const style =
    setting === undefined
      ? "https://tiles.openfreemap.org/styles/" + (scheme === "dark" ? "dark" : "positron")
      : setting && publicStyle(setting);
  if (!style) return <p>{t("tiles.off")}</p>;
  const host = new URL(style).host;
  const open = accepted === host;
  return (
    <div className={classes.panel}>
      {!open && <p>{t("tiles.info", { host })}</p>}
      <Button
        className={classes.toggle}
        type="button"
        variant={open ? "subtle" : "filled"}
        aria-expanded={open}
        onClick={() => setAccepted(open ? "" : host)}
      >
        {t(open ? "tiles.close" : "tiles.open")}
      </Button>
      {open && (
        <Suspense fallback={<p role="status">{t("page.loading")}</p>}>
          <Tiles {...props} style={style} scheme={scheme} />
        </Suspense>
      )}
    </div>
  );
}
