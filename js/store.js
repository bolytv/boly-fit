// Lokale Datenspeicherung (bleibt nur auf diesem Gerät).
import { EX, GEAR, EQUIP } from '../data/exercises.js';
import { PROGRAM } from '../data/programs.js';

const KEY = 'kettlebell-coach-v1';
// Freischaltung der Passwort-Sperre (js/gate.js). Eigener Schlüssel, nie Teil des Zustands oder der Sicherung.
const GATE_KEY = 'kettlebell-coach-gate';

const DEFAULT = {
  version: 1,
  profile: {
    onboarded: false,
    bells: [12, 16],
    days: [1, 3, 5], // 0 = So … 6 = Sa
    // kbDays: [..] – optional, bisherige Tage, solange ein Plan mit eigenen Tagen (Körpergewicht) aktiv ist
    goals: ['technik'],
    gear: [], // Pilates-Hilfsmittel: 'ring' | 'band' | 'ball' (fehlt eins, gilt die Matten-Variante)
    // Weiteres vorhandenes Equipment (Mehr › Mein Equipment): Ohne Rucksack bzw. Bank ersetzt der Trainer
    // Stufen und Übungen (forWeek, levelOf in js/workout.js). Fehlt das Feld (ältere Stände), gilt alles als vorhanden.
    equip: EQUIP.map((e) => e.id),
    // Equipment, das die App beim letzten Speichern schon kannte (normalize). Neues Equipment (z. B. Tisch ab v70)
    // gilt bei Bestandsnutzern einmalig als vorhanden; danach bleibt ein abgewähltes Teil abgewählt.
    equipKnown: EQUIP.map((e) => e.id),
    // Kettlebell-Erfahrung ('keine' | 'etwas' | 'viel'): deckelt die Startgewichte (defaultWeight).
    // Neue Nutzer werden in der Einrichtung gefragt; ältere Stände ohne Feld: 'viel' (Startgewichte wie bisher).
    experience: 'keine',
  },
  settings: {
    voice: true,
    voiceRate: 0.95,
    voiceName: '', // leer = automatisch beste deutsche Stimme
    voiceV: 2,
    beep: true,
    vibrate: true,
    silentOk: true, // Ansagen und Töne auch bei stummem iPhone (Training als Medienwiedergabe, siehe coach.js)
    cues: 'auto', // Ansagen: 'auto' (Technik-Tipps nur in den ersten Einheiten je Übung), 'voll' (immer), 'knapp' (nie)
    check: true, // Kurzcheck „Wie fühlst du dich?“ vor dem Start
    warmup: true,
    lastBackup: '', // Zeitpunkt der letzten Sicherung (ISO-Datum), leer = noch nie
    installHint: true, // Hinweis „Zum Home-Bildschirm“ auf Heute zeigen (wegklickbar)
    intro: true, // einmalige Kurz-Erklärung „Satz, Wdh., pro Seite“ vor dem ersten Training (wegklickbar)
    calTime: '18:00', // Uhrzeit für die Kalender-Datei der Trainingstage (HH:MM)
    moveHint: true, // Hinweis „Die App ist umgezogen nach boly-fit.de“ unter der alten Adresse zeigen (wegklickbar)
    model: 'm', // Trainingsmodell der Übungsbilder: 'm' (Mann) | 'w' (Frau); fehlt ein Bild, gilt das andere
  },
  activeProgram: 'grundlagen',
  progress: {}, // programId → { done: Anzahl absolvierter Einheiten, startedAt }
  ex: {}, // exerciseId → { weight, reps, emom, ladders, fails, level, ramp, checked } (level: Stufe bei Körpergewicht-Übungen,
  //          ramp: { to, stage } Zwischenstufe zur schwereren Kettlebell, siehe suggestions() in workout.js,
  //          checked: Startgewicht im ersten Training geprüft – „Gewicht passt?“ kommt nicht mehr)
  // Entlastungswoche (js/cycle.js): since = ab hier wird gezählt, until = aktiv bis, snooze = Angebot ausgeblendet bis (ISO oder leer)
  deload: { since: '', until: '', snooze: '' },
  history: [], // je Training u. a. short (Kurzfassung), deload (Entlastungswoche), feel ('fit' | 'normal' | 'muede'),
  //             pain: [exId…] (Beschwerden, „Tut weh“); je Eintrag u. a. rating ('leicht' | 'gut' | 'schwer' | 'weh'),
  //             pain: true (Beschwerden bzw. leichtere Variante), part: 'warm' | 'cool' (Aufwärmen, Cool-down),
  //             optional setWeights / setLevels / setSides: je Satz, wenn sich das innerhalb der Übung geändert hat.
  //             Ob ein Eintrag als Training zählt, berechnet trained() in stats.js (nicht gespeichert).
};

