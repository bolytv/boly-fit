// Update 1.1: Rudern in Körpergewicht-Einheit B, Ersatz-Hinweis oben im Trainer, Obergrenzen für Tragen und Halten,
// EMOM-Eingabe je Minute, „Mehr Dichte“ im Timer, „Was ist neu“. Ohne Abhängigkeiten: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const W = await import('../js/workout.js');
const S = await import('../js/store.js');
const { EX, EQUIP } = await import('../data/exercises.js');
const { PROGRAM, PROGRAMS } = await import('../data/programs.js');
const { CHANGELOG } = await import('../data/changelog.js');
const { versionLabel } = await import('../js/version.js');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ALL = EQUIP.map((e) => e.id);
const state = (profile = {}, ex = {}) => ({ version: 1, profile: { onboarded: true, bells: [12, 16, 20, 24], days: [1, 3, 5], equipKnown: ALL, ...profile }, ex, history: [], progress: {} });
const KG_B = PROGRAM.koerpergewicht.workouts.find((w) => w.id === 'b');
const PULL = new Set(['backpack-row', 'table-row', 'ytw']);

// ---------- 1. Tisch-Rudern in Einheit B ----------

test('Einheit B: Rudern im Intervall 1, Ersatz je nach Equipment', () => {
  const cases = [
    [ALL, 'backpack-row', null],
    [ALL.filter((x) => x !== 'pack'), 'table-row', 'ohne Rucksack: statt Rudern mit Rucksack'],
    [ALL.filter((x) => x !== 'pack' && x !== 'table'), 'ytw', 'ohne Rucksack: statt Rudern mit Rucksack'],
  ];
  for (const [equip, want, note] of cases) {
    S.replaceAll(state({ equip }));
    const b = W.forWeek(KG_B, 1);
    const i1 = b.blocks.find((x) => x.name === 'Intervall 1');
    const row = i1.items[2];
    assert.equal(row.ex, want, `[${equip}]`);
    assert.equal(row.swap ?? null, note, `[${equip}]`);
    const step = W.buildSteps(b).steps.find((s) => s.kind === 'work' && s.bi !== undefined && s.pair === 'Intervall 1' && s.pairIdx === 2);
    assert.equal(step.ex, want);
    assert.equal(step.equip ?? null, note);
  }
});

test('Einheit B: Haupttraining am Start zwischen 15 und 20 Minuten, jede Einheit zieht', () => {
  S.replaceAll(state({ equip: ALL }));
  const t = W.estimateParts(W.forWeek(KG_B, 1)).Training / 60;
  assert.ok(t >= 15 && t <= 20, `B: ${t.toFixed(1)} min`);
  for (const w of PROGRAM.koerpergewicht.workouts) {
    const exs = W.buildSteps(W.forWeek(w, 1)).steps.filter((s) => s.kind === 'work' && s.section === 'Training').map((s) => s.ex);
    assert.ok(exs.some((x) => PULL.has(x)), `${w.id}: kein Zug`);
  }
  // Rudern mit Rucksack bzw. am Tisch jetzt auch in B
  const exs = W.buildSteps(W.forWeek(KG_B, 1)).steps.filter((s) => s.kind === 'work').map((s) => s.ex);
  assert.ok(exs.includes('backpack-row'));
});

test('Ansage für drei Übungen im Wechsel: „A, B und C“', () => {
  const src = read('js/player.js');
  assert.match(src, /const andList = /);
  assert.doesNotMatch(src, /names\.join\(' und '\)/);
});

// ---------- 2. Ersatz-Hinweis oben im Trainer ----------

