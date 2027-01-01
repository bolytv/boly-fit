// Wandelt einen Workout-Plan in eine lineare Abfolge von Schritten für den Trainer um
// und berechnet nach dem Training die Steigerungs-Vorschläge.
import { EX, MUSCLES, EQUIP, GEAR, FLOOR } from '../data/exercises.js';
import { WARMUP, COOLDOWN } from '../data/programs.js';
import { exState, lightest, nextBell, get, hasBells } from './store.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Aktuelles Ziel (Wiederholungen / EMOM-Wdh. / Leitern) für einen Block. */
export function targetFor(block) {
  const s = exState(block.ex);
  if (block.type === 'sets') return clamp(s.reps ?? block.reps[0], block.reps[0], block.reps[1]);
  if (block.type === 'emom') return clamp(s.emom ?? block.reps[0], block.reps[0], block.reps[1]);
  if (block.type === 'ladder') return clamp(s.ladders ?? block.ladders[0], block.ladders[0], block.ladders[1]);
  return null;
}

export function weightFor(block, exId = block.ex) {
  if (EX[exId]?.load === 'none' || block.bw) return 0; // bw: Block ohne Kettlebell (Körpergewicht-Plan)
  if (block.light) return lightest();
  return exState(exId).weight;
}

// ---------- Equipment (Mehr › Mein Equipment) ----------

const equipNow = () => get().profile.equip;
/** Ist eins der nötigen Teile vorhanden? needs leer oder nicht gesetzt: nichts nötig. */
export const equipOk = (needs, equip = equipNow()) => !needs?.length || needs.some((id) => equip.includes(id));
/** „ohne Rucksack“ bzw. „ohne Rucksack und Bank“ für fehlendes Equipment (needs: Alternativen). */
const missingTxt = (needs) => `ohne ${needs.map((id) => EQUIP.find((e) => e.id === id)?.short.replace(/^ohne /, '') ?? id).join(' und ')}`;
const levelOk = (exId, lv, equip) => equipOk(EX[exId].levels[lv]?.needs, equip);

/**
 * Ersatz für eine Übung, deren Equipment fehlt: Pilates-Hilfsmittel (gear) → Matten-Variante (mat),
 * Rucksack, Bank bzw. Tisch (needs) → noEquip, auch über zwei Schritte (Rudern mit Rucksack → Tisch-Rudern → Y-T-W);
 * der Hinweis nennt das zuerst fehlende Teil. Gibt { ex, reps?, note } zurück (note z. B. „ohne Rucksack: statt
 * Rudern mit Rucksack“), sonst null.
 */
export function altFor(exId, { gear = get().profile.gear, equip = equipNow() } = {}) {
  let id = exId;
  let reps;
  let miss = '';
  for (let i = 0; i < 3; i++) {
    const e = EX[id];
    if (e?.gear && !gear.includes(e.gear) && EX[e.mat]) {
      miss ||= `ohne ${GEAR.find((g) => g.id === e.gear)?.name ?? e.gear}`;
      id = e.mat;
    } else if (e?.needs && !equipOk(e.needs, equip) && EX[e.noEquip?.ex]) {
      miss ||= missingTxt(e.needs);
      reps = e.noEquip.reps ?? reps;
      id = e.noEquip.ex;
    } else break;
  }
  return id === exId ? null : { ex: id, ...(reps ? { reps } : {}), note: `${miss}: statt ${EX[exId].name}` };
}

/**
 * Hinweise für Equipment, das nur hilft (Matte, Handtuch): fehlt es, ein kurzer Satz (soft in EQUIP).
 * Matte: Übungen am Boden (FLOOR) und Pilates; Handtuch: Stufen mit aid.
 */
export function softHints(exId, level = null, equip = equipNow()) {
  const e = EX[exId];
  if (!e) return [];
  const want = [];
  if (FLOOR.has(exId) || e.cat === 'pilates') want.push('mat');
  const aid = e.levels && level !== null && level !== undefined ? e.levels[level]?.aid : e.aid;
  if (aid) want.push(aid);
  return want.filter((id) => !equip.includes(id)).map((id) => EQUIP.find((x) => x.id === id)?.soft).filter(Boolean);
}

// ---------- Stufen (Körpergewicht-Übungen) ----------

/** Gespeicherte Stufe (Index) einer Stufen-Übung ohne Rücksicht auf das Equipment, sonst null. */
export function storedLevel(exId) {
  const ex = EX[exId];
  if (!ex?.levels) return null;
  const lv = exState(exId).level;
  return clamp(Number.isInteger(lv) ? lv : ex.start ?? 0, 0, ex.levels.length - 1);
}

/** Nächste Stufe in Richtung dir (+1 schwerer, −1 leichter), die mit dem vorhandenen Equipment geht, sonst null. */
export function nextLevel(exId, lv, dir, equip = equipNow()) {
  const n = EX[exId]?.levels?.length ?? 0;
  for (let i = lv + dir; i >= 0 && i < n; i += dir) if (levelOk(exId, i, equip)) return i;
  return null;
}

/** Stufe, die mit dem Equipment geht: lv selbst, sonst die nächstleichtere, sonst die nächstschwerere. */
export function fitLevel(exId, lv, equip = equipNow()) {
  if (!EX[exId]?.levels || levelOk(exId, lv, equip)) return lv;
  return nextLevel(exId, lv, -1, equip) ?? nextLevel(exId, lv, 1, equip) ?? lv;
}

/**
 * Aktuelle Stufe (Index) einer Stufen-Übung, sonst null. Braucht die gespeicherte Stufe Equipment, das fehlt
 * (z. B. Kniebeuge mit Rucksack), gilt die nächstleichtere Stufe ohne; die gespeicherte bleibt erhalten.
 */
export function levelOf(exId) {
  const lv = storedLevel(exId);
  return lv === null ? null : fitLevel(exId, lv);
}

/** „ohne Rucksack: statt Stufe 3“, wenn levelOf wegen fehlenden Equipments eine andere Stufe nimmt, sonst null. */
export function levelNote(exId) {
  const lv = storedLevel(exId);
  if (lv === null || fitLevel(exId, lv) === lv) return null;
  return `${missingTxt(EX[exId].levels[lv].needs)}: statt Stufe ${lv + 1}`;
}

/**
 * Hinweis zum Equipment für einen Block bzw. eine Übung darin: ersetzt (swap) oder Stufe ohne Equipment.
 * Feste Stufen (Aufwärmen, Pilates nach Wochen) brauchen nie fehlendes Equipment.
 */
export function equipNote(b, exId = b.ex) {
  const swap = b.swap ?? b.swaps?.[exId] ?? b.items?.find((it) => it.ex === exId)?.swap;
  if (swap) return swap;
  const fixed = b.level ?? b.items?.find((it) => it.ex === exId)?.level;
  return fixed === undefined ? levelNote(exId) : null;
}

/**
 * Übung in einer bestimmten Stufe: Name, Aussprache, Bilder und Seitigkeit der Stufe, dazu Anleitung (steps),
 * Trainer-Hinweise (cues) und typische Fehler (mistakes), wenn die Stufe eigene hat, sonst die der Übung.
 * Übungen ohne Stufen kommen unverändert zurück.
 */
export function exAt(exId, level = levelOf(exId)) {
  const ex = EX[exId];
  if (!ex?.levels || level === null || level === undefined) return ex;
  const lv = clamp(level, 0, ex.levels.length - 1);
  const L = ex.levels[lv];
  return {
    ...ex,
    name: L.name,
    spoken: L.spoken,
    spokenPlural: L.spokenPlural ?? ex.spokenPlural,
    unilateral: L.unilateral ?? ex.unilateral,
    poses: L.poses ?? ex.poses,
    img: L.img ?? ex.id,
    level: lv,
    hint: L.hint,
    steps: L.steps ?? ex.steps,
    cues: L.cues ?? ex.cues,
    mistakes: L.mistakes ?? ex.mistakes,
    left: (L.unilateral ?? ex.unilateral) ? L.left ?? ex.left : undefined,
    secPerRep: L.secPerRep,
    baseName: ex.name,
  };
}

/** Spiegelt einen Text links ↔ rechts (linke → rechte, nach links → nach rechts, Linke → Rechte). */
export const mirrorSide = (t) =>
  t.replace(/\b([Ll])ink(?=(?:e[nrs]?|s)\b)|\b([Rr])echt(?=(?:e[nrs]?|s)\b)/g, (m, l, r) =>
    l ? (l === 'L' ? 'Recht' : 'recht') : r === 'R' ? 'Link' : 'link');

/**
 * Was die Seite bei einer einseitigen Übung konkret heißt (left in data/exercises.js), für links bzw. rechts:
 * „Das linke Knie liegt am Boden …“. ex: Übung bzw. exAt(…) einer Stufe. Ohne Angabe ''.
 */
