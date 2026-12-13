import { mkdirSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";

// The code of the app names its modules without ".ts", as the bundler reads them. Node is told so.
registerHooks({
  resolve(specifier, context, next) {
    const isOurs = specifier.startsWith(".") && context.parentURL?.includes("/src/") === true;
    if (!isOurs || /\.[a-z]+$/u.test(specifier)) return next(specifier, context);
    return next(`${specifier}.ts`, context);
  },
});

// The snapshot is made by the code that makes the snapshot of a real tree.
const { generateFamily } = await import("./generate.ts");
const { sampleOf, sampleHead, stateOf } = await import("./snapshot.ts");
const { placesResponse } = await import("../src/shared/place-view.ts");
// Load the Worker scenario at runtime to keep Workers globals out of the Node project.
const scenario = new URL("../src/scenarios/places-at-events.ts", import.meta.url);
const { placesAtEvents }: { placesAtEvents: (state: ReturnType<typeof stateOf>) => object } =
  await import(scenario.href);

// The built app fetches the tree and its places separately, so it never imports this folder.
const [target] = process.argv.slice(2);
if (target === undefined) throw new Error("name the folder of the built app");
const folder = join(target, "sample");
mkdirSync(folder, { recursive: true });
const family = generateFamily(1, 300);
writeFileSync(join(folder, "tree.json"), JSON.stringify(sampleOf(family)));
writeFileSync(
  join(folder, "places.json"),
  JSON.stringify(placesResponse.parse({ ...sampleHead, ...placesAtEvents(stateOf(family)) })),
);
