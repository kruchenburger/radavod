import { readFileSync } from "node:fs";

// Inspect reviewed local files only. The Worker already permits the style's own origin.
const [styleURL, styleFile, ...metadata] = process.argv.slice(2);
if (!styleFile || !styleURL)
  throw new Error("Expected a style URL, style file and optional TileJSON files");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const origins = new Set();
function add(value) {
  if (typeof value !== "string") return;
  const url = new URL(value, styleURL);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !/^[a-z0-9.-]+$/i.test(url.hostname)
  )
    throw new Error("Expected a concrete public HTTPS host");
  origins.add(url.origin);
}
function source(item) {
  add(item.url);
  add(item.data);
  for (const tile of item.tiles ?? []) add(tile);
  for (const url of item.urls ?? []) add(url);
}
const style = read(styleFile);
add(style.glyphs);
if (Array.isArray(style.sprite)) for (const sprite of style.sprite) add(sprite.url);
else add(style.sprite);
for (const item of Object.values(style.sources ?? {})) source(item);
for (const file of metadata) source(read(file));
origins.delete(new URL(styleURL).origin);
console.log([...origins].sort().join(" "));
