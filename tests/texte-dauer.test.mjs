// Regressionstests: Anleitungen je Stufe (Text, Bild, Hinweise), Dauer-Schätzung mit Tempo, Entlastungswoche.
// Ohne Abhängigkeiten: node --test tests/texte-dauer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Minimaler localStorage für js/store.js (nur im Arbeitsspeicher)
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { EXERCISES, EX } = await import('../data/exercises.js');
const { IMAGES } = await import('../data/images.js');
const { POSES } = await import('../data/poses.js');
const { PROGRAM } = await import('../data/programs.js');
const W = await import('../js/workout.js');
const S = await import('../js/store.js');
const { deloadOffer } = await import('../js/cycle.js');

const LEVELED = EXERCISES.filter((e) => e.levels);
const text = (L) => `${L.name} ${L.hint}`;
const fresh = () => S.resetAll();

// ---------- Bilder je Stufe ----------

test('jede Stufe hat Bilder passend zu ihren Posen oder fällt sauber auf die Strichfigur zurück', () => {
  for (const e of LEVELED) {
    e.levels.forEach((L, i) => {
      const x = W.exAt(e.id, i);
      for (const p of x.poses) assert.ok(POSES[p], `${e.id} Stufe ${i + 1}: Pose ${p} fehlt in data/poses.js`);
      if (Object.hasOwn(IMAGES, x.img)) {
        assert.equal(IMAGES[x.img], x.poses.length, `${e.id} Stufe ${i + 1}: ${x.img} hat ${IMAGES[x.img]} Bilder, aber ${x.poses.length} Posen`);
      }
    });
  }
});

// Stufen, die sich ein Bild teilen dürfen (sichtbarer Unterschied nur in Last oder Tempo). Jede neue
// gemeinsame Nutzung muss hier bewusst eingetragen werden – sonst zeigt eine Stufe womöglich ein falsches Bild.
const SHARED_OK = {
  'squat-pack': ['Kniebeuge mit Rucksack', 'Kniebeuge mit schwerem Rucksack', 'Tempo-Kniebeuge mit schwerem Rucksack'],
  'backpack-row': ['Rudern beidhändig, leichter Rucksack', 'Rudern beidhändig, mittlerer Rucksack', 'Rudern beidhändig, schwerer Rucksack'],
  'backpack-row-one-arm': ['Einarmiges Rudern mit Rucksack', 'Einarmiges Rudern, oben halten'],
  'back-extension-superman': ['Superman', 'Superman mit Halten'],
  'table-row': ['Tisch-Rudern, Beine gestreckt', 'Tisch-Rudern, oben halten'],
  ytw: ['Y-T-W am Boden', 'Y-T-W mit Halten', 'Y-T-W mit Wasserflaschen'],
};

test('Stufen teilen sich ein Bild nur, wenn es bewusst erlaubt ist', () => {
  for (const e of LEVELED) {
    const by = new Map();
    e.levels.forEach((L, i) => {
      const k = W.exAt(e.id, i).img;
      by.set(k, [...(by.get(k) ?? []), L.name]);
    });
    for (const [k, names] of by) {
      if (names.length < 2) continue;
      assert.deepEqual(names, SHARED_OK[k], `${e.id}: Stufen ${names.join(', ')} teilen sich das Bild ${k}`);
    }
  }
});

test('Rückenstrecker: Stufe 2 (Hände an den Schläfen) hat eigene Posen, nicht die Bilder von Stufe 1', () => {
  const l1 = W.exAt('back-extension', 0), l2 = W.exAt('back-extension', 1);
  assert.notEqual(l2.img, l1.img);
  assert.ok(l2.poses.every((p) => /temple/.test(p)));
});

// ---------- Keine widersprüchlichen Anleitungen ----------

// [Name der Regel, trifft auf Stufe zu (Name + hint), verbotener Text in steps/cues der Stufe]
const CONTRADICTIONS = [
  ['Einbeinstand statt Schrittstand', /auf einem Bein/, /Schrittstand|hinterer Fuß auf dem Ballen|vorderen Bein/],
  ['Fuß an der Wand statt auf dem Ballen', /Fuß an der Wand|Spann des hinteren Fußes/, /hinterer Fuß auf dem Ballen/],
  ['Liegestütz an der Wand', /^Liegestütz an der Wand/, /Brust knapp über dem Boden|am Boden/],
  ['Kopf bleibt liegen', /Kopf bleibt liegen/, /Blick zu den Knien/],
  ['Beide Beine absenken', /Beide Beine/, /ein Bein langsam absenken/i],
  ['Bein gestreckt in der Brücke', /ein Bein strecken/, /beiden Füßen/],
  ['Archer: ein Arm bleibt gestreckt', /Archer/, /Ellbogen schräg nach hinten/],
  ['Superman hebt Arme und Beine', /^Superman/, /die Brust ein kleines Stück vom Boden heben\.$/],
  ['Einarmiges Rudern im Schrittstand', /^Einarmiges Rudern/, /Füße hüftbreit|Ellbogen nah am Körper zur Hüfte ziehen, oben die Schulterblätter/],
  ['Pike an der Wand', /an der Wand hochlaufen/, /Füße etwas zu den Händen laufen/],
];

