// Sicherheitstests ohne Browser und ohne Abhängigkeiten:  node --test  (im Repo-Root)
// Prüft normalize() (über replaceAll) für profile.goals und „Alle Daten löschen“ (resetAll).
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** Minimaler Web-Storage-Ersatz für Node. */
class MemStorage {
  #m = new Map();
  getItem(k) { return this.#m.has(k) ? this.#m.get(k) : null; }
  setItem(k, v) { this.#m.set(k, String(v)); }
  removeItem(k) { this.#m.delete(k); }
  clear() { this.#m.clear(); }
  get length() { return this.#m.size; }
}
globalThis.localStorage = new MemStorage();
globalThis.sessionStorage = new MemStorage();

const store = await import('../js/store.js');

test('profile.goals: nur bekannte Ziele, ohne Doppelte', () => {
  const junk = Array.from({ length: 5000 }, (_, i) => 'x'.repeat(500) + i);
  store.replaceAll({ profile: { onboarded: true, goals: ['kraft', ...junk, 'kraft', 'mobil', 42, null, { a: 1 }, '<img src=x>'] } });
  assert.deepEqual(store.get().profile.goals, ['kraft', 'mobil']);
});

test('profile.goals: kein Array → leer, fehlend → Standard', () => {
  store.replaceAll({ profile: { goals: 'kraft' } });
  assert.deepEqual(store.get().profile.goals, []);
  store.replaceAll({ profile: {} });
  assert.deepEqual(store.get().profile.goals, ['technik']);
});

test('resetAll: löscht Zustand, Zwischenstand, Sitzungsspeicher und Freischaltung', () => {
  store.replaceAll({ profile: { onboarded: true, goals: ['kraft'] } });
  localStorage.setItem('kettlebell-coach-live', JSON.stringify({ v: 1 }));
  localStorage.setItem('kettlebell-coach-gate', 'abc');
  sessionStorage.setItem('boly-fit-uebungen-filter', JSON.stringify({ q: 'privat', g: 'bauch' }));
  sessionStorage.setItem('kb-sw-reload', '1');
  store.resetAll();
  assert.equal(store.get().profile.onboarded, false);
  assert.equal(localStorage.getItem('kettlebell-coach-live'), null);
  assert.equal(localStorage.getItem('kettlebell-coach-gate'), null);
  assert.equal(sessionStorage.length, 0);
  assert.equal(JSON.parse(localStorage.getItem('kettlebell-coach-v1')).profile.onboarded, false);
});
