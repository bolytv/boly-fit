// Trainer-Ausgabe: Sprachansagen, Signaltöne, Vibration, Bildschirm wach halten.
import { get } from './store.js';

let audioCtx = null;
let wakeLock = null;
const hasSpeech = () => 'speechSynthesis' in window;

// ---------------- Stimmen ----------------

// Spaß- und Effektstimmen (macOS/iOS), die für Ansagen nicht taugen
const NOVELTY = /\b(grandma|grandpa|oma|opa|eddy|flo|reed|rocko|sandy|shelley|albert|bad news|good news|bells|bubbles|jester|organ|superstar|trinoids|whisper|wobble|zarvox|boing|cellos|hysterical|junior|ralph|fred|kathy)\b|eloquence/i;
const GOOD_NAMES = /\b(anna|helena|martin)\b/i;

/** Qualitätsstufe einer Stimme: 4 Premium · 3 Erweitert · 2 Neural/Online · 1 Google · 0 Standard. */
export function voiceTier(v) {
  const id = `${v.name} ${v.voiceURI || ''}`.toLowerCase();
  if (id.includes('premium')) return 4;
  if (/enhanced|erweitert|verbessert/.test(id)) return 3;
  if (/neural|natural|online/.test(id)) return 2;
  if (id.includes('google')) return 1;
  return 0;
}

// Online-Stimmen (z. B. „Google Deutsch“ in Chrome oder „… Online (Natural)“ in Edge) schicken den
// Ansagetext an den Cloud-Dienst des Anbieters. Als lokal gilt nur eine Stimme mit localService === true.
// Nur lokale Stimmen werden automatisch gewählt. Gibt es keine lokale deutsche Stimme, bleibt die App
// stumm (nur Signaltöne) – sie überlässt die Wahl nie dem Browser, der sonst eine Online- oder
// Standardstimme nehmen könnte. Online-Stimmen gibt es nur, wenn man sie ausdrücklich auswählt.
export const isOnline = (v) => v.localService !== true;

const voiceScore = (v) =>
  (isOnline(v) ? -1000 : 0)
  + voiceTier(v) * 100 + (GOOD_NAMES.test(v.name) ? 20 : 0) + (/^de[-_]de/i.test(v.lang) ? 5 : 0)
  + (/compact/i.test(v.voiceURI || '') ? 0 : 2); // „compact“ ist die einfachste Fassung

const REGION = { at: 'Österreich', ch: 'Schweiz', be: 'Belgien', lu: 'Luxemburg', li: 'Liechtenstein' };
const region = (v) => REGION[v.lang?.slice(3, 5).toLowerCase()] || '';
/** Angezeigter Name ohne Qualitätszusatz, z. B. „Anna“. */
const baseName = (v) =>
  v.name.replace(/\s*\(.*\)\s*/g, ' ').replace(/\b(premium|enhanced|erweitert|verbessert)\b/gi, '').replace(/\s+/g, ' ').trim() || v.name;

let voices = []; // deutsche Stimmen, beste zuerst
const listeners = new Set();