export function sideText(ex, side) {
  const t = ex?.left;
  if (!t || !side) return '';
  return side === 'rechts' ? mirrorSide(t) : t;
}

/**
 * Stufe im Intervall (Tabata): 20 s so viele saubere Wiederholungen wie möglich – höchstens die mittlere Stufe
 * und keine mit Tempo- oder Haltevorgabe (secPerRep), z. B. Kniebeuge höchstens mit mittlerem Rucksack,
 * nie Tempo-Kniebeugen mit schwerem Rucksack.
 */
export function intervalLevel(exId) {
  const lv = levelOf(exId);
  if (lv === null) return null;
  const L = EX[exId].levels;
  for (let i = Math.min(lv, Math.floor((L.length - 1) / 2)); i >= 0; i--) if (!L[i].secPerRep && levelOk(exId, i, equipNow())) return i;
  return 0;
}

/** Stufe eines Blocks bzw. Block-Eintrags: fest im Plan (z. B. im Aufwärmen), im Intervall gedeckelt, sonst die aktuelle. */
const blockLevel = (b, exId = b.ex) => (EX[exId]?.levels ? (b.level ?? (b.type === 'interval' ? intervalLevel(exId) : levelOf(exId))) : null);
export { blockLevel as blockLevelOf };

/**
 * Kettlebell im Intervall (Tabata): eine leichter als in den Sätzen, damit die Technik auch müde sauber bleibt.
 * Gibt es keine leichtere, dieselbe.
 */
export function intervalWeight(b, exId) {
  const w = weightFor(b, exId);
  return w ? nextBell(w, -1) ?? w : 0;
}

// ---------- Zwischenstufen (schwerer Sprung zur nächsten Kettlebell) ----------

/** Ab diesem Sprung (+20 %, z. B. 12 → 16 kg oder 20 → 24 kg) wird die schwerere Kettlebell eine Zwischenstufe. */
export const BIG_JUMP = 0.2;
/** Großer Sprung? Von „ohne Kettlebell“ (0) aus immer. */
export const bigJump = (from, to) => !from || (to - from) / from >= BIG_JUMP - 1e-9;
// Blöcke, in denen es Zwischenstufen gibt (Einheiten: Sätze, Leitern, EMOM-Minuten)
const RAMP_TYPES = ['sets', 'ladder', 'emom'];

/**
 * Anzahl Einheiten mit der schweren Kettlebell in einer Zwischenstufe (Stufe 1 oder 2) bei n Einheiten:
 * Sätze und Leitern: so viele wie die Stufe (1, dann 2), höchstens alle.
 * EMOM: ein Drittel bzw. zwei Drittel der Minuten (12 Minuten: 4, dann 8), mindestens 1.
 */
export function heavyCount(type, stage, n) {
  if (n < 1) return 0;
  const k = type === 'emom' ? Math.round((n * stage) / 3) : stage;
  return clamp(k, 1, n);
}

/** Zwischenstufe eines Blocks mit n Einheiten: { to, stage, heavy, reps } oder null. Schwere Einheiten kommen zuerst. */
export function rampFor(block, n) {
  if (!RAMP_TYPES.includes(block.type) || block.bw || block.light) return null;
  const ex = EX[block.ex];
  if (!ex || ex.load === 'none' || ex.levels) return null;
  const r = exState(block.ex).ramp;
  if (!r) return null;
  // Schwere Sätze unten im Wiederholungsbereich; Leitern behalten ihre Sprossen
  return { to: r.to, stage: r.stage, heavy: heavyCount(block.type, r.stage, n), reps: block.type === 'ladder' ? null : block.reps[0] };
}

// ---------- Schwerste Kettlebell bzw. höchste Stufe erreicht: Variante statt mehr Gewicht ----------

const DENSE = new Set(['swing', 'one-arm-swing', 'dead-stop-swing', 'clean', 'snatch', 'high-pull', 'push-press', 'thruster']);
const HOLD = new Set(['getup', 'half-getup', 'windmill', 'goblet-squat', 'front-squat', 'bulgarian-split-squat', 'reverse-lunge', 'lateral-lunge',
  'glute-bridge', 'row', 'squat', 'split-squat', 'bridge', 'backpack-row', 'table-row', 'back-extension', 'ytw']);

/**
 * Eine kurze Empfehlung, wie es ohne schwerere Kettlebell (bzw. über der höchsten Stufe) weitergeht:
 * schnelle Übungen über Dichte, Kniebeugen, Brücken und Rudern über eine Pause am Umkehrpunkt,
 * Drücken und Kreuzheben über langsames Ablassen.
 * „Mehr Dichte“ setzt der Trainer selbst um: kürzere Pause zwischen den Sätzen bzw. Leitern (denseRest).
 * Im EMOM gibt es keine Satzpause (der Rest der Minute ist die Pause, das Ziel bleibt bei höchstens 15 Wdh.):
 * dort statt Dichte „Explosiver“. type: Block-Typ ('sets', 'ladder', 'emom').
 */
export function variantFor(exId, type) {
  if (EX[exId]?.cat === 'pilates') return { key: 'tempo', short: 'Noch langsamer', text: 'Noch langsamer: jede Wiederholung über vier Zählzeiten hin und vier zurück, am Endpunkt kurz halten.' };
  if (DENSE.has(exId) && type === 'emom') return { key: 'explosiv', short: 'Explosiver', text: 'Explosiver: beim Ziel bleiben und jede Wiederholung noch kraftvoller und sauberer ausführen.' };
  if (DENSE.has(exId)) return { key: 'dichte', short: 'Mehr Dichte', text: `Mehr Dichte: Der Trainer kürzt die Pause zwischen den Sätzen auf ${REST_DENSE} Sekunden.` };
  if (HOLD.has(exId)) return { key: 'pause', short: 'Pause am Umkehrpunkt', text: 'Pause am Umkehrpunkt: jede Wiederholung 2 Sekunden halten, unten bzw. oben.' };
  return { key: 'tempo', short: '3 s ablassen', text: 'Langsamer: jede Wiederholung 3 Sekunden ablassen.' };
}

/** „Mehr Dichte“: Pause zwischen den Sätzen bzw. Leitern (statt 30 s), nie kürzer. */
export const REST_DENSE = 15;

/**
 * Pause zwischen Sätzen bzw. Leitern eines Blocks: normal base, mit der Variante „Mehr Dichte“ (atTop, variantFor)
 * 15 s weniger, aber nie unter REST_DENSE. Wechselpausen zur nächsten Übung bleiben gleich.
 */
export function denseRest(b, base) {
  if (!['sets', 'ladder'].includes(b.type) || b.light || !atTop(b) || variantFor(b.ex, b.type).key !== 'dichte') return base;
  return Math.max(REST_DENSE, base - 15);
}

/**
 * Nächstschwerere Kettlebell für die Steigerung oder null. lightOnly (Übung oder Block, z. B. Dead Bug,
 * Windmühle in der Mobilität): nie schwerer als die leichteste Kettlebell.
 */
export function heavierBell(block, w) {
  const up = nextBell(w, 1);
  if (up === null) return null;
  return (EX[block.ex]?.lightOnly || block.lightOnly) && up > lightest() ? null : up;
}

/** An der schwersten Kettlebell (bzw. höchsten Stufe) und am oberen Ziel? Dann gilt die Variante. */
export function atTop(block) {
  if (!['sets', 'ladder', 'emom'].includes(block.type) || block.light) return false;
  const ex = EX[block.ex];
  if (!ex) return false;
  const hi = block.type === 'ladder' ? block.ladders[1] : block.reps[1];
  if (targetFor(block) < hi) return false;
  if (ex.levels) return nextLevel(block.ex, levelOf(block.ex), 1) === null; // höchste Stufe (mit dem vorhandenen Equipment)
  if (ex.cat === 'pilates') return true; // Pilates ohne Stufen (z. B. mit Ring): oberes Ziel genügt
  if (ex.load === 'none' || block.bw || exState(block.ex).ramp) return false;
  return heavierBell(block, weightFor(block)) === null;
}

// Blöcke des Haupttrainings, die eine Kettlebell- oder Stufen-Hauptübung enthalten können
const MAIN = ['sets', 'ladder', 'emom', 'interval', 'circuit', 'pair'];
const blockExercises = (b) => (b.type === 'interval' ? b.exercises : b.type === 'circuit' || b.type === 'pair' ? b.items.map((i) => i.ex) : [b.ex]);
// Wiederholungen im Aufwärmsatz (Get-up, Halber Get-up: 1 je Seite), sonst etwa 5
const WARM_REPS = { getup: 1, 'half-getup': 1 };

/**
 * Aufwärmsatz (RAMP: „Potentiate“): ein leichter Satz der ersten Kettlebell-Hauptübung am Ende des Aufwärmens.
 * Gewicht: die nächstleichtere Kettlebell; gibt es keine, dasselbe Gewicht mit weniger Wiederholungen.
 * Übungen, die ohne Kettlebell starten (bodyweightStart), immer ohne Kettlebell.
 * Stufen-Übungen (Körpergewicht): die nächstleichtere Stufe; auf der ersten Stufe weniger Wiederholungen.
 * Gibt null zurück, wenn die Einheit kein Aufwärmen oder keine passende Hauptübung hat (z. B. Mobilität).
 */
