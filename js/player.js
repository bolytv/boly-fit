// Der Trainer: führt Schritt für Schritt durch das Workout.
import { EX, EASIER } from '../data/exercises.js';
import { sideText, buildSteps, suggestions, holdSuggestions, PROGRESSIVE, exAt, atTop, variantFor, targetFor, levelOf, nextLevel, equipOk, softHints } from './workout.js';
import { visualHtml, startVisuals, firstImage } from './figure.js';
import * as coach from './coach.js';
import { ICON } from './icons.js';
import { get, update, exState, bells, nextBell, programProgress, saveLive, clearLive } from './store.js';
import { newRecords, entryVolume, trained } from './stats.js';

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtSec = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const kg = (w) => (w ? `${String(w).replace('.', ',')} kg` : 'ohne Kettlebell');

// Fortschrittsring um das Übungsbild bzw. den Pausen-Countdown: dezente SVG-Linie, p von 0 bis 1
const RING_C = 2 * Math.PI * 47; // Umfang bei r = 47 (viewBox 100 × 100)
const ringHtml = (inner, p = 1, cls = '') => `<div class="pl-ring${cls}" id="pl-ring">
  <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="rb" cx="50" cy="50" r="47"/><circle class="rf" cx="50" cy="50" r="47" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${ringOffset(p)}"/></svg>
  ${inner}</div>`;
