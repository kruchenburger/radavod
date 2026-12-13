import { Button } from "@mantine/core";
import { GeoJSONSource, LngLatBounds, Map as TileMap, setWorkerUrl } from "maplibre-gl";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "../app/language";
import { tokens } from "../app/tokens";
import type { MapProps, Point } from "./map-panel";
import { overlay } from "./overlay";
import classes from "./tiles.module.css";

setWorkerUrl(worker);

const pair = ({ lon, lat }: Point): [number, number] => [lon, lat];

/** Only the local GeoJSON source sees the family's coordinates. */
function fit(map: TileMap, points: Point[]) {
  const bounds = new LngLatBounds();
  for (const point of points) bounds.extend(pair(point));
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, maxZoom: 10, duration: 0 });
}

function draw(map: TileMap, { dots, lines, focus }: ReturnType<typeof overlay>, ink: string) {
  const source = map.getSource("journeys");
  if (!(source instanceof GeoJSONSource)) return;
  void source.setData({
    type: "FeatureCollection",
    features: [
      ...dots.map((p) => ({
        type: "Feature" as const,
        properties: {
          ink,
          radius: p.residents === undefined ? 6 : Math.min(18, 4 + 3 * Math.sqrt(p.residents)),
        },
        geometry: { type: "Point" as const, coordinates: pair(p) },
      })),
      ...lines.map(({ start, end, count }) => ({
        type: "Feature" as const,
        properties: {
          ink,
          weight: Math.min(4, 1.2 + Math.log2(count) * 0.55),
          opacity: lines.length > 20 ? 0.36 : 0.65,
        },
        geometry: { type: "LineString" as const, coordinates: [pair(start), pair(end)] },
      })),
    ],
  });
  fit(map, focus);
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
  const view = useMemo(() => overlay(points), [points]);
  const ink = palette.branches[points[0]?.branch ?? -1] ?? palette.action;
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
        paint: {
          "line-color": ["get", "ink"],
          "line-width": ["get", "weight"],
          "line-opacity": ["get", "opacity"],
        },
      });
      instance.addLayer({
        id: "stops",
        type: "circle",
        source: "journeys",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": ["get", "ink"],
          "circle-radius": ["get", "radius"],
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
    if (map) draw(map, view, ink);
  }, [map, view, ink]);
  useEffect(() => {
    if (!map || !pick) return;
    const click = map.on("click", ({ lngLat }) => pick(picked(lngLat.wrap())));
    return () => click.unsubscribe();
  }, [map, pick]);
  return (
    <>
      <div className={classes.frame}>
        <div className={classes.map} ref={container} />
        {pick && <span className={classes.cross} aria-hidden="true" />}
      </div>
      <div className={classes.caption}>
        <span>{t(pick ? "tiles.pickHint" : "tiles.move")}</span>
        {!pick && view.focus.length < view.dots.length && (
          <Button
            type="button"
            variant="subtle"
            disabled={!map}
            onClick={() => map && fit(map, view.dots)}
          >
            {t("tiles.all")}
          </Button>
        )}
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
