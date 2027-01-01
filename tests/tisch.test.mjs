// Tisch-Rudern (table-row) und Equipment „Stabiler Tisch“: Ersatzlogik für Rudern ohne Rucksack, Stufen,
// einmalige Ergänzung des Tisches bei Bestandsnutzern. Ohne Abhängigkeiten: node --test tests/tisch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const W = await import('../js/workout.js');
const S = await import('../js/store.js');
const { EX, EQUIP } = await import('../data/exercises.js');
const { PROGRAM } = await import('../data/programs.js');
const { POSES } = await import('../data/poses.js');
const { IMAGES, IMAGES_W } = await import('../data/images.js');

const ALL = EQUIP.map((e) => e.id);
const base = (profile, ex = {}) => ({ version: 1, profile: { onboarded: true, bells: [12, 16], days: [1, 3, 5], ...profile }, ex, history: [], progress: {} });
// Stand, der schon alles Equipment kennt (nach v70 gespeichert): equip gilt genau so
const known = (equip, ex = {}) => base({ equip, equipKnown: ALL }, ex);
const KG = PROGRAM.koerpergewicht;
const NOTE = 'ohne Rucksack: statt Rudern mit Rucksack';

test('Equipment „Stabiler Tisch“ mit Sicherheitshinweis', () => {
  const t = EQUIP.find((e) => e.id === 'table');
  assert.equal(t.name, 'Stabiler Tisch');
  assert.match(t.safety, /stabil/);
  assert.match(t.safety, /kippen/);
  assert.match(t.safety, /Körpergewicht/);
  assert.match(t.safety, /Glasplatte/);
  assert.match(t.safety, /Klapptisch/);
});

test('Übung table-row: Stufen, Gruppen, beidseitig, Hinweise, Posen', () => {
  const e = EX['table-row'];
  assert.equal(e.name, 'Tisch-Rudern');
  assert.equal(e.unilateral, false);
  assert.equal(e.load, 'none');
  assert.deepEqual(e.groups, { main: ['ruecken'], aux: ['arme', 'schultern'] });
  assert.deepEqual(e.needs, ['table']);
  assert.deepEqual(e.noEquip, { ex: 'ytw', reps: [4, 8] });
  assert.match(e.safety, /Glasplatte/);
  assert.equal(e.levels.length, 4);
  assert.deepEqual(e.levels.map((L) => L.needs ?? []), [[], [], [], ['bench']]);
  assert.equal(e.levels[2].secPerRep, 5); // oben 2 s halten
  for (let i = 0; i < e.levels.length; i++) {
    const x = W.exAt('table-row', i);
    assert.equal(x.unilateral, false);
    assert.ok(x.steps[0].startsWith('Vorher prüfen'), `Stufe ${i + 1}: Sicherheit zuerst`);
    for (const p of x.poses) assert.ok(POSES[p]?.tbl, `Stufe ${i + 1}: Pose ${p} mit Tisch`);
  }
  // Text passt zur Stufe: Knie gebeugt bzw. Füße erhöht stehen in der Anleitung
  assert.match(W.exAt('table-row', 0).steps.join(' '), /Knie gebeugt/);
  assert.doesNotMatch(W.exAt('table-row', 0).steps.join(' '), /Fersen am Boden/);
  assert.match(W.exAt('table-row', 3).steps.join(' '), /Bank oder einen stabilen Stuhl/);
  assert.match(W.exAt('table-row', 1).steps.join(' '), /Fersen am Boden/);
  // Bild-Schlüssel: Grundbild table-row, eigene für Knie gebeugt und Füße erhöht
  assert.deepEqual([0, 1, 2, 3].map((i) => W.exAt('table-row', i).img), ['table-row-knees', 'table-row', 'table-row', 'table-row-raised']);
});