export function warmupSet(workout) {
  if (!workout.blocks.some((b) => b.type === 'warmup' && !b.noSet)) return null;
  for (const b of workout.blocks) {
    if (!MAIN.includes(b.type)) continue;
    const exId = blockExercises(b).find((id) => EX[id] && (EX[id].levels || (EX[id].load !== 'none' && !b.bw)));
    if (!exId) continue;
    const ex = EX[exId];
    if (ex.levels) {
      const lv = blockLevel(b, exId);
      const down = nextLevel(exId, lv, -1); // nächstleichtere Stufe, die mit dem Equipment geht
      return { type: 'warmset', ex: exId, reps: down !== null ? 5 : 3, weight: 0, level: down ?? lv, section: 'Aufwärmen',
        note: down !== null ? 'Eine Stufe leichter, locker – zählt nicht als Arbeitssatz.' : 'Locker, Technik einschleifen – zählt nicht als Arbeitssatz.' };
    }
    const work = weightFor(b, exId);
    const lighter = ex.bodyweightStart ? 0 : nextBell(work, -1);
    const reps = WARM_REPS[exId] ?? (lighter === null ? 3 : 5);
    return { type: 'warmset', ex: exId, reps, weight: lighter ?? work, section: 'Aufwärmen',
      note: 'Locker, Technik einschleifen – zählt nicht als Arbeitssatz.' };
  }
  return null;
}

// ---------- Planwochen ----------

/** Planwoche (1, 2, …) einer Einheit: done = Anzahl bereits absolvierter Einheiten im Plan. */
export const planWeek = (program, done) => Math.floor(Math.max(0, done) / (program.perWeek || 1)) + 1;

// ---------- Hilfsmittel und Equipment: Ersatzübungen ----------

/**
 * Übung für die vorhandenen Hilfsmittel: Braucht sie eins, das fehlt (gear in data/exercises.js),
 * gilt ihre Matten-Variante (mat). gear: Liste der vorhandenen Hilfsmittel, Standard aus dem Profil.
 */
export function gearEx(exId, gear = get().profile.gear) {
  let id = exId;
  for (let i = 0; i < 3 && EX[id]?.gear && !gear.includes(EX[id].gear) && EX[EX[id].mat]; i++) id = EX[id].mat;
  return id;
}

/**
 * Einheit mit Ersatzübungen für fehlende Hilfsmittel und fehlendes Equipment (altFor): Matten-Variante statt
 * Ring, Band, Ball; Tisch-Rudern statt Rudern ohne Rucksack (ohne Tisch Y-T-W); Ausfallschritt statt Bulgarischer Kniebeuge ohne Bank.
 * Ersetzte Blöcke bzw. Einträge tragen swap (Hinweis „ohne …: statt …“), Intervalle swaps je Übung.
 * Einheiten ohne solche Übungen kommen unverändert zurück.
 */
function withEquip(workout) {
  const opts = { gear: get().profile.gear, equip: equipNow() };
  let changed = false;
  const blocks = workout.blocks.map((b) => {
    if (b.items) {
      const items = b.items.map((it) => {
        const a = altFor(it.ex, opts);
        return a ? { ...it, ex: a.ex, ...(a.reps && it.reps ? { reps: a.reps } : {}), swap: a.note } : it;
      });
      if (items.every((it, i) => it === b.items[i])) return b;
      changed = true;
      return { ...b, items };
    }
    if (b.exercises) {
      const swaps = {};
      const exercises = b.exercises.map((id) => { const a = altFor(id, opts); if (a) swaps[a.ex] = a.note; return a ? a.ex : id; });
      if (!Object.keys(swaps).length) return b;
      changed = true;
      return { ...b, exercises, swaps };
    }
    const a = b.ex && altFor(b.ex, opts);
    if (!a) return b;
    changed = true;
    return { ...b, ex: a.ex, ...(a.reps && b.type === 'sets' ? { reps: a.reps } : {}), swap: a.note };
  });
  return changed ? { ...workout, blocks } : workout;
}

/**
 * Einheit für eine Planwoche: Blöcke mit fromWeek/toWeek gibt es nur in diesen Wochen
 * (z. B. im Plan „Aufbau“ der Snatch erst ab Woche 3, vorher der High Pull).
 * week null: alle Blöcke (Planübersicht). Dazu Ersatzübungen für fehlende Hilfsmittel und fehlendes Equipment (withEquip).
 * Ohne eingetragene Kettlebell entfallen Blöcke mit needsKb (Mobilität: Koffer-Tragen).
 * Einheiten ohne solche Blöcke kommen unverändert zurück.
 */
export function forWeek(workout, week) {
  let w = withEquip(workout);
  if (!hasBells() && w.blocks.some((b) => b.needsKb)) w = { ...w, blocks: w.blocks.filter((b) => !b.needsKb) };
  if (week === null || week === undefined || !w.blocks.some((b) => b.fromWeek || b.toWeek)) return w;
  return { ...w, blocks: w.blocks.filter((b) => (!b.fromWeek || week >= b.fromWeek) && (!b.toWeek || week <= b.toWeek)) };
}

// ---------- Kurzfassung und Entlastungswoche ----------

// Blöcke des Haupttrainings (ohne Aufwärmen, Cool-down und Pausen)
const MAIN_BLOCKS = ['sets', 'ladder', 'emom', 'interval', 'circuit', 'timed', 'pair'];
const twoThirds = (n) => Math.max(1, Math.round((n * 2) / 3));

/** Intervall mit einseitiger Übung (in der aktuellen Stufe)? Dann wechselt die Seite je Durchgang. */
const intervalOneSided = (b) => b.exercises.some((id) => exAt(id, blockLevel(b, id))?.unilateral);

/** Einen Block kürzen: f bildet die Anzahl Sätze, Runden bzw. Leitern auf die neue Anzahl ab. */
function reduceBlock(b, f, mode) {
  switch (b.type) {
    case 'sets': return { ...b, sets: f(b.sets) };
    case 'pair': {
      // fitWorkout hat ggf. schon Runden gestrichen (less): gekürzt wird, was davon übrig ist
      const n = b.rounds - (b.less ?? 0);
      return { ...b, less: (b.less ?? 0) + (n - f(n)) };
    }
    case 'circuit': return { ...b, rounds: f(b.rounds) };
    case 'timed': return { ...b, rounds: f(b.rounds || 1) };
    case 'ladder': {
      const n = targetFor(b) - (b.less ?? 0);
      return { ...b, less: (b.less ?? 0) + (n - f(n)) }; // das Ziel bleibt, nur weniger Leitern
    }
    // EMOM: ein Drittel weniger Minuten (auch in der Kurzfassung – eine Minute weniger spart kaum Zeit)
    case 'emom': return { ...b, minutes: Math.max(3, twoThirds(b.minutes)) };
    case 'interval': {
      // ganze Durchgänge, damit alle Übungen gleich oft drankommen. Mit einseitiger Übung (Seite wechselt
      // je Durchgang, siehe build) immer zwei Durchgänge zusammen, damit links und rechts gleich lang bleiben.
      const k = b.exercises.length * (intervalOneSided(b) ? 2 : 1);
      if (b.rounds <= k) return b;
      const n = mode === 'short' ? b.rounds - k : Math.round((b.rounds * 2) / 3 / k) * k;
      return { ...b, rounds: Math.max(k, n) };
    }
    default: return b;
  }
}

/**
 * Einheit anpassen: Kurzfassung (Kurzcheck „müde“ oder „Wenig Zeit“) und Entlastungswoche.
 *  - Kurzfassung: je Übung ein Satz (Runde, Leiter) weniger, mindestens 1; die letzte Hauptübung entfällt.
 *  - Entlastungswoche: rund ein Drittel weniger Sätze (Runden, Leitern, EMOM-Minuten).
 * Intervalle werden in ganzen Durchgängen gekürzt, mit einseitiger Übung in Doppel-Durchgängen (links und rechts gleich).
 * Gewicht, Stufe und Ziel bleiben gleich. Aufwärmen, Aufwärmsatz und Cool-down bleiben unverändert.
 * Die Mobilitätseinheit wird nie angepasst.
 * Einheiten mit Zeitdeckel (Körpergewicht-Plan) werden zuerst auf den Deckel gebracht (fitWorkout), dann gekürzt.
 * Sonst hoben sich beide auf: Der Deckel hätte die Runden ohnehin gestrichen, die Entlastung brachte kaum etwas.
 * Entlastungswoche mit Zeitdeckel: Intervalle und Zeitübungen wie oben, dann fallen Runden bzw. Leitern weg,
 * bis das Haupttraining etwa ⅔ der normalen (gedeckelten) Dauer hat – auf hohen Stufen stehen Supersätze schon
 * bei 2 Runden, ein Drittel davon wäre sonst gleich die Hälfte.
 */
