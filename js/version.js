// Sichtbare Versionsnummer („Version 1.0“, „1.1“ …) in den Einstellungen.
// Der interne Zähler ist VERSION in sw.js (boly-fit-vNN). Er steigt bei jedem Update und dient nur dazu, dass
// Handys die neue Fassung laden. Die Seite liest ihn aus dem Namen des App-Caches, sw.js bleibt die einzige Quelle.
// Anzeige: MAJOR.(NN − BASE). Für ein großes Update (2.0): MAJOR erhöhen und BASE auf die NN dieses Updates setzen.
export const MAJOR = 1;
export const BASE = 75;

/** Sichtbare Version zur internen Nummer n; ohne Nummer (noch kein Cache) bzw. älter als BASE: MAJOR.0. */
export const versionLabel = (n) => `${MAJOR}.${Number.isInteger(n) && n > BASE ? n - BASE : 0}`;

/** Interne Nummer der neuesten App-Fassung im Cache, sonst null. */
export async function buildNumber() {
  try {
    const nums = (await caches.keys()).map((k) => /^boly-fit-v(\d+)$/.exec(k)?.[1]).filter(Boolean).map(Number);
    return nums.length ? Math.max(...nums) : null;
  } catch { return null; }
}
