/** Arabic-tolerant LIKE pattern: hamza/alef forms, ta marbuta/ha, ya/alef maqsura and diacritics all match each other. */
export function arPattern(term: string) {
  const t = term
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[%_,()*"\\]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return "%" + t.replace(/[أإآا]/g, "_").replace(/[ةه]/g, "_").replace(/[ىي]/g, "_") + "%";
}