export function adjustWorkout(workout, { short = false, deload = false } = {}) {
  if (!short && !deload) return workout;
  const fitted = fitWorkout(workout);
  let blocks = fitted.blocks;
  if (deload && workout.maxTraining) {
    const normal = partsOf(...Object.values(build(fitted))).Training;
    blocks = blocks.map((b) => (MAIN_BLOCKS.includes(b.type) && b.type !== 'pair' && b.type !== 'ladder' ? reduceBlock(b, twoThirds, 'deload') : b));
    blocks = trimTo({ ...fitted, blocks }, (normal * 2) / 3, 1, true).blocks;
  } else if (deload) blocks = blocks.map((b) => (MAIN_BLOCKS.includes(b.type) ? reduceBlock(b, twoThirds, 'deload') : b));
  if (short) {
    const main = blocks.map((b, i) => (MAIN_BLOCKS.includes(b.type) ? i : -1)).filter((i) => i >= 0);
    if (main.length > 1) blocks = blocks.filter((_, i) => i !== main[main.length - 1]);
    blocks = blocks.map((b) => (MAIN_BLOCKS.includes(b.type) ? reduceBlock(b, (n) => Math.max(1, n - 1), 'short') : b));
  }
  return { ...workout, blocks };
}

/** Name der Hauptübung, die in der Kurzfassung entfällt (für den Kurzcheck), sonst null. */
export function droppedInShort(workout) {
  const main = workout.blocks.filter((b) => MAIN_BLOCKS.includes(b.type));
  if (main.length < 2) return null;
  const b = main[main.length - 1];
  if (b.type === 'interval' || b.type === 'pair') return b.name;
  if (b.type === 'circuit') return 'Zirkel';
  return exAt(b.ex, b.level ?? levelOf(b.ex))?.name ?? null;
}

function expandBlocks(blocks) {
  const out = [];
  const warm = get().settings.warmup;
  for (const b of blocks) {
    if (b.type === 'warmup') {
      if (!warm) continue;
      out.push(...(b.list ?? WARMUP).map((x) => ({ ...x, section: 'Aufwärmen' })));
      const ws = warmupSet({ blocks });
      if (ws) out.push(ws);
    }
    else if (b.type === 'cooldown') out.push(...(b.list ?? COOLDOWN).map((x) => ({ ...x, section: 'Cool-down' })));
    else out.push(b);
  }
  return out;
}

/** Pausen in Sekunden – zentral für alle Programme. */
export const REST = {
  set: 30, // zwischen Sätzen derselben Übung (ein- wie beidseitig: der Pump bleibt), Leitern und Runden
  change: 90, // beim Wechsel zur nächsten Übung im Haupttraining
  section: 30, // Aufwärmen → Training → Cool-down
  prep: 10, // Übergang: in Position gehen, bevor ein Countdown startet
  turn: 5, // Richtungswechsel einer Kreisbewegung (Halo): direkt weiter, nur kurz umstellen
  explain: 15, // Übergang im Aufwärmen und Cool-down: Erklärung der Übung (how), dann in Position
  explainFirst: 20, // erster Schritt des Trainings: Begrüßung und Erklärung
  pair: 20, // Supersatz: Wechsel zur zweiten Übung (andere Muskeln, kurz umbauen)
  pairRound: 60, // Supersatz: Pause nach jeder Runde
  flow: 15, // Intervall-Paar: kurze Übergänge zwischen allen Sätzen
};

// Leichte Zeitübungen (Dehnen, Mobilität) – danach braucht es keine Erholungspause.
// hold: anstrengende Halteübung ohne Gewicht (Pilates: Hundert, Unterarmstütz) – danach die normale Wechselpause.
const easy = (b) => b.type === 'timed' && !b.hold && (b.light || EX[b.ex].load === 'none');

/** Pause zwischen zwei aufeinanderfolgenden Blöcken. */
function gapBetween(a, b, workout) {
  const sa = a.section || 'Training', sb = b.section || 'Training';
  if (sa !== sb) return REST.section;
  if (sb !== 'Training' || a.type === 'rest' || b.type === 'rest' || easy(a)) return 0;
  return workout.changeRest ?? REST.change;
}

/**
 * Vor zeitgesteuerten Übungen, vor denen keine Pause liegt, einen kurzen Übergang einfügen
 * (auch beim Seitenwechsel), damit der Countdown erst startet, wenn man in Position ist.
 * Im Aufwärmen und Cool-down erklärt der Trainer im Übergang vor jeder neuen Übung, was zu tun ist
 * (how in data/exercises.js bzw. am Eintrag), deshalb ist er dort länger (explain, am Anfang explainFirst).
 */
function addTransitions(steps) {
  const out = [];
  for (const s of steps) {
    const prev = out[out.length - 1];
    const timed = s.kind === 'work' && s.mode === 'time';
    const newEx = !prev || prev.bi !== s.bi;
    const turn = !newEx && s.dir !== undefined && prev?.kind === 'work' && prev.dir !== s.dir;
    const fresh = !prev || (prev.kind === 'work' && (newEx || turn || (s.side && !s.interval && prev.side !== s.side)));
    if (timed && fresh) {
      const explain = newEx && s.section !== 'Training';
      const seconds = !prev ? (explain ? REST.explainFirst : REST.prep) : explain ? REST.explain : turn ? REST.turn : REST.prep;
      out.push({ kind: 'rest', prep: true, seconds, section: s.section, turn: turn || undefined });
    }
    out.push(s);
  }
  return out;
}

// ---------- Zeitdeckel (maxTraining) ----------

// Blöcke, die sich kürzen lassen, und wie weit: höchstens bis auf 2 Runden bzw. 2 Leitern
const MIN_ROUNDS = 2;
const roundsLeft = (b) => (b.type === 'pair' ? b.rounds : b.type === 'ladder' ? targetFor(b) : 0) - (b.less ?? 0);
const oneSided = (b) => blockExercises(b).some((id) => exAt(id, blockLevel(b.type === 'pair' ? b.items.find((i) => i.ex === id) : b, id))?.unilateral);

/**
 * Hält das Haupttraining möglichst unter workout.maxTraining Minuten (Körpergewicht-Plan: 20).
 * Höhere Stufen kosten Zeit, vor allem einseitige (jede Wiederholung pro Seite) und langsame (secPerRep,
 * z. B. Tempo-Kniebeuge), ebenso das langsamere Tempo einer empfohlenen Variante. Liegt die Schätzung
 * darüber, fällt Schritt für Schritt eine Runde (Supersatz, Intervall-Paar) bzw. eine Leiter weg:
 *  1. zuerst Blöcke mit einseitiger Stufe, dann die übrigen,
 *  2. jeweils der Block, der bisher am wenigsten gekürzt wurde,
 *  3. bei Gleichstand der längste.
 * Jeder Block behält mindestens 2 Runden bzw. 2 Leitern – auf den höchsten Stufen kann die Schätzung deshalb
 * über dem Deckel bleiben. Das Ziel für die Steigerung bleibt gleich.
 * Gekürzte Blöcke tragen less (Anzahl Runden bzw. Leitern weniger). Einheiten ohne maxTraining
 * (alle Kettlebell-Pläne) kommen unverändert zurück.
 */
export function fitWorkout(workout) {
  const limit = (workout.maxTraining ?? 0) * 60;
  if (!limit) return workout;
  return trimTo(workout, limit, MIN_ROUNDS);
}

/**
 * Runden (Supersätze, Intervall-Paare) bzw. Leitern streichen, bis das Haupttraining höchstens limit Sekunden
 * dauert (Reihenfolge wie bei fitWorkout), jeder Block behält mindestens minRounds.
 * closest: am Ende den Stand nehmen, der näher am Ziel liegt (letzte Kürzung oder die davor).
 */
function trimTo(workout, limit, minRounds, closest = false) {
  const w = { ...workout, blocks: workout.blocks.map((b) => (b.type === 'pair' || b.type === 'ladder' ? { ...b } : b)) };
  let prev = null;
  for (let guard = 0; guard < 50; guard++) {
    const { steps, blocks } = build(w);
    const t = partsOf(steps, blocks).Training;
    if (t <= limit) {
      if (closest && prev && prev.t - limit < limit - t) w.blocks.forEach((b, i) => { if (prev.less[i] !== undefined) b.less = prev.less[i]; });
      break;
    }
    // geschätzte Sekunden je Block (Pausen innerhalb des Blocks eingeschlossen)
    const secs = new Map();
    steps.forEach((s, i) => {
      const b = blocks[s.bi ?? steps[i + 1]?.bi];
      if (b) secs.set(b, (secs.get(b) ?? 0) + stepSeconds(s, blocks));
    });
    const pick = w.blocks
      .filter((b) => roundsLeft(b) > minRounds)
      .map((b) => ({ b, uni: oneSided(b) ? 0 : 1, less: b.less ?? 0, sec: secs.get(b) ?? 0 }))
      .sort((x, y) => x.uni - y.uni || x.less - y.less || y.sec - x.sec)[0];
    if (!pick) break; // nichts mehr zu kürzen
    prev = { t, less: w.blocks.map((b) => (b.type === 'pair' || b.type === 'ladder' ? b.less ?? 0 : undefined)) };
    pick.b.less = pick.less + 1;
  }
  return w;
}