const ringOffset = (p) => (RING_C * (1 - Math.min(1, Math.max(0, p)))).toFixed(2);
function ringTo(p) {
  const rf = $('#pl-ring .rf');
  if (rf) rf.setAttribute('stroke-dashoffset', ringOffset(p));
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

let W = null; // laufendes Workout

// Technik-Tipps bei „Ansagen: automatisch“ nur in den ersten Einheiten mit einer Übung
export const TIP_SESSIONS = 5;

/**
 * mode: { short, deload, feel } – Kurzfassung (Kurzcheck „müde“ bzw. „Wenig Zeit“), Entlastungswoche,
 * Antwort im Kurzcheck. Die Einheit kommt schon angepasst an (adjustWorkout in workout.js).
 * ref: { wIndex, week } – welche Einheit in welcher Planwoche (für den Zwischenstand).
 * resume: geprüfter Zwischenstand (loadLive in store.js) – das Training geht dort weiter.
 */
export function startWorkout({ program, workout, mode = {}, onExit, ref = null, resume = null }) {
  const { steps, blocks } = buildSteps(workout);
  // Wie oft kam jede Übung schon im Verlauf vor? (für knapper werdende Ansagen)
  const seen = new Map();
  for (const h of get().history) for (const id of new Set(h.entries.map((en) => en.ex))) seen.set(id, (seen.get(id) ?? 0) + 1);
  W = {
    program, workout, steps, blocks, onExit, seen,
    mode: { short: !!mode.short, deload: !!mode.deload, feel: mode.feel },
    rampWeights: {}, // exId → im Training gewählte Kettlebell für die schweren Sätze einer Zwischenstufe
    i: 0,
    startedAt: Date.now(),
    endAt: 0, pausedLeft: 0, paused: false,
    done: {}, // stepIndex → geschaffte Wdh.
    sets: {}, // stepIndex → { w, lv, ps, sec }: Gewicht, Stufe, Seitigkeit (und Sekunden) beim Abschluss des Satzes
    weights: {}, // exId → gewählte Kettlebell (überschreibt)
    levels: {}, // exId → im Training gewählte Stufe (überschreibt)
    warmWeight: null, // im Aufwärmsatz gewählte Kettlebell (gilt nur dort)
    tick: null,
    spokenTips: new Set(),
    lastSpoken10: false,
    lastWeight: null, // zuletzt angesagtes Gewicht
    halfSaid: false, // Halbzeit des Workouts angesagt
    ref, // Einheit und Planwoche, für den Zwischenstand
    begun: new Date().toISOString(), // Startzeit (für „Training von 18:05 fortsetzen“)
    pain: [], // Beschwerden („Tut weh“): [{ ex, act: 'skip' | 'easier', from, alt?, level? }] in dieser Reihenfolge
    asked: new Set(), // Übungen, bei denen die Nachfrage „Letztes Mal hat es wehgetan“ schon kam
    checkedBells: new Set(), // Kettlebells, nach denen „Gewicht passt?“ in diesem Training schon fragte
  };
  if (resume) restore(resume);
  coach.mediaMode(true); // vor unlock(): Töne und Ansagen gleich als Medienwiedergabe (Stumm-Modus)
  coach.mediaActions(LOCK_ACTIONS); // Tasten auf dem Sperrbildschirm
  coach.unlock();
  coach.keepAwake(true);
  document.body.classList.add('in-workout');
  const root = $('#player');
  root.hidden = false;
  // Bildschirmleser: Phasen- und Satzwechsel ruhig ansagen (nicht jede Sekunde)
  root.innerHTML = '<div class="pl-inner"></div><p class="sr-only" id="pl-live" aria-live="polite"></p>';
  const title = workout.name.replace(/^[A-Z] – /, '');
  W.greeting = resume
    ? vary('welcomeBack', ['Weiter geht\'s.', 'Da bist du wieder. Weiter geht\'s.'])
    : vary('hello', [`Los geht's. Heute: ${title}.`, `Schön, dass du da bist. Heute auf dem Plan: ${title}.`, `Auf geht's! Heute: ${title}.`]);
  if (resume?.end) return finish(resume.end === 'early');
  enterStep(resume ? W.i : 0);
}

/**
 * Zwischenstand übernehmen: Startzeit, erledigte Sätze, gewählte Gewichte und Stufen, Kurzcheck.
 * Die Schritte werden aus derselben Einheit neu gebaut; passt die Anzahl nicht mehr (z. B. Aufwärmen
 * inzwischen ausgeschaltet), geht es am Anfang weiter, die erledigten Sätze bleiben nur bei gleicher Anzahl.
 * Ein laufender Countdown (Pause, Zeitübung) beginnt den Schritt neu.
 */
function restore(r) {
  const same = r.n === W.steps.length;
  W.begun = r.begun;
  W.startedAt = Date.now() - r.elapsed * 1000; // die Zeit in der Unterbrechung zählt nicht
  W.i = same ? Math.min(r.i, W.steps.length) : 0;
  W.done = same ? { ...r.done } : {};
  W.sets = same ? { ...r.sets } : {}; // ältere Zwischenstände ohne sets: Gewicht wie bisher aus dem Training
  W.weights = { ...r.weights };
  W.levels = { ...r.levels };
  W.rampWeights = { ...r.rampWeights };
  W.warmWeight = r.warmWeight;
  W.asked = new Set(r.asked);
  if (same) r.pain.forEach(applyPain); // Auslassen bzw. leichtere Variante wieder anwenden
}

/** Zwischenstand ablegen (nach jedem Schritt bzw. Satz). end: Abschluss-Bildschirm erreicht. */
function snapshot(end = W?.finished ?? null) {
  if (!W?.ref) return;
  saveLive({
    v: 1, programId: W.program.id, wIndex: W.ref.wIndex, week: W.ref.week, wid: W.workout.id,
    mode: W.mode, begun: W.begun, elapsed: Math.round((Date.now() - W.startedAt) / 1000),
    i: end ? W.steps.length : W.i, n: W.steps.length,
    done: W.done, sets: W.sets, weights: W.weights, levels: W.levels, rampWeights: W.rampWeights, warmWeight: W.warmWeight,
    pain: W.pain, asked: [...W.asked],
    ...(end ? { end } : {}),
  });
}

// App geht in den Hintergrund: Stand sichern (iOS kann sie danach jederzeit beenden)
// Zurück im Vordergrund (Bildschirm entsperrt): Bei gesperrtem Bildschirm ruhen die Timer meist.
// Den Countdown sofort nachziehen statt erst beim nächsten Intervall.
document.addEventListener('visibilitychange', () => {
  if (!W) return;
  if (document.visibilityState === 'hidden') return snapshot();
  const s = W.steps[W.i];
  if (!W.finished && !W.paused && s && (s.kind === 'rest' || s.mode === 'time')) onTick();
});

function stepWeight(s) {
  if (s.warmupSet) return W.warmWeight ?? s.weight;
  if (s.ramp) return W.rampWeights[s.ex] ?? s.weight;
  return W.weights[s.ex] ?? s.weight;
}

/**
 * Satz als erledigt eintragen und dabei Gewicht, Stufe und Seitigkeit dieses Satzes festhalten.
 * Ein späterer Gewichts- oder Stufenwechsel gilt nur für die folgenden Sätze (Volumen, Verlauf, Bestwerte).
 * sec: tatsächlich gelaufene Sekunden einer Zeitübung (vorzeitig „Weiter“).
 */
function markDone(i, v, sec) {
  const s = W.steps[i];
  W.done[i] = v;
  W.sets[i] = { w: stepWeight(s) || 0, lv: stepLevel(s), ps: !!s.perSide, ...(sec !== undefined ? { sec } : {}) };
}

function unmarkDone(i) {
  delete W.done[i];
  delete W.sets[i];
}

/** Kurzfassung bzw. Entlastungswoche als kurzer Zusatz (Kopfzeile, Abschluss). */
const modeTag = () => [W.mode.short && 'Kurzfassung', W.mode.deload && 'Entlastungswoche'].filter(Boolean).join(' · ');

/** Stufe eines Schritts (Stufen-Übungen); im Training gewählte Stufe gilt nicht für feste Stufen. */
function stepLevel(s) {
  if (s.painLevel !== undefined) return s.painLevel; // leichtere Stufe wegen Beschwerden
  if (s.level === null || s.level === undefined) return null;
  return s.fixedLevel ? s.level : (W.levels[s.ex] ?? s.level);
}

/** Übung eines Schritts in seiner Stufe (Name, Bilder, Aussprache). */
const X = (s) => exAt(s.ex, stepLevel(s));

function exitWorkout() {
  clearInterval(W?.tick);
  clearLive();
  coach.stopSpeech();
  coach.mediaMode(false);
  coach.keepAwake(false);
  document.body.classList.remove('in-workout');
  const root = $('#player');
  root.hidden = true;
  root.innerHTML = '';
  const cb = W?.onExit;
  W = null;
  cb && cb();
}

function nextWorkStep(from) {
  for (let j = from; j < W.steps.length; j++) if (W.steps[j].kind === 'work' && !W.steps[j].omit) return W.steps[j];
  return null;
}

/**
 * Nächster Schritt nach cur, ausgelassene Übungen übersprungen. Liegen dazwischen ausgelassene Sätze,
 * bleibt nach einem erledigten Satz genau eine Pause (die längste dazwischen, z. B. die Rundenpause im
 * Supersatz); nach einem ausgelassenen Satz geht es ohne Pause weiter (der Übergang vor einer
 * Zeitübung bleibt). Ohne Auslassungen ist das einfach cur + 1. Am Ende: steps.length (Abschluss).
 */
function resolveFrom(cur) {
  const S = W.steps;
  const kept = (j) => S[j].kind === 'work' && !S[j].omit;
  let k = cur + 1;
  while (k < S.length && !kept(k)) k++;
  if (k >= S.length) return S.length;
  const between = [];
  for (let j = cur + 1; j < k; j++) between.push(j);
  if (!between.some((j) => S[j].kind === 'work')) return cur + 1;
  const prep = S[k - 1].kind === 'rest' && S[k - 1].prep ? k - 1 : -1;
  if (cur >= 0 && kept(cur)) {
    const rests = between.filter((j) => S[j].kind === 'rest' && !S[j].prep);
    if (rests.length) return rests.reduce((a, b) => (S[b].seconds > S[a].seconds ? b : a));
  }
  return prep >= 0 ? prep : k;
}

/** Weiter zum nächsten Schritt (ausgelassene Übungen übersprungen). */
const advance = (opts) => enterStep(resolveFrom(W.i), opts);

// ---------------- Ansagen ----------------
// Kurz, locker, abwechslungsreich – wie ein Coach neben dir. Varianten werden zufällig gewählt,
// aber nie zweimal dieselbe hintereinander (coach.vary).

const { num, cap, vary, duration } = coach;
// nm/plural bekommen den Schritt: Stufen-Übungen heißen je nach Stufe anders.
const nm = (s) => coach.spokenName(X(s));
const plural = (s) => X(s).spokenPlural || nm(s);
const ORD = ['', 'erster', 'zweiter', 'dritter', 'vierter', 'fünfter', 'sechster', 'siebter', 'achter', 'neunter', 'zehnter'];
const PRAISE = ['Stark.', 'Sauber gemacht.', 'Sehr gut.', 'Richtig gut.', 'Schön sauber.', 'Gut gemacht.'];

function prevWorkStep(from) {
  for (let j = from; j >= 0; j--) if (W.steps[j].kind === 'work' && !W.steps[j].omit) return W.steps[j];
  return null;
}

/** Gewicht nur nennen, wenn es neu ist (force: bei neuer Übung immer). */
function weightTxt(s, force = false) {
  const w = stepWeight(s);
  if (EX[s.ex].load === 'none' || (!w && !EX[s.ex].bodyweightStart)) return '';
  if (!force && w === W.lastWeight) return '';
  W.lastWeight = w;
  if (!w) return 'ohne Kettlebell';
  if (s.light && bells().length > 1 && w === bells()[0]) return 'mit der leichten Kettlebell';
  return coach.weightPhrase(w);
}

/** Technik-Tipps ansagen? „ausführlich“: immer, „knapp“: nie, „automatisch“: in den ersten 5 Einheiten mit der Übung. */
function tipsFor(exId) {
  const m = get().settings.cues;
  if (m === 'voll') return true;
  if (m === 'knapp') return false;
  return (W.seen.get(exId) ?? 0) < TIP_SESSIONS;
}

/**
 * Technik-Tipp, einmal je Übung und Training (Einstellung „Ansagen“, siehe tipsFor).
 * Eine Notiz am Block (note) ist selbst ein Technik-Tipp und ersetzt den aus cues. Ist sie nur eine
 * Ablaufinfo (noteInfo am Block, z. B. „Vorstufe zum Swing: …“), kommt danach zusätzlich ein Tipp.
 * Stufen-Übungen ohne Notiz: erst kurz der Aufbau der Stufe (hint), dann ein Tipp.
 */
function tipTxt(s) {
  if (!tipsFor(s.ex) || W.spokenTips.has(s.ex)) return '';
  W.spokenTips.add(s.ex);
  const lead = vary('tip', ['Denk dran: ', 'Achte drauf: ', '', 'Kleiner Tipp: ']);
  const info = W.blocks[s.bi]?.noteInfo;
  // Ablaufinfo nur einmal je Block (Supersatz: nicht bei beiden Übungen)
  const said = (W.infoSaid ??= new Set());
  const note = s.note && !s.ladder && !(info && said.has(s.bi)) ? s.note : '';
  if (note && !info) return lead + note;
  if (note) said.add(s.bi);
  const cues = X(s).cues || []; // Stufen-Übungen: Hinweise der Stufe, falls sie eigene hat
  const pre = note || X(s).hint || '';
  // nach Notiz bzw. Stufen-Aufbau nur ein kurzer Tipp, damit die Ansage nicht zu lang wird
  const short = cues.filter((c) => c.split(/\s+/).length <= 10);
  const cue = pick(pre && short.length ? short : cues);
  if (!cue) return pre;
  return [pre, lead + cue].filter(Boolean).join(' ');
}

/** Erklärung einer Übung im Aufwärmen und Cool-down: „Katze-Kuh: Im Vierfüßlerstand …“ (immer, unabhängig von „Ansagen“). */
function howTxt(s) {
  const how = W.blocks[s.bi]?.how ?? X(s).how;
  return how ? `${nm(s)}: ${how}` : '';
}

/** Was die Seite konkret heißt: „Das linke Knie liegt am Boden …“ (left in data/exercises.js), sonst ''. */
function sideLine(s, side = s.side) {
  return sideText(X(s), side);
}

/** „Wir starten links. Das linke Knie liegt am Boden …“ */
function startLeftTxt(s) {
  return [vary('startLeft', ['Wir starten links.', 'Links zuerst.', 'Erst links.']), sideLine(s, 'links')].filter(Boolean).join(' ');
}

/** Richtung einer Kreisbewegung (turns in data/exercises.js), z. B. „Linksherum“; sonst ''. */
function turnName(s, dir = s.dir) {
  return dir === undefined ? '' : X(s).turns?.[dir]?.name ?? '';
}

/** Dauer einer Zeitübung für die Ansage: „Dreißig Sekunden pro Seite.“ bzw. „Fünfzehn Sekunden linksherum, dann rechtsherum.“ */
function timedPlan(s, ps) {
  const dur = duration(s.seconds);
  if (s.dir === undefined) return s.setTotal > 1 ? `${cap(num(s.setTotal, { fem: true }))} Runden, je ${dur}${ps}.` : `${cap(dur)}${ps}.`;
  return `${cap(dur)} ${turnTxt(s, 0)} Dann ${turnName(s, 1).toLowerCase()}.`;
}

/** „linksherum, zuerst am linken Ohr vorbei.“ (Richtung mit kurzer Erklärung aus turns) */
function turnTxt(s, dir = s.dir) {
  const how = X(s).turns?.[dir]?.how ?? '';
  return `${turnName(s, dir).toLowerCase()}${how ? `, ${how[0].toLowerCase()}${how.slice(1)}` : '.'}`;
}

// Gesprochene Wörter je Sekunde (Schätzung für die Erklärung in der Pause, eher vorsichtig)
const WORDS_PER_SEC = 2.3;
const words = (t) => (t ? t.split(/\s+/).filter(Boolean).length : 0);

/**
 * Technik der nächsten Übung in der Pause davor erklären (Haupttraining): die Schritte aus „So geht's“,
 * bei einseitigen Übungen dazu, womit man links beginnt. Einmal je Übung und Training, nur wenn
 * Technik-Tipps an sind (Einstellung „Ansagen“, siehe tipsFor). Passt die ganze Erklärung nicht in die
 * Pause (budget in Sekunden, die letzten Sekunden bleiben frei), werden hintere Schritte weggelassen;
 * passen nicht mindestens drei Schritte (bzw. alle, wenn es weniger sind), entfällt sie.
 */
function techTxt(list, budget) {
  const done = (W.explained ??= new Set());
  const out = [];
  let left = budget * WORDS_PER_SEC;
  const many = list.length > 1;
  for (const x of list) {
    if (done.has(x.ex) || !tipsFor(x.ex)) continue;
    const ex = X(x);
    const head = many ? `So geht ${nm(x)}:` : vary('techHead', ["So geht's:", 'Kurz zur Technik:', 'Zur Technik:']);
    const side = ex.unilateral && ex.left ? `Beginne links: ${sideText(ex, 'links')}` : '';
    const steps = [...(ex.steps || [])];
    let txt = '';
    while (steps.length >= Math.min(3, ex.steps.length)) {
      txt = [head, ...steps, steps.length === ex.steps.length ? side : ''].filter(Boolean).join(' ');
      if (words(txt) <= left) break;
      steps.pop();
      txt = '';
    }
    if (!txt) continue;
    done.add(x.ex);
    left -= words(txt);
    out.push(txt);
  }
  return out.join(' ');
}

/** Fortschritt im Hauptteil (0…1), für die Halbzeit-Ansage. */
function trainingProgress() {
  const tr = W.steps.filter((x) => x.kind === 'work' && x.section === 'Training');
  const done = W.steps.slice(0, W.i).filter((x) => x.kind === 'work' && x.section === 'Training').length;
  return tr.length ? done / tr.length : 0;
}

function halftimeTxt(s) {
  if (W.halfSaid || s.seconds < 30) return '';
  const p = trainingProgress();
  if (p < 0.45 || p > 0.7) return '';
  W.halfSaid = true;
  // gab es gerade eine Halbzeit-Ansage in der Übung, nicht nochmal „Halbzeit“ sagen
  if (W.prevHalf) return 'Die Hälfte vom Training ist geschafft. Stark.';
  return vary('half', ['Halbzeit, du machst das stark.', 'Halbzeit! Läuft richtig gut.', 'Die Hälfte ist geschafft. Stark.']);
}

function sectionIntro(s, prev) {
  if (!prev || prev.section === s.section) return '';
  if (s.section === 'Training') return vary('toTraining', ['Aufwärmen geschafft. Jetzt geht\'s richtig los.', 'Gut aufgewärmt. Jetzt kommt das eigentliche Training.', 'Aufwärmen erledigt. Auf geht\'s.']);
  if (s.section === 'Cool-down') return vary('toCool', ['Zum Abschluss lockern wir noch etwas.', 'Fast geschafft. Jetzt ganz entspannt.', 'Letzter Teil, ganz locker.']);
  return '';
}

function restTxt(s) {
  const prev = prevWorkStep(W.i - 1);
  const next = nextWorkStep(W.i + 1);
  const dur = duration(s.seconds);
  if (!prev || !next) return `Pause, ${dur}.`;
  const sameBlock = next.bi === prev.bi;
  const sameEx = sameBlock && next.ex === prev.ex;

  // Intervalle: ganz kurz, nicht vollquatschen
  if (s.seconds <= 15) {
    // Intervall: welche Runde als Nächstes kommt (die Dauer steht in der ersten Ansage)
    if (next.interval && sameBlock) {
      const r = next.setNo === next.setTotal ? 'die letzte Runde' : `Runde ${num(next.setNo, { fem: true })}`;
      const what = `${plural(next)}${next.side ? ` ${next.side}` : ''}, ${duration(next.seconds)}`;
      return vary('restTinyRound', [`Pause. Gleich ${r}: ${what}.`, `Und Pause. Dann ${r}: ${what}.`]);
    }
    return next.ex !== prev.ex
      ? vary('restTinyNext', [`Pause. Gleich ${plural(next)}${next.side ? ` ${next.side}` : ''}.`, `Und Pause. Dann ${plural(next)}${next.side ? ` ${next.side}` : ''}.`])
      : vary('restTiny', ['Pause.', 'Und Pause.', 'Kurz durchatmen.']);
  }
  if (prev.pair && sameBlock) {
    if (next.setNo === prev.setNo) return vary('pairSwitch', [`Wechsel. ${cap(dur)}, dann ${nm(next)}.`, `Und rüber zu ${nm(next)}. ${cap(dur)}.`, `Kurz umbauen, ${dur}. Dann ${nm(next)}.`]);
    const half = halftimeTxt(s);
    const done = half || vary('roundDone', [`Runde ${num(prev.setNo, { fem: true })} geschafft.`, 'Runde geschafft, stark.', `Das war Runde ${num(prev.setNo, { fem: true })}.`]);
    return `${done} ${cap(dur)} Pause.${next.setNo === next.setTotal ? ' Dann die letzte Runde.' : ''}`;
  }
  if (sameEx && prev.side === 'links' && next.side === 'rechts') {
    return [vary('restSide', [`Kurz absetzen. ${cap(dur)}, dann die andere Seite.`, `Kurze Pause, ${dur}. Danach rechts.`, `Absetzen, Hand ausschütteln. ${cap(dur)}, dann rechts.`]), sideLine(next)].filter(Boolean).join(' ');
  }
  if (prev.ladder && sameBlock) {
    if (next.ladder === prev.ladder) return vary('restRung', [`Kurz Pause, ${dur}.`, `${cap(dur)} Pause.`, `Durchatmen, ${dur}.`]);
    const done = vary('ladderDone', [`Leiter ${num(prev.ladder, { fem: true })} geschafft.`, 'Leiter geschafft.', `Das war Leiter ${num(prev.ladder, { fem: true })}.`]);
    return `${done} ${cap(dur)} Pause.${next.ladder === next.ladders ? ' Dann kommt die letzte Leiter.' : ''}`;
  }
  if (prev.flow && sameBlock) {
    const half = halftimeTxt(s);
    const done = half || vary('roundDone', [`Runde ${num(prev.setNo, { fem: true })} geschafft.`, 'Runde geschafft, stark.', `Das war Runde ${num(prev.setNo, { fem: true })}.`]);
    return `${done} ${cap(dur)} Pause.${next.setNo === next.setTotal ? ' Dann die letzte Runde.' : ''}`;
  }
  if (sameEx) {
    const half = halftimeTxt(s);
    if (half) return `${half} ${cap(dur)} Pause.`;
    return vary('restSet', [`Pause, ${dur}.`, `Gut. Kurz durchschnaufen, ${dur}.`, `${cap(dur)} Pause.`, `Und Pause. ${cap(dur)}.`, `Gut gemacht. ${cap(dur)} Pause.`]);
  }

  // Übung geschafft → Lob (nicht immer), Pause, was als Nächstes kommt
  const parts = [];
  const half = halftimeTxt(s);
  if (half) parts.push(half);
  else if (prev.section === 'Training' && (EX[prev.ex].load !== 'none' || EX[prev.ex].levels) && Math.random() < 0.65) parts.push(vary('praise', PRAISE));
  parts.push(vary('restEx', [`Kurz durchschnaufen, ${dur}.`, `${cap(dur)} Pause.`, `Pause, ${dur}.`, `Erst mal ${dur} Pause.`]));
  // Haupttraining: in der Pause vor einer neuen Übung die Technik erklären (techTxt); Zeit dafür ist die Pause
  // ohne die bisherige Ansage und ohne die letzten 12 Sekunden (Zehn-Sekunden-Hinweis, in Position gehen)
  const budget = () => s.seconds - 12 - words(parts.join(' ')) / WORDS_PER_SEC - 3;
  const firstsOf = (bi) => [...new Map(W.steps.filter((x) => x.kind === 'work' && x.bi === bi).map((x) => [x.ex, x])).values()];
  // Aufwärmen bzw. Cool-down nach einer Pause: die Erklärung kommt hier (sonst im Übergang, siehe prepTxt)
  const how = next.section !== 'Training' && !W.steps[W.i + 1]?.prep ? howTxt(next) : '';
  if (how) parts.push(vary('nextHow', ['Danach', 'Dann', 'Als Nächstes']) + ` ${how}`);
  else if (next.section === 'Cool-down') parts.push(vary('nextCool', ['Danach noch kurz dehnen.', 'Dann geht\'s ans Dehnen.']));
  else if (next.interval) {
    const blk = W.steps.filter((x) => x.bi === next.bi);
    const exs = [...new Set(blk.map((x) => plural(x)))];
    parts.push(`Als Nächstes: ${next.interval.replace(/\s*\d+$/, '')}, ${andList(exs)} im Wechsel.`);
    // im Intervall selbst ist keine Zeit für Tipps: Technik bzw. Tipps kommen hier in der Pause davor
    const firsts = firstsOf(next.bi);
    const tech = techTxt(firsts, budget());
    if (tech) parts.push(tech);
    firsts.forEach((x) => parts.push(tipTxt(x)));
  } else if (next.flow) parts.push('Als Nächstes: der Zirkel.');
  else if (next.pair) {
    const pair = W.steps.filter((x) => x.bi === next.bi && x.setNo === 1).map((x) => nm(x));
    parts.push(`Als Nächstes: ${next.pair.replace(/\s*\d+$/, '')}, ${andList(pair)} im Wechsel.`);
    parts.push(techTxt(firstsOf(next.bi), budget()));
  } else {
    parts.push(vary('next', [`Als Nächstes: ${nm(next)}.`, `Danach: ${nm(next)}.`, `Gleich: ${nm(next)}.`]));
    if (next.section === 'Training') parts.push(techTxt([next], budget()));
  }
  return parts.filter(Boolean).join(' ');
}

/** „A und B“ bzw. „A, B und C“ für die Ansage. */
const andList = (xs) => (xs.length > 2 ? `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}` : xs.join(' und '));

/** Supersatz bzw. Intervall-Paar: zwei (oder drei) Übungen im Wechsel. */
function pairTxt(s, prev) {
  const ex = X(s);
  const reps = coach.repsPhrase(ex, s.reps, s.perSide);
  const name = nm(s);
  if (s.setNo === 1 && s.pairIdx === 0) {
    const kind = s.pair.replace(/\s*\d+$/, '');
    const names = W.steps.filter((x) => x.bi === s.bi && x.setNo === 1).map((x) => nm(x));
    const first = !prev || prev.section !== 'Training';
    return [first ? `Wir starten mit dem ${kind}.` : `${kind}.`, `${andList(names)} im Wechsel, ${num(s.setTotal, { fem: true })} Runden.`,
      `Zuerst ${name}: ${reps}.`, tipTxt(s)].join(' ');
  }
  if (s.setNo === 1) return [`Jetzt ${name}: ${reps}.`, tipTxt(s)].join(' ');
  if (s.pairIdx === 0) {
    const r = s.setNo === s.setTotal
      ? vary('pairLast', ['Letzte Runde!', 'Und die letzte Runde.', 'Letzte Runde, du schaffst das.'])
      : vary('pairRound', [`Runde ${num(s.setNo, { fem: true })}.`, `Auf in Runde ${num(s.setNo, { fem: true })}.`]);
    return `${r} ${name}, ${reps}.`;
  }
  return vary('pairNext', [`${name}, ${reps}.`, `Jetzt ${name}. ${cap(reps)}.`, `Und ${name}, ${reps}.`]);
}

function setsTxt(s, prev) {
  const ex = X(s);
  const name = nm(s);
  const reps = coach.repsPhrase(ex, s.reps, s.perSide);
  const short = `${num(s.reps, { fem: true })}${s.perSide ? ' pro Seite' : ''}`;
  if (s.setNo === 1) {
    const first = !prev || prev.section !== 'Training';
    const intro = first
      ? vary('firstEx', [`Wir starten mit ${name}.`, `Als Erstes: ${name}.`])
      : vary('newEx', [`${name}.`, `Jetzt: ${name}.`, `Weiter geht's: ${name}.`]);
    const n = num(s.setTotal);
    let plan = cap(reps);
    if (s.setTotal > 1) {
      const opts = [`${cap(n)} Sätze, je ${reps}`, `${cap(reps)}, ${n} Sätze`];
      if (s.reps > 1) opts.push(`${cap(n)} mal ${reps}`);
      plan = vary('plan', opts);
    }
    if (s.rampBlock) return [intro, rampPlanTxt(s), tipTxt(s)].join(' ');
    const w = weightTxt(s, true);
    return [intro, `${plan}${w ? `, ${w}` : ''}.`, tipTxt(s)].join(' ');
  }
  // Zwischenstufe: beim Wechsel von der schweren zur leichteren Kettlebell Gewicht und Ziel neu nennen
  // Jeder weitere Satz nennt das Ziel (Wiederholungen, ggf. pro Seite)
  const before = prevWorkStep(W.i - 1);
  if (s.rampBlock && before && before.bi === s.bi && before.ramp && !s.ramp) {
    const w = weightTxt(s, true);
    return `${s.setNo === s.setTotal ? 'Letzter Satz' : `Satz ${num(s.setNo)}`}, jetzt ${w}. ${cap(reps)}.`;
  }
  if (s.setNo === s.setTotal && W.program.pilates) {
    // Pilates: ruhig und kontrolliert statt „alles geben“
    return vary('lastSetCalm', [
      `Letzter Satz. ${cap(reps)}, ganz ruhig.`,
      `Und der letzte Satz. ${cap(reps)}, langsam und sauber.`,
      `Letzter Satz. Atme mit der Bewegung, ${reps}.`,
    ]);
  }
  if (s.setNo === s.setTotal) {
    const opts = [
      `Letzter Satz! Noch mal ${reps}.`,
      `Und der letzte Satz. ${cap(reps)}, schön sauber.`,
      `Letzter Satz, du schaffst das. ${cap(reps)}.`,
      `Noch ein Satz, dann hast du's. ${cap(reps)}.`,
      `Letzter Satz, hol alles raus! ${cap(reps)}.`,
      `Endspurt. Der letzte Satz, ${reps}.`,
      `Ein Satz noch, ${short}. Dann ist ${name} geschafft.`,
    ];
    if (ex.load === 'heavy' || ex.load === 'medium') opts.push(`Letzter Satz, ${reps}. Gib alles, aber sauber.`);
    return vary('lastSet', opts);
  }
  const k = num(s.setNo);
  return vary('midSet', [
    `Satz ${k} von ${num(s.setTotal)}, ${reps}.`,
    `${cap(ORD[s.setNo] || `Satz ${k}`)} Satz, wieder ${reps}.`,
    `Satz ${k}. Wieder ${reps}.`,
    `Weiter geht's, Satz ${k}: ${reps}.`,
  ]).replace('Satz Satz', 'Satz');
}

/** Ansage zum Start einer Zwischenstufe: welche Sätze mit welcher Kettlebell. */
function rampPlanTxt(s) {
  const blk = W.steps.filter((x) => x.kind === 'work' && x.bi === s.bi && x.ex === s.ex);
  const heavy = blk.filter((x) => x.ramp);
  const light = blk.filter((x) => !x.ramp);
  const ex = X(s);
  const hw = coach.weightPhrase(stepWeight(heavy[0]));
  W.lastWeight = stepWeight(s);
  const first = heavy.length === 1 ? 'den ersten Satz' : `die ersten ${num(heavy.length)} Sätze`;
  const parts = [`Zwischenstufe: ${first} ${hw}, ${coach.repsPhrase(ex, heavy[0].reps, s.perSide)}.`];
  if (light.length) {
    const lw = stepWeight(light[0]);
    parts.push(`Danach ${light.length === 1 ? 'ein Satz' : `${num(light.length)} Sätze`} ${lw ? coach.weightPhrase(lw) : 'ohne Kettlebell'}, je ${num(light[0].reps, { fem: true })}.`);
  }
  return parts.join(' ');
}

/** Aufwärmsatz am Ende des Aufwärmens: locker, ohne Tipp (der kommt bei der Übung im Training). */
function warmSetTxt(s) {
  const pl = plural(s);
  const intro = vary('warmSet', [
    `Zum Abschluss vom Aufwärmen ein lockerer Satz ${pl}.`,
    `Bevor's richtig losgeht: ein leichter Satz ${pl} zum Aufwärmen.`,
    `Jetzt noch ein lockerer Satz ${pl}, damit die Technik sitzt.`,
  ]);
  const reps = `${s.reps === 1 ? 'eine Wiederholung' : `${num(s.reps, { fem: true })} Wiederholungen`}${s.perSide ? ' pro Seite' : ''}`;
  const w = weightTxt(s, true);
  const end = vary('warmSetEnd', ['ganz entspannt.', 'ganz locker.', 'locker und sauber.']);
  return `${intro} ${cap(reps)}${w ? ` ${w}` : ''}, ${end}`;
}

/** Zwischenstufe in Leitern und EMOM: „Die ersten 2 Leitern mit 16 Kilo, danach mit 12.“ */
function rampSplitTxt(s, unit, units) {
  const blk = W.steps.filter((x) => x.kind === 'work' && x.bi === s.bi && x.ex === s.ex);
  const heavyN = new Set(blk.filter((x) => x.ramp).map((x) => (s.ladder ? x.ladder : x.setNo))).size;
  const light = blk.find((x) => !x.ramp);
  const lw = light ? stepWeight(light) : 0;
  const first = heavyN === 1 ? `Die erste ${unit}` : `Die ersten ${num(heavyN, { fem: true })} ${units}`;
  W.lastWeight = stepWeight(s);
  return `Zwischenstufe: ${first} ${coach.weightPhrase(stepWeight(s))}${light ? `, danach ${lw ? `mit ${String(lw).replace('.', ',')} Kilo` : 'ohne Kettlebell'}` : ''}.`;
}

/** Wechsel von der schweren zur leichteren Kettlebell innerhalb einer Zwischenstufe. */
function rampSwitchTxt(s) {
  const before = prevWorkStep(W.i - 1);
  if (!s.rampBlock || s.ramp || !before || before.bi !== s.bi || !before.ramp) return '';
  const w = weightTxt(s, true);
  return w ? `Ab jetzt ${w}.` : '';
}

function ladderTxt(s) {
  const ps = s.perSide ? ' pro Seite' : '';
  const k = s.reps;
  const short = `${num(k, { fem: true })}${ps}`;
  if (s.ladder === 1 && s.rung === 0) {
    const w = s.rampBlock ? '' : weightTxt(s, true);
    return [`${nm(s)} als Leiter.`, `${cap(s.rungs.map((r) => num(r)).join(', '))}${ps}, dann wieder von vorne.`,
      `${cap(num(s.ladders, { fem: true }))} Leitern${w ? `, ${w}` : ''}.`, s.rampBlock ? rampSplitTxt(s, 'Leiter', 'Leitern') : '',
      k === 1 ? 'Los geht\'s mit einer Wiederholung.' : `Los geht's mit ${num(k)}.`, tipTxt(s)].filter(Boolean).join(' ');
  }
  const sw = rampSwitchTxt(s);
  if (sw) return `${sw} Leiter ${num(s.ladder, { fem: true })}, ${short}.`;
  if (s.rung === 0) {
    return s.ladder === s.ladders
      ? vary('lastLadder', [`Letzte Leiter! Wieder ${short}.`, `Die letzte Leiter. Noch mal von vorne, ${short}.`, `Letzte Leiter, die holst du dir. ${cap(short)}.`])
      : vary('ladderStart', [`Leiter ${num(s.ladder, { fem: true })}. Wieder ${short}.`, `Nächste Leiter, wir starten mit ${short}.`, `Leiter ${num(s.ladder, { fem: true })}, wieder von vorne: ${short}.`]);
  }
  if (s.ladder === s.ladders && s.rung === s.rungs.length - 1) return vary('lastRung', [`Und die letzten ${num(k)}.`, `Die letzten ${num(k)}, dann hast du's.`]);
  return vary('rung', [`Jetzt ${short}.`, `${cap(short)}.`, `Und ${short}.`]);
}

function emomTxt(s) {
  const ex = X(s);
  const reps = coach.repsPhrase(ex, s.reps);
  const m = num(s.setNo, { fem: true });
  if (s.setNo === 1) {
    if (s.rampBlock) return `EMOM, ${num(s.setTotal)} Minuten. ${rampSplitTxt(s, 'Minute', 'Minuten')} Jetzt jede Minute ${reps}. Den Rest der Minute erholst du dich. Los geht's!`;
    const w = weightTxt(s, true);
    return [`EMOM, ${num(s.setTotal)} Minuten. Jede Minute ${reps}${w ? `, ${w}` : ''}. Den Rest der Minute erholst du dich. Los geht's!`, tipTxt(s)].filter(Boolean).join(' ');
  }
  const sw = rampSwitchTxt(s);
  if (sw) return `Minute ${m}. ${sw} ${cap(reps)}.`;
  if (s.setNo === s.setTotal) return vary('emomLast', [`Letzte Minute! ${cap(reps)}.`, `Letzte Minute, noch einmal ${reps}.`]);
  if (s.setTotal >= 6 && s.setNo === Math.floor(s.setTotal / 2) + 1) return `Halbzeit! Minute ${m}. ${cap(reps)}.`;
  return vary('emom', [`Minute ${m}. ${cap(reps)}.`, `Minute ${m}, ${reps}, los.`, `Minute ${m}. Wieder ${num(s.reps, { fem: true })}.`]);
}

function intervalTxt(s) {
  const pl = plural(s);
  const side = s.side ? ` ${s.side}` : '';
  if (s.setNo === 1) {
    const w = weightTxt(s, true);
    return `${s.interval.replace(/\s*\d+$/, '')}, ${num(s.setTotal, { fem: true })} Runden, je ${duration(s.work)}. ${cap(pl)}${side}${w ? ` ${w}` : ''}, los!`;
  }
  const announced = W.steps[W.i - 1]?.kind === 'rest' && W.steps[W.i - 1].seconds <= 15;
  if (s.setNo === s.setTotal) return announced ? vary('lastGo', ['Letzte Runde, los!', 'Die letzte, gib Gas!', 'Letzte Runde, alles raus!']) : `Letzte Runde! ${cap(pl)}${side}, los!`;
  if (announced) return vary('go', ['Los!', 'Und los!', 'Weiter, los!']);
  return vary('interval', [`${cap(pl)}${side}! Los.`, `${cap(pl)}${side}, los!`, `Und ${pl}${side}!`]);
}

function circuitTxt(s, prev) {
  const ex = X(s);
  const item = s.mode === 'time'
    ? `${nm(s)}, ${duration(s.seconds)}`
    : ex.spokenPlural ? coach.repsPhrase(ex, s.reps, s.perSide) : `${nm(s)}, ${coach.repsPhrase(ex, s.reps, s.perSide)}`;
  const w = s.setNo === 1 ? weightTxt(s) : '';
  const itemW = `${item}${w ? `, ${w}` : ''}.`;
  const roundStart = !prev || prev.bi !== s.bi || prev.setNo !== s.setNo;
  // erste Runde: zu jeder Übung einmal ein Technik-Tipp
  if (s.setNo === 1) {
    const tip = tipTxt(s);
    if (roundStart) return [`Zirkel, ${num(s.setTotal, { fem: true })} Runden. Wir starten mit ${itemW}`, tip].filter(Boolean).join(' ');
    return [vary('circuit', [`Weiter: ${itemW}`, `Jetzt ${itemW}`, cap(itemW), `Und ${itemW}`]), tip].filter(Boolean).join(' ');
  }
  if (roundStart) {
    if (s.setNo === s.setTotal) return `${vary('lastRound', ['Letzte Runde!', 'Die letzte Runde, du schaffst das.', 'Letzte Runde, jetzt noch mal alles.'])} ${cap(itemW)}`;
    return `${vary('round', [`Runde ${num(s.setNo, { fem: true })}.`, `Auf in Runde ${num(s.setNo, { fem: true })}.`])} ${cap(itemW)}`;
  }
  return vary('circuit', [`Weiter: ${itemW}`, `Jetzt ${itemW}`, cap(itemW), `Und ${itemW}`]);
}

function timedTxt(s, prev) {
  const name = nm(s);
  const sameBlock = prev && prev.bi === s.bi && prev.ex === s.ex;
  if (sameBlock && prev.side === 'links' && s.side === 'rechts' && prev.setNo === s.setNo) {
    return [vary('sideSwitch', ['Und jetzt die andere Seite.', 'Seitenwechsel.', 'Andere Seite.', 'Jetzt rechts.']), sideLine(s)].filter(Boolean).join(' ');
  }
  if (sameBlock && s.dir === 1 && prev.dir === 0 && prev.setNo === s.setNo) return `Und jetzt ${turnTxt(s)}`;
  const dur = duration(s.seconds);
  const ps = s.side ? ' pro Seite' : '';
  if (sameBlock && s.setNo > 1) {
    // jede Runde nennt die Dauer
    const side = s.side ? ` Wieder links.${sideLine(s, 'links') ? ` ${sideLine(s, 'links')}` : ''}` : '';
    const r = num(s.setNo, { fem: true });
    return s.setNo === s.setTotal
      ? `${vary('lastTimed', [`Letzte Runde, ${dur}${ps}.`, `Und die letzte Runde. ${cap(dur)}${ps}.`, `Noch eine Runde, die letzte. ${cap(dur)}${ps}.`])}${side}`
      : `${vary('timedRound', [`Runde ${r}, ${dur}${ps}.`, `Weiter mit Runde ${r}. ${cap(dur)}${ps}.`])}${side}`;
  }
  const parts = [];
  if (s.dir !== undefined) parts.push(`${!prev && s.section === 'Training' ? `Wir starten mit ${name}.` : `${name}.`} ${timedPlan(s, ps)}`);
  else if (s.setTotal > 1) parts.push(`${name}. ${cap(num(s.setTotal, { fem: true }))} Runden, je ${dur}${ps}.`);
  else if (!prev) parts.push(s.section === 'Training' ? `Wir starten mit ${name}, ${dur}${ps}.` : `${name}, ${dur}${ps}.`);
  else parts.push(vary('timed', [`${name}, ${dur}${ps}.`, `Weiter mit ${name}. ${cap(dur)}${ps}.`, `Jetzt ${name}, ${dur}${ps}.`]));
  if (s.side) parts.push(startLeftTxt(s));
  const w = weightTxt(s, s.section === 'Training' && !s.light);
  if (w) parts.push(`${cap(w)}.`);
  if (s.section === 'Training') parts.push(tipTxt(s));
  else if (s.note) parts.push(s.note);
  return parts.filter(Boolean).join(' ');
}

/** Übergang vor einer Zeitübung: was kommt, in Position gehen. */
function prepTxt() {
  const next = nextWorkStep(W.i + 1);
  const prev = prevWorkStep(W.i - 1);
  if (prev && prev.bi === next.bi && prev.ex === next.ex && next.side) {
    const side = next.side === 'rechts' ? 'rechte' : 'linke';
    // mit Seitenangabe kurz halten, damit alles in den Übergang (10 s) passt
    if (sideLine(next)) return `${vary('prepSideShort', ['Seitenwechsel.', `${cap(side)} Seite.`])} ${sideLine(next)}`;
    return vary('prepSide', [`Seitenwechsel. Geh in Position für die ${side} Seite.`, `Jetzt die ${side} Seite. Richte dich kurz ein.`, 'Und die andere Seite. Geh in Position.']);
  }
  // Richtungswechsel (Halo & Co.): kurz, der Übergang dauert nur 5 Sekunden
  if (prev && prev.bi === next.bi && prev.ex === next.ex && next.dir === 1) return vary('prepTurn', [`Richtungswechsel. Jetzt ${turnTxt(next)}`, `Und andersrum, ${turnTxt(next)}`]);
  const name = nm(next);
  const ps = next.side ? ' pro Seite' : '';
  const how = next.section !== 'Training' ? howTxt(next) : '';
  if (how) {
    // Aufwärmen und Cool-down: erklären, was zu tun ist (immer), dann Dauer und Seite
    const parts = [prev ? vary('prepHow', ['', 'Als Nächstes ', 'Jetzt ']) + how : how, timedPlan(next, ps)];
    if (next.side) parts.push(startLeftTxt(next));
    const w = weightTxt(next, false);
    if (w) parts.push(`${cap(w)}.`);
    return parts.join(' ');
  }
  if (next.interval || next.emom || next.flow) return vary('prepBlock', [`Gleich: ${name}. Geh in Position.`, `Als Nächstes ${name}. Mach dich bereit.`]);
  const parts = [!prev
    ? `Wir starten mit ${name}. Geh in Position.`
    : vary('prep', [`Als Nächstes ${name}. Geh in Position.`, `Gleich kommt ${name}. Mach dich bereit.`, `Weiter mit ${name}. Geh schon mal in Position.`, `Jetzt ${name}. Such dir deine Position.`])];
  parts.push(timedPlan(next, ps));
  if (next.side) parts.push(startLeftTxt(next));
  const w = weightTxt(next, next.section === 'Training' && !next.light);
  if (w) parts.push(`${cap(w)}.`);
  if (next.section === 'Training') parts.push(tipTxt(next));
  else if (next.note) parts.push(next.note);
  return parts.filter(Boolean).join(' ');
}

/** Begrüßung bzw. Abschnittswechsel vor der Ansage. */
function leadTxt(s, prev) {
  if (!W.greeting) return sectionIntro(s, prev);
  const lead = [W.greeting];
  W.greeting = '';
  if (s.section === 'Aufwärmen') lead.push(vary('warm', ['Wir starten mit dem Aufwärmen.', 'Erst mal aufwärmen.']));
  return lead.join(' ');
}

function announce(s) {
  const prev = prevWorkStep(W.i - 1);
  if (s.prep) return coach.say([leadTxt(nextWorkStep(W.i + 1), prev), prepTxt()].filter(Boolean).join(' '), { interrupt: true });
  if (s.kind === 'rest') return coach.say(restTxt(s), { interrupt: true });
  // nach einem Übergang ist schon alles gesagt: nur noch das Startsignal
  const afterPrep = W.steps[W.i - 1]?.prep;
  let txt;
  if (afterPrep && s.mode === 'time' && !s.emom && !s.interval && !s.flow) txt = vary('goPrep', ["Los geht's.", 'Und los.', 'Los!']);
  else if (s.warmupSet) txt = warmSetTxt(s);
  else if (s.emom) txt = emomTxt(s);
  else if (s.interval) txt = intervalTxt(s);
  else if (s.flow) txt = circuitTxt(s, prev);
  else if (s.pair) txt = pairTxt(s, prev);
  else if (s.ladder) txt = ladderTxt(s);
  else if (s.mode === 'time') txt = timedTxt(s, prev);
  else txt = setsTxt(s, prev);
  coach.say([afterPrep ? '' : leadTxt(s, prev), txt].filter(Boolean).join(' '), { interrupt: true });
}

/** Zwischenrufe während Countdowns: Halbzeit und zehn Sekunden vor Schluss. */
function cueDuringCountdown(s, left) {
  const turn = /Richtung/.test(s.note || '');
  if (s.kind === 'work' && s.mode === 'time' && s.dir === undefined && !s.emom && !s.interval && s.seconds >= 40 && s.section !== 'Cool-down' && (turn || !s.side) && !W.halfDone && left <= s.seconds / 2) {
    W.halfDone = true;
    if (turn) coach.say(vary('halfTurn', ['Halbzeit. Jetzt andersrum.', 'Halbzeit, Richtung wechseln.']));
    else coach.say(vary('halfTime', ['Halbzeit.', 'Halbzeit, weiter so.', 'Die Hälfte ist geschafft.']), { ifIdle: true });
  }
  if (left <= 10.2 && left > 6 && !W.lastSpoken10) {
    W.lastSpoken10 = true;
    let txt = '';
    if (s.kind === 'rest' && s.seconds >= 30) txt = vary('ten', ['Noch zehn Sekunden, mach dich bereit.', 'Zehn Sekunden. Mach dich bereit.', 'Noch zehn Sekunden.', 'Gleich geht\'s weiter.']);
    else if (s.emom && s.setNo === 1) txt = 'Zehn Sekunden, gleich kommt Minute zwei.';
    else if (s.kind === 'work' && s.mode === 'time' && !s.interval && !s.emom && s.seconds >= 60) txt = vary('tenWork', ['Noch zehn Sekunden.', 'Zehn Sekunden noch.']);
    if (txt) coach.say(txt, { ifIdle: true });
  }
}

function enterStep(i, { afterBeep = false } = {}) {
  clearInterval(W.tick);
  if (i >= W.steps.length) return finish();
  W.i = i;
  const s = W.steps[i];
  // Letztes Mal hat diese Übung wehgetan: vor dem Start kurz nachfragen (einmal je Training)
  const t = s.kind === 'work' ? s : s.prep ? nextWorkStep(i + 1) : null;
  if (t && painable(t) && !t.orig && !W.asked.has(t.ex) && hurtLastTime(t.ex)) {
    W.asked.add(t.ex);
    W.paused = true;
    W.pausedLeft = (s.seconds || 0) * 1000;
    coach.stopCountdown(); // keine Spur, solange die Nachfrage offen ist
    W.track = false;
    render();
    snapshot();
    return askPain(t, i);
  }
  W.paused = false;
  W.lastSpoken10 = false;
  W.prevHalf = W.halfDone;
  W.halfDone = false;
  W.lastWhole = null;
  if (s.kind === 'rest' || s.mode === 'time') {
    W.endAt = Date.now() + s.seconds * 1000;
    W.track = coach.countdown(s.seconds, trackDone); // Töne aus der Spur (auch bei gesperrtem iPhone)
    W.tick = setInterval(onTick, 200);
  } else {
    coach.stopCountdown();
    W.track = false;
  }
  render();
  $('#player').scrollTop = 0;
  liveTxt(s);
  snapshot();
  // nach dem Schluss-Signal kurz warten, damit Ton und Ansage sich nicht überlagern
  if (afterBeep) setTimeout(() => W && W.i === i && announce(s), 450);
  else announce(s);
  if (s.kind === 'work') coach.vibrate(120);
}

/** Kurzer Text für Bildschirmleser beim Schrittwechsel. */
function liveTxt(s) {
  const el = $('#pl-live');
  if (!el) return;
  let t;
  if (s.prep) t = `Gleich: ${X(nextWorkStep(W.i + 1)).name}`;
  else if (s.kind === 'rest') t = `Pause, ${fmtSec(s.seconds)} Minuten`;
  else {
    const meta = s.label || (s.setTotal > 1 ? (s.flow ? `Runde ${s.setNo} von ${s.setTotal}` : `Satz ${s.setNo} von ${s.setTotal}`) : '');
    const what = s.mode === 'time' ? `${s.seconds} Sekunden` : `${s.reps} Wiederholungen${s.perSide ? ' pro Seite' : ''}`;
    t = `${meta ? `${meta}: ` : ''}${X(s).name}, ${what}${s.side ? `, ${s.side === 'links' ? 'linke' : 'rechte'} Seite` : ''}${turnName(s) ? `, ${turnName(s).toLowerCase()}` : ''}`;
  }
  el.textContent = t;
}

function onTick() {
  if (W.paused) return;
  const s = W.steps[W.i];
  const left = (W.endAt - Date.now()) / 1000;
  const el = $('#pl-count');
  if (el) el.textContent = fmtSec(left);
  ringTo(left / s.seconds);

  const el2 = $('.pl-elapsed');
  if (el2) el2.textContent = fmt((Date.now() - W.startedAt) / 1000);

  cueDuringCountdown(s, left);
  const whole = Math.ceil(left);
  if (whole !== W.lastWhole) {
    W.lastWhole = whole;
    // Spielt die Countdown-Spur, kommen die Töne aus ihr (nicht doppelt)
    if (whole <= 3 && whole >= 1 && !W.track) coach.beep({ name: 'tick', freq: 660, ms: 120 });
  }
  // Mit Spur erst nach ihrem Nachklang weiter, damit der Schlusston nicht abgeschnitten wird
  if (left <= (W.track ? -coach.TRACK_TAIL : 0)) timedDone(s);
}

/** Zeitschritt abgelaufen: Schlusston (falls nicht aus der Spur), Vibration, weiter. */
function timedDone(s) {
  const fromTrack = W.track;
  if (!fromTrack) coach.beep({ name: 'go', freq: 990, ms: 350 });
  coach.vibrate([150, 80, 150]);
  if (s.kind === 'work' && s.mode === 'time') markDone(W.i, s.emom ? W.done[W.i] ?? s.reps : s.reps ?? 1); // EMOM: eingetragene Wdh.
  afterDone(s, { afterBeep: !fromTrack });
}

/** Nach einem erledigten Satz (bzw. einer EMOM-Minute): ggf. erst „Gewicht passt?“, dann weiter. */
function afterDone(s, opts) {
  if (!needsWeightCheck(s)) return advance(opts);
  // Countdown anhalten, bis die Frage beantwortet ist (EMOM: die nächste Minute startet danach)
  clearInterval(W.tick);
  coach.stopCountdown();
  W.track = false;
  weightCheck(s, opts);
}

/** Countdown-Spur zu Ende (auch im Hintergrund, falls iOS das Ereignis zustellt). */
function trackDone() {
  if (!W || W.finished || W.paused || !W.track) return;
  const s = W.steps[W.i];
  if (!(s.kind === 'rest' || s.mode === 'time')) return;
  if (W.endAt - Date.now() <= 1000) timedDone(s); // nur, wenn die Zeit wirklich um ist
}

function togglePause() {
  const s = W.steps[W.i];
  if (!(s.kind === 'rest' || s.mode === 'time')) return;
  if (W.paused) {
    W.endAt = Date.now() + W.pausedLeft;
    W.paused = false;
    W.track = coach.countdown(W.pausedLeft / 1000, trackDone); // ab der passenden Stelle weiter
  } else {
    W.pausedLeft = W.endAt - Date.now();
    W.paused = true;
    coach.stopSpeech();
    // Angehalten: zurück auf die stille Schleife statt das Audio zu pausieren, damit iOS die
    // Medienwiedergabe (und die Anzeige auf dem Sperrbildschirm) nicht nach einer Weile beendet
    coach.stopCountdown();
    W.track = false;
  }
  render();
}

function progressPct() {
  return Math.round((W.i / W.steps.length) * 100);
}

/** Bildschirmtext zur Seite bzw. Richtung: „Das linke Knie liegt am Boden …“ (feste App-Texte). */
function sideNote(s) {
  const t = s.dir !== undefined ? X(s).turns?.[s.dir]?.how : sideLine(s);
  return t ? `<p class="pl-note pl-side">${t}</p>` : '';
}

function render() {
  const s = W.steps[W.i];
  const root = $('#player .pl-inner');
  const elapsed = fmt((Date.now() - W.startedAt) / 1000);
  const header = `
    <header class="pl-head">
      <button class="icon-btn" data-act="close" aria-label="Training beenden">✕</button>
      <div class="pl-title"><small>${s.kind === 'rest' && !s.prep ? 'Pause' : s.section}${modeTag() ? ` · ${modeTag()}` : ''}</small><span>${W.workout.name}</span></div>
      <span class="pl-elapsed">${elapsed}</span>
    </header>
    <div class="pl-progress"><div style="width:${progressPct()}%"></div></div>`;

  let body = '';
  if (s.prep) {
    const nx = nextWorkStep(W.i + 1);
    const ex = X(nx);
    // Aufwärmen und Cool-down: die Erklärung auch zum Mitlesen (feste App-Texte)
    const how = nx.section !== 'Training' ? W.blocks[nx.bi]?.how ?? ex.how : '';
    body = `
      <div class="pl-work pl-prep">
        <p class="pl-kicker">Gleich · Geh in Position</p>
        ${ringHtml(visualHtml(ex, { size: 'lg' }))}
        <div class="pl-meta">${nx.side ? `<b>${nx.side === 'links' ? 'Linke' : 'Rechte'} Seite</b> · ` : ''}${turnName(nx) ? `<b>${turnName(nx)}</b> · ` : ''}${nx.seconds} s</div>
        <h2 class="pl-ex">${ex.name}</h2>
        ${swapLine(nx)}
        <div class="pl-num"><span class="big" id="pl-count">${fmtSec(s.seconds)}</span></div>
        ${how && !s.turn ? `<p class="pl-note">${how}</p>` : ''}
        ${sideNote(nx)}
        <div class="pl-row">
          <button class="btn ghost" data-act="pause">${W.paused ? 'Fortsetzen' : 'Anhalten'}</button>
          <button class="btn" data-act="next">Überspringen ›</button>
        </div>
        ${techBox(ex)}
      </div>`;
  } else if (s.kind === 'rest') {
    const nx = nextWorkStep(W.i + 1);
    body = `
      <div class="pl-rest">
        ${ringHtml(`<span class="big" id="pl-count">${fmtSec(s.seconds)}</span>`, 1, ' count')}
        <p class="pl-big">Pause</p>
        <div class="pl-row">
          <button class="btn ghost" data-act="plus15">+15 s</button>
          <button class="btn ghost" data-act="pause">${W.paused ? 'Fortsetzen' : 'Anhalten'}</button>
          <button class="btn" data-act="next">Überspringen ›</button>
        </div>
        ${nx ? `<div class="pl-next"><small>Als Nächstes</small>
          <div class="pl-next-row">${visualHtml(X(nx), { size: 'xs' })}
          <div><b>${X(nx).name}</b><br>${workLine(nx)}</div></div></div>` : ''}
        ${nx ? techBox(X(nx)) : ''}
      </div>`;
  } else {
    const ex = X(s);
    const w = stepWeight(s);
    const timed = s.mode === 'time';
    const lvl = ex.levels ? `<button class="chip weight" data-act="level">Stufe ${ex.level + 1}/${ex.levels.length} ▾</button>` : '';
    const doneVal = W.done[W.i] ?? s.reps;
    const vb = s.blk ?? W.blocks[s.bi];
    const variant = s.section === 'Training' && !s.rampBlock && vb?.ex && atTop(vb) ? variantFor(s.ex, vb.type) : null;
    const nav = `<div class="pl-row small">
          <button class="link" data-act="prev">‹ Zurück</button>
          ${painable(s) ? '<button class="link" data-act="pain">Tut weh</button>' : ''}
          <button class="link" data-act="skip">Überspringen ›</button>
        </div>`;
    body = `
      <div class="pl-work${timed ? '' : ' pl-reps'}${s.emom ? ' pl-emom' : ''}">
        <div class="pl-stage">
        ${ringHtml(visualHtml(ex, { size: 'lg' }), timed ? 1 : (s.setNo ?? 1) / (s.setTotal || 1))}
        <div class="pl-meta">${s.label || (s.setTotal > 1 ? (s.flow ? `Runde ${s.setNo}/${s.setTotal}` : `Satz ${s.setNo} von ${s.setTotal}`) : '')}${s.side ? ` · <b>${s.side === 'links' ? 'Linke' : 'Rechte'} Seite</b>` : ''}${turnName(s) ? ` · <b>${turnName(s)}</b>` : ''}</div>
        <h2 class="pl-ex">${ex.name}</h2>
        ${swapLine(s)}
        <div class="pl-num">${timed
          ? `<span class="big" id="pl-count">${fmtSec(s.seconds)}</span>`
          : `<span class="big">${s.reps}</span><span class="unit">Wdh.${s.perSide ? '<br>pro Seite' : ''}</span>`}</div>
        <div class="pl-target">
          ${ex.load !== 'none' && !s.bw ? `<button class="chip weight" data-act="weight" aria-label="Kettlebell: ${kg(w)}, ändern">${kg(w)} ▾</button>` : ''}
          ${s.fixedLevel ? '' : lvl}
        </div>
        ${s.rampBlock ? `<p class="pl-ramp">${rampLine(s)}</p>` : ''}
        ${variant ? `<p class="pl-ramp">Variante: ${variant.short}</p>` : ''}
        ${s.note ? `<p class="pl-note">${s.note}</p>` : ''}
        ${sideNote(s)}
        ${timed ? `
          ${s.emom ? doneInput(s, doneVal) : ''}
          <div class="pl-row">
            <button class="btn ghost" data-act="pause">${W.paused ? 'Fortsetzen' : 'Anhalten'}</button>
            <button class="btn" data-act="next">Weiter ›</button>
          </div>
          ${nav}` : `
          <div class="pl-cta">
            ${nav}
            ${doneInput(s, doneVal)}
            <button class="btn primary xl pl-fertig" data-act="done">Fertig</button>
          </div>`}
        </div>
        ${techBox(ex)}
      </div>`;
  }
  root.innerHTML = header + body;
  startVisuals(root);
  lockInfo(s);
  if (s.kind === 'rest' || s.mode === 'time') {
    const left = W.paused ? W.pausedLeft / 1000 : (W.endAt - Date.now()) / 1000;
    $('#pl-count').textContent = fmtSec(left);
    ringTo(left / s.seconds);
  }
  root.onclick = onClick;
}

/**
 * Eingabe „Geschafft“ mit − und +: bei Sätzen und in jeder EMOM-Minute (dort vorbelegt mit dem Ziel; wer in
 * einer Minute nicht alle Wiederholungen geschafft hat, tippt in der Restzeit auf −). Zählt für Verlauf und Steigerung.
 */
const doneInput = (s, v) => `
            <div${s.emom ? ' class="pl-done-row"' : ''}><p class="pl-goal" id="pl-goal">Geschafft<span class="sr-only"> von ${s.reps} Wdh.${s.perSide ? ' pro Seite' : ''}</span></p>
            <div class="pl-done" role="group" aria-labelledby="pl-goal">
              <button class="icon-btn" data-act="minus" aria-label="Eine Wiederholung weniger">−</button>
              <b id="pl-doneval" class="big" aria-live="polite">${v}</b>
              <button class="icon-btn" data-act="plus" aria-label="Eine Wiederholung mehr">+</button>
            </div></div>`;

/**
 * Ersatz wegen fehlenden Equipments („Ohne Rucksack: statt Rudern mit Rucksack“): kleine Zeile direkt unter dem
 * Übungsnamen, damit sie auch auf kleinen Displays ohne Scrollen zu sehen ist. Feste App-Texte (equipNote).
 */
const swapLine = (s) => (s?.equip ? `<p class="pl-swap">${s.equip[0].toUpperCase()}${s.equip.slice(1)}</p>` : '');

/** Technik der Übung – dauerhaft sichtbar unter den Bedienelementen. */
function techBox(ex) {
  const list = (items) => items.map((x) => `<li>${x}</li>`).join('');
  return `
    <section class="pl-tech">
      <h3>Technik: ${ex.name}</h3>
      ${ex.hint ? `<p>Stufe ${ex.level + 1} von ${ex.levels.length}: ${ex.hint}</p>` : ''}
      ${softHints(ex.id, ex.levels ? ex.level : null).map((t) => `<p>${t}</p>`).join('')}
      <ol>${list(ex.steps)}</ol>
      <h4>Darauf achten</h4>
      <ul>${list(ex.cues)}</ul>
      ${ex.mistakes?.length ? `<h4>Häufige Fehler</h4><ul>${list(ex.mistakes)}</ul>` : ''}
    </section>`;
}

/**
 * Zwischenstufe: welcher Satz (Leiter, Minute) mit welcher Kettlebell, z. B. „Satz 1: 16 kg · Satz 2–3: 12 kg“.
 * Der laufende Abschnitt ist hervorgehoben.
 */
function rampLine(s) {
  const blk = W.steps.filter((x) => x.kind === 'work' && x.bi === s.bi && x.ex === s.ex);
  const unit = s.ladder ? 'Leiter' : s.emom ? 'Minute' : 'Satz';
  const no = (x) => (s.ladder ? x.ladder : x.setNo);
  const groups = [];
  for (const x of blk) {
    const g = groups[groups.length - 1];
    if (g && g.ramp === !!x.ramp) { g.to = no(x); g.steps.push(x); } else groups.push({ ramp: !!x.ramp, from: no(x), to: no(x), steps: [x] });
  }
  return groups.map((g) => {
    const range = g.from === g.to ? `${g.from}` : `${g.from}–${g.to}`;
    const txt = `${unit} ${range}: ${kg(stepWeight(g.steps[0]))}${s.ladder ? '' : ` · ${g.steps[0].reps} Wdh.`}`;
    return g.steps.includes(s) ? `<b>${txt}</b>` : txt;
  }).join('<br>');
}

function workLine(s) {
  const w = stepWeight(s);
  const what = s.mode === 'reps' || s.emom ? `${s.reps} Wdh.${s.perSide ? ' pro Seite' : ''}` : `${s.seconds} s${s.side ? ` · ${s.side}` : ''}`;
  return `${what}${w ? ` · ${kg(w)}` : ''}`;
}

// ---------------- Sperrbildschirm ----------------

/** Name der Einheit für den Sperrbildschirm, z. B. „Pilates · A – Mitte & Rücken“. */
const unitName = () => `${W.program.name.split(':')[0]} · ${W.workout.name}`;

/** Übung, Satz bzw. Pause auf dem Sperrbildschirm (nur bei „Ansagen auch im Stumm-Modus“). */
function lockInfo(s) {
  const album = unitName();
  let info;
  if (s.prep || s.kind === 'rest') {
    const nx = nextWorkStep(W.i + 1);
    const ex = nx && X(nx);
    info = s.prep
      ? { title: ex.name, artist: 'Gleich · Geh in Position', album, image: firstImage(ex) }
      : { title: 'Pause', artist: ex ? `Pause · Nächste: ${ex.name}` : 'Pause', album, image: ex ? firstImage(ex) : '' };
  } else {
    const ex = X(s);
    const w = stepWeight(s);
    const meta = s.label || (s.setTotal > 1 ? (s.flow ? `Runde ${s.setNo} von ${s.setTotal}` : `Satz ${s.setNo} von ${s.setTotal}`) : '');
    // Zeitübungen ohne feste Sekunden im Text: die Restzeit zeigt iOS über den Positionsstatus
    const what = s.mode === 'time' ? '' : `${s.reps} Wdh.${s.perSide ? ' je Seite' : ''}`;
    const side = s.side ? `${s.side === 'links' ? 'Linke' : 'Rechte'} Seite` : '';
    const load = ex.load !== 'none' && !s.bw && w ? kg(w) : '';
    info = { title: ex.name, artist: [meta, what, side, load].filter(Boolean).join(' · ') || 'Auf Zeit', album, image: firstImage(ex) };
  }
  coach.mediaInfo(info);
  coach.mediaState(W.paused);
  const timed = s.kind === 'rest' || s.mode === 'time';
  coach.mediaPosition(timed ? { duration: s.seconds, left: (W.paused ? W.pausedLeft : W.endAt - Date.now()) / 1000 } : null);
}

/** Tasten des Sperrbildschirms: wie die Knöpfe im Trainer. Offenes Blatt oder Abschluss: nichts tun. */
const lockReady = () => W && !W.finished && !document.querySelector('.sheet');
const LOCK_ACTIONS = {
  // vor: bei Wiederholungen „Fertig“ mit dem Zielwert bzw. dem eingestellten Wert, sonst „Weiter“
  next: () => { if (lockReady()) doAct(W.steps[W.i].kind === 'work' && W.steps[W.i].mode !== 'time' ? 'done' : 'next'); },
  prev: () => { if (lockReady()) doAct('prev'); },
  // Pause/Wiedergabe gibt es nur bei Countdowns (wie der Knopf „Anhalten“); sonst bleibt die Anzeige
  pause: () => { if (lockReady() && !W.paused) doAct('pause'); if (W) coach.mediaState(W.paused); },
  play: () => { if (lockReady() && W.paused) doAct('pause'); if (W) coach.mediaState(W.paused); },
};

function onClick(e) {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  coach.unlock();
  doAct(btn.dataset.act);
}

/** Aktion im Trainer (Knopf oder Sperrbildschirm). */
function doAct(act) {
  const s = W.steps[W.i];
  switch (act) {
    case 'close':
      if (confirm('Training beenden? Bisherige Sätze werden gespeichert.')) finish(true);
      break;
    case 'done':
      markDone(W.i, W.done[W.i] ?? s.reps);
      coach.beep({ name: 'tap', freq: 880, ms: 100 });
      afterDone(s);
      break;
    case 'plus':
    case 'minus': {
      const v = Math.max(0, (W.done[W.i] ?? s.reps) + (act === 'plus' ? 1 : -1));
      markDone(W.i, v);
      $('#pl-doneval').textContent = v;
      snapshot();
      break;
    }
    case 'next':
      if (s.kind === 'work' && s.mode === 'time') {
        // Vorzeitig weiter: nur die tatsächlich gelaufene Zeit zählt; sofort weiter ist wie Überspringen
        // (EMOM: Die Wiederholungen der Minute sind geschafft, der Rest der Minute ist Pause)
        const left = Math.max(0, W.paused ? W.pausedLeft / 1000 : (W.endAt - Date.now()) / 1000);
        const sec = Math.min(s.seconds, Math.round(s.seconds - left));
        if (s.emom || sec >= 1) markDone(W.i, s.emom ? W.done[W.i] ?? s.reps : s.reps ?? 1, sec);
        else unmarkDone(W.i);
        if (s.emom) { afterDone(s); break; }
      }
      advance();
      break;
    case 'skip':
      unmarkDone(W.i);
      advance();
      break;
    case 'prev': {
      let j = W.i - 1;
      while (j > 0 && (W.steps[j].kind === 'rest' || W.steps[j].omit)) j--;
      enterStep(Math.max(0, j));
      break;
    }
    case 'pain':
      painSheet(s);
      break;
    case 'pause':
      togglePause();
      break;
    case 'plus15':
      W.endAt += 15000;
      if (W.paused) W.pausedLeft += 15000;
      else W.track = coach.countdown((W.endAt - Date.now()) / 1000, trackDone); // längere Spur
      lockInfo(s); // Restzeit auf dem Sperrbildschirm
      break;
    case 'weight':
      chooseWeight(s);
      break;
    case 'level':
      chooseLevel(s);
      break;
  }
}

function chooseWeight(s) {
  const b = bells();
  const cur = stepWeight(s);
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-card"><h3>Kettlebell für ${EX[s.ex].name}</h3>
    <div class="chips">${EX[s.ex].bodyweightStart ? `<button class="chip ${cur === 0 ? 'on' : ''}" data-w="0">ohne</button>` : ''}${b.map((x) => `<button class="chip ${x === cur ? 'on' : ''}" data-w="${x}">${x} kg</button>`).join('')}</div>
    <button class="btn ghost" data-w="">Abbrechen</button></div>`;
  document.body.appendChild(dlg);
  dlg.onclick = (e) => {
    const t = e.target.closest('[data-w]');
    if (!t && e.target !== dlg) return;
    if (t && t.dataset.w) {
      if (s.warmupSet) W.warmWeight = Number(t.dataset.w);
      else if (s.ramp) W.rampWeights[s.ex] = Number(t.dataset.w); // nur die schweren Sätze der Zwischenstufe
      else W.weights[s.ex] = Number(t.dataset.w);
      render();
      snapshot();
    }
    dlg.remove();
  };
}

/** Stufe im Training wechseln: gilt für alle weiteren Sätze dieser Übung und wird gespeichert. */
function chooseLevel(s) {
  const ex = EX[s.ex];
  const cur = stepLevel(s);
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-card"><h3>Stufe für ${ex.name}</h3>
    <ol class="levels">${ex.levels.map((l, i) => { const ok = equipOk(l.needs); return `<li><button class="${i === cur ? 'on' : ''}" data-lv="${i}"${ok ? '' : ' disabled aria-disabled="true"'}><b>${i + 1} · ${l.name}</b>${ok ? '' : '<small>Equipment fehlt (Mehr › Mein Equipment)</small>'}</button></li>`; }).join('')}</ol>
    <button class="btn ghost" data-lv="">Abbrechen</button></div>`;
  document.body.appendChild(dlg);
  dlg.onclick = (e) => {
    const t = e.target.closest('[data-lv]');
    if (!t && e.target !== dlg) return;
    if (t?.disabled) return;
    if (t && t.dataset.lv !== '') {
      const lv = Number(t.dataset.lv);
      W.levels[s.ex] = lv;
      // einseitig oder beidseitig kann sich mit der Stufe ändern (z. B. einarmiges Rudern)
      const uni = exAt(s.ex, lv).unilateral;
      W.steps.forEach((x) => { if (x.ex === s.ex && !x.fixedLevel && x.level !== null && x.level !== undefined && x.mode === 'reps') x.perSide = uni; });
      render();
      snapshot();
    }
    dlg.remove();
  };
}

// ---------------- Beschwerden („Tut weh“) ----------------

/** Kann ein Schritt als „Tut weh“ markiert werden? Übungen im Haupttraining und der Aufwärmsatz. */
const painable = (s) => s.kind === 'work' && (s.section === 'Training' || s.warmupSet);

/** Hat diese Übung beim letzten Training mit ihr wehgetan? (Verlauf: neuestes zuerst) */
function hurtLastTime(exId) {
  for (const h of get().history) {
    const pain = h.pain?.includes(exId);
    if (pain || h.entries.some((en) => en.ex === exId && !en.part)) return !!pain;
  }
  return false;
}

/** Leichtere Variante: { level, name } (Stufe tiefer) bzw. { alt, name } (andere Übung) oder null. */
function easierFor(s) {
  if (s.orig) return null; // schon die leichtere Übung
  const id = s.ex;
  if (EX[id].levels) {
    // Aufwärmsatz: er liegt eine Stufe tiefer, maßgeblich ist die Stufe im Haupttraining
    const lv = s.warmupSet ? (W.levels[id] ?? levelOf(id)) : stepLevel(s);
    const down = nextLevel(id, lv, -1); // nächstleichtere Stufe, die mit dem Equipment geht
    if (down !== null) return { level: down, name: exAt(id, down).name };
    // erste Stufe: andere, leichtere Übung, falls es eine gibt (z. B. Pilates: Hundert → Atmung)
  }
  const alt = EASIER[id];
  return alt && EX[alt] ? { alt, name: EX[alt].name } : null;
}

/**
 * Beschwerde anwenden, ab Schritt p.from für alle Sätze der Übung (Haupttraining und Aufwärmsatz):
 * skip = auslassen, easier = leichtere Stufe (level) bzw. leichtere Übung (alt). Ersetzte Sätze merken
 * sich die ursprüngliche Übung in orig – sie zählen im Verlauf, aber nicht für Bewertung und Steigerung.
 */
function applyPain(p) {
  if (!W.pain.includes(p)) W.pain.push(p);
  W.steps.forEach((s, j) => {
    if (j < p.from || !painable(s) || (s.orig ?? s.ex) !== p.ex) return;
    if (p.act === 'skip') { s.omit = true; return; }
    if (p.level !== undefined) {
      // feste Stufe im Aufwärmen bzw. Cool-down bleibt; im Training (Pilates: Hundert, Unterarmstütz) gilt die leichtere
      if (s.fixedLevel && !s.warmupSet && s.section !== 'Training') return;
      s.painLevel = s.warmupSet ? nextLevel(p.ex, p.level, -1) ?? p.level : p.level;
      if (s.mode === 'reps') s.perSide = !!exAt(p.ex, s.painLevel).unilateral;
      return;
    }
    const alt = EX[p.alt];
    Object.assign(s, { orig: p.ex, ex: p.alt, note: undefined, equip: undefined, ramp: undefined, rampBlock: undefined, level: null, fixedLevel: false });
    if (!s.warmupSet) s.weight = alt.load === 'none' ? 0 : exState(p.alt).weight;
    if (s.mode === 'reps') s.perSide = !!alt.unilateral;
    if (s.side && !alt.unilateral) s.side = null;
  });
}

/** Übungen mit Beschwerden in diesem Training (ursprüngliche IDs). */
const painIds = () => new Set(W.pain.map((p) => p.ex));

/** Kleines Blatt: Countdown anhalten, Auswahl zeigen, danach weiter. */
function sheet(html, onPick, { pause = true } = {}) {
  const s = W.steps[W.i];
  const timed = s.kind === 'rest' || s.mode === 'time';
  const wasPaused = W.paused;
  if (pause && timed && !W.paused) { W.pausedLeft = W.endAt - Date.now(); W.paused = true; coach.stopSpeech(); coach.stopCountdown(); W.track = false; }
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-card ask" role="dialog" aria-modal="true" aria-labelledby="ask-title">${html}</div>`;
  document.body.appendChild(dlg);
  dlg.querySelector('button')?.focus();
  const resume = () => {
    if (pause && timed && !wasPaused && W && W.paused) {
      W.endAt = Date.now() + W.pausedLeft;
      W.paused = false;
      W.track = coach.countdown(W.pausedLeft / 1000, trackDone);
    }
  };
  dlg.onclick = (e) => {
    const b = e.target.closest('[data-q]');
    if (!b && e.target !== dlg) return;
    if (b?.disabled) return;
    dlg.remove();
    const q = b ? b.dataset.q : '';
    if (!q) resume();
    onPick(q, resume);
  };
}

/** „Tut weh“ im Trainer: Hinweis, Übung auslassen oder leichtere Variante. */
function painSheet(s) {
  const ez = easierFor(s);
  const id = s.orig ?? s.ex;
  sheet(`<h3 id="ask-title">Tut weh?</h3>
    <p class="ask-warn">Stechender oder ausstrahlender Schmerz, Taubheit, Schwindel: aufhören.</p>
    <div class="ask-list">
      <button class="btn" data-q="skip">Übung für heute auslassen</button>
      ${ez ? `<button class="btn" data-q="easier">Leichtere Variante: ${ez.name}</button>` : ''}
      <button class="btn ghost" data-q="end">Training beenden</button>
    </div>
    <button class="link" data-q="">Abbrechen</button>`, (q) => {
    if (!q) return;
    if (q === 'skip' || q === 'end') {
      applyPain({ ex: id, act: 'skip', from: W.i });
      unmarkDone(W.i);
      coach.stopSpeech();
      if (q === 'end') return finish(true);
      coach.say('Okay, die Übung lassen wir heute weg.', { interrupt: true });
      return advance();
    }
    applyPain({ ex: id, act: 'easier', from: W.i, ...(ez.level !== undefined ? { level: ez.level } : { alt: ez.alt }) });
    W.greeting = 'Okay, wir nehmen die leichtere Variante.';
    enterStep(W.i);
  });
}

/** Vor einer Übung, die letztes Mal wehgetan hat: „wieder normal · leichtere Variante · auslassen“. */
function askPain(t, i) {
  const ez = easierFor(t);
  coach.say('Letztes Mal hat es wehgetan. Wie machen wir heute weiter?', { interrupt: true });
  sheet(`<h3 id="ask-title">Letztes Mal hat es wehgetan</h3>
    <p class="muted small">${X(t).name}</p>
    <div class="ask-list">
      <button class="btn" data-q="ok">Wieder normal</button>
      ${ez ? `<button class="btn" data-q="easier">Leichtere Variante: ${ez.name}</button>` : ''}
      <button class="btn" data-q="skip">Auslassen</button>
    </div>`, (q) => {
    if (q === 'skip') {
      applyPain({ ex: t.ex, act: 'skip', from: i });
      return enterStep(resolveFrom(i));
    }
    if (q === 'easier') applyPain({ ex: t.ex, act: 'easier', from: i, ...(ez.level !== undefined ? { level: ez.level } : { alt: ez.alt }) });
    enterStep(i);
  }, { pause: false });
}

// ---------------- Startgewicht prüfen ----------------

/**
 * Nach der ersten Runde einer Kettlebell-Hauptübung (noch nie im Verlauf, noch nicht geprüft):
 * „Gewicht passt? passt · zu leicht · zu schwer“. Erste Runde: Satz 1 (Sätze), die erste ganze Leiter,
 * die erste EMOM-Minute – jeweils nur, wenn danach noch etwas folgt, und ohne Zwischenstufe.
 * Höchstens einmal je Kettlebell und Training (W.checkedBells): Wer 16 kg beim Kreuzheben bestätigt hat,
 * wird beim nächsten Satz mit 16 kg nicht noch einmal gefragt.
 */
function needsWeightCheck(s) {
  if (s.kind !== 'work' || s.section !== 'Training' || s.warmupSet || s.orig || s.bw || s.ramp || s.rampBlock) return false;
  const type = (s.blk ?? W.blocks[s.bi])?.type;
  const first = type === 'sets' ? s.mode === 'reps' && s.setNo === 1 && s.setTotal >= 2
    : type === 'ladder' ? s.ladder === 1 && s.rung === s.rungs.length - 1 && s.ladders >= 2
    : type === 'emom' ? !!s.emom && s.setNo === 1 && s.setTotal >= 2 : false;
  if (!first) return false;
  const ex = EX[s.ex];
  const w = stepWeight(s);
  if (ex.load === 'none' || ex.levels || !w || exState(s.ex).checked || W.checkedBells.has(w)) return false;
  return !get().history.some((h) => h.entries.some((en) => en.ex === s.ex && en.sets?.length));
}

function weightCheck(s, opts) {
  const w = stepWeight(s);
  W.checkedBells.add(w);
  const up = nextBell(w, 1);
  const down = nextBell(w, -1);
  coach.say('Passt das Gewicht?', { interrupt: true });
  sheet(`<h3 id="ask-title">Gewicht passt?</h3>
    <p class="muted small">${EX[s.ex].name} mit ${kg(w)}</p>
    <div class="seg">
      <button data-q="ok" class="on">passt</button>
      <button data-q="up" ${up ? '' : 'disabled aria-disabled="true"'}>zu leicht</button>
      <button data-q="down" ${down ? '' : 'disabled aria-disabled="true"'}>zu schwer</button>
    </div>
    <p class="muted small">Gilt für ${s.emom ? 'die restlichen Minuten' : s.ladder ? 'die restlichen Leitern' : 'die restlichen Sätze'} und künftig. ${up ? '' : 'Eine schwerere Kettlebell hast du nicht eingetragen. '}${down ? '' : 'Eine leichtere Kettlebell hast du nicht eingetragen.'}</p>`, (q) => {
    const nw = q === 'up' ? up : q === 'down' ? down : null;
    update(() => {
      const st = exState(s.ex);
      st.checked = true;
      if (nw) { st.weight = nw; delete st.ramp; }
    });
    if (nw) {
      W.weights[s.ex] = nw;
      W.lastWeight = null;
      coach.say(`Okay, ab jetzt ${coach.weightPhrase(nw)}.`, { interrupt: true });
    }
    advance(opts);
  }, { pause: false });
}

// ---------------- Abschluss ----------------

/**
 * Ergebnisse je Block und Übung (Zwischenstufe: schwere und leichte Sätze getrennt).
 * planned: geplante Sätze mit Wiederholungen – weniger erledigt (vorzeitig beendet oder übersprungen)
 * heißt unvollständig, dann gibt es für diese Übung keine Steigerung.
 */
function collectResults() {
  const byBlock = new Map();
  const planned = new Map();
  const keyOf = (s) => `${s.bi}|${s.ex}|${s.ramp ? 'h' : ''}`;
  W.steps.forEach((s) => {
    // geplante Sätze; Tragen und Halten mit Steigerung (hold): geplante Runden je Seite
    if (s.kind === 'work' && !s.warmupSet && (s.mode === 'reps' || s.emom || s.hold)) planned.set(keyOf(s), (planned.get(keyOf(s)) ?? 0) + 1);
  });
  W.steps.forEach((s, idx) => {
    // Aufwärmsatz zählt nicht für Verlauf, Volumen und Steigerung
    if (s.kind !== 'work' || s.warmupSet || W.done[idx] === undefined) return;
    const key = keyOf(s);
    // Gewicht, Stufe und Seitigkeit, wie sie beim Abschluss dieses Satzes galten (ältere Zwischenstände: wie bisher)
    const m = W.sets[idx] ?? { w: stepWeight(s) || 0, lv: stepLevel(s), ps: !!s.perSide };
    if (!byBlock.has(key)) byBlock.set(key, { block: s.blk ?? W.blocks[s.bi], ex: s.ex, weight: m.w, level: m.lv, done: [], targets: [], target: s.target ?? s.reps, perSide: m.ps, mode: s.mode, seconds: 0, ramp: !!s.ramp, planned: planned.get(key) ?? 0, sub: !!s.orig, setWeights: [], setLevels: [], setSides: [] });
    const r = byBlock.get(key);
    if (s.mode === 'reps' || s.emom) {
      r.done.push(W.done[idx]);
      r.targets.push(s.ladder ? s.reps : s.target ?? s.reps); // Leiter: Ziel = Sprosse
      r.setWeights.push(m.w);
      r.setLevels.push(m.lv);
      r.setSides.push(m.ps);
      // Gewicht, Stufe und Seitigkeit des Ergebnisses: die des letzten erledigten Satzes (Grundlage der Steigerung)
      r.weight = m.w;
      r.level = m.lv;
      r.perSide = m.ps;
    }
    if (s.mode === 'time') r.seconds += m.sec ?? s.seconds;
    if (s.hold) {
      // Tragen und Halten: gelaufene Runden und davon mit voller Zeit (holdSuggestions in workout.js)
      r.holdDone = (r.holdDone ?? 0) + 1;
      if ((m.sec ?? s.seconds) >= s.seconds) r.full = (r.full ?? 0) + 1;
    }
  });
  return [...byBlock.values()];
}

/** Ergebnis aus dem Haupttraining (nicht Aufwärmen oder Cool-down)? */
const isMain = (r) => r.block.section === undefined;

function finish(early = false) {
  clearInterval(W.tick);
  coach.stopCountdown();
  W.track = false;
  W.finished = early ? 'early' : 'done';
  snapshot();
  const results = collectResults();
  const pained = painIds();
  // Bewertet werden nur Hauptübungen (nicht Aufwärmen oder Cool-down). Übungen mit Beschwerden und
  // Ersatzübungen (leichtere Variante) bekommen keine Bewertung und keine Steigerung.
  const rateable = results.filter((r) => PROGRESSIVE.includes(r.block.type) && isMain(r) && !r.sub && !pained.has(r.ex));
  const mainCount = new Set(results.filter(isMain).map((r) => r.ex)).size;
  const duration = Math.round((Date.now() - W.startedAt) / 1000);
  // Zählt nur mit erbrachter Leistung im Haupttraining (Regel: trained() in stats.js)
  const counts = countsAsUnit(results);
  // Nichts erbracht und keine Beschwerde zu merken: nichts zu speichern
  const nothing = !counts && !pained.size;
  coach.beep({ name: 'end', freq: 990, ms: 200, times: 3 });
  const bye = !counts
    ? 'Okay, wir hören hier auf. Diesmal zählt die Einheit nicht, beim nächsten Mal geht es hier weiter.'
    : early
    ? vary('early', ['Okay, wir hören hier auf. Gut, dass du trainiert hast.', 'Training beendet. Jede Einheit zählt.'])
    : vary('bye', ['Geschafft! Richtig gutes Training heute.', 'Das war\'s. Starke Einheit!', 'Fertig! Richtig gut gemacht heute.']);

  const root = $('#player .pl-inner');
  const ratings = {};
  rateable.forEach((r) => (ratings[r.ex] = 'gut'));
  // Je Übung eine Bewertung. Zwischenstufe: schwere und leichte Sätze desselben Blocks zusammen,
  // als Gewicht zählt die bisherige (leichtere) Kettlebell.
  const uniq = [];
  for (const r of rateable) {
    const u = uniq.find((x) => x.ex === r.ex);
    if (!u) {
      uniq.push({ ...r, done: [...r.done], targets: [...r.targets], heavyDone: r.ramp ? r.done.length : 0, heavyWeight: r.ramp ? r.weight : null, planned: r.planned,
        weight: r.ramp ? (W.weights[r.ex] ?? exState(r.ex).weight) : r.weight, target: r.ramp ? targetFor(r.block) : r.target });
    } else if (u.block === r.block) {
      u.done.push(...r.done);
      u.targets.push(...r.targets);
      u.planned += r.planned;
      if (r.ramp) { u.heavyDone += r.done.length; u.heavyWeight = r.weight; } else { u.weight = r.weight; u.target = r.target; }
    }
  }
  const short = W.mode.short, deload = W.mode.deload;
  const live = $('#pl-live');
  if (live) live.textContent = early || !counts ? 'Training beendet' : 'Training geschafft';
  coach.mediaInfo({ title: early || !counts ? 'Training beendet' : 'Geschafft', artist: 'boly-fit', album: unitName(), image: '' });
  coach.mediaState(false);
  // Neue Bestwerte (höchstens 2), aus dem geprüften Verlauf berechnet
  const records = newRecords(results);
  const recTxt = records.length ? vary('record', ['Und ein neuer Bestwert, Glückwunsch!', 'Neuer Bestwert – stark!', 'Das war ein neuer Bestwert. Glückwunsch!']) : '';
  // Abschluss-Ansage nach den Schluss-Tönen
  setTimeout(() => W && coach.say([bye, recTxt, uniq.length && !early && counts ? 'Sag mir noch kurz, wie es insgesamt war.' : ''].filter(Boolean).join(' '), { interrupt: true }), 700);
  const painNames = [...pained].map((id) => EX[id].name);
  const RATE = [['leicht', 'leicht'], ['gut', 'gut'], ['schwer', 'schwer'], ['weh', 'tut weh']];

  root.innerHTML = `
    <header class="pl-head"><span></span><div class="pl-title"><small>${early || !counts ? 'Beendet' : 'Geschafft'}</small><span>${W.workout.name}</span></div><span></span></header>
    <div class="pl-finish">
      <div class="trophy">${ICON.check}</div>
      <h2>${early || !counts ? 'Training beendet' : 'Training geschafft!'}</h2>
      <p class="muted">${modeTag() ? `${modeTag()} · ` : ''}Dauer ${fmt(duration)}${mainCount ? ` · ${mainCount} ${mainCount === 1 ? 'Übung' : 'Übungen'}` : ''}</p>
      ${records.map((x) => `<p class="record">${recordTxt(x)}</p>`).join('')}
      ${counts ? '' : `<p class="muted small">Im Haupttraining ist kein Satz erledigt. Die Einheit zählt nicht als Training und nicht für deinen Plan.${nothing ? '' : ' Speichere sie trotzdem, dann fragt der Trainer beim nächsten Mal nach der Beschwerde.'}</p>`}
      ${lastUnit(results) ? `<p class="muted small">Das war die letzte Einheit von „${W.program.short}“. Nach dem Speichern siehst du unter Heute deine Bilanz.</p>` : ''}
      ${painNames.length ? `<p class="muted small pain-note">Beschwerden: ${painNames.join(', ')} – keine Steigerung. Beim nächsten Mal fragt der Trainer kurz nach.</p>` : ''}
      ${uniq.length && counts ? `<h3>Wie war's insgesamt?</h3>
      <p class="muted small">${W.program.pilates
        ? 'Daraus berechnet der Trainer dein nächstes Ziel. <b>leicht</b> ruhig und sauber, mit Reserve · <b>gut</b> kontrolliert bis zur letzten Wiederholung · <b>schwer</b> Tempo, Atmung oder Haltung gingen verloren.'
        : 'Daraus berechnet der Trainer dein nächstes Ziel. Im letzten Satz wären noch sauber gegangen: <b>leicht</b> 4 oder mehr Wdh. · <b>gut</b> 2–3 Wdh. · <b>schwer</b> höchstens 1 oder die Technik hat gelitten.'}</p>
      <div class="check-row rate-all">
        <div class="seg" id="overall" role="group" aria-label="Gesamtbewertung">${RATE.slice(0, 3).map(([k, t]) => `<button data-o="${k}" class="${k === 'gut' ? 'on' : ''}" aria-pressed="${k === 'gut'}">${t}</button>`).join('')}</div>
        <button class="chip" id="hurt" aria-pressed="false">hat wehgetan</button>
      </div>
      ${uniq.length > 1 ? '<button class="link" id="each" aria-expanded="false" aria-controls="rate-list">Einzeln anpassen</button>' : ''}
      <p class="muted small" id="hurt-hint" hidden>Was hat wehgetan? Tippe bei den Übungen, die in Ordnung waren, auf leicht, gut oder schwer.</p>
      <div class="rate-list" id="rate-list" hidden>${uniq.map((r) => `
        <div class="rate" data-ex="${r.ex}">
          <div><b>${EX[r.ex].name}</b><br><small>${r.block.type === 'ladder' ? `${Math.floor(r.done.length / r.block.rungs.length)} Leitern` : `${r.done.join(' · ')} Wdh.`} · ${r.level !== null ? `Stufe ${r.level + 1}` : r.heavyDone ? `${kg(r.heavyWeight)} / ${kg(r.weight)}` : kg(r.weight)}</small></div>
          <div class="seg four" role="group" aria-label="Bewertung ${EX[r.ex].name}">
            ${RATE.map(([k, t]) => `<button data-r="${k}" class="${k === 'gut' ? 'on' : ''}" aria-pressed="${k === 'gut'}">${t}</button>`).join('')}
          </div>
        </div>`).join('')}</div>` : ''}
      <div id="sugg"></div>
      ${nothing ? '<button class="btn primary xl" data-act="leave">Schließen</button>' : `<button class="btn primary xl" data-act="save">Speichern</button>
      <button class="link" data-act="discard">Nicht speichern</button>`}
    </div>`;

  // Gesamtbewertung: gilt für alle Hauptübungen; „Einzeln anpassen“ klappt die Liste auf.
  // „hat wehgetan“ markiert erst alle Übungen und öffnet die Liste, damit man die übrigen zurückstellen kann.
  let overall = 'gut';
  let hurt = false;
  const list = $('#rate-list', root);
  const sync = () => {
    root.querySelectorAll('.rate').forEach((row) => row.querySelectorAll('[data-r]').forEach((b) => {
      const on = ratings[row.dataset.ex] === b.dataset.r;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }));
    root.querySelectorAll('[data-o]').forEach((b) => { const on = !hurt && b.dataset.o === overall; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const hb = $('#hurt', root);
    if (hb) { hb.classList.toggle('on', hurt); hb.setAttribute('aria-pressed', String(hurt)); }
    const hint = $('#hurt-hint', root);
    if (hint) hint.hidden = !(hurt && uniq.length > 1);
  };
  const openList = (open) => {
    if (!list || uniq.length < 2) return;
    list.hidden = !open;
    $('#each', root)?.setAttribute('aria-expanded', String(open));
  };

  const renderSugg = () => {
    // „tut weh“: keine Steigerung, kein Fehlversuch – diese Übungen fallen aus den Vorschlägen
    const res = uniq.filter((r) => ratings[r.ex] !== 'weh').map((r) => ({ ...r, rating: ratings[r.ex], incomplete: r.done.length < r.planned }));
    // Keine erbrachte Leistung: keine Vorschläge (weder Steigerung noch Rückschritt)
    // Tragen und Halten: Steigerung über die Zeit, ohne Bewertung (Treffer = volle Zeit gehalten)
    const holds = results.filter((r) => r.block.type === 'timed' && isMain(r) && !r.sub && !pained.has(r.ex))
      .map((r) => ({ block: r.block, weight: r.weight, level: r.level, done: r.holdDone ?? 0, full: r.full ?? 0, planned: r.planned }));
    let sg = counts ? [...suggestions(res), ...holdSuggestions(holds)] : [];
    let note = '';
    if (deload) {
      // Entlastungswoche: Ziele bleiben, wie sie sind – kein Fortschritt, kein Rückschritt
      sg = [];
      note = 'Entlastungswoche: Deine Ziele und Gewichte bleiben, wie sie sind.';
    } else if (short) {
      // Kurzfassung zählt nicht negativ: Rückschritte und Fehlversuche fallen weg, Fortschritt zählt
      sg = sg.filter((x) => !x.neg);
      note = 'Kurzfassung: Sie zählt nicht als Rückschritt.';
    }
    $('#sugg').innerHTML = (sg.length ? `<h3>Dein Trainer schlägt vor</h3><ul class="sugg">${sg.map((x) =>
      `<li class="${x.changed ? 'up' : ''}"><b>${x.name}</b><br>${x.text}</li>`).join('')}</ul>` : '')
      + (note && uniq.length && counts ? `<p class="muted small">${note}</p>` : '');
    return sg;
  };
  let sg = renderSugg();

  root.onclick = (e) => {
    const rb = e.target.closest('[data-r]');
    if (rb) {
      ratings[rb.closest('.rate').dataset.ex] = rb.dataset.r;
      sync();
      sg = renderSugg();
      return;
    }
    const ob = e.target.closest('[data-o]');
    if (ob) {
      overall = ob.dataset.o;
      hurt = false;
      uniq.forEach((r) => (ratings[r.ex] = overall));
      sync();
      sg = renderSugg();
      return;
    }
    if (e.target.closest('#hurt')) {
      hurt = !hurt;
      uniq.forEach((r) => (ratings[r.ex] = hurt ? 'weh' : overall));
      if (hurt) openList(true);
      sync();
      sg = renderSugg();
      return;
    }
    if (e.target.closest('#each')) return openList(list.hidden);
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'discard') {
      if (confirm('Dieses Training wirklich verwerfen?')) exitWorkout();
    }
    if (act === 'leave') exitWorkout(); // nichts erbracht, nichts zu speichern
    if (act === 'save') {
      // Speicher voll: Training bleibt offen, damit nichts verloren geht (Meldung kommt aus store.js)
      const painAll = new Set([...pained, ...uniq.filter((r) => ratings[r.ex] === 'weh').map((r) => r.ex)]);
      if (saveSession(results, rateable, ratings, counts ? sg : [], duration, early, painAll)) exitWorkout();
    }
  };
}

/** „Neuer Bestwert: Goblet Squat · 12 Wdh. mit 16 kg“ – nur Zahlen und Namen aus der Übungsliste. */
function recordTxt(x) {
  const reps = `${Number(x.top)} Wdh.${x.perSide ? ' je Seite' : ''}`;
  if (x.level !== null) return `Neuer Bestwert: ${exAt(x.ex, x.level).name} · ${reps} (Stufe ${Number(x.level) + 1})`;
  return `Neuer Bestwert: ${EX[x.ex].name} · ${reps} ${x.weight ? `mit ${kg(Number(x.weight))}` : 'ohne Kettlebell'}`;
}

/** Teil eines Ergebnisses im Verlauf: Aufwärmen, Cool-down oder (undefined) Haupttraining. */
const partOf = (r) => (r.block.section === 'Aufwärmen' ? 'warm' : r.block.section === 'Cool-down' ? 'cool' : undefined);

/**
 * Zählt das Training (Planfortschritt, Wochenziel, Verlauf)? Gleiche Regel wie trained() in stats.js:
 * mindestens ein Satz im Haupttraining mit mehr als 0 Wdh. bzw. eine gelaufene Zeitübung – egal ob
 * vollständig oder vorzeitig beendet. Alles übersprungen oder nur Aufwärmen zählt nicht.
 */
const countsAsUnit = (results) => trained({ entries: results.map((r) => ({ sets: r.done, seconds: r.seconds, part: partOf(r) })) });

/** Schließt dieses Training den aktiven Plan ab? (zählt wie in saveSession) */
function lastUnit(results) {
  const p = W.program;
  if (!p.weeks || p.id !== get().activeProgram || !countsAsUnit(results)) return false;
  return (get().progress[p.id]?.done ?? 0) + 1 === p.weeks * p.perWeek;
}

function saveSession(results, rateable, ratings, sg, duration, early, painAll = new Set()) {
  return update((st) => {
    // Bewertung nur an Hauptübungen (nicht am Goblet Squat im Aufwärmen, auch wenn er im Training vorkommt).
    // pain: Beschwerden bzw. leichtere Variante; part: Aufwärmen bzw. Cool-down (Verlauf fasst sie zusammen)
    const counts = countsAsUnit(results);
    const entries = results.map((r) => ({
      ex: r.ex, weight: r.weight, sets: r.done, perSide: r.perSide, seconds: r.seconds || undefined,
      rating: rateable.includes(r) && counts ? ratings[r.ex] : undefined, type: r.block.type, level: r.level ?? undefined,
      pain: isMain(r) && (r.sub || painAll.has(r.ex)) ? true : undefined,
      part: partOf(r),
      // Je Satz nur, wenn sich Gewicht, Stufe oder Seitigkeit innerhalb der Übung geändert haben (sonst gelten die Felder oben)
      ...(r.setWeights.some((w) => w !== r.weight) ? { setWeights: [...r.setWeights] } : {}),
      ...(r.setLevels.some((lv) => lv !== r.level) ? { setLevels: [...r.setLevels] } : {}),
      ...(r.setSides.some((ps) => ps !== r.perSide) ? { setSides: [...r.setSides] } : {}),
    }));
    const volume = entries.reduce((t, en) => t + entryVolume(en), 0);
    st.history.unshift({
      id: Date.now().toString(36),
      date: new Date().toISOString(),
      programId: W.program.id,
      workoutId: W.workout.id,
      workoutName: W.workout.name,
      duration, volume: Math.round(volume), early,
      // Kurzfassung und Entlastungswoche markieren (Verlauf, Wochenrhythmus); Antwort im Kurzcheck
      ...(W.mode.short ? { short: true } : {}),
      ...(W.mode.deload ? { deload: true } : {}),
      ...(W.mode.feel ? { feel: W.mode.feel } : {}),
      ...(painAll.size ? { pain: [...painAll] } : {}),
      entries,
    });
    // Gewichte und Stufen, die im Training gewechselt wurden, übernehmen
    Object.entries(W.weights).forEach(([exId, w]) => (exState(exId).weight = w));
    Object.entries(W.levels).forEach(([exId, lv]) => { if (!painAll.has(exId)) exState(exId).level = lv; });
    // Steigerungen übernehmen
    sg.forEach((x) => {
      const s = exState(x.ex);
      if (!x.bw) s.weight = x.next.weight; // Block ohne Kettlebell: Kettlebell-Gewicht nicht anfassen
      s[x.field] = x.next.value;
      // Stufe nur bei einem Wechsel speichern: Ohne Rucksack bleibt die gespeicherte Rucksack-Stufe erhalten
      // (levelOf in workout.js nimmt dann die Stufe ohne), bis eine Steigerung bzw. ein Rückschritt kommt
      if (x.next.level !== undefined && x.next.level !== x.cur.level) s.level = x.next.level;
      if (x.ramp) s.ramp = { ...x.ramp }; // Zwischenstufe beginnt oder rückt vor
      else if (x.ramp === null) delete s.ramp; // geschafft (alle Sätze schwer) oder keine
      s[x.failField ?? 'fails'] = x.fails; // Tragen und Halten: eigene Fehlversuche (holdFails)
    });
    if (counts) programProgress(W.program.id).done += 1;
  });
}