test('Ersatzlogik: alle Kombinationen aus Rucksack, Tisch und Bank', () => {
  for (const pack of [true, false]) {
    for (const table of [true, false]) {
      for (const bench of [true, false]) {
        const equip = ['mat', 'towel', ...(pack ? ['pack'] : []), ...(table ? ['table'] : []), ...(bench ? ['bench'] : [])];
        S.replaceAll(known(equip, { 'table-row': { level: 3 } }));
        const where = `[${equip}]`;
        const a = W.altFor('backpack-row');
        const want = pack ? null : table ? 'table-row' : 'ytw';
        assert.equal(a?.ex ?? null, want, where);
        if (a) assert.equal(a.note, NOTE, where);
        if (want === 'ytw') assert.deepEqual(a.reps, [4, 8], where);
        if (want === 'table-row') assert.equal(a.reps, undefined, where); // Wiederholungen des Plans (Rudern)
        // Tisch-Rudern selbst: ohne Tisch Y-T-W
        assert.equal(W.altFor('table-row')?.ex ?? null, table ? null : 'ytw', where);
        if (!table) assert.equal(W.altFor('table-row').note, 'ohne Tisch: statt Tisch-Rudern', where);
        // Stufe 4 (Füße erhöht) braucht die Bank, sonst Stufe 3 mit Hinweis
        assert.equal(W.levelOf('table-row'), bench ? 3 : 2, where);
        assert.equal(W.levelNote('table-row'), bench ? null : 'ohne Bank: statt Stufe 4', where);
        // Pläne: kein Rudern mit Rucksack ohne Rucksack, Tisch-Rudern nur ohne Rucksack mit Tisch
        for (const w of KG.workouts) {
          const json = JSON.stringify(W.forWeek(w, 1).blocks);
          if (!/backpack-row/.test(JSON.stringify(w.blocks))) continue;
          assert.equal(json.includes('"backpack-row"'), pack, `${w.id} ${where}`);
          assert.equal(json.includes('"table-row"'), !pack && table, `${w.id} ${where}`);
          for (const mode of [{}, { short: true }, { deload: true }]) {
            for (const s of W.buildSteps(W.adjustWorkout(W.forWeek(w, 1), mode)).steps) {
              if (s.kind !== 'work') continue;
              assert.ok(W.equipOk(EX[s.ex].needs, equip), `${w.id} ${s.ex} ${where}`);
              if (EX[s.ex].levels && Number.isInteger(s.level)) assert.ok(W.equipOk(EX[s.ex].levels[s.level].needs, equip), `${w.id} ${s.ex} Stufe ${s.level + 1} ${where}`);
            }
          }
        }
      }
    }
  }
});

test('ohne Rucksack, mit Tisch: Einheiten A, B, C, D rudern am Tisch, mit Hinweis im Trainer', () => {
  S.replaceAll(known(['mat', 'bench', 'towel', 'table']));
  const a = W.forWeek(KG.workouts[0], 1);
  const row = a.blocks.find((b) => b.type === 'pair').items[1];
  assert.equal(row.ex, 'table-row');
  assert.deepEqual(row.reps, [8, 15]);
  assert.equal(row.swap, NOTE);
  const step = W.buildSteps(a).steps.find((s) => s.kind === 'work' && s.ex === 'table-row');
  assert.equal(step.equip, NOTE);
  assert.equal(step.level, 0); // Start: Knie gebeugt
  const c = W.forWeek(KG.workouts[2], 1);
  const ladder = c.blocks.find((b) => b.type === 'ladder' && b.ex === 'table-row');
  assert.ok(ladder?.swap);
  assert.deepEqual(ladder.rungs, [2, 4, 6]);
  const d = W.forWeek(KG.workouts[3], 1);
  assert.ok(JSON.stringify(d.blocks).includes('"table-row"'));
  // Einheit B (seit 1.1): Tisch-Rudern im Intervall 1 nach dem Pike-Liegestütz
  const b = W.forWeek(KG.workouts[1], 1);
  const trio = b.blocks.find((x) => x.type === 'pair' && x.items.some((it) => it.ex === 'table-row'));
  assert.deepEqual(trio.items.map((it) => it.ex), ['split-squat', 'pike-pushup', 'table-row']);
  assert.equal(trio.items[2].swap, NOTE);
});