function loadVoices() {
  if (!hasSpeech()) return;
  const all = speechSynthesis.getVoices() || [];
  const de = all.filter((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('de') && !NOVELTY.test(`${v.name} ${v.voiceURI || ''}`));
  // gleiche Stimme nicht doppelt aufführen: pro angezeigtem Namen nur die beste Fassung
  // (iOS meldet z. B. dreimal „Anna“, die für Web-Apps gleich klingen)
  const seen = new Set();
  const next = de.sort((a, b) => voiceScore(b) - voiceScore(a))
    .filter((v) => { const k = `${baseName(v)}|${region(v)}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const changed = next.length !== voices.length || next.some((v, i) => v !== voices[i]);
  voices = next;
  if (changed) listeners.forEach((fn) => fn(voices));
}

if (hasSpeech()) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
  // iOS liefert die Liste oft erst verzögert – ein paar Mal nachfragen
  [250, 800, 2000, 4000].forEach((ms) => setTimeout(() => { if (!voices.length) loadVoices(); }, ms));
}

export const germanVoices = () => voices;
/** Wird aufgerufen, sobald sich die Stimmenliste ändert (z. B. verspätet auf iOS). */
export const onVoices = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const voiceId = (v) => v.voiceURI || v.name;
export const hasGoodVoice = () => voices.some((v) => voiceTier(v) >= 3);
/** Gibt es eine lokale deutsche Stimme? Sonst bleiben die Ansagen stumm (außer bei ausdrücklicher Wahl). */
export const hasLocalVoice = () => voices.some((v) => !isOnline(v));

const TIER_LABEL = ['', 'Google', 'Neural', 'Erweitert', 'Premium'];
/** HTML-sicher (für Werte aus dem Browser wie Stimmennamen und -IDs, auch in Attributen). */
export const esc = (t) => String(t).replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Lesbare Bezeichnung, z. B. „Anna (Premium) – empfohlen“. HTML-sicher, weil sie per innerHTML erscheint. */
export function voiceLabel(v, recommended = false) {
  const tier = TIER_LABEL[voiceTier(v)];
  const tags = [isOnline(v) ? 'Online' : tier, region(v)].filter(Boolean);
  return esc(`${baseName(v)}${tags.length ? ` (${tags.join(', ')})` : ''}${recommended ? ' – empfohlen' : ''}`);
}

/**
 * Stimme für die Ansagen: die ausdrücklich gewählte, sonst die beste lokale deutsche Stimme.
 * null = nicht sprechen (keine lokale deutsche Stimme) – nie die Standardstimme des Browsers.
 */
export function currentVoice() {
  const want = get().settings.voiceName;
  return (want && voices.find((v) => voiceId(v) === want || v.name === want)) || voices.find((v) => !isOnline(v)) || null;
}

// ---------------- Sprechen ----------------

/** Macht Text vorlesbar: keine Abkürzungen, Sonderzeichen oder Klammern. */
export function speakable(text) {
  return String(text)
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\bGet-ups?\b/gi, 'Get app')
    .replace(/\bSquats\b/g, 'Skwotts')
    .replace(/\bSquat\b/g, 'Skwott')
    .replace(/\bKettlebell(s?)\b/g, 'Kettelbell$1')
    .replace(/\bWdh\./g, 'Wiederholungen')
    .replace(/\bbzw\./g, 'beziehungsweise')
    .replace(/\bca\./g, 'circa')
    .replace(/\bz\. ?B\./g, 'zum Beispiel')
    .replace(/(\d)\s?kg\b/g, '$1 Kilo')
    .replace(/(\d)\s?°/g, '$1 Grad')
    .replace(/(\d)\s?cm\b/g, '$1 Zentimeter')
    .replace(/(\d)\s?s\b/g, '$1 Sekunden')
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/\s*\/\s*/g, ' ')
    .replace(/\s*&\s*/g, ' und ')
    .replace(/[„“”"‚‘’»«›‹]/g, '')
    .replace(/(\p{L})-(\p{L})/gu, '$1 $2')
    .replace(/\s+([,.!?:;])/g, '$1')
    .replace(/([,:;])\s*([.!?])/g, '$2')
    .replace(/,\s*,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Teilt in kurze Sätze – jeder wird eine eigene Ansage, das ergibt natürliche Pausen. */
const chunks = (text) => speakable(text).split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);

let buffer = [];
let flushTimer = null;

function speakChunk(text) {
  const s = get().settings;
  const v = currentVoice();
  if (!v) return; // ohne geeignete Stimme nichts sprechen
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = s.voiceRate || 0.95;
  u.pitch = 1;
  speechSynthesis.speak(u);
}

function flush() {
  flushTimer = null;
  buffer.splice(0).forEach(speakChunk);
}

/**
 * Spricht einen Text. interrupt: laufende Ansage abbrechen.
 * ifIdle: nur sprechen, wenn gerade nichts gesagt wird (für Nebenhinweise).
 */
export function say(text, { interrupt = false, ifIdle = false } = {}) {
  const s = get().settings;
  if (!s.voice || !hasSpeech() || !text) return;
  if (!voices.length) loadVoices();
  if (!currentVoice()) return; // keine lokale deutsche Stimme: nur Signaltöne
  if (ifIdle && (speechSynthesis.speaking || speechSynthesis.pending || buffer.length)) return;
  const parts = chunks(text);
  if (!parts.length) return;
  if (interrupt) {
    buffer = [];
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      speechSynthesis.cancel();
      // Safari/Chrome verschlucken manchmal eine Ansage direkt nach cancel()
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flush, 80);
    }
  }
  buffer.push(...parts);
  if (!flushTimer) flush();
}

export function stopSpeech() {
  buffer = [];
  clearTimeout(flushTimer);
  flushTimer = null;
  if (hasSpeech()) speechSynthesis.cancel();
}

/** Muss aus einem Tipp/Klick heraus aufgerufen werden (iOS/Android-Vorgabe). */
export function unlock() {
  if (mediaWanted) { playSilence(); primeSounds(); } // nach einer Unterbrechung (Anruf, App-Wechsel) wieder anwerfen
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* kein Audio */ }
  if (hasSpeech()) {
    if (!voices.length) loadVoices();
    const v = currentVoice();
    if (v && !speechSynthesis.speaking) {
      const u = new SpeechSynthesisUtterance('');
      u.voice = v;
      u.volume = 0;
      speechSynthesis.speak(u);
    }
  }
}

// ---------------- Ton bei stummem iPhone ----------------
// iOS spielt Web Audio (Signaltöne) im Browser als „ambient“: Der Stummschalter schaltet es stumm.
// Mit der Einstellung „Ansagen auch im Stumm-Modus“ meldet sich die App während des Trainings als
// Medienwiedergabe an, wie eine Musik-App: Der Stummschalter gilt dann nicht, Musik nebenher pausiert
// dabei meist. Alles nur zwischen Trainingsstart und -ende:
//  1. Audio Session API (Safari ab 16.4): navigator.audioSession.type = 'playback', am Ende 'auto'.
//  2. Für ältere iOS-Fassungen (und als Stütze für die Sprachausgabe): eine lokale, stille MP3-Datei
//     (audio/silence.mp3, im Precache) läuft in Schleife. Solange ein <audio>-Element spielt, nutzt
//     iOS für die ganze Seite die Kategorie Medienwiedergabe.
//  3. Signaltöne als kurze MP3-Dateien (audio/tick.mp3 usw.) über <audio>-Elemente statt Web Audio:
//     Am echten iPhone blieb Web Audio trotz 1. und 2. stumm, Mediendateien spielen auch bei stummem
//     iPhone. Web Audio bleibt Rückfall, wenn play() scheitert.
// Die Sprachausgabe (speechSynthesis) lässt sich so nicht beeinflussen; je nach iOS-Fassung bleibt
// sie im Stumm-Modus stumm.
// Nichts davon überträgt Daten; die Datei kommt vom eigenen Ursprung (CSP media-src 'self').

let silentEl = null;
let mediaWanted = false;
const session = () => (typeof navigator !== 'undefined' && navigator.audioSession && 'type' in navigator.audioSession ? navigator.audioSession : null);

function setSessionType(type) {
  const as = session();
  if (!as) return;
  try { if (as.type !== type) as.type = type; } catch { /* nicht unterstützt */ }
}

// Ein einziges Hintergrund-Element: stille Schleife oder Countdown-Spur (siehe countdown()).
let track = null; // laufende Countdown-Spur: { id, onEnd } oder null
let trackId = 0;

function bgEl() {
  if (!silentEl) {
    silentEl = new Audio('audio/silence.mp3');
    silentEl.loop = true;
    silentEl.preload = 'auto';
    silentEl.setAttribute('playsinline', '');
    silentEl.setAttribute('aria-hidden', 'true');
    silentEl.addEventListener('ended', onTrackEnded);
  }
  return silentEl;
}

function bgPlay() {
  // Abgelehnt (keine Nutzergeste, Datei fehlt): still weiter wie bisher, beim nächsten Tippen neu
  try { silentEl.play()?.catch?.(() => {}); } catch { /* kein Audio */ }
}

/** Hintergrund-Element auf die stille Schleife stellen (ohne Neuladen, wenn sie schon läuft). */
function toSilence() {
  const el = bgEl();
  track = null;
  if (!el.loop || !/\/audio\/silence\.mp3$/.test(el.src)) {
    el.loop = true;
    el.src = 'audio/silence.mp3';
  }
}

function playSilence() {
  const el = bgEl();
  // Eine Spur, die während der Sperre zu Ende lief, nicht von vorn spielen
  if (!track || el.ended) toSilence();
  if (!el.paused) return;
  bgPlay();
  // Sperrbildschirm: ein klarer Titel statt des Dateinamens, bis der Trainer die Übung einträgt
  try {
    const ms = mediaSession();
    if (ms && !ms.metadata && typeof MediaMetadata === 'function') {
      ms.metadata = new MediaMetadata({ title: 'boly-fit – Training' });
    }
  } catch { /* nicht unterstützt */ }
}

/**
 * Medienwiedergabe für die Dauer eines Trainings an bzw. aus. on: aus einem Tipp heraus aufrufen
 * (Trainingsstart, Fortsetzen). Wirkt nur, wenn „Ansagen auch im Stumm-Modus“ an ist.
 */
export function mediaMode(on) {
  if (on && get().settings.silentOk) {
    mediaWanted = true;
    setSessionType('playback');
    playSilence();
    primeSounds();
    return;
  }
  mediaWanted = false;
  for (const x of Object.values(sounds)) { x.want = false; x.el.pause(); }
  track = null;
  if (silentEl) {
    silentEl.pause();
    toSilence();
  }
  lastInfo = '';
  const ms = mediaSession();
  if (ms) {
    try { ms.metadata = null; } catch { /* nicht unterstützt */ }
    try { ms.playbackState = 'none'; } catch { /* nicht unterstützt */ }
    for (const a of MEDIA_ACTIONS) setAction(ms, a, null);
  }
  setSessionType('auto'); // pausierte Musik kann danach normal weiterlaufen
}

// ---------------- Countdown-Spuren ----------------
// Bei gesperrtem iPhone ruht JavaScript meist, auch wenn Audio läuft: Töne per Timer kämen zu spät
// oder gar nicht. Deshalb spielt das Hintergrund-Element bei Zeitschritten (Pause, Zeitübung,
// Vorbereitung) eine vorgerenderte Spur audio/cd-<Sekunden>.mp3: Stille, dann die Töne bei 3, 2, 1 und
// der Schlusston bei 0, danach 0,4 s Nachklang (erzeugt mit tools/make-countdowns.mjs). Die Töne kommen
// so aus dem Audiostrom selbst. Restzeit kürzer als die Spur: ab der passenden Stelle (Media Fragment
// #t=…), z. B. nach „Fortsetzen“ oder „+15 s“ (dann die nächstlängere Spur).
// Die Sprachansagen brauchen JavaScript und kommen bei gesperrtem Bildschirm erst nach dem Entsperren.

const COUNTDOWNS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 90, 120];
/** Nachklang der Spur nach dem Schlusston (s): so lange wartet der Player mit dem Weiterschalten. */
export const TRACK_TAIL = 0.4;

function onTrackEnded() {
  const t = track;
  if (!t || !silentEl || silentEl.loop) return;
  toSilence();
  bgPlay();
  t.onEnd?.(); // Schritt fertig (wenn iOS das Ereignis bei Sperre zustellt, läuft der Ablauf weiter)
}

/**
 * Countdown-Spur für einen Zeitschritt starten. left: Restzeit in s. onEnd: Spur zu Ende.
 * true = die Spur spielt die Countdown-Töne (der Player löst sie dann nicht zusätzlich aus);
 * false = keine passende Spur, Schalter aus oder Signaltöne aus (der Player piept wie bisher).
 */
export function countdown(left, onEnd) {
  if (!mediaWanted || !get().settings.beep || !(left > 0)) { stopCountdown(); return false; }
  const d = COUNTDOWNS.find((x) => x >= left - 0.05);
  if (!d) { stopCountdown(); return false; }
  const el = bgEl();
  const from = Math.max(0, d - left);
  track = { id: ++trackId, onEnd };
  el.loop = false;
  el.src = `audio/cd-${d}.mp3${from > 0.05 ? `#t=${from.toFixed(2)}` : ''}`;
  // Falls das Gerät das Media Fragment nicht beachtet: nach dem Laden an die Stelle springen
  const id = track.id;
  if (from > 0.05) {
    el.addEventListener('loadedmetadata', () => {
      if (track?.id === id && Math.abs(el.currentTime - from) > 0.25) { try { el.currentTime = from; } catch { /* nicht möglich */ } }
    }, { once: true });
  }
  bgPlay();
  return true;
}

/** Zurück zur stillen Schleife (Wiederholungssatz, Pause angehalten, Ende des Schritts). */
export function stopCountdown() {
  if (!track) return;
  toSilence();
  if (mediaWanted) bgPlay();
}

// ---------------- Sperrbildschirm (Media Session) ----------------
// Läuft das stille Audio, zeigt iOS auf dem Sperrbildschirm eine Mediensteuerung. Dort stehen die
// laufende Übung (Titel), Satz bzw. Pause (Untertitel), die Einheit (Album) und das Übungsbild.
// Die Tasten steuern den Trainer: vor = Weiter bzw. Fertig, zurück = Zurück, Pause/Wiedergabe =
// Countdown anhalten bzw. fortsetzen. Spulen gibt es nicht. Alles bleibt auf dem Gerät; die Bilder
// kommen vom eigenen Ursprung.

const MEDIA_ACTIONS = ['play', 'pause', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward', 'seekto', 'stop'];
const mediaSession = () => ('mediaSession' in navigator && navigator.mediaSession) || null;
const mediaOn = () => mediaWanted && silentEl && !silentEl.paused && !!mediaSession();
let lastInfo = '';

function setAction(ms, action, fn) {
  try { ms.setActionHandler(action, fn); } catch { /* Aktion nicht unterstützt */ }
}

/**
 * Sperrbildschirm-Anzeige. info: { title, artist, album, image } (reiner Text; image: relative
 * Same-Origin-URL eines Übungsbilds oder leer → App-Icon). Nur bei laufendem stillem Audio.
 */
export function mediaInfo(info) {
  if (!mediaOn() || typeof MediaMetadata !== 'function') return;
  const key = JSON.stringify(info);
  if (key === lastInfo) return; // gleiches Bild nicht neu laden lassen
  lastInfo = key;
  const abs = (u) => new URL(u, document.baseURI).href;
  const icon = { src: abs('icons/icon-512.png'), sizes: '512x512', type: 'image/png' };
  // Übungsbild (WebP) zuerst, App-Icon (PNG) als Ausweich, falls das Gerät WebP hier nicht nimmt
  const artwork = info.image ? [{ src: abs(info.image), sizes: '800x800', type: 'image/webp' }, icon] : [icon];
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: info.title || '', artist: info.artist || '', album: info.album || '', artwork });
  } catch { /* nicht unterstützt */ }
}

/**
 * Countdown auf dem Sperrbildschirm: iOS zeigt Fortschritt und Restzeit selbst weiter, auch wenn
 * JavaScript bei gesperrtem Bildschirm ruht. p: { duration, left } in Sekunden; null = kein Countdown.
 * Angehalten: playbackState 'paused' (playbackRate 0 ist laut Spezifikation nicht erlaubt).
 */
export function mediaPosition(p) {
  if (!mediaOn() || typeof navigator.mediaSession.setPositionState !== 'function') return;
  try {
    if (!p) { navigator.mediaSession.setPositionState(); return; }
    const duration = Math.max(p.duration, p.left, 0.1);
    const position = Math.min(Math.max(duration - p.left, 0), duration);
    navigator.mediaSession.setPositionState({ duration, playbackRate: 1, position });
  } catch { /* nicht unterstützt */ }
}

/** Countdown läuft bzw. ist angehalten (Pause-/Wiedergabe-Taste auf dem Sperrbildschirm). */
export function mediaState(paused) {
  if (!mediaOn()) return;
  try { navigator.mediaSession.playbackState = paused ? 'paused' : 'playing'; } catch { /* nicht unterstützt */ }
}

/** Tasten des Sperrbildschirms auf den Trainer legen. handlers: { next, prev, pause, play }. */
export function mediaActions(h) {
  const ms = mediaSession();
  if (!mediaWanted || !ms) return;
  setAction(ms, 'nexttrack', h.next);
  setAction(ms, 'previoustrack', h.prev);
  // Eigene Handler: iOS hält das stille Audio dann nicht an, nur der Countdown pausiert
  setAction(ms, 'pause', h.pause);
  setAction(ms, 'play', h.play);
  for (const a of ['seekbackward', 'seekforward', 'seekto']) setAction(ms, a, null);
}

// App im Hintergrund bzw. Sperrbildschirm: Das stille Audio läuft weiter, damit Mediensteuerung und
// Anzeige der Übung bleiben. Hat iOS es unterbrochen (Anruf, andere App spielt), beim Zurückkommen
// wieder anwerfen; lehnt iOS das ohne Tippen ab, übernimmt das nächste Tippen.
document.addEventListener('visibilitychange', () => {
  if (mediaWanted && document.visibilityState === 'visible') playSilence();
});

// ---------------- Formulierungshilfen ----------------

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf',
  'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** Zahl als Wort (0–99), sonst Ziffern. fem: „eine“ statt „eins“. */
export function num(n, { fem = false } = {}) {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n).replace('.', ',');
  if (n === 1) return fem ? 'eine' : 'eins';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10), o = n % 10;
  return o ? `${o === 1 ? 'ein' : ONES[o]}und${TENS[t]}` : TENS[t];
}

export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** „sechzig Sekunden“ → „eine Minute“ usw. */
export function duration(sec) {
  if (sec === 60) return 'eine Minute';
  if (sec === 90) return 'anderthalb Minuten';
  if (sec >= 120 && sec % 60 === 0) return `${num(sec / 60)} Minuten`;
  return `${num(sec)} Sekunden`;
}

const lastPick = new Map();
/** Zufällige Variante, aber nie zweimal dieselbe hintereinander (je Schlüssel). */
export function vary(key, list) {
  if (list.length === 1) return list[0];
  const prev = lastPick.get(key);
  let i;
  do i = Math.floor(Math.random() * list.length); while (i === prev);
  lastPick.set(key, i);
  return list[i];
}

/** Gewicht gesprochen: meist „16 Kilo“, ab und zu „die Sechzehner“. */
export function weightPhrase(w) {
  if (!w) return '';
  if (Number.isInteger(w) && w >= 4 && w <= 48) return vary('weight', [`mit ${w} Kilo`, `mit ${w} Kilo`, `mit der ${cap(num(w))}er`]);
  return `mit ${String(w).replace('.', ',')} Kilo`;
}

/** Übungsname zum Vorlesen (Lautschrift aus `spoken`, sonst Name ohne Klammerzusatz). */
export const spokenName = (ex) => ex.spoken || speakable(ex.name);

/** Zahl + Übung, z. B. „zehn Swings“ oder „zehn Wiederholungen“. */
export function repsPhrase(ex, reps, perSide = false) {
  const what = reps === 1 ? 'eine Wiederholung' : `${num(reps)} ${ex.spokenPlural || 'Wiederholungen'}`;
  return `${what}${perSide ? ' pro Seite' : ''}`;
}

// ---------------- Töne, Vibration, Wake Lock ----------------

// Signaltöne als Dateien (bei „Ansagen auch im Stumm-Modus“ während des Trainings). iOS erlaubt play()
// ohne Tippen nur Elementen, die schon einmal aus einem Tipp heraus gespielt haben: Beim Trainingsstart
// und bei jedem Tippen im Trainer werden die Elemente deshalb einmal stumm angespielt („entsperrt“)
// und danach wiederverwendet.
const SOUNDS = ['tick', 'go', 'tap', 'end'];
const sounds = {}; // name → { el, primed, priming, want }

function sound(name) {
  if (!sounds[name]) {
    const el = new Audio(`audio/${name}.mp3`);
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    sounds[name] = { el, primed: false, priming: false, want: false };
  }
  return sounds[name];
}

function primeSounds() {
  for (const name of SOUNDS) {
    const x = sound(name);
    if (x.primed || x.priming) continue;
    x.priming = true;
    x.el.muted = true;
    const done = (ok) => {
      x.priming = false;
      x.primed = ok;
      if (!x.want) { x.el.pause(); x.el.currentTime = 0; }
      x.el.muted = false;
    };
    try { Promise.resolve(x.el.play()).then(() => done(true), () => done(false)); } catch { done(false); }
  }
}

function playSound(name, opts) {
  const x = sound(name);
  x.want = true;
  x.el.muted = false;
  try { x.el.currentTime = 0; } catch { /* noch nicht geladen */ }
  const fallback = () => { x.want = false; webBeep(opts); };
  try { Promise.resolve(x.el.play()).catch(fallback); } catch { fallback(); }
  x.el.onended = () => { x.want = false; };
}

/** Signalton. name: 'tick' | 'go' | 'tap' | 'end' (Datei bei Medienwiedergabe), sonst Web Audio. */
export function beep({ name = '', freq = 880, ms = 150, times = 1, gap = 120 } = {}) {
  if (!get().settings.beep) return;
  if (mediaWanted && SOUNDS.includes(name)) return playSound(name, { freq, ms, times, gap });
  webBeep({ freq, ms, times, gap });
}

function webBeep({ freq, ms, times, gap }) {
  if (!audioCtx) return;
  for (let i = 0; i < times; i++) {
    const t = audioCtx.currentTime + (i * (ms + gap)) / 1000;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + ms / 1000 + 0.05);
  }
}

export function vibrate(pattern = 200) {
  if (get().settings.vibrate && navigator.vibrate) navigator.vibrate(pattern);
}

export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* nicht unterstützt */ }
}

// Wake-Lock geht beim App-Wechsel verloren → beim Zurückkommen erneuern
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (wakeLock === null || wakeLock.released) && document.body.classList.contains('in-workout')) {
    keepAwake(true);
  }
});
