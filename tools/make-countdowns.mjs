// Erzeugt die Audiodateien unter audio/ (nur lokal, nicht Teil der App): Einzeltöne, stille Schleife
// und die Countdown-Spuren audio/cd-<Sekunden>.mp3.
// Eine Spur ist so lang wie ein Zeitschritt (Pause, Zeitübung, Vorbereitung): Stille, dann die
// Signaltöne bei 3, 2 und 1 Sekunde Rest (660 Hz) und der Schlusston bei 0 (990 Hz), wie in
// js/player.js. Sie läuft als Hintergrund-Audio, damit die Töne auch bei gesperrtem iPhone kommen.
// Die Dauern sammelt das Skript aus allen Plänen (jede Woche, Kurzfassung, Entlastung, mit und
// ohne Aufwärmen, mit und ohne Pilates-Hilfsmittel). Mono, 16 kHz, 8 kbit/s CBR (genaues Springen).
// Braucht ffmpeg mit libmp3lame.
//   node tools/make-countdowns.mjs          Spuren erzeugen, Liste für js/coach.js ausgeben
//   node tools/make-countdowns.mjs --list   nur die Dauern ausgeben
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.window = globalThis;
globalThis.document = { addEventListener() {}, querySelector: () => null, body: { classList: { contains: () => false } } };
globalThis.navigator ??= {};

const store = await import('../js/store.js');
const { forWeek, adjustWorkout, buildSteps } = await import('../js/workout.js');
const { PROGRAM } = await import('../data/programs.js');
const { GEAR } = await import('../data/exercises.js');

const secs = new Set();
const gearAll = Object.keys(GEAR || {});
for (const warmup of [true, false]) {
  for (const gear of [[], gearAll]) {
    store.update((s) => { s.settings.warmup = warmup; s.profile.gear = gear; });
    for (const p of Object.values(PROGRAM)) {
      for (let week = 1; week <= (p.weeks || 1); week++) {
        for (const w of p.workouts) {
          for (const mode of [{}, { short: true }, { deload: true }, { short: true, deload: true }]) {
            const { steps } = buildSteps(adjustWorkout(forWeek(w, week), mode));
            for (const s of steps) if ((s.kind === 'rest' || s.mode === 'time') && s.seconds > 0) secs.add(Math.round(s.seconds));
          }
        }
      }
    }
  }
}
// 120 s zusätzlich: Reserve für „+15 s“ (längere Restzeit spielt eine längere Spur ab der passenden Stelle)
secs.add(120);
const list = [...secs].sort((a, b) => a - b);
if (process.argv.includes('--list')) { console.log(list.join(' ')); process.exit(0); }

// Ton: Sinus mit kurzem Einschwingen und exponentiellem Ausklingen (wie beep() in js/coach.js)
const tone = (t0, f, ms) => `if(between(t\\,${t0}\\,${t0 + ms / 1000})\\, 0.6*sin(2*PI*${f}*t)*if(lt(t-${t0}\\,0.01)\\,(t-${t0})/0.01\\,pow(0.00017\\,(t-${t0}-0.01)/${ms / 1000 - 0.01}))\\, 0)`;
const mp3 = (expr, dur, out, rate, kbit) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi',
  '-i', `aevalsrc=${expr}:s=${rate}:d=${dur}`, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', kbit,
  '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', join(root, 'audio', out)]);

// Einzeltöne für den Vordergrund (statt Web Audio) und die stille Schleife
mp3(tone(0, 660, 120), 0.18, 'tick.mp3', 44100, '64k');
mp3(tone(0, 990, 350), 0.41, 'go.mp3', 44100, '64k');
mp3(tone(0, 880, 100), 0.16, 'tap.mp3', 44100, '64k');
mp3([0, 0.32, 0.64].map((t) => tone(t, 990, 200)).join('+'), 0.9, 'end.mp3', 44100, '64k');
mp3('0', 2, 'silence.mp3', 44100, '32k');

let total = 0;
for (const d of list) {
  const ticks = [3, 2, 1].filter((r) => r <= d).map((r) => d - r);
  mp3([...ticks.map((t) => tone(t, 660, 120)), tone(d, 990, 350)].join('+'), d + 0.4, `cd-${d}.mp3`, 16000, '8k');
  total += statSync(join(root, 'audio', `cd-${d}.mp3`)).size;
}
console.log(`Spuren: ${list.length}, zusammen ${(total / 1024).toFixed(0)} KB`);
console.log(`const COUNTDOWNS = [${list.join(', ')}];`);