/**
 * Erzeugt die Schritte. Jeder Schritt:
 *  { kind:'work', mode:'reps'|'time', ex, reps, seconds, weight, side, setNo, setTotal, bi, label, note, section }
 *  { kind:'rest', seconds, prep? }   prep = Übergang („Gleich: …“) statt Pause
 */
export function buildSteps(workout) {
  return build(fitWorkout(workout));
}

function build(workout) {
  const blocks = expandBlocks(workout.blocks);
  const steps = [];
  // Aufeinanderfolgende Pausen zusammenfassen (die längere zählt)
  const rest = (seconds) => {
    if (!(seconds > 0)) return;
    const last = steps[steps.length - 1];
    if (last?.kind === 'rest') last.seconds = Math.max(last.seconds, seconds);
    else steps.push({ kind: 'rest', seconds });
  };

  blocks.forEach((b, bi) => {
    const section = b.section || 'Training';
    const level = b.ex ? blockLevel(b) : null;
    const ex = b.ex && exAt(b.ex, level); // Stufen-Übungen: Seitigkeit der Stufe
    if (bi > 0) rest(gapBetween(blocks[bi - 1], b, workout));
    const first = steps.length;
    switch (b.type) {
      case 'sets': {
        const reps = targetFor(b);
        const ramp = rampFor(b, b.sets); // Zwischenstufe: die ersten Sätze mit der schweren Kettlebell
        for (let i = 0; i < b.sets; i++) {
          if (i) rest(denseRest(b, workout.setRest ?? REST.set));
          const heavy = ramp && i < ramp.heavy;
          steps.push({ kind: 'work', mode: 'reps', ex: b.ex, reps: heavy ? ramp.reps : reps, target: heavy ? ramp.reps : reps,
            weight: heavy ? ramp.to : weightFor(b), perSide: ex.unilateral, setNo: i + 1, setTotal: b.sets, bi, note: b.note, section, level,
            ramp: heavy || undefined, rampBlock: ramp ? true : undefined });
        }
        break;
      }
      case 'warmset': {
        // zählt nicht für Verlauf, Volumen und Steigerung (siehe player.js)
        steps.push({ kind: 'work', mode: 'reps', ex: b.ex, reps: b.reps, target: b.reps, weight: b.weight, perSide: ex.unilateral,
          setNo: 1, setTotal: 1, bi, label: 'Aufwärmsatz', note: b.note, section, warmupSet: true, level, fixedLevel: level !== null });
        break;
      }
      case 'ladder': {
        const target = targetFor(b);
        const n = target - (b.less ?? 0); // gekürzt (fitWorkout): weniger Leitern, das Ziel bleibt
        let setNo = 0;
        const total = n * b.rungs.length;
        const ramp = rampFor(b, n); // Zwischenstufe: die ersten Leitern mit der schweren Kettlebell
        for (let l = 0; l < n; l++) {
          if (l) rest(denseRest(b, REST.set));
          const heavy = ramp && l < ramp.heavy;
          b.rungs.forEach((r, ri) => {
            if (ri) rest(Math.min(b.restRung ?? REST.set, denseRest(b, REST.set)));
            setNo++;
            steps.push({ kind: 'work', mode: 'reps', ex: b.ex, reps: r, weight: heavy ? ramp.to : weightFor(b), perSide: ex.unilateral,
              ramp: heavy || undefined, rampBlock: ramp ? true : undefined,
              setNo, setTotal: total, target, label: `Leiter ${l + 1}/${n} · ${level === null ? 'Stufe' : 'Sprosse'} ${r}`, bi, note: b.note, section,
              ladder: l + 1, ladders: n, rung: ri, rungs: b.rungs, level });
          });
        }
        break;
      }
      case 'emom': {
        const reps = targetFor(b);
        const ramp = rampFor(b, b.minutes); // Zwischenstufe: die ersten Minuten mit der schweren Kettlebell
        for (let m = 0; m < b.minutes; m++) {
          const heavy = ramp && m < ramp.heavy;
          steps.push({ kind: 'work', mode: 'time', ex: b.ex, seconds: 60, reps: heavy ? ramp.reps : reps, target: heavy ? ramp.reps : reps,
            weight: heavy ? ramp.to : weightFor(b), emom: true, ramp: heavy || undefined, rampBlock: ramp ? true : undefined,
            setNo: m + 1, setTotal: b.minutes, label: `EMOM · Minute ${m + 1}/${b.minutes}`, bi, note: b.note, section, level });
        }
        break;
      }
      case 'interval': {
        for (let r = 0; r < b.rounds; r++) {
          const exId = b.exercises[r % b.exercises.length];
          const lv = blockLevel(b, exId); // höchstens mittlere Stufe (intervalLevel)
          const side = exAt(exId, lv).unilateral ? (Math.floor(r / b.exercises.length) % 2 ? 'rechts' : 'links') : null;
          steps.push({ kind: 'work', mode: 'time', ex: exId, seconds: b.work, weight: intervalWeight(b, exId), side,
            setNo: r + 1, setTotal: b.rounds, label: `${b.name} · Runde ${r + 1}/${b.rounds}`, bi, note: b.note, section,
            interval: b.name, work: b.work, pause: b.rest, level: lv, fixedLevel: lv !== levelOf(exId) || undefined });
          if (r < b.rounds - 1) rest(b.rest);
        }
        break;
      }
      case 'circuit': {
        for (let r = 0; r < b.rounds; r++) {
          b.items.forEach((it) => {
            const lv = blockLevel(it);
            const e = exAt(it.ex, lv);
            steps.push({ kind: 'work', mode: it.seconds ? 'time' : 'reps', ex: it.ex, reps: it.reps, seconds: it.seconds,
              weight: weightFor(b, it.ex), perSide: e.unilateral, setNo: r + 1, setTotal: b.rounds,
              label: `Zirkel · Runde ${r + 1}/${b.rounds}`, bi, note: b.note, section, flow: true, level: lv });
          });
          if (r < b.rounds - 1) rest(b.rest);
        }
        break;
      }
      case 'timed': {
        // Runden wie Sätze: Pause erst nach beiden Seiten, Seitenwechsel über den Übergang
        // turns (Halo & Co.): die Zeit je zur Hälfte in beide Richtungen, dazwischen 5 s Wechsel (REST.turn)
        const rounds = b.rounds || 1;
        const turns = b.turns && EX[b.ex].turns?.length === 2;
        const secs = turns ? Math.ceil(secondsFor(b) / 2) : secondsFor(b); // Tragen und Halten: Zeit steigt (range)
        for (let r = 0; r < rounds; r++) {
          if (r) rest(Math.min(b.rest ?? REST.set, REST.set));
          for (const side of b.sides ? ['links', 'rechts'] : [null]) for (const dir of turns ? [0, 1] : [undefined]) {
            steps.push({ kind: 'work', mode: 'time', ex: b.ex, seconds: secs, weight: weightFor(b), side, dir, hold: b.range ? true : undefined,
              setNo: r + 1, setTotal: rounds, bi, note: b.note, section, light: b.light, level, fixedLevel: b.level !== undefined });
          }
        }
        break;
      }
      case 'pair': {
        // Supersatz bzw. Intervall-Paar: zwei Übungen im Wechsel, jede mit eigenem Ziel (Doppel-Progression).
        // Pausen: Supersatz 20 s zum Wechsel, 60 s nach jeder Runde; Intervall-Paar durchgehend 15 s.
        const rounds = b.rounds - (b.less ?? 0); // gekürzt (fitWorkout): weniger Runden
        const between = b.intervall ? REST.flow : REST.pair;
        const after = b.intervall ? REST.flow : REST.pairRound;
        const items = b.items.map((it) => {
          const lv = blockLevel(it);
          // eigener Block je Übung: für Ziel, Bewertung und Steigerung wie bei normalen Sätzen
          const blk = { type: 'sets', ex: it.ex, sets: rounds, reps: it.reps, bw: b.bw };
          return { it, lv, e: exAt(it.ex, lv), blk, reps: targetFor(blk) };
        });
        for (let r = 0; r < rounds; r++) {
          if (r) rest(after);
          items.forEach((x, k) => {
            if (k) rest(between);
            steps.push({ kind: 'work', mode: 'reps', ex: x.it.ex, reps: x.reps, target: x.reps, weight: weightFor(b, x.it.ex),
              perSide: x.e.unilateral, setNo: r + 1, setTotal: rounds, label: `${b.name} · Runde ${r + 1}/${rounds}`,
              bi, note: x.it.note ?? b.note, section, pair: b.name, pairIdx: k, pairSize: items.length, level: x.lv, blk: x.blk });
          });
        }
        break;
      }
      case 'rest':
        rest(b.seconds);
        break;
    }
    // Block ohne Kettlebell: im Trainer keine Gewichtsauswahl
    if (b.bw) for (let j = first; j < steps.length; j++) if (steps[j].kind === 'work') steps[j].bw = true;
    // Ersatz bzw. leichtere Stufe wegen fehlenden Equipments: kurzer Hinweis im Trainer („ohne Rucksack: …“)
    if (section === 'Training') {
      for (let j = first; j < steps.length; j++) {
        const n = steps[j].kind === 'work' && equipNote(b, steps[j].ex);
        if (n) steps[j].equip = n;
      }
    }
  });
  // keine Pause am Ende
  while (steps.length && steps[steps.length - 1].kind === 'rest') steps.pop();
  return { steps: addTransitions(steps), blocks };
}