// Zuletzt erfolgreich geschriebener Stand (JSON). Schlägt das Speichern fehl, kehrt der Zustand im
// Arbeitsspeicher hierauf zurück – Speicher und Anzeige laufen nie auseinander.
let savedJson = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT);
    savedJson = raw;
    return normalize(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT);
  }
}

// ---------- Prüfen und Bereinigen ----------
// Gespeicherte und importierte Daten (Sicherungsdatei) werden nie ungeprüft übernommen:
// Die Ansichten setzen Werte per innerHTML ein. Eine manipulierte Datei darf deshalb
// weder HTML einschleusen noch die App durch falsche Typen lahmlegen.

const BAD_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
// Zeichen, mit denen sich HTML oder Attribute aufbrechen ließen. Kommen in echten Daten nicht vor.
const cleanStr = (v) => v.replace(/[<>"'`]/g, '').slice(0, 500);

/** Nur JSON-Grundtypen, Texte ohne HTML-Zeichen, begrenzte Tiefe, keine Prototyp-Schlüssel. */
function clean(v, depth = 0) {
  if (typeof v === 'string') return cleanStr(v);
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean' || v === null) return v;
  if (!v || typeof v !== 'object' || depth >= 8) return undefined;
  if (Array.isArray(v)) return v.slice(0, 10000).map((x) => clean(x, depth + 1)).filter((x) => x !== undefined);
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const key = cleanStr(k);
    if (BAD_KEYS.has(key)) continue;
    const c = clean(x, depth + 1);
    if (c !== undefined) out[key] = c;
  }
  return out;
}

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v) => (Array.isArray(v) ? v : []);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const numOr = (v, d, min = 0, max = Infinity) => (isNum(v) ? Math.min(max, Math.max(min, v)) : d);
const isWeight = (v) => isNum(v) && v > 0 && v <= 100;
const isLevel = (v, n = 20) => Number.isInteger(v) && v >= 0 && v < n;
const CUES = ['auto', 'voll', 'knapp'];
const FEELS = ['fit', 'normal', 'muede'];
const RATINGS = ['leicht', 'gut', 'schwer', 'weh'];
const PARTS = ['warm', 'cool'];
const MODELS = ['m', 'w'];
export const EXPERIENCE = ['keine', 'etwas', 'viel'];
const GEAR_IDS = GEAR.map((g) => g.id);
const EQUIP_IDS = EQUIP.map((e) => e.id);
// Equipment der Stände vor equipKnown (bis v69): Matte, Rucksack, Bank, Handtuch
const LEGACY_EQUIP = ['mat', 'pack', 'bench', 'towel'];
// Ziele der Einrichtung (Namen in GOALS in js/app.js). Unbekannte Einträge werden verworfen.
const GOAL_IDS = ['technik', 'kraft', 'kondition', 'mobil'];
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
/** Liste bekannter Übungs-IDs (ohne Doppelte, höchstens n). */
const exIds = (v, n = 50) => [...new Set(arr(v).filter((id) => typeof id === 'string' && Object.hasOwn(EX, id)))].slice(0, n);
// Höchstzahlen für den Verlauf (auch beim Import): genug für viele Jahre Training
const MAX_HISTORY = 5000;
const MAX_ENTRIES = 100;
const isIsoDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) && Number.isFinite(Date.parse(v));

