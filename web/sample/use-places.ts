import { useQuery } from "@tanstack/react-query";
import { placesResponse } from "../../src/shared/place-view";
import { SAMPLE_PLACES } from "../../src/shared/sample-path";
import { read } from "../access/session";
import type { Key } from "../i18n/t";
import { useData } from "./data";
import { inFamily } from "./places";
export const kinds = new Map<string, Key>([
  ["birth", "record.birth"],
  ["death", "record.death"],
  ["baptism", "place.baptism"],
  ["wedding", "place.wedding"],
  ["divorce", "place.divorce"],
  ["residence", "place.residence"],
  ["service", "place.service"],
  ["occupation", "place.occupation"],
  ["emigration", "place.emigration"],
  ["repression", "place.repression"],
  ["burial", "place.burial"],
]);

export function usePlaces() {
  const { snapshot } = useData();
  const path = inFamily() ? "/api/places" : SAMPLE_PLACES;
  return useQuery({
    queryKey: ["places", path, snapshot.epoch, snapshot.version],
    queryFn: () => read(path, placesResponse),
    gcTime: 0,
    retry: false,
  });
}