// Sekunden pro Wiederholung (gemessen an ruhigem, sauberem Tempo); sonst 2,5 s.
// Stufen mit eigener Tempo- oder Haltevorgabe tragen secPerRep (data/exercises.js), das hat Vorrang.
const TEMPO = { swing: 1.8, 'one-arm-swing': 1.8, 'high-pull': 2, snatch: 2.2, getup: 35, windmill: 5, 'glute-bridge': 3, 'dead-bug': 3, 'dead-bug-bw': 3,
  bridge: 3, 'back-extension': 3, 'pike-pushup': 3, ytw: 6, 'split-squat': 3,
  'dead-stop-swing': 3.5, 'half-getup': 15, 'bulgarian-split-squat': 3,
  // Pilates: langsam, im Rhythmus der Atmung (einseitige Übungen je Seite)
  'pi-roll-up': 6, 'pi-ball-rollback': 5, 'pi-bridge': 5, 'pi-ring-bridge': 5, 'pi-toe-tap': 3.5, 'pi-swimming': 3.5,
  'pi-side-kick': 3, 'pi-ring-sidelift': 4, 'pi-clam': 3, 'pi-band-clam': 3, 'pi-leg-circles': 5, 'pi-spine-twist': 5 };

/**
 * Sekunden je Wiederholung einer Übung in einer Stufe: Tempo der Stufe (secPerRep, z. B. Tempo-Kniebeuge:
 * 3 s ab, 2 s halten, 1 s hoch), sonst das der Übung (TEMPO), sonst 2,5 s.
 */
export function secPerRep(exId, level = null) {
  const lv = EX[exId]?.levels && level !== null && level !== undefined ? exAt(exId, level) : null;
  return lv?.secPerRep ?? TEMPO[exId] ?? 2.5;
}

/**
 * Sekunden je Wiederholung für eine Variante (atTop/variantFor), die der Trainer an der schwersten Kettlebell
 * bzw. höchsten Stufe empfiehlt: „Pause am Umkehrpunkt“ und „3 s ablassen“ je etwa 2 s mehr, Pilates
 * „Noch langsamer“ (vier Zählzeiten hin, vier zurück) mindestens 9 s. Stufen mit eigenem Tempo (secPerRep)
 * enthalten ihre Pause bzw. ihr Tempo schon. „Mehr Dichte“ und „Explosiver“ verlängern nichts (Dichte kürzt die Pausen, denseRest).
 */
function variantSeconds(s, base, blocks) {
  if (!blocks || s.section !== 'Training' || s.rampBlock) return base;
  const vb = s.blk ?? blocks[s.bi];
  if (!vb?.ex || !atTop(vb)) return base;
  if (exAt(s.ex, s.level)?.secPerRep) return base;
  const v = variantFor(s.ex, vb.type);
  if (v.key === 'dichte' || v.key === 'explosiv') return base;
  return EX[s.ex]?.cat === 'pilates' ? Math.max(base, 9) : base + 2;
}

/**
 * Geschätzte Dauer eines Schritts in Sekunden (bei Wdh.: Ansage, Griff, ggf. Seitenwechsel).
 * blocks (aus build): dann zählt auch das langsamere Tempo einer empfohlenen Variante mit.
 */
export function stepSeconds(s, blocks = null) {
  if (s.kind === 'rest' || s.mode === 'time') return s.seconds;
  const rep = variantSeconds(s, secPerRep(s.ex, s.level), blocks);
  return s.reps * rep * (s.perSide ? 2 : 1) + (s.perSide ? 5 : 0) + 6;
}

/**
 * Dauer je Abschnitt in Sekunden: { Aufwärmen, Training, Cool-down, gesamt }.
 * Pausen zählen zum Abschnitt, in dem sie liegen; die Pause beim Abschnittswechsel nur zur Gesamtdauer.
 */
export function estimateParts(workout) {
  const { steps, blocks } = buildSteps(workout);
  return partsOf(steps, blocks);
}

function partsOf(steps, blocks = null) {
  const parts = { Aufwärmen: 0, Training: 0, 'Cool-down': 0, gesamt: 0 };
  steps.forEach((s, i) => {
    const sec = stepSeconds(s, blocks);
    parts.gesamt += sec;
    const sec0 = s.section || (steps[i - 1]?.section === steps[i + 1]?.section ? steps[i + 1].section : null);
    if (sec0) parts[sec0] += sec;
  });
  return parts;
}

/** Geschätzte Gesamtdauer in Minuten. */
export function estimateMinutes(workout) {
  return Math.max(1, Math.round(estimateParts(workout).gesamt / 60));
}

/**
 * Schwerpunkt einer Einheit: die häufigsten Hauptmuskelgruppen im Haupttraining (ohne Aufwärmen und
 * Cool-down). Gewichtet nach Sätzen bzw. Zeit: ein Satz (auch eine EMOM-Minute, eine ganze Leiter) zählt 1,
 * Zeitübungen zählen je 30 Sekunden 1. Jede Hauptgruppe der Übung bekommt den vollen Wert. Die Arme zählen nur halb: Sie arbeiten bei fast jedem Drücken
 * und Ziehen mit und würden sonst jede Oberkörper-Einheit vor Rücken, Brust und Schultern anführen.
 * Gezeigt werden 2–4 Gruppen: die zwei stärksten und
 * weitere, solange sie mindestens 40 % der stärksten erreichen. Ergebnis: Gruppen-IDs aus MUSCLES.
 */
export function focusOf(workout) {
  const score = new Map();
  const first = new Map(); // bei Gleichstand zählt, wie oft die Gruppe die erste Hauptgruppe ist
  buildSteps(workout).steps.forEach((s) => {
    if (s.kind !== 'work' || s.section !== 'Training' || !EX[s.ex]) return;
    const w = s.mode === 'time' ? s.seconds / 30 : s.rungs ? 1 / s.rungs.length : 1;
    EX[s.ex].groups.main.forEach((g, i) => {
      score.set(g, (score.get(g) ?? 0) + w * (g === 'arme' ? 0.5 : 1));
      if (!i) first.set(g, (first.get(g) ?? 0) + w);
    });
  });
  const order = MUSCLES.map((m) => m.id);
  const top = [...score].sort((a, b) => b[1] - a[1] || (first.get(b[0]) ?? 0) - (first.get(a[0]) ?? 0) || order.indexOf(a[0]) - order.indexOf(b[0]));
  const max = top[0]?.[1] ?? 0;
  return top.filter(([, v], i) => i < 2 || (i < 4 && v >= max * 0.4)).map(([g]) => g);
}

/**
 * EMOM: Wer in Summe weniger als diesen Anteil der geplanten Wiederholungen geschafft hat (eingetragen je Minute
 * im Trainer), geht gleich eine Wiederholung pro Minute zurück; knapp verfehlt zählt wie ein Fehlversuch.
 */
export const EMOM_MISS = 0.8;

/** Blöcke, die bewertet werden und eine Steigerung bekommen. */
export const PROGRESSIVE = ['sets', 'ladder', 'emom'];

// ---------- Tragen und Halten: Steigerung über die Zeit ----------

/**
 * Obergrenze je Übungsart für Tragen und Halten (Sekunden je Runde bzw. Seite), gilt zusätzlich zum range des Plans.
 * Länger bringt kaum mehr Kraft, nur Ermüdung, und die Haltung leidet – weiter geht es über Gewicht bzw. Stufe:
 *  - Koffer- und Rack-Tragen 60 s: danach entscheidet die Griffkraft, nicht mehr der Rumpf.
 *  - Überkopf-Tragen 45 s: Schulter unter Last über Kopf, müde wird der Arm unsicher.
 *  - Dead Bug 45 s: langsam und kontrolliert, danach geht der untere Rücken ins Hohlkreuz.
 *  - Unterarmstütz 60 s, Seitstütz 45 s je Seite: länger halten bringt wenig, besser die schwerere Stufe.
 *  - Hundert 60 s: 100 Pumpbewegungen dauern etwa eine Minute.
 * Andere Halteübungen mit range: 60 s.
 */
