// Auswertungen aus dem Verlauf: Bilanz eines Plans und Empfehlung für den nächsten Plan.
// Alles wird aus den geprüften Daten (normalize() in store.js) berechnet. Ausgegeben werden
// nur Zahlen und bekannte Namen aus data/exercises.js bzw. data/programs.js.
import { EX } from '../data/exercises.js';
import { PROGRAM } from '../data/programs.js';
import { get } from './store.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const kg = (w) => (w ? `${String(w).replace('.', ',')} kg` : 'ohne');

/** Anzahl Einheiten eines Plans (0 = ohne Ende, z. B. Mobilität). */
export const planTotal = (p) => (p?.weeks ? p.weeks * p.perWeek : 0);

/** Plan bis zur letzten Einheit geschafft? */
export function planDone(pid) {
  const p = Object.hasOwn(PROGRAM, pid) && PROGRAM[pid];
  const pr = get().progress[pid];
  return !!p && planTotal(p) > 0 && !!pr && pr.done >= planTotal(p);
}

// ---------- Zählregel und Sätze ----------

/**
 * Zählt ein Training (Planfortschritt, Wochenziel, Serie, Entlastungswoche, Verlaufszahlen)?
 * Regel: Im Haupttraining wurde tatsächlich etwas erbracht – mindestens ein Satz mit mehr als 0 Wdh.
 * oder eine Zeitübung mit gelaufener Zeit. Aufwärmen und Cool-down (part) zählen dafür nicht.
 * Gilt für vollständige wie vorzeitig beendete Trainings gleich. Ältere Einträge ohne part: jeder Eintrag zählt.
 */
export function trained(h) {
  return (h?.entries ?? []).some((en) => !en.part && ((en.sets ?? []).some((r) => num(r) > 0) || num(en.seconds) > 0));
}

/**
 * Sätze eines Verlaufseintrags (oder Ergebnisses) einzeln: [{ reps, weight, level, perSide }].
 * Neue Einträge tragen setWeights / setLevels / setSides, wenn sich Gewicht, Stufe oder Seitigkeit
 * innerhalb der Übung geändert haben. Fehlen sie (ältere Einträge, kein Wechsel), gelten weight, level und perSide.
 */
export function setsOf(en, reps = en.sets ?? []) {
  const per = (a) => (Array.isArray(a) && a.length === reps.length ? a : null);
  const ws = per(en.setWeights), ls = per(en.setLevels), ps = per(en.setSides);
  const lv = Number.isInteger(en.level) ? en.level : null;
  return reps.map((r, i) => ({
    reps: num(r),
    weight: ws ? num(ws[i]) : num(en.weight),
    level: ls ? (Number.isInteger(ls[i]) ? ls[i] : null) : lv,
    perSide: ps ? ps[i] === true : !!en.perSide,
  }));
}

/** Volumen eines Eintrags in kg: je Satz Wdh. × Gewicht (pro Seite doppelt). */
export const entryVolume = (en) => setsOf(en).reduce((t, x) => t + x.reps * x.weight * (x.perSide ? 2 : 1), 0);

/** Bester Satz eines Eintrags bzw. Ergebnisses als { weight, level, top } (siehe better). */
function bestSet(en, exId, reps) {
  let best = null;
  for (const x of setsOf(en, reps)) {
    const v = { weight: x.weight, level: x.level, top: x.reps };
    if (!best || better(v, best, exId)) best = v;
  }
  return best;
}

// Blöcke mit Wiederholungen, die für Fortschritt zählen (keine Zeitübungen, kein Aufwärmsatz – der wird nie gespeichert)
const REP_TYPES = ['sets', 'ladder', 'emom'];

/**
 * Leistung je Übung in einem Training: { weight, level, top } – top = meiste Wiederholungen in einem Satz.
 * Mehrere Einträge derselben Übung: der stärkste zählt.
 */
function sessionValues(h, types = REP_TYPES) {
  const out = new Map();
  for (const en of h.entries) {
    if (!Object.hasOwn(EX, en.ex) || (en.type !== undefined && !types.includes(en.type)) || !en.sets?.length) continue; // ohne type: ältere Einträge mit Sätzen
    // Je Satz mit dem Gewicht bzw. der Stufe dieses Satzes (Wechsel mitten in der Übung)
    const v = { ...bestSet(en, en.ex), ladder: en.type === 'ladder' };
    const old = out.get(en.ex);
    if (!old || better(v, old, en.ex)) out.set(en.ex, v);
  }
  return out;
}

