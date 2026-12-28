// Wochenrhythmus: Wochenziel mit Serie und Entlastungswoche.
// Alles wird aus dem geprüften Verlauf (normalize() in store.js) berechnet, nur Zahlen werden ausgegeben.
import { get, update } from './store.js';
import { trained } from './stats.js';

const DAY = 864e5;

/** Montag 0:00 (Ortszeit) der Woche, in der t liegt – als Zeitstempel. */
export function weekStart(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
// Montag der Vorwoche (über die Uhrzeit-Umstellung hinweg sicher)
const prevWeek = (w) => weekStart(w - 1);

const time = (h) => Date.parse(h.date);
// Nur Trainings mit erbrachter Leistung (trained in stats.js). Lockere Mobilitäts-Einheiten zählen nur,
// wenn Mobilität der aktive Plan ist.
const counts = (h, st) => Number.isFinite(time(h)) && trained(h) && (h.programId !== 'mobilitaet' || st.activeProgram === 'mobilitaet');

// ---------- Wochenziel ----------

/**
 * Wochenziel statt Tages-Streak:
 *  goal   = Anzahl der geplanten Trainingstage pro Woche (Einstellungen)
 *  done   = Tage mit Training in dieser Woche (Mo–So; mehrere Einheiten an einem Tag zählen einmal)
 *  streak = Wochen in Folge mit erreichtem Ziel. Ruhetage sind kein Bruch. Die laufende Woche zählt mit,
 *           sobald das Ziel erreicht ist, und bricht die Serie nicht, solange sie noch läuft.
 * Gemessen wird jede Woche am aktuellen Ziel (frühere Einstellungen werden nicht gespeichert).
 */
export function weekGoal(st = get(), now = Date.now()) {
  const goal = Math.max(1, st.profile.days.length);
  const days = new Map(); // Wochenbeginn → Set der Trainingstage
  for (const h of st.history) {
    if (!counts(h, st)) continue;
    const t = time(h);
    if (t > now) continue;
    const w = weekStart(t);
    if (!days.has(w)) days.set(w, new Set());
    days.get(w).add(new Date(t).toDateString());
  }
  const cur = weekStart(now);
  const done = days.get(cur)?.size ?? 0;
  let streak = done >= goal ? 1 : 0;
  for (let w = prevWeek(cur), guard = 0; guard < 1000 && (days.get(w)?.size ?? 0) >= goal; w = prevWeek(w), guard++) streak++;
  return { done, goal, streak };
}

// ---------- Entlastungswoche ----------

/**
 * Regel (dokumentiert in README):
 *  - Angebot nach 5 zusammenhängenden, abgeschlossenen Kalenderwochen mit Training seit der letzten
 *    Entlastungswoche (bzw. seit dem ersten Training) – also etwa jede 6. Woche. Eine Kalenderwoche ganz
 *    ohne Training ist selbst Erholung und beginnt die Zählung neu. Oder
 *  - wenn die letzten 3 regulären Einheiten (ohne Kurzfassung, Entlastung oder vorzeitiges Ende)
 *    jeweils mindestens eine Übung mit „schwer“ hatten.
 *  - „Nicht jetzt“ blendet das Angebot für 14 Tage aus. Die Mobilitäts-Einheit zählt nicht.
 *  - Angenommen gilt sie 7 Tage: rund ein Drittel weniger Sätze, gleiches Gewicht (adjustWorkout in workout.js).
 */
export const DELOAD = { weeks: 5, hardRow: 3, snoozeDays: 14, days: 7 };

export function deloadActive(st = get(), now = Date.now()) {
  const u = Date.parse(st.deload?.until);
  return Number.isFinite(u) && now < u;
}

/** Resttage der laufenden Entlastungswoche (1…7), sonst 0. */
export function deloadDaysLeft(st = get(), now = Date.now()) {
  return deloadActive(st, now) ? Math.max(1, Math.ceil((Date.parse(st.deload.until) - now) / DAY)) : 0;
}

/** Angebot für eine Entlastungswoche: { reason: 'weeks' | 'hard', weeks } oder null. */
export function deloadOffer(st = get(), now = Date.now()) {
  if (deloadActive(st, now) || st.activeProgram === 'mobilitaet') return null;
  const snooze = Date.parse(st.deload?.snooze);
  if (Number.isFinite(snooze) && now < snooze) return null;
  const since = Date.parse(st.deload?.since) || 0;
  const hist = st.history.filter((h) => h.programId !== 'mobilitaet' && !h.deload && trained(h) && Number.isFinite(time(h)) && time(h) > since && time(h) <= now);
  const cur = weekStart(now);
  const weeksWith = new Set(hist.map((h) => weekStart(time(h))).filter((w) => w < cur));
  // Wochen am Stück: von der Vorwoche rückwärts, bis eine Woche ohne Training kommt
  let weeks = 0;
  for (let w = prevWeek(cur); weeksWith.has(w) && weeks < 1000; w = prevWeek(w)) weeks++;
  if (weeks >= DELOAD.weeks) return { reason: 'weeks', weeks };
  const regular = hist.filter((h) => !h.short && !h.early).sort((a, b) => time(b) - time(a)).slice(0, DELOAD.hardRow);
  if (regular.length >= DELOAD.hardRow && regular.every((h) => h.entries.some((e) => e.rating === 'schwer'))) return { reason: 'hard', weeks };
  return null;
}

export function acceptDeload() {
  const now = Date.now();
  update((s) => (s.deload = { since: new Date(now).toISOString(), until: new Date(now + DELOAD.days * DAY).toISOString(), snooze: '' }));
}

export function declineDeload() {
  const now = Date.now();
  update((s) => (s.deload = { ...s.deload, snooze: new Date(now + DELOAD.snoozeDays * DAY).toISOString() }));
}

/** Entlastungswoche vorzeitig beenden: ab jetzt wird wieder neu gezählt. */
export function endDeload() {
  const now = new Date().toISOString();
  update((s) => (s.deload = { since: now, until: '', snooze: '' }));
}
