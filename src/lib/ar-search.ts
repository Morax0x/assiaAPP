/** Arabic-tolerant LIKE pattern: hamza/alef forms, ta marbuta/ha, ya/alef maqsura and diacritics all match each other. */
export function arPattern(term: string) {
  const t = term
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[%_,()*"\\]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return "%" + t.replace(/[أإآا]/g, "_").replace(/[ةه]/g, "_").replace(/[ىي]/g, "_") + "%";
}

const fold = (x: string) => x.replace(/[ً-ٰٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();
/** Same tolerance as arPattern, but for filtering already-loaded strings. */
export function arMatch(text: string, term: string) {
  return fold(text).includes(fold(term).trim());
}
