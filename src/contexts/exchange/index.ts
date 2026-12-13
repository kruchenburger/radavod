/** GEDCOM import and export, the full copy, and the import of a family table. */
export { portableKind, readGedcom, writeGedcom, type GedcomError } from "./domain/gedcom";
export { intoEmptyTree, type TreeNotEmpty } from "./domain/import";
export { type Preview, previewOf } from "./domain/preview";
export {
  LONGEST_TEXT,
  MOST_ROWS,
  type Problem,
  type ProblemCode,
  readTable,
  type PlacedEvent,
  type Table,
  type TableError,
  type TablePerson,
  type TableUnion,
} from "./domain/table";