/** Ist a besser als b? Stufen-Übungen: Stufe, dann Wdh.; sonst Gewicht, dann Wdh. */
export function better(a, b, exId) {
  if (EX[exId]?.levels) {
    if ((a.level ?? -1) !== (b.level ?? -1)) return (a.level ?? -1) > (b.level ?? -1);
  } else if (a.weight !== b.weight) return a.weight > b.weight;
  return a.top > b.top;
}

/**
 * Bilanz eines abgeschlossenen Plans: { units, from, to, lines:[{ name, change }] } oder null.
 * Fortschritte: erster gegen letzten Wert jeder Übung im Zeitraum des Plans, höchstens 4,
 * zuerst schwerere Kettlebell bzw. höhere Stufe, dann mehr Wiederholungen.
 */
export function planSummary(pid) {
  if (!planDone(pid)) return null;
  const st = get();
  const pr = st.progress[pid];
  const since = Date.parse(pr.startedAt) || 0;
  const sessions = st.history
    .filter((h) => h.programId === pid && trained(h) && Date.parse(h.date) >= since - 60000)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const first = new Map();
  const last = new Map();
  for (const h of sessions) {
    for (const [ex, v] of sessionValues(h)) {
      if (!first.has(ex)) first.set(ex, v);
      last.set(ex, v);
    }
  }
  const lines = [];
  for (const [ex, a] of first) {
    const b = last.get(ex);
    const name = EX[ex].name;
    if (EX[ex].levels) {
      if (a.level !== null && b.level !== null && b.level > a.level) lines.push({ name, change: `Stufe ${a.level + 1} → ${b.level + 1}`, score: 100 + (b.level - a.level) });
      else if (a.level === b.level && b.top > a.top && !a.ladder) lines.push({ name, change: `${a.top} → ${b.top} Wdh.`, score: (b.top - a.top) / Math.max(1, a.top) });
    } else if (b.weight > a.weight) {
      lines.push({ name, change: `${a.weight ? String(a.weight).replace('.', ',') : 'ohne'} → ${kg(b.weight)}`, score: 100 + (b.weight - a.weight) / Math.max(1, a.weight) });
    } else if (b.weight === a.weight && b.top > a.top && !a.ladder) {
      lines.push({ name, change: `${a.top} → ${b.top} Wdh.`, score: (b.top - a.top) / Math.max(1, a.top) });
    }
  }
  lines.sort((x, y) => y.score - x.score);
  return {
    units: pr.done,
    from: sessions[0]?.date ?? null,
    to: sessions[sessions.length - 1]?.date ?? null,
    lines: lines.slice(0, 4),
  };
}

/** Mit Kettlebell trainiert? (Verlauf außerhalb des Körpergewicht-Plans mit Gewicht) */
const usedKettlebell = () => get().history.some((h) => h.programId !== 'koerpergewicht' && trained(h) && h.entries.some((en) => num(en.weight) > 0));

/**
 * Empfehlung für den nächsten Plan nach dem Abschluss (eine, einfach):
 * Grundlagen → Aufbau; Aufbau → Kraft oder Kondition je nach Zielen (Kondition zuerst nur bei Ziel Kondition ohne Kraft);
 * Kraft → Kondition und umgekehrt, solange der andere Plan noch nicht abgeschlossen ist – danach der Plan zum
 * Hauptziel noch einmal, mit den neuen Gewichten (keine endlose Schleife zwischen beiden);
 * Körpergewicht und Pilates → noch einmal; Körpergewicht mit Kettlebell-Erfahrung Grundlagen (bzw. der nächste Schritt);
 * Mobilität → keine.
 */
export function recommend(pid) {
  const goals = get().profile.goals;
  const order = goals.includes('kondition') && !goals.includes('kraft') ? ['kondition', 'kraft'] : ['kraft', 'kondition'];
  const byGoal = () => order.find((x) => !planDone(x)) ?? order[0];
  switch (pid) {
    case 'grundlagen': return 'aufbau';
    case 'aufbau': return byGoal();
    case 'kraft': return planDone('kondition') ? order[0] : 'kondition';
    case 'kondition': return planDone('kraft') ? order[0] : 'kraft';
    case 'pilates': return 'pilates'; // noch einmal, auf den erreichten Stufen
    case 'koerpergewicht':
      if (!usedKettlebell()) return 'koerpergewicht';
      return !planDone('grundlagen') ? 'grundlagen' : !planDone('aufbau') ? 'aufbau' : byGoal();
    default: return null;
  }
}

