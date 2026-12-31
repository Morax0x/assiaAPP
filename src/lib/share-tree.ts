/** Rebuilds the folder tree of the documents library for a shared link. */

/** Path of the company's employees folder, as named in the library. */
export const EMPLOYEES_FOLDER = "الموظفون";

export type TreeFolder<T> = { name: string; folders: TreeFolder<T>[]; files: T[]; count: number };

export type ShareClient = { id: string; name: string; parent_id: string | null };

/**
 * Folder path of every document, relative to the deepest client folder they all sit in.
 * A single client gives its own folders; several clients each keep their own folder;
 * a company with employees keeps «الموظفون/<name>».
 */
export function sharePaths(docs: { client_id: string; folder: string | null }[], clients: ShareClient[]): { root: string[]; paths: string[][] } {
  const byId = new Map(clients.map((c) => [c.id, c]));
  const chains = docs.map((d) => {
    const c = byId.get(d.client_id);
    if (!c) return [];
    const parent = c.parent_id ? byId.get(c.parent_id) : undefined;
    return parent ? [parent.name, EMPLOYEES_FOLDER, c.name] : [c.name];
  });
  // compare by id, so two clients with the same name are never merged into one root
  const keys = docs.map((d) => {
    const c = byId.get(d.client_id);
    if (!c) return [];
    return c.parent_id && byId.has(c.parent_id) ? [c.parent_id, "e", c.id] : [c.id];
  });
  let common = keys[0]?.length ?? 0;
  keys.forEach((k) => {
    let i = 0;
    while (i < common && k[i] === keys[0][i]) i++;
    common = i;
  });
  return {
    root: chains[0]?.slice(0, common) ?? [],
    paths: docs.map((d, i) => [...chains[i].slice(common), ...(d.folder ?? "").split("/").filter(Boolean)]),
  };
}

/** Folders sorted by name («الموظفون» first, as in the library); files keep the order given. */
export function buildTree<T extends { path: string[] }>(docs: T[], empty: string[][] = [], name = "", depth = 0): TreeFolder<T> {
  const files: T[] = [];
  const sub = new Map<string, T[]>();
  docs.forEach((d) => {
    const next = d.path[depth];
    if (next === undefined) return void files.push(d);
    const list = sub.get(next);
    if (list) list.push(d); else sub.set(next, [d]);
  });
  empty.forEach((p) => { const next = p[depth]; if (next !== undefined && !sub.has(next)) sub.set(next, []); });
  const rank = (n: string) => (n === EMPLOYEES_FOLDER ? 0 : 1);
  const folders = [...sub.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "ar"))
    .map(([n, list]) => buildTree(list, empty.filter((p) => p[depth] === n), n, depth + 1));
  return { name, folders, files, count: docs.length };
}

/**
 * For a link to one folder: how many of the leading `depth` levels every document really shares.
 * Documents moved after sharing may no longer agree; only the levels still in common are removed.
 */
export function folderDepth(paths: string[][], depth: number): number {
  let n = 0;
  while (n < depth && paths[0]?.[n] !== undefined && paths.every((p) => p[n] === paths[0][n])) n++;
  return n;
}