export const HOLD_MAX = { 'suitcase-carry': 60, 'rack-carry': 60, 'overhead-carry': 45, 'dead-bug': 45, 'dead-bug-bw': 45,
  'pi-plank': 60, 'pi-side-plank': 45, 'pi-hundred': 60 };
const holdMax = (exId) => HOLD_MAX[exId] ?? 60;
/** Zeitbereich [von, bis] einer Zeitübung mit range, oben durch HOLD_MAX begrenzt. */
const holdRange = (b) => { const hi = Math.min(b.range[1], holdMax(b.ex)); return [Math.min(b.range[0], hi), hi]; };

/** Sekunden einer Zeitübung: mit range die erreichte Zeit (secs im Übungsstand) im Bereich (höchstens HOLD_MAX), sonst fest. */
export function secondsFor(b) {
  if (b.type !== 'timed' || !b.range) return b.seconds;
  const v = exState(b.ex).secs;
  const [lo, hi] = holdRange(b);
  return clamp(Number.isFinite(v) ? v : b.seconds, lo, hi);
}

/**
 * Steigerung für Tragen und Halten (timed mit range: [von, bis] Sekunden, step: Schritt, Standard 5 s).
 * Treffer heißt: jede Runde (jede Seite) die volle Zeit gehalten. Dann nächstes Mal step Sekunden mehr,
 * bis zum oberen Ende (höchstens HOLD_MAX der Übung). Dort beim Tragen mit bellUp die nächstschwerere Kettlebell
 * und wieder unten beginnen, bei Stufen-Übungen die nächste Stufe (mit dem vorhandenen Equipment), wieder unten;
 * sonst bleibt es (Überkopf-Tragen bleibt leicht, Dead Bug ohne Gewicht).
 * Eine Runde vorzeitig beendet: Fehlversuch, zweimal hintereinander: step zurück. Runden ausgelassen,
 * die übrigen voll gehalten: Die Zeit bleibt.
 * results: [{ block, weight, done, full, planned }] – done: gelaufene Runden, full: davon mit voller Zeit,
 * planned: geplante Runden (je Seite). Ergebnis wie suggestions(): field 'secs', Fehlversuche in holdFails.
 */
export function holdSuggestions(results) {
  const out = [];
  const seen = new Set();
  for (const r of results) {
    const b = r.block;
    if (b?.type !== 'timed' || !b.range || seen.has(b.ex) || !r.planned || !r.done) continue;
    seen.add(b.ex);
    const ex = EX[b.ex];
    const [lo, hi] = holdRange(b);
    const step = b.step ?? 5;
    const st = exState(b.ex);
    const bellUp = !!b.bellUp && ex.load !== 'none' && !b.bw && !b.light;
    const cur = { weight: r.weight ?? 0, value: secondsFor(b) };
    // Stufen-Übung (nicht mit fester Stufe im Plan): am oberen Ende die nächste Stufe
    const lv = ex.levels && b.level === undefined ? (Number.isInteger(r.level) ? r.level : levelOf(b.ex)) : null;
    if (lv !== null) cur.level = lv;
    const up = lv !== null ? nextLevel(b.ex, lv, 1) : null;
    let next = { ...cur };
    let text;
    let neg = false;
    let fails = st.holdFails || 0;
    if (r.full >= r.planned) {
      fails = 0;
      const heavier = bellUp ? heavierBell(b, cur.weight) : null;
      if (cur.value < hi) {
        next.value = Math.min(hi, cur.value + step);
        text = `Volle Zeit gehalten – nächstes Mal ${next.value} s.`;
      } else if (heavier) {
        next = { weight: heavier, value: lo };
        text = `Oberes Ziel erreicht! Weiter mit ${heavier} kg, wieder ${lo} s.`;
      } else if (up !== null) {
        next = { ...cur, level: up, value: lo };
        text = `Oberes Ziel erreicht! Weiter mit Stufe ${up + 1}: ${ex.levels[up].name}, wieder ${lo} s.`;
      } else text = 'Oberes Ziel erreicht – bleib bei dieser Zeit und halte sie sauber.';
    } else if (r.full === r.done) {
      text = 'Nicht alle Runden gemacht – die Zeit bleibt.';
    } else {
      neg = true;
      fails += 1;
      if (fails >= 2 && cur.value > lo) {
        next.value = Math.max(lo, cur.value - step);
        text = `Zweimal nicht die volle Zeit – nächstes Mal ${next.value} s.`;
        fails = 0;
      } else if (fails >= 2) {
        text = 'Bleib bei dieser Zeit. Lieber kurz absetzen als die Haltung verlieren.';
        fails = 0;
      } else text = 'Die Zeit bleibt – nächstes Mal die volle Zeit halten.';
    }
    out.push({ ex: b.ex, name: ex.name, field: 'secs', failField: 'holdFails', cur, next, fails, neg, text, bw: !bellUp, hold: true,
      changed: next.value !== cur.value || next.weight !== cur.weight || next.level !== cur.level });
  }
  return out;
}

/**
 * Steigerungs-Vorschläge nach dem Training (Doppel-Progression):
 * erst das Ziel (Wdh., EMOM-Wdh., Leitern) bis zum oberen Ende steigern – um 1 (gut) bzw. 2 (leicht),
 * mindestens aber auf die Zahl, die in allen Sätzen geschafft wurde –
 * dann die nächstschwerere Kettlebell und wieder unten beginnen.
 * Großer Sprung (ab +20 %, z. B. 12 → 16 kg): erst eine Zwischenstufe. Stufe 1: der erste Satz (Leiter,
 * ein Drittel der EMOM-Minuten) mit der schweren Kettlebell unten im Wiederholungsbereich, der Rest wie bisher;
 * Stufe 2: zwei Sätze (zwei Drittel); dann alle Sätze schwer. Jede Stufe rückt erst vor, wenn alle Sätze
 * geschafft sind und die Bewertung nicht „schwer“ ist. Zweimal zu schwer: eine Stufe zurück.
 * An der schwersten Kettlebell: eine Variante (Tempo, Pause am Umkehrpunkt, Dichte) als Empfehlung.
 * Stufen-Übungen (Körpergewicht): statt der nächsten Kettlebell die nächste Stufe. Wer schon in allen
 * Sätzen das obere Ende geschafft hat, steigt direkt auf. Bei wiederholten Problemen eine Stufe zurück.
 * results: [{ block, weight, level, done:[reps…], target, targets?:[…], heavyDone?, incomplete?, rating:'leicht'|'gut'|'schwer' }]
 *   targets: Ziel je Satz (Zwischenstufe: schwere Sätze haben ein anderes Ziel), heavyDone: Anzahl geschaffter schwerer Sätze.
 *   incomplete: nicht alle geplanten Sätze gemacht (vorzeitig beendet, übersprungen) – dann keine Steigerung;
 *   ein Rückschritt („schwer“, Ziel verfehlt) zählt wie bisher.
 * EMOM: Gesteigert wird nur, wenn in jeder Minute alle Wiederholungen geschafft sind; deutlich weniger
 * (unter EMOM_MISS) nimmt das Ziel gleich um eine Wiederholung zurück.
 * Jeder Vorschlag trägt neg: true, wenn er ein Rückschritt wäre oder Fehlversuche zählt (für Kurzfassung).
 */