/** Ein Satz, warum der empfohlene Plan passt (Wechsel zu diesem Plan). */
export const REASON = {
  grundlagen: 'Mit der Kettlebell von Grund auf: Swing, Goblet Squat, Rudern und Get-up.',
  aufbau: 'Die Brücke zu Kraft und Kondition: Einarmiger Swing, Clean, Push Press und erste Snatches.',
  kraft: 'Weniger Wiederholungen, mehr Spannung: Clean & Press, Front Squat, Rudern und Get-up.',
  kondition: 'Kurz und intensiv: Swing-EMOM, Tabata und Zirkel.',
  koerpergewicht: 'Ganzkörpertraining ohne Kettlebell: Supersätze, Leitern und Tabata mit Stufen statt Gewichten.',
  pilates: 'Ruhig auf der Matte: Körpermitte, Rücken und Haltung.',
};

/**
 * Ein Satz, warum derselbe Plan noch einmal passt. Pilates: Die Übungen behalten Stufen und Ziele, Hundert
 * und Unterarmstütz sind aber an die Planwochen gebunden und beginnen wieder leicht.
 */
export const REASON_AGAIN = {
  kraft: 'Kondition hast du schon geschafft. Noch eine Runde Kraft mit deinen neuen Gewichten.',
  kondition: 'Kraft hast du schon geschafft. Noch eine Runde Kondition mit deinen neuen Gewichten.',
  koerpergewicht: 'Noch eine Runde mit denselben Einheiten, jetzt auf deinen höheren Stufen.',
  pilates: 'Noch eine Runde: Die Übungen behalten deine Stufen und Ziele, Hundert und Unterarmstütz steigen wieder Woche für Woche.',
};

// ---------- Bestwerte ----------

// Für Bestwerte zählen alle Blöcke mit Wiederholungen (Supersätze sind als 'sets' gespeichert),
// keine Zeitübungen und keine Aufwärmsätze (werden nie gespeichert).
const RECORD_TYPES = [...REP_TYPES, 'circuit'];

/** Bestwerte je Übung aus dem Verlauf: Map exId → { weight, level, top, date }. */
export function bests(history = get().history) {
  const out = new Map();
  for (const h of history) {
    for (const [ex, v] of sessionValues(h, RECORD_TYPES)) {
      const o = out.get(ex);
      if (!o || better(v, o, ex)) out.set(ex, { ...v, date: h.date });
    }
  }
  return out;
}

/** Verlauf einer Übung, ältester zuerst: [{ t, weight, level, top }] – je Training der beste Wert. */
export function exerciseSeries(exId) {
  return get().history
    .map((h) => ({ t: Date.parse(h.date), v: sessionValues(h, RECORD_TYPES).get(exId) }))
    .filter((x) => x.v && Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t)
    .map((x) => ({ t: x.t, ...x.v }));
}

/**
 * Neue Bestwerte in einem gerade beendeten Training (vor dem Speichern).
 * results: wie in player.js ({ block, ex, weight, level, done, mode }). Nur Übungen, die schon im Verlauf sind.
 * Gibt höchstens max Einträge { ex, weight, level, top, perSide } zurück, schwerere Kettlebell bzw. höhere Stufe zuerst.
 */
export function newRecords(results, max = 2) {
  const prev = bests();
  const cur = new Map();
  for (const r of results) {
    if (!Object.hasOwn(EX, r.ex) || r.mode !== 'reps' || !r.done.length || !RECORD_TYPES.includes(r.block.type)) continue;
    const v = { ex: r.ex, ...bestSet(r, r.ex, r.done), perSide: !!r.perSide };
    const o = cur.get(r.ex);
    if (!o || better(v, o, r.ex)) cur.set(r.ex, v);
  }
  return [...cur.values()]
    .filter((v) => prev.has(v.ex) && v.top > 0 && better(v, prev.get(v.ex), v.ex))
    .map((v) => {
      const p = prev.get(v.ex);
      const heavier = EX[v.ex].levels ? (v.level ?? -1) > (p.level ?? -1) : v.weight > p.weight;
      return { ...v, score: heavier ? 1 : 0 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}
