// Trainingssicherheit: Kettlebell-Erfahrung deckelt die Startgewichte, Dead Bug startet ohne Kettlebell und
// bleibt höchstens bei der leichtesten, Windmühle in der Mobilität ebenso. Ohne Abhängigkeiten.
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
const { PROGRAM } = await import('../data/programs.js');

const ALL = [8, 12, 16, 20, 24, 28, 32];
const state = (profile = {}, ex = {}) => ({ version: 1, profile: { onboarded: true, bells: ALL, days: [1, 3, 5], ...profile }, ex, history: [], progress: {} });

test('Erfahrung: Bestandsnutzer ohne Feld behalten ihre Startgewichte (viel), neue Nutzer starten bei keine', () => {
  S.resetAll();
  assert.equal(S.get().profile.experience, 'keine');
  S.replaceAll(state());
  assert.equal(S.get().profile.experience, 'viel');
  assert.equal(S.defaultWeight('deadlift'), 32);
  assert.equal(S.defaultWeight('swing'), 20);
  S.replaceAll(state({ experience: 'etwas' }));
  assert.equal(S.get().profile.experience, 'etwas');
  S.replaceAll(state({ experience: '<b>' }));
  assert.equal(S.get().profile.experience, 'keine'); // ungültig: vorsichtig
});

test('Einsteiger mit 8–32 kg: kein 32-kg-Kreuzheben, Drücken und Get-up mit der leichtesten', () => {
  S.replaceAll(state({ experience: 'keine' }));
  const w = (id) => S.defaultWeight(id);
  assert.equal(w('deadlift'), 16);
  assert.equal(w('suitcase-carry'), 16);
  assert.equal(w('swing'), 12);
  assert.equal(w('goblet-squat'), 12);
  assert.equal(w('press'), 8);
  assert.equal(w('row'), 8);
  assert.equal(w('floor-press'), 8); // über dem Gesicht
  assert.equal(w('getup'), 0); // erst ohne Kettlebell
  assert.equal(w('dead-bug'), 0);
  S.replaceAll(state({ experience: 'etwas' }));
  assert.equal(w('deadlift'), 24);
  assert.equal(w('swing'), 16);
  assert.equal(w('floor-press'), 8);
  // nur eine schwere Kettlebell: dann eben die (leichteste vorhandene)
  S.replaceAll(state({ experience: 'keine', bells: [24] }));
  assert.equal(w('deadlift'), 24);
  assert.equal(w('swing'), 24);
});

test('Deckel gilt nur ohne gespeicherten Stand', () => {
  S.replaceAll(state({ experience: 'keine' }, { deadlift: { weight: 28 } }));
  assert.equal(S.exState('deadlift').weight, 28);
  assert.equal(S.exState('swing').weight, 12);
});

test('Dead Bug: erst ohne, dann die leichteste Kettlebell, nie schwerer', () => {
  S.replaceAll(state({ experience: 'viel' }));
  assert.equal(S.exState('dead-bug').weight, 0);
  const block = PROGRAM.grundlagen.workouts[1].blocks.find((b) => b.ex === 'dead-bug');
  const res = (weight) => [{ block, weight, target: 8, done: [8, 8], targets: [8, 8], rating: 'gut' }];
  S.exState('dead-bug').reps = 8;
  let [sg] = W.suggestions(res(0));
  assert.equal(sg.ramp?.to ?? sg.next.weight, 8, sg.text); // zur leichtesten (ggf. über die Zwischenstufe)
  S.exState('dead-bug').weight = 8;
  delete S.exState('dead-bug').ramp;
  [sg] = W.suggestions(res(8));
  assert.equal(sg.next.weight, 8, sg.text);
  assert.equal(sg.ramp, null);
  assert.match(sg.text, /leichtesten Kettlebell/);
  assert.equal(W.atTop({ ...block }), true);
});

test('Windmühle in der Mobilität: höchstens die leichteste Kettlebell', () => {
  S.replaceAll(state({ experience: 'viel', bells: [12, 16, 20] }, { windmill: { weight: 12, reps: 5 } }));
  const block = PROGRAM.mobilitaet.workouts[0].blocks.find((b) => b.ex === 'windmill');
  assert.equal(block.lightOnly, true);
  const [sg] = W.suggestions([{ block, weight: 12, target: 5, done: [5, 5], targets: [5, 5], rating: 'leicht' }]);
  assert.equal(sg.next.weight, 12, sg.text);
  assert.equal(sg.ramp, null);
});

test('Überkopf-Tragen steigert nur die Zeit', () => {
  S.replaceAll(state({ experience: 'viel', bells: [12, 16] }, { 'overhead-carry': { weight: 12, secs: 45 } }));
  const block = PROGRAM.kraft.workouts[0].blocks.find((b) => b.ex === 'overhead-carry');
  const [sg] = W.holdSuggestions([{ block, weight: 12, done: 2, full: 2, planned: 2 }]);
  assert.equal(sg.next.weight, 12);
  assert.equal(sg.next.value, 45);
});
