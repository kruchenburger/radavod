import { Button } from "@mantine/core";
import { GeoJSONSource, LngLatBounds, Map as TileMap, setWorkerUrl } from "maplibre-gl";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../app/language";
import { tokens, type Tokens } from "../app/tokens";
import type { MapProps, Point, Stop } from "./map-panel";
import classes from "./tiles.module.css";

setWorkerUrl(worker);

const pair = ({ lon, lat }: Point): [number, number] => [lon, lat];

/** Only the local GeoJSON source sees the family's coordinates. */
function draw(map: TileMap, points: Stop[], palette: Tokens) {
  const source = map.getSource("journeys");
  if (!(source instanceof GeoJSONSource)) return;
  const bounds = new LngLatBounds();
  const features = points.flatMap((point) => {
    bounds.extend(pair(point));
    const ink =
      point.branch === undefined
        ? palette.action
        : (palette.branches[point.branch] ?? palette.noBranch);
    const common = { type: "Feature" as const, properties: { ink } };
    const dot = { ...common, geometry: { type: "Point" as const, coordinates: pair(point) } };
    return point.previous
      ? [
          dot,
          {
            ...common,
            geometry: {
              type: "LineString" as const,
              coordinates: [pair(point.previous), pair(point)],
            },
          },
        ]
      : [dot];
  });
  void source.setData({ type: "FeatureCollection", features });
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, maxZoom: 10, duration: 0 });
}

function picked({ lng, lat }: { lng: number; lat: number }): Point {
  return { lon: Number(lng.toFixed(6)), lat: Number(lat.toFixed(6)) };
}

export default function Tiles({
  style,
  scheme,
  points,
  pick,
}: MapProps & { style: string; scheme: "light" | "dark" }) {
  const { t } = useLanguage();
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<TileMap>();
  const [failed, setFailed] = useState(false);
  const palette = tokens[scheme];
  useEffect(() => {
    if (!container.current) return;
    let instance: TileMap;
    try {
      instance = new TileMap({
        container: container.current,
        style,
        center: [27.5, 53.8],
        zoom: 5,
        renderWorldCopies: false,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: false },
        locale: {
          "Map.Title": t("tiles.label"),
          "AttributionControl.ToggleAttribution": t("tiles.more"),
        },
        transformRequest: (url) => ({
          url,
          referrerPolicy: "no-referrer",
          credentials: "same-origin",
        }),
      });
    } catch {
      setFailed(true);
      return;
    }
    instance.on("error", () => setFailed(true));
    instance.once("load", () => {
      instance.addSource("journeys", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      instance.addLayer({
        id: "paths",
        type: "line",
        source: "journeys",
        filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": ["get", "ink"], "line-width": 3, "line-dasharray": [2, 1.5] },
      });
      instance.addLayer({
        id: "stops",
        type: "circle",
        source: "journeys",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": ["get", "ink"],
          "circle-radius": 6,
          "circle-stroke-width": 2,
          "circle-stroke-color": palette.paper,
        },
      });
      setMap(instance);
    });
    return () => {
      instance.remove();
      setMap(undefined);
    };
  }, [style, palette, t]);
  useEffect(() => {
    if (map) draw(map, points, palette);
  }, [map, points, palette]);
  useEffect(() => {
    if (!map || !pick) return;
    const click = map.on("click", ({ lngLat }) => pick(picked(lngLat.wrap())));
    return () => click.unsubscribe();
  }, [map, pick]);
  return (
    <>
      <p>{t(pick ? "tiles.pickHint" : "tiles.move")}</p>
      <div className={classes.frame}>
        <div className={classes.map} ref={container} />
        {pick && <span className={classes.cross} aria-hidden="true" />}
      </div>
      {failed && <p role="alert">{t("tiles.failed")}</p>}
      {pick && (
        <Button
          type="button"
          disabled={!map}
          onClick={() => map && pick(picked(map.getCenter().wrap()))}
        >
          {t("tiles.pick")}
        </Button>
      )}
    </>
  );
}
