import { inFamily } from "./places";

/** The tree or the map one came from, so that "back" leads there and not to another place. */
let address: string | null = null;

export const lastTree = (): string | null =>
  address?.startsWith("/family/") === inFamily() ? address : null;

export function rememberTree(href: string): void {
  address = href;
}