test('Anleitung, Hinweise und Fehler passen zur jeweiligen Stufe', () => {
  for (const e of LEVELED) {
    e.levels.forEach((L, i) => {
      const x = W.exAt(e.id, i);
      for (const [rule, when, bad] of CONTRADICTIONS) {
        if (!when.test(text(L))) continue;
        for (const line of [...x.steps, ...x.cues, ...x.mistakes]) {
          assert.ok(!bad.test(line), `${e.id} Stufe ${i + 1} (${rule}): „${line}“`);
        }
      }
    });
  }
});

test('Skater Squat beschreibt den Einbeinstand mit Handtuch', () => {
  const x = W.exAt('split-squat', 4);
  assert.match(x.steps.join(' '), /Auf einem Bein stehen/);
  assert.match(x.steps.join(' '), /Handtuch/);
  // die Stufen im Schrittstand behalten die allgemeine Anleitung
  assert.match(W.exAt('split-squat', 0).steps[0], /Schrittstand/);
});

test('Stufen ohne eigene Anleitung erben die der Übung', () => {
  const x = W.exAt('pushup', 2);
  assert.equal(x.steps, EX.pushup.steps);
  assert.equal(x.cues, EX.pushup.cues);
  assert.equal(x.mistakes, EX.pushup.mistakes);
});

// ---------- Tempo je Stufe ----------

const SEC_WORDS = { zwei: 2, drei: 3, vier: 4, fünf: 5 };
test('Stufen mit Sekunden-Vorgabe (Tempo, Halten) haben ein passendes secPerRep', () => {
  for (const e of LEVELED) {
    e.levels.forEach((L, i) => {
      const secs = [...L.hint.matchAll(/(\d+|zwei|drei|vier|fünf)\s+Sekunden/gi)].map((m) => SEC_WORDS[m[1].toLowerCase()] ?? Number(m[1]));
      if (!secs.length) return;
      const sum = secs.reduce((a, b) => a + b, 0);
      assert.ok(L.secPerRep, `${e.id} Stufe ${i + 1} („${L.name}“) nennt ${sum} s, hat aber kein secPerRep`);
      assert.ok(L.secPerRep >= sum + 1, `${e.id} Stufe ${i + 1}: secPerRep ${L.secPerRep} < ${sum} s Vorgabe + Bewegung`);
    });
  }
});

test('Tempo-Kniebeuge: mindestens 5 s je Wiederholung in der Schätzung', () => {
  fresh();
  assert.ok(W.secPerRep('squat', 3) >= 5);
  assert.equal(W.secPerRep('squat', 0), 2.5);
  const step = { kind: 'work', mode: 'reps', ex: 'squat', reps: 20, level: 3 };
  assert.ok(W.stepSeconds(step) >= 20 * 5);
});

function topLevels({ atTarget = true } = {}) {
  fresh();
  S.update((st) => {
    for (const e of LEVELED) st.ex[e.id] = { level: e.levels.length - 1, ...(atTarget ? { reps: 99, ladders: 99 } : {}) };
  });
}

test('Körpergewicht A auf den höchsten Stufen: Tempo geht in Schätzung und Kürzung ein', () => {
  const a = PROGRAM.koerpergewicht.workouts.find((w) => w.id === 'a');
  topLevels();
  const raw = W.estimateParts({ ...a, maxTraining: 0 }).Training;
  // Die Kniebeugen allein: 3 Runden × 20 Wdh. × mindestens 5 s
  assert.ok(raw >= 19 * 60 + 45 + 3 * 20 * 2.5, `ungekürzt nur ${raw} s`);
  const fit = W.fitWorkout(a);
  assert.ok(fit.blocks.some((b) => b.less > 0), 'fitWorkout kürzt nicht');
  const capped = W.estimateParts(a).Training;
  assert.ok(capped < raw);
  // Gemeldet: angezeigt wurden 19:45 min, real mindestens 22:15 min (Tempo-Kniebeugen mit 5 s statt 2,5 s)
  assert.ok(capped >= 22 * 60 + 15, `angezeigt ${capped} s Haupttraining`);
  // Jede Übung behält mindestens 2 Runden
  for (const b of fit.blocks.filter((x) => x.type === 'pair')) assert.ok(b.rounds - (b.less ?? 0) >= 2);
});