export function suggestions(results) {
  const out = [];
  const seen = new Set();
  for (const r of results) {
    const b = r.block;
    if (!PROGRESSIVE.includes(b.type) || seen.has(b.ex)) continue;
    seen.add(b.ex);
    const ex = EX[b.ex];
    const levels = ex.levels;
    const field = b.type === 'sets' ? 'reps' : b.type === 'emom' ? 'emom' : 'ladders';
    const [lo, hi] = b.type === 'ladder' ? b.ladders : b.reps;
    const unit = field === 'ladders' ? 'Leitern' : field === 'emom' ? 'Wdh. pro Minute' : 'Wdh.';
    // Jeder Satz (jede EMOM-Minute, jede Sprosse) gegen seine eigene Vorgabe. Leitern: Ziel ist die Sprosse,
    // nicht die Anzahl Leitern (r.target); fehlt targets, gilt die Sprosse aus dem Plan.
    const goalAt = (i) => (b.type === 'ladder' ? r.targets?.[i] ?? b.rungs[i % b.rungs.length] : r.targets?.[i] ?? r.target);
    const allHit = r.done.every((d, i) => d >= goalAt(i));
    const st = exState(b.ex);
    const ramp = !levels && ex.load !== 'none' && !b.bw && st.ramp ? { ...st.ramp } : null;
    const cur = { weight: r.weight, value: r.target };
    if (levels) cur.level = Number.isInteger(r.level) ? r.level : levelOf(b.ex);
    if (ramp) cur.ramp = ramp;
    let next = { ...cur };
    let text = '';
    let neg = false;
    let fails = st.fails || 0;
    const lvName = (lv) => `Stufe ${lv + 1}: ${levels[lv].name}`;
    // Nächste bzw. vorige Stufe, die mit dem vorhandenen Equipment geht (ohne Rucksack: Rucksack-Stufen überspringen)
    const up = levels ? nextLevel(b.ex, cur.level, 1) : null;
    const down = levels ? nextLevel(b.ex, cur.level, -1) : null;
    const levelUp = () => {
      next = { ...cur, level: up, value: lo };
      text = `Ziel erreicht! Weiter mit ${lvName(next.level)}, ${lo} ${unit}.`;
    };
    // Höhere Stufen gibt es, aber nur mit Equipment, das fehlt: „ohne Rucksack“
    const lockTxt = () => {
      const lv = levels.findIndex((L, i) => i > cur.level && !equipOk(L.needs));
      return lv >= 0 ? ` ${missingTxt(levels[lv].needs)}` : '';
    };
    const kgTxt = (w) => (w ? `${w} kg` : 'ohne Kettlebell');
    const withW = (w) => (w ? `mit ${w} kg` : 'ohne Kettlebell');
    // „den ersten Satz“, „die ersten 2 Sätze“ … je Block-Typ
    const firstUnits = (k) => (b.type === 'emom' ? (k === 1 ? 'die erste Minute' : `die ersten ${k} Minuten`)
      : b.type === 'ladder' ? (k === 1 ? 'die erste Leiter' : `die ersten ${k} Leitern`) : (k === 1 ? 'den ersten Satz' : `die ersten ${k} Sätze`));
    const units = b.type === 'emom' ? b.minutes : b.type === 'ladder' ? Math.max(1, Math.round(r.done.length / b.rungs.length)) : b.sets;
    const stageTxt = (stage, to, from) => `${firstUnits(heavyCount(b.type, stage, units))} ${withW(to)}, den Rest ${withW(from)}`;

    if (ramp) {
      // Zwischenstufe läuft
      if (!r.heavyDone) {
        text = `Zwischenstufe ${ramp.stage} bleibt: ${stageTxt(ramp.stage, ramp.to, cur.weight)}.`;
      } else if (r.rating !== 'schwer' && allHit && r.incomplete) {
        text = 'Nicht alle Sätze gemacht – die Zwischenstufe bleibt.';
      } else if (r.rating !== 'schwer' && allHit) {
        fails = 0;
        if (ramp.stage >= 2) {
          next = { weight: ramp.to, value: lo, ramp: null };
          text = `Zwischenstufe geschafft! Ab jetzt alle ${b.type === 'emom' ? 'Minuten' : b.type === 'ladder' ? 'Leitern' : 'Sätze'} ${withW(ramp.to)}, ${lo} ${unit}.`;
        } else {
          next = { ...cur, ramp: { to: ramp.to, stage: 2 } };
          text = `Geschafft! Nächste Zwischenstufe: ${stageTxt(2, ramp.to, cur.weight)}.`;
        }
      } else {
        neg = true;
        fails += 1;
        if (fails >= 2 && ramp.stage === 2) {
          next = { ...cur, ramp: { to: ramp.to, stage: 1 } };
          text = `Zweimal zu schwer – zurück zu ${stageTxt(1, ramp.to, cur.weight)}.`;
          fails = 0;
        } else if (fails >= 2) {
          text = `Bleib bei ${stageTxt(1, ramp.to, cur.weight)} – Technik vor Gewicht.`;
          fails = 0;
        } else text = `Zwischenstufe bleibt – Technik vor Gewicht.`;
      }
    } else if (r.rating !== 'schwer' && allHit && r.incomplete) {
      text = 'Nicht alle Sätze gemacht – das Ziel bleibt.';
    } else if (r.rating !== 'schwer' && allHit) {
      fails = 0;
      // Mehr geschafft als geplant? Dann zählt, was in allen Sätzen drin war.
      const got = b.type === 'sets' && r.done.length ? Math.min(...r.done) : 0;
      if (levels && up !== null && (cur.value >= hi || got >= hi)) levelUp();
      else if (cur.value < hi) {
        next.value = Math.min(hi, Math.max(cur.value + (r.rating === 'leicht' ? 2 : 1), got));
        text = got > cur.value
          ? `Du hast ${r.done.length > 1 ? 'in jedem Satz ' : ''}${got} geschafft – nächstes Mal ${next.value} ${unit}.`
          : `Nächstes Mal ${next.value} ${unit}.`;
      } else if (levels) {
        text = `Höchste Stufe${lockTxt()} und oberes Ziel erreicht. Weiter mit einer Variante – ${variantFor(b.ex, b.type).text}`;
      } else {
        const heavier = heavierBell(b, cur.weight);
        if (heavier && ex.load !== 'none') {
          if (bigJump(cur.weight, heavier) && units > 1) {
            // Großer Sprung: Zwischenstufe statt alle Sätze schwer
            next = { ...cur, ramp: { to: heavier, stage: 1 } };
            text = `Ziel erreicht! ${kgTxt(heavier)} ist ein großer Sprung, deshalb eine Zwischenstufe: nächstes Mal ${stageTxt(1, heavier, cur.weight)}.`;
          } else {
            next = { weight: heavier, value: lo };
            text = `Ziel erreicht! Weiter mit ${heavier} kg und ${lo} ${unit}.`;
          }
        } else {
          text = ex.cat === 'pilates'
            ? `Oberes Ziel erreicht. Weiter mit einer Variante – ${variantFor(b.ex, b.type).text}`
            : ex.load !== 'none' && nextBell(cur.weight, 1) && cur.weight
            ? `Oberes Ziel erreicht. Hier bleibt es bei der leichtesten Kettlebell. Weiter mit einer Variante – ${variantFor(b.ex, b.type).text}`
            : ex.load === 'none'
            ? 'Ziel erreicht – bleib dran.'
            : !cur.weight && !hasBells()
            ? 'Oberes Ziel erreicht. Mit einer Kettlebell geht es weiter: Trag sie unter Mehr › Meine Kettlebells ein.'
            : `Schwerste Kettlebell und oberes Ziel erreicht. Weiter mit einer Variante – ${variantFor(b.ex, b.type).text}`;
        }
      }
    } else {
      neg = true;
      fails += 1;
      // EMOM: in Summe deutlich weniger geschafft (unter EMOM_MISS des Ziels) – gleich eine Wiederholung zurück
      const sum = (xs) => xs.reduce((a, x) => a + x, 0);
      const missed = b.type === 'emom' && r.done.length && sum(r.done) < EMOM_MISS * sum(r.done.map((_, i) => goalAt(i)));
      if (missed && cur.value > lo) {
        next.value = cur.value - 1;
        text = `Deutlich weniger geschafft – nächstes Mal ${next.value} ${unit}.`;
        fails = 0;
      } else if (fails >= 2 && cur.value > lo) {
        next.value = cur.value - 1;
        text = `Zweimal zu schwer – wir gehen auf ${next.value} ${unit} zurück.`;
        fails = 0;
      } else if (fails >= 2 && levels) {
        if (down !== null) {
          next = { ...cur, level: down, value: hi };
          text = `Zweimal zu schwer – zurück zu ${lvName(next.level)}, sauber bis ${hi} ${unit}.`;
        } else text = 'Bleib beim aktuellen Ziel und achte auf saubere Technik.';
        fails = 0;
      } else if (fails >= 2 && cur.value <= lo) {
        const lighter = nextBell(cur.weight, -1);
        if (lighter) {
          next.weight = lighter;
          next.value = hi;
          text = `Zweimal zu schwer – mit ${lighter} kg sauber bis ${hi} ${unit} arbeiten.`;
        } else text = 'Bleib beim aktuellen Ziel und achte auf saubere Technik.';
        fails = 0;
      } else {
        text = levels ? 'Ziel bleibt gleich – sauber vor schwer.' : 'Ziel bleibt gleich – Technik vor Gewicht.';
      }
    }
    const rampKey = (x) => (x ? `${x.to}/${x.stage}` : '');
    out.push({
      ex: b.ex, name: ex.name, field, cur, next, fails, neg, text: text.replace(/\.\./g, '.'), bw: !!b.bw,
      // ramp: Zwischenstufe nach dem Training (null = keine); nur bei Kettlebell-Übungen gesetzt
      ramp: !levels && ex.load !== 'none' && !b.bw ? (next.ramp === undefined ? null : next.ramp) : undefined,
      changed: next.weight !== cur.weight || next.value !== cur.value || next.level !== cur.level || rampKey(next.ramp) !== rampKey(cur.ramp),
    });
  }
  return out;
}