/** Bringt beliebige (auch fremde) Daten in die erwartete Form. Unbekannte Felder bleiben erhalten (außer zur Sperre). */
function normalize(input) {
  const s = clean(obj(input));
  // Ausnahme: Nichts zur Passwort-Sperre gehört in den Zustand (weder aus einer Sicherung noch in eine)
  delete s.gate;
  delete s[GATE_KEY];
  const storedSettings = obj(s.settings);

  const storedProfile = obj(s.profile);
  const profile = { ...DEFAULT.profile, ...storedProfile };
  // Kettlebell-Erfahrung: ältere Stände ohne Feld behalten ihre bisherigen Startgewichte ('viel')
  if (!EXPERIENCE.includes(storedProfile.experience)) profile.experience = !('experience' in storedProfile) && 'onboarded' in storedProfile ? 'viel' : DEFAULT.profile.experience;
  profile.onboarded = profile.onboarded === true;
  // Kettlebells: eine leere Liste ist erlaubt („Ich starte ohne Kettlebell“, letzte entfernt).
  // Kein Array oder nur ungültige Einträge (fremde Daten): wie bisher die Standardwerte.
  const rawBells = arr(profile.bells);
  profile.bells = [...new Set(rawBells.filter(isWeight))];
  if (!profile.bells.length && (rawBells.length || !Array.isArray(obj(s.profile).bells))) profile.bells = [...DEFAULT.profile.bells];
  const toDays = (v) => [...new Set(arr(v).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  profile.days = toDays(profile.days);
  // Trainingstage vor dem Körpergewicht-Plan (kommen beim Wechsel zurück zu einem Kettlebell-Plan); optional
  if ('kbDays' in profile) {
    profile.kbDays = toDays(profile.kbDays);
    if (!profile.kbDays.length) delete profile.kbDays;
  }
  profile.goals = [...new Set(arr(profile.goals).filter((g) => GOAL_IDS.includes(g)))];
  // Pilates-Hilfsmittel: nur bekannte, ohne Doppelte (ältere Stände ohne Feld: keins)
  profile.gear = [...new Set(arr(profile.gear).filter((g) => GEAR_IDS.includes(g)))];
  // Weiteres Equipment: nur bekannte, ohne Doppelte; kein Array (ältere Stände, fremde Daten): alles vorhanden.
  // Einmalige Ergänzung: Was die gespeicherte Liste noch nicht kennen konnte (nicht in equipKnown, ältere Stände:
  // LEGACY_EQUIP), gilt als vorhanden – z. B. der Tisch, damit Bestandsnutzer ohne Rucksack ihr Rudern behalten.
  // Danach kennt der Stand alles; ein bewusst abgewählter Tisch kommt nicht wieder.
  if (Array.isArray(profile.equip)) {
    const known = Array.isArray(storedProfile.equipKnown) ? storedProfile.equipKnown : LEGACY_EQUIP; // nicht aus DEFAULT
    profile.equip = [...new Set([...profile.equip, ...EQUIP_IDS.filter((g) => !known.includes(g))].filter((g) => EQUIP_IDS.includes(g)))];
  } else profile.equip = [...DEFAULT.profile.equip];
  profile.equipKnown = [...EQUIP_IDS];

  const settings = migrateSettings({ ...DEFAULT.settings, ...storedSettings }, storedSettings);
  for (const [k, d] of Object.entries(DEFAULT.settings)) if (typeof settings[k] !== typeof d) settings[k] = d;
  settings.voiceRate = numOr(settings.voiceRate, DEFAULT.settings.voiceRate, 0.5, 2);
  // Nur ein gültiges ISO-Datum, das nicht in der Zukunft liegt, sonst „noch nie“
  if (!isIsoDate(settings.lastBackup) || Date.parse(settings.lastBackup) > Date.now() + 864e5) settings.lastBackup = '';
  if (!CUES.includes(settings.cues)) settings.cues = DEFAULT.settings.cues;
  if (!isTime(settings.calTime)) settings.calTime = DEFAULT.settings.calTime;
  if (!MODELS.includes(settings.model)) settings.model = DEFAULT.settings.model;

  // Entlastungswoche: nur gültige ISO-Daten in einem sinnvollen Bereich, sonst leer
  const dl = obj(s.deload);
  const isoUpTo = (v, days) => (isIsoDate(v) && Date.parse(v) <= Date.now() + days * 864e5 ? v : '');
  const deload = { since: isoUpTo(dl.since, 1), until: isoUpTo(dl.until, 8), snooze: isoUpTo(dl.snooze, 31) };

  const progress = {};
  for (const [pid, p] of Object.entries(obj(s.progress))) {
    if (!Object.hasOwn(PROGRAM, pid)) continue;
    const o = obj(p);
    progress[pid] = { ...o, done: Math.floor(numOr(o.done, 0)), startedAt: typeof o.startedAt === 'string' ? o.startedAt : new Date().toISOString() };
  }

  const ex = {};
  for (const [id, e] of Object.entries(obj(s.ex))) {
    if (!Object.hasOwn(EX, id)) continue;
    const o = { ...obj(e) };
    for (const f of ['weight', 'reps', 'emom', 'ladders', 'fails', 'secs', 'holdFails']) if (f in o && !isNum(o[f])) delete o[f];
    // Zahlen begrenzen (echte Werte liegen weit darunter)
    if ('weight' in o) o.weight = numOr(o.weight, 0, 0, 100);
    for (const f of ['reps', 'emom', 'ladders']) if (f in o) o[f] = Math.round(numOr(o[f], 0, 0, 999));
    if ('fails' in o) o.fails = Math.round(numOr(o.fails, 0, 0, 99));
    // Zeitübungen mit Steigerung (Tragen, Halten): Sekunden und Fehlversuche
    if ('secs' in o) o.secs = Math.round(numOr(o.secs, 0, 5, 600));
    if ('holdFails' in o) o.holdFails = Math.round(numOr(o.holdFails, 0, 0, 99));
    // Stufe nur bei Stufen-Übungen und nur als gültiger Index
    if ('level' in o && !(EX[id].levels && isLevel(o.level, EX[id].levels.length))) delete o.level;
    // Zwischenstufe: nur bei Kettlebell-Übungen, Ziel-Kettlebell schwerer als das aktuelle Gewicht, Stufe 1 oder 2
    if ('ramp' in o) {
      const r = obj(o.ramp);
      const ok = EX[id].load !== 'none' && !EX[id].levels && isWeight(r.to) && r.to > (isNum(o.weight) ? o.weight : 0) && (r.stage === 1 || r.stage === 2);
      if (ok) o.ramp = { to: r.to, stage: r.stage };
      else delete o.ramp;
    }
    if ('checked' in o && o.checked !== true) delete o.checked;
    ex[id] = o;
  }

  const history = arr(s.history).filter((h) => h && typeof h === 'object' && !Array.isArray(h)).slice(0, MAX_HISTORY).map((h) => ({
    ...h,
    pain: exIds(h.pain).length ? exIds(h.pain) : undefined,
    id: String(h.id ?? ''),
    date: typeof h.date === 'string' ? h.date : '',
    workoutName: typeof h.workoutName === 'string' ? h.workoutName : '',
    duration: numOr(h.duration, 0),
    volume: numOr(h.volume, 0),
    early: h.early === true,
    short: h.short === true,
    deload: h.deload === true,
    feel: FEELS.includes(h.feel) ? h.feel : undefined,
    entries: arr(h.entries).filter((en) => en && typeof en === 'object' && !Array.isArray(en)).slice(0, MAX_ENTRIES).map((en) => {
      const o = { ...en, ex: typeof en.ex === 'string' ? en.ex : '' };
      if ('sets' in o) o.sets = arr(o.sets).filter(isNum).slice(0, 200);
      for (const f of ['weight', 'seconds']) if (f in o && !isNum(o[f])) delete o[f];
      if ('rating' in o && !RATINGS.includes(o.rating)) delete o.rating;
      if ('pain' in o && o.pain !== true) delete o.pain;
      if ('part' in o && !PARTS.includes(o.part)) delete o.part;
      if ('level' in o && !isLevel(o.level, EX[o.ex]?.levels?.length ?? 0)) delete o.level;
      // Optional je Satz (neuere Einträge, nur bei Wechsel innerhalb der Übung): Gewicht, Stufe, Seitigkeit.
      // Nur gültig mit genau so vielen Werten wie Sätzen, sonst gelten weight, level und perSide (wie bei älteren Einträgen).
      const perSet = (f, ok) => { if (f in o && !(Array.isArray(o[f]) && Array.isArray(o.sets) && o[f].length === o.sets.length && o[f].every(ok))) delete o[f]; };
      perSet('setWeights', (w) => isWeight(w) || w === 0);
      perSet('setLevels', (lv) => lv === null || isLevel(lv, EX[o.ex]?.levels?.length ?? 0));
      perSet('setSides', (p) => typeof p === 'boolean');
      return o;
    }),
  }));

  return {
    ...structuredClone(DEFAULT),
    ...s,
    version: isNum(s.version) ? s.version : DEFAULT.version,
    profile,
    settings,
    activeProgram: Object.hasOwn(PROGRAM, s.activeProgram) ? s.activeProgram : DEFAULT.activeProgram,
    progress,
    ex,
    deload,
    history,
  };
}

// Sprechtempo: altes Standardtempo 1,0 auf das natürlichere 0,95 umstellen (einmalig)
function migrateSettings(set, stored = {}) {
  if (!stored.voiceV) {
    if (stored.voiceRate === 1) set.voiceRate = 0.95;
    set.voiceV = 2;
  }
  // Früherer Schalter „Technik-Tipps ansagen“ geht in „Ansagen“ auf: aus → knapp, an → automatisch
  if (!('cues' in stored)) set.cues = stored.cueTips === false ? 'knapp' : 'auto';
  delete set.cueTips;
  return set;
}

// Erst hier laden: normalize() braucht die Hilfsfunktionen oben.
let state = load();

export const get = () => state;

const MSG_FULL = 'Der Speicher auf diesem Gerät ist voll. Die letzte Änderung wurde nicht gespeichert. Sichere deine Daten und lösche alte Einträge im Verlauf, dann versuche es noch einmal.';
const MSG_FAIL = 'Speichern ist gerade nicht möglich. Die letzte Änderung wurde nicht gespeichert.';
let lastAlert = 0;

const isQuota = (e) => e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22 || e?.code === 1014;

/**
 * Zustand speichern. Gelingt das nicht (Speicher voll, privater Modus), kommt eine verständliche Meldung
 * (höchstens alle 10 s) und der Zustand im Arbeitsspeicher kehrt zum letzten gespeicherten Stand zurück.
 * Gibt true zurück, wenn gespeichert wurde.
 */
export function save() {
  const json = JSON.stringify(state);
  try {
    localStorage.setItem(KEY, json);
    savedJson = json;
    return true;
  } catch (e) {
    try { state = savedJson ? normalize(JSON.parse(savedJson)) : structuredClone(DEFAULT); } catch { state = structuredClone(DEFAULT); }
    if (Date.now() - lastAlert > 10000) {
      lastAlert = Date.now();
      try { alert(isQuota(e) ? MSG_FULL : MSG_FAIL); } catch { /* kein Dialog möglich */ }
    }
    return false;
  }
}

/** Ändern und speichern. Gibt false zurück, wenn nicht gespeichert werden konnte (Änderung verworfen). */
export function update(fn) {
  fn(state);
  return save();
}

export function replaceAll(newState) {
  state = normalize(newState);
  return save();
}

/**
 * „Alle Daten löschen“: Zustand zurücksetzen, dazu den Zwischenstand eines laufenden Trainings und den
 * Sitzungsspeicher (Übungsfilter, technischer Zeitstempel). Die Freischaltung geht mit; beim nächsten Start
 * fragt die App neu.
 */
export function resetAll() {
  state = structuredClone(DEFAULT);
  save();
  clearLive();
  try { localStorage.removeItem(GATE_KEY); } catch { /* nicht verfügbar */ }
  try { sessionStorage.clear(); } catch { /* nicht verfügbar */ }
}

// ---------- Kettlebells & Gewichte ----------

export const bells = () => [...state.profile.bells].sort((a, b) => a - b);
/** Mindestens eine Kettlebell eingetragen? (Leer: „Ich starte ohne Kettlebell“ oder alle entfernt.) */
export const hasBells = () => state.profile.bells.length > 0;

/**
 * Obergrenze fürs Startgewicht je Erfahrung und Übungsklasse (kg). 'viel': keine (wie bisher).
 * Leichte Übungen (Drücken, Get-up, Snatch …) und Rudern starten ohnehin mit der leichtesten Kettlebell.
 *  - keine: Swing, Goblet Squat & Co. (medium) höchstens 12 kg, Kreuzheben und Tragen (heavy) höchstens 16 kg –
 *    das untere Ende der üblichen Einsteiger-Empfehlungen (Swing 12–16 kg, Kreuzheben 16–20 kg). Wir kennen weder
 *    Geschlecht noch Körpergewicht; zu leicht kostet einen Satz, „Gewicht passt?“ hebt es nach Satz 1 an.
 *  - etwas: medium höchstens 16 kg, heavy höchstens 24 kg.
 * Übungen mit overFace (Kettlebell über dem Gesicht) starten ohne viel Erfahrung mit der leichtesten.
 */
export const START_CAP = { keine: { medium: 12, heavy: 16 }, etwas: { medium: 16, heavy: 24 } };

export function defaultWeight(exId) {
  const ex = EX[exId];
  const b = bells();
  if (!ex || ex.load === 'none' || ex.bodyweightStart || !b.length) return 0;
  // Zugübungen (Rudern): Einsteiger starten mit der leichtesten Kettlebell
  if (ex.load === 'light' || ex.pull || ex.lightOnly) return b[0];
  const xp = state.profile.experience;
  if (ex.overFace && xp !== 'viel') return b[0];
  const w = ex.load === 'heavy' ? b[b.length - 1] : b[Math.floor((b.length - 1) / 2)];
  const cap = START_CAP[xp]?.[ex.load];
  return cap && w > cap ? [...b].reverse().find((x) => x <= cap) ?? b[0] : w;
}

export const lightest = () => bells()[0] || 0;

export function nextBell(w, dir = 1) {
  const b = bells();
  if (dir > 0) return b.find((x) => x > w) ?? null;
  return [...b].reverse().find((x) => x < w) ?? null;
}

/** Zustand einer Übung (Gewicht, aktuelles Wiederholungsziel …), wird bei Bedarf angelegt. */
export function exState(exId) {
  if (!state.ex[exId]) state.ex[exId] = { weight: defaultWeight(exId), fails: 0 };
  const s = state.ex[exId];
  const bodyweight = s.weight === 0 && EX[exId]?.bodyweightStart; // bewusst ohne Kettlebell
  if (EX[exId]?.load !== 'none' && !bodyweight && (!s.weight || !state.profile.bells.includes(s.weight))) {
    // Kettlebell wurde entfernt → passende vorhandene wählen; noch kein Gewicht (angelegt, als keine
    // Kettlebell eingetragen war) → Startgewicht der Übung statt der leichtesten
    const b = bells();
    if (b.length) s.weight = !s.weight ? defaultWeight(exId) : b.reduce((best, x) => (Math.abs(x - s.weight) < Math.abs(best - s.weight) ? x : best), b[0]);
  }
  // Zwischenstufe: Ziel-Kettlebell entfernt oder nicht mehr schwerer → Zwischenstufe entfällt
  if (s.ramp && (!state.profile.bells.includes(s.ramp.to) || s.ramp.to <= (s.weight || 0))) delete s.ramp;
  return s;
}

export function programProgress(pid) {
  if (!state.progress[pid]) state.progress[pid] = { done: 0, startedAt: new Date().toISOString() };
  return state.progress[pid];
}

// ---------- Zwischenstand eines laufenden Trainings ----------
// iOS beendet Web-Apps im Hintergrund (Anruf, App-Wechsel, Speicherdruck). Damit ein laufendes Training
// nicht verloren geht, legt der Trainer nach jedem Schritt einen Zwischenstand unter einem eigenen
// Schlüssel ab. Er gilt bis Mitternacht des Starttags und wird nach Speichern oder Verwerfen gelöscht.
// Er ist nicht Teil der Sicherung.

const LIVE_KEY = 'kettlebell-coach-live';
const MAX_STEPS = 2000;
const PAIN_ACTS = ['skip', 'easier'];

/** Gleicher Kalendertag (Ortszeit)? */
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * Zwischenstand prüfen und bereinigen. Gibt null zurück, wenn er unbrauchbar oder abgelaufen ist
 * (anderer Tag als heute, Start in der Zukunft). Nur bekannte Felder mit gültigen Werten bleiben.
 */
export function normalizeLive(input, now = Date.now()) {
  const o = clean(obj(input));
  if (o.v !== 1 || !Object.hasOwn(PROGRAM, o.programId)) return null;
  const p = PROGRAM[o.programId];
  if (!Number.isInteger(o.wIndex) || o.wIndex < 0 || o.wIndex >= p.workouts.length) return null;
  if (!isIsoDate(o.begun) || Date.parse(o.begun) > now + 60000 || !sameDay(o.begun, now)) return null;
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!int(o.i, 0, MAX_STEPS) || !int(o.n, 1, MAX_STEPS)) return null;
  const m = obj(o.mode);
  const live = {
    v: 1,
    programId: o.programId,
    wIndex: o.wIndex,
    week: int(o.week, 1, 104) ? o.week : 1,
    wid: typeof o.wid === 'string' ? o.wid : '',
    mode: { short: m.short === true, deload: m.deload === true, ...(FEELS.includes(m.feel) ? { feel: m.feel } : {}) },
    begun: o.begun,
    elapsed: Math.round(numOr(o.elapsed, 0, 0, 24 * 3600)),
    i: o.i,
    n: o.n,
    done: {},
    sets: {},
    weights: {},
    levels: {},
    rampWeights: {},
    warmWeight: isWeight(o.warmWeight) || o.warmWeight === 0 ? o.warmWeight : null,
    pain: [],
    asked: exIds(o.asked),
  };
  if (o.end === 'early' || o.end === 'done') live.end = o.end;
  for (const [k, v] of Object.entries(obj(o.done))) if (int(Number(k), 0, MAX_STEPS) && int(v, 0, 999)) live.done[Number(k)] = v;
  // Je erledigtem Satz: Gewicht (w), Stufe (lv, null = keine), pro Seite (ps), gelaufene Sekunden (sec, optional).
  // Ältere Zwischenstände ohne sets: Der Trainer nimmt wie bisher das Gewicht aus dem Training.
  for (const [k, x] of Object.entries(obj(o.sets))) {
    const e = obj(x);
    if (!(Number(k) in live.done) || !(isWeight(e.w) || e.w === 0) || !(e.lv === null || isLevel(e.lv)) || typeof e.ps !== 'boolean') continue;
    live.sets[Number(k)] = { w: e.w, lv: e.lv, ps: e.ps, ...(int(e.sec, 0, 24 * 3600) ? { sec: e.sec } : {}) };
  }
  for (const f of ['weights', 'rampWeights']) {
    for (const [id, w] of Object.entries(obj(o[f]))) if (Object.hasOwn(EX, id) && (isWeight(w) || w === 0)) live[f][id] = w;
  }
  for (const [id, lv] of Object.entries(obj(o.levels))) if (EX[id]?.levels && isLevel(lv, EX[id].levels.length)) live.levels[id] = lv;
  // Beschwerden („Tut weh“) in der Reihenfolge, in der sie gewählt wurden
  for (const x of arr(o.pain).slice(0, 50)) {
    const e = obj(x);
    if (!Object.hasOwn(EX, e.ex) || !PAIN_ACTS.includes(e.act) || !int(e.from, 0, MAX_STEPS)) continue;
    const item = { ex: e.ex, act: e.act, from: e.from };
    if (e.act === 'easier') {
      if (Object.hasOwn(EX, e.alt) && e.alt !== e.ex) item.alt = e.alt;
      else if (EX[e.ex].levels && isLevel(e.level, EX[e.ex].levels.length)) item.level = e.level;
      else continue;
    }
    live.pain.push(item);
  }
  return live;
}

/** Gültiger Zwischenstand von heute oder null. Abgelaufene Stände werden dabei gelöscht. */
export function loadLive() {
  let raw = null;
  try { raw = localStorage.getItem(LIVE_KEY); } catch { return null; }
  if (!raw) return null;
  let live = null;
  try { live = normalizeLive(JSON.parse(raw)); } catch { live = null; }
  if (!live) clearLive();
  return live;
}

/** Zwischenstand ablegen. Schlägt das fehl (Speicher voll), läuft das Training trotzdem weiter. */
export function saveLive(live) {
  try { localStorage.setItem(LIVE_KEY, JSON.stringify(live)); return true; } catch { return false; }
}

export function clearLive() {
  try { localStorage.removeItem(LIVE_KEY); } catch { /* nicht verfügbar */ }
}