test('Empfohlene Variante (oberes Ziel, höchste Stufe) verlängert die Schätzung, Stufen-Tempo nicht doppelt', () => {
  const blk = { type: 'sets', ex: 'pushup', sets: 3, reps: [5, 12], bw: true };
  topLevels({ atTarget: false });
  const below = W.estimateParts({ blocks: [blk] }).Training;
  topLevels({ atTarget: true });
  assert.ok(W.atTop(blk));
  const top = W.estimateParts({ blocks: [blk] }).Training;
  // 12 statt 11 Wdh. je Seite (2 × 2,5 s je Satz) plus die Variante „3 s ablassen“ (2 s mehr je Wdh.)
  assert.ok(top - below > 3 * 2 * 2.5 + 3 * 12 * 2 * 1.5, `Variante zählt nicht: ${below} → ${top}`);
  // Tempo-Kniebeuge: hält schon unten, die Variante „Pause am Umkehrpunkt“ kommt nicht noch dazu
  const sq = { type: 'sets', ex: 'squat', sets: 1, reps: [10, 20], bw: true };
  assert.ok(W.atTop(sq));
  const t = W.estimateParts({ blocks: [sq] }).Training;
  assert.equal(t, 20 * W.secPerRep('squat', 3) + 6);
});

test('Woche 1 aller Pläne: Schätzung bleibt im bisherigen Rahmen (keine Tempo-Stufe aktiv)', () => {
  fresh();
  for (const p of Object.values(PROGRAM)) {
    for (const w of p.workouts) {
      const min = W.estimateMinutes(W.forWeek(w, 1));
      assert.ok(min >= 10 && min <= 30, `${p.id} ${w.id}: ${min} min`);
    }
  }
});

test('Entlastungswoche und Kurzfassung sind kürzer als die volle Einheit', () => {
  fresh();
  for (const p of Object.values(PROGRAM)) {
    if (p.id === 'mobilitaet') continue;
    for (const w of p.workouts) {
      const full = W.estimateParts(W.forWeek(w, 1)).gesamt;
      assert.ok(W.estimateParts(W.adjustWorkout(W.forWeek(w, 1), { deload: true })).gesamt < full, `${p.id} ${w.id} Entlastung`);
      assert.ok(W.estimateParts(W.adjustWorkout(W.forWeek(w, 1), { short: true })).gesamt < full, `${p.id} ${w.id} Kurzfassung`);
    }
  }
});

// ---------- Entlastungswoche: Wochen am Stück ----------

const DAY = 864e5;
const NOW = Date.parse('2026-12-23T12:00:00'); // Mittwoch
const monday = (weeksAgo) => { const d = new Date(NOW); d.setHours(10, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * weeksAgo); return d; };
// Einträge mit erbrachter Leistung (Zählregel trained() in js/stats.js); sets: [] = alles übersprungen
const hist = (weeks, sets = [10]) => weeks.map((k) => ({ date: monday(k).toISOString(), programId: 'grundlagen', entries: [{ ex: 'swing', rating: 'gut', sets }] }));
const state = (weeks, sets) => ({ activeProgram: 'grundlagen', history: hist(weeks, sets), deload: { since: '', until: '', snooze: '' } });

test('Entlastungswoche: 5 über 10 Wochen verteilte Trainingswochen sind nicht „am Stück“', () => {
  assert.equal(deloadOffer(state([1, 3, 5, 7, 9]), NOW), null);
});

test('Entlastungswoche: 5 zusammenhängende Trainingswochen lösen das Angebot aus', () => {
  const o = deloadOffer(state([1, 2, 3, 4, 5]), NOW);
  assert.deepEqual(o, { reason: 'weeks', weeks: 5 });
});

test('Entlastungswoche: eine Woche ohne Training beginnt die Zählung neu', () => {
  assert.equal(deloadOffer(state([1, 2, 3, 4, 6, 7, 8]), NOW), null);
  assert.equal(deloadOffer(state([2, 3, 4, 5, 6]), NOW), null); // Vorwoche ohne Training
  assert.equal(deloadOffer(state([1, 2, 3, 4, 5]), NOW + 7 * DAY), null); // eine Woche Pause danach
});

test('Entlastungswoche: Wochen nur mit übersprungenen Trainings (ohne Leistung) zählen nicht als Trainingswoche', () => {
  assert.equal(deloadOffer(state([1, 2, 3, 4, 5], []), NOW), null);
  assert.equal(deloadOffer(state([1, 2, 3, 4, 5], [0, 0]), NOW), null);
  // eine Woche ohne Leistung mitten drin unterbricht die Serie
  const st = state([1, 2, 4, 5]);
  st.history.push(...hist([3], [0]));
  assert.equal(deloadOffer(st, NOW), null);
});