test('Trainer: Ersatz-Hinweis direkt unter dem Übungsnamen, nicht mehr unter dem Ziel', () => {
  const src = read('js/player.js');
  // im Satz-Bildschirm und im Übergang („Gleich · Geh in Position“) direkt nach dem Namen
  assert.match(src, /<h2 class="pl-ex">\$\{ex\.name\}<\/h2>\s*\$\{swapLine\(s\)\}/);
  assert.match(src, /<h2 class="pl-ex">\$\{ex\.name\}<\/h2>\s*\$\{swapLine\(nx\)\}/);
  assert.doesNotMatch(src, /s\.equip \? `<p class="pl-ramp">/);
  assert.match(read('css/style.css'), /\.pl-swap \{/);
});

// ---------- 3. Obergrenzen für Tragen und Halten ----------

test('Tragen und Halten: Obergrenze je Übung, auch bei großem gespeichertem Wert', () => {
  for (const [id, max] of Object.entries(W.HOLD_MAX)) {
    assert.ok(EX[id], id);
    assert.ok(max >= 30 && max <= 60, `${id}: ${max} s`);
  }
  // Alle Pläne: oberes Ende des Bereichs höchstens die Obergrenze
  for (const p of PROGRAMS) for (const w of p.workouts) for (const b of w.blocks) {
    if (b.type === 'timed' && b.range) assert.ok(b.range[1] <= (W.HOLD_MAX[b.ex] ?? 60), `${p.id}/${w.id} ${b.ex}`);
  }
  S.replaceAll(state({}, { 'dead-bug-bw': { secs: 600 }, 'suitcase-carry': { secs: 600, weight: 16 } }));
  assert.equal(W.secondsFor({ type: 'timed', ex: 'dead-bug-bw', seconds: 30, range: [30, 120] }), 45);
  assert.equal(W.secondsFor({ type: 'timed', ex: 'suitcase-carry', seconds: 30, range: [30, 120] }), 60);
  // Steigerung: nicht über die Grenze, mit bellUp dann schwerer
  const b = { type: 'timed', ex: 'suitcase-carry', seconds: 30, range: [30, 120], step: 15, bellUp: true, sides: true, rounds: 2 };
  const [sg] = W.holdSuggestions([{ block: b, weight: 16, done: 4, full: 4, planned: 4 }]);
  assert.deepEqual(sg.next, { weight: 20, value: 30 });
});

test('Halten mit Stufen: an der Obergrenze die nächste Stufe, wieder unten; höchste Stufe bleibt', () => {
  const b = { type: 'timed', ex: 'pi-plank', seconds: 30, range: [30, 90], step: 10, rounds: 2, hold: true };
  S.replaceAll(state({}, { 'pi-plank': { level: 0, secs: 60 } }));
  let [sg] = W.holdSuggestions([{ block: b, weight: 0, level: 0, done: 2, full: 2, planned: 2 }]);
  assert.equal(sg.cur.value, 60);
  assert.equal(sg.next.level, 1);
  assert.equal(sg.next.value, 30);
  assert.ok(sg.changed);
  assert.match(sg.text, /Stufe 2/);
  // unter der Grenze: erst die Zeit
  S.replaceAll(state({}, { 'pi-plank': { level: 0, secs: 50 } }));
  [sg] = W.holdSuggestions([{ block: b, weight: 0, level: 0, done: 2, full: 2, planned: 2 }]);
  assert.equal(sg.next.value, 60);
  assert.equal(sg.next.level, 0);
  // höchste Stufe: bleibt bei der Grenze
  const top = EX['pi-plank'].levels.length - 1;
  S.replaceAll(state({}, { 'pi-plank': { level: top, secs: 60 } }));
  [sg] = W.holdSuggestions([{ block: b, weight: 0, level: top, done: 2, full: 2, planned: 2 }]);
  assert.equal(sg.next.value, 60);
  assert.equal(sg.next.level, top);
  assert.equal(sg.changed, false);
  // feste Stufe im Plan (z. B. Pilates nach Wochen): keine Stufen-Steigerung
  S.replaceAll(state({}, { 'pi-plank': { level: 0, secs: 60 } }));
  [sg] = W.holdSuggestions([{ block: { ...b, level: 0 }, weight: 0, done: 2, full: 2, planned: 2 }]);
  assert.equal(sg.next.level, undefined);
});

// ---------- 4. EMOM: geschaffte Wiederholungen je Minute ----------

const EMOM = PROGRAM.kondition.workouts[0].blocks.find((b) => b.type === 'emom');
const emomRes = (done, rating = 'gut') => ({ block: EMOM, weight: 16, done, target: 12, targets: done.map(() => 12), rating, incomplete: false });

test('EMOM: Steigerung nur, wenn jede Minute geschafft; deutlich weniger gleich zurück', () => {
  S.replaceAll(state({}, { swing: { weight: 16, emom: 12 } }));
  let [sg] = W.suggestions([emomRes(Array(12).fill(12))]);
  assert.equal(sg.next.value, 13);
  // eine Minute knapp verfehlt: keine Steigerung, Fehlversuch
  [sg] = W.suggestions([emomRes([...Array(11).fill(12), 10])]);
  assert.equal(sg.next.value, 12);
  assert.equal(sg.fails, 1);
  assert.ok(sg.neg);
  // deutlich weniger (unter 80 %): gleich eine Wiederholung pro Minute zurück
  [sg] = W.suggestions([emomRes([...Array(6).fill(12), ...Array(6).fill(6)])]);
  assert.equal(sg.next.value, 11);
  assert.equal(sg.fails, 0);
  assert.match(sg.text, /Deutlich weniger/);
  // unten im Bereich: nicht unter das Minimum
  S.replaceAll(state({}, { swing: { weight: 16, emom: 10 } }));
  [sg] = W.suggestions([{ ...emomRes(Array(12).fill(4)), target: 10, targets: Array(12).fill(10) }]);
  assert.equal(sg.next.value, 10);
  // Swing-EMOM höchstens 15
  S.replaceAll(state({}, { swing: { weight: 24, emom: 15 } }));
  [sg] = W.suggestions([{ ...emomRes(Array(12).fill(15)), weight: 24, target: 15, targets: Array(12).fill(15) }]);
  assert.ok(sg.next.value <= 15);
});

test('EMOM im Trainer: Eingabe „Geschafft“ je Minute, zählt statt des Ziels', () => {
  const src = read('js/player.js');
  assert.match(src, /\$\{s\.emom \? doneInput\(s, doneVal\) : ''\}/);
  assert.match(src, /markDone\(W\.i, s\.emom \? W\.done\[W\.i\] \?\? s\.reps : s\.reps \?\? 1\)/);
  assert.match(src, /markDone\(W\.i, s\.emom \? W\.done\[W\.i\] \?\? s\.reps : s\.reps \?\? 1, sec\)/);
});

// ---------- 5. „Mehr Dichte“ im Timer ----------

test('„Mehr Dichte“: Pause zwischen den Sätzen 15 s, Wechselpause bleibt', () => {
  const ga = PROGRAM.grundlagen.workouts[0];
  const restsOf = () => {
    const { steps } = W.buildSteps(W.forWeek(ga, 3));
    const out = [];
    steps.forEach((s, i) => { if (s.kind === 'rest' && !s.prep && steps[i - 1]?.ex === 'swing' && steps[i + 1]?.ex === 'swing') out.push(s.seconds); });
    return { out, steps };
  };
  S.replaceAll(state({}, { swing: { weight: 16, reps: 12 } }));
  assert.deepEqual(restsOf().out, [30, 30, 30]);
  // schwerste Kettlebell und oberes Ziel: Variante „Mehr Dichte“
  S.replaceAll(state({}, { swing: { weight: 24, reps: 15 } }));
  const blk = W.forWeek(ga, 3).blocks.find((b) => b.ex === 'swing');
  assert.ok(W.atTop(blk));
  const v = W.variantFor('swing', 'sets');
  assert.equal(v.key, 'dichte');
  assert.match(v.text, /15 Sekunden/);
  const { out, steps } = restsOf();
  assert.deepEqual(out, [15, 15, 15]);
  // Wechsel zur nächsten Übung: weiterhin die volle Pause
  const last = steps.findLastIndex((s) => s.ex === 'swing');
  if (steps[last + 1]?.kind === 'rest' && steps[last + 2]?.section === 'Training') assert.ok(steps[last + 1].seconds >= 30);
  assert.equal(W.denseRest(blk, 30), W.REST_DENSE);
  assert.equal(W.denseRest(blk, 10), W.REST_DENSE); // nie kürzer als das Minimum
  // EMOM hat keine Satzpause: dort eine andere Variante
  assert.equal(W.variantFor('swing', 'emom').key, 'explosiv');
  assert.doesNotMatch(W.variantFor('swing', 'emom').text, /Pause/);
});

// ---------- 6. „Was ist neu“ ----------

test('Changelog: aktuelle Version zuerst, Einträge nicht leer, im Precache', () => {
  const sw = read('sw.js');
  const nn = Number(/const VERSION = 'boly-fit-v(\d+)'/.exec(sw)[1]);
  assert.equal(CHANGELOG[0].version, versionLabel(nn));
  const num = (v) => v.split('.').map(Number);
  for (let i = 0; i < CHANGELOG.length; i++) {
    const e = CHANGELOG[i];
    assert.match(e.version, /^\d+\.\d+$/);
    assert.ok(e.items.length > 0, e.version);
    for (const t of e.items) {
      assert.ok(typeof t === 'string' && t.length > 5 && t.length < 200, t);
      assert.doesNotMatch(t, /[<>]|Cache|\bPR\b|localStorage|Service Worker/i, t);
    }
    if (i) {
      const [a, b] = [num(CHANGELOG[i - 1].version), num(e.version)];
      assert.ok(a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), 'neueste zuerst');
    }
  }
  assert.match(sw, /'\.\/data\/changelog\.js',/);
  const app = read('js/app.js');
  assert.match(app, /id="whats-new"/);
  assert.match(app, /role="dialog" aria-modal="true" aria-labelledby="news-title"/);
});
