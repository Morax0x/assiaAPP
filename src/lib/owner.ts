/**
 * Whose document it is: the innermost folder's name when the file sits in a sub-folder
 * (a company, a sponsor, a person), otherwise the main client / employee itself.
 * Used wherever a document is listed so every screen names the same owner.
 */
export function ownerName(folder: string | null | undefined, clientName: string): string {
  const segs = (folder ?? "").split("/").map((x) => x.trim()).filter(Boolean);
  return segs.length ? segs[segs.length - 1] : clientName;
}