test('Steigerung: Stufe für Stufe, Füße erhöht nur mit Bank', () => {
  S.replaceAll(known(['mat', 'table', 'bench']));
  assert.equal(W.nextLevel('table-row', 0, 1), 1);
  assert.equal(W.nextLevel('table-row', 2, 1), 3);
  S.replaceAll(known(['mat', 'table']));
  assert.equal(W.nextLevel('table-row', 2, 1), null); // oberste Stufe ohne Bank
  assert.equal(W.nextLevel('table-row', 3, -1), 2);
});

test('Migration: Bestandsnutzer bekommen den Tisch einmalig, ein abgewählter Tisch bleibt weg', () => {
  // Stand vor v70 mit gespeicherter Liste (ohne Rucksack): Tisch ergänzt, sonst unverändert
  S.replaceAll(base({ equip: ['mat', 'bench'] }, { pushup: { level: 2, reps: 9 } }));
  assert.deepEqual([...S.get().profile.equip].sort(), ['bench', 'mat', 'table']);
  assert.deepEqual(S.get().profile.equipKnown, ALL);
  assert.deepEqual(S.get().ex.pushup, { level: 2, reps: 9 });
  assert.equal(W.altFor('backpack-row').ex, 'table-row');
  // Stand vor v70 mit leerer Liste: auch dann Tisch ergänzt
  S.replaceAll(base({ equip: [] }));
  assert.deepEqual(S.get().profile.equip, ['table']);
  // Stand ohne Feld equip: alles vorhanden
  S.replaceAll(base({}));
  assert.deepEqual([...S.get().profile.equip].sort(), [...ALL].sort());
  // Neuer Nutzer: Tisch ausgewählt
  S.resetAll();
  assert.ok(S.get().profile.equip.includes('table'));
  // Abwählen, speichern, neu laden (Sicherung exportieren und einspielen): bleibt abgewählt
  S.replaceAll(base({ equip: ['mat', 'pack', 'bench', 'towel'] }));
  S.update((s) => (s.profile.equip = s.profile.equip.filter((x) => x !== 'table')));
  const saved = JSON.parse(localStorage.getItem('kettlebell-coach-v1'));
  assert.deepEqual(saved.profile.equipKnown, ALL);
  S.replaceAll(saved);
  assert.ok(!S.get().profile.equip.includes('table'));
  S.replaceAll(JSON.parse(JSON.stringify(S.get())));
  assert.ok(!S.get().profile.equip.includes('table'));
  // Unbekannte Einträge (fremde Daten, spätere Versionen) fallen weg
  S.replaceAll(base({ equip: ['mat', 'laser'], equipKnown: ['mat', 'laser', 'table', 'pack', 'bench', 'towel'] }));
  assert.deepEqual(S.get().profile.equip, ['mat']);
  assert.deepEqual(S.get().profile.equipKnown, ALL);
  // equipKnown kaputt (kein Array): wie ein Stand vor v70
  S.replaceAll(base({ equip: ['mat'], equipKnown: 'x' }));
  assert.deepEqual([...S.get().profile.equip].sort(), ['mat', 'table']);
});

test('Bilder: je 2 für Mann und Frau, jede Stufe hat Bilder, Auswahl Mann/Frau bleibt möglich', () => {
  for (const k of ['table-row', 'table-row-knees', 'table-row-raised']) {
    assert.equal(IMAGES[k], 2, `${k} Mann`);
    assert.equal(IMAGES_W[k], 2, `${k} Frau`);
  }
  // Jede Stufe zeigt ein Bild mit Eintrag in beiden Modellen (sonst Strichfigur bzw. Mann/Frau ausgeblendet)
  for (const [i, l] of EX['table-row'].levels.entries()) {
    const key = l.img ?? 'table-row';
    assert.ok(Object.hasOwn(IMAGES, key) && Object.hasOwn(IMAGES_W, key), `Stufe ${i + 1}: ${key}`);
  }
  // womanReady() (js/figure.js): jedes Männerbild hat das Frauenbild mit gleicher Anzahl
  assert.ok(Object.entries(IMAGES).every(([k, n]) => IMAGES_W[k] === n));
  assert.notEqual(EX['table-row'].cat, 'pilates');
});
