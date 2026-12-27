// Passwort-Sperre: Einstieg der App (vor js/app.js).
// Hält nur den Personenkreis klein, ist aber kein Zugriffsschutz: Der Code ist öffentlich (siehe SECURITY.md).
//
// Ablauf: Ist dieses Gerät freigeschaltet (localStorage-Schlüssel GATE_KEY enthält die aktuelle id aus
// js/gate-config.js), lädt die App sofort. Sonst zeigt diese Datei nur den Sperrbildschirm; js/app.js wird
// erst nach dem richtigen Passwort geladen, vorher rendert die App nichts. Geprüft wird lokal per Web Crypto
// (PBKDF2-SHA-256), es wird nichts gesendet. Gespeichert wird nur die id, nie das Passwort oder der Prüfwert.

import { GATE } from './gate-config.js';

export const GATE_KEY = 'kettlebell-coach-gate';
// Unter der alten Adresse greift die Sperre nicht: Dort zeigt die App nur noch den Umzugshinweis mit der
// Sicherung, und wer das Passwort noch nicht hat, soll trotzdem an seine Daten kommen (siehe SECURITY.md).
const OLD_HOST = 'bolytv.github.io';
const FAIL_DELAY = 1000; // ms, Antwort bei falschem Passwort frühestens nach etwa 1 s

const $ = (s, r = document) => r.querySelector(s);
const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();

function unlocked() {
  try { return localStorage.getItem(GATE_KEY) === GATE.id; } catch { return false; }
}

function toB64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(str) {
  const s = atob(str);
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** Prüft das Passwort gegen den Prüfwert. Wirft, wenn Web Crypto fehlt. */
async function check(password) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('nocrypto');
  // NFC: gleiche Bytes für Umlaute auf iPhone und Android (wie tools/make-gate.mjs)
  const pw = new TextEncoder().encode(password.normalize('NFC'));
  try {
    const base = await subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(GATE.salt), iterations: GATE.iter }, base, 256);
    return toB64(new Uint8Array(bits)) === GATE.hash;
  } finally {
    pw.fill(0);
  }
}

function openApp() {
  document.documentElement.classList.remove('gated');
  $('#gate')?.remove();
  return import('./app.js');
}

function showGate() {
  const root = document.documentElement;
  root.classList.add('gated', 'app-ok');
  const box = document.createElement('section');
  box.id = 'gate';
  box.className = 'gate';
  box.innerHTML = `<form class="gate-card" novalidate aria-labelledby="gate-title">
      <h1 id="gate-title">Kettlebell Coach</h1>
      <p class="muted">Diese App ist privat. Bitte gib das Passwort ein.</p>
      <input type="text" name="username" autocomplete="username" value="Kettlebell Coach" hidden readonly>
      <label class="pw-field" for="gate-pw">Passwort</label>
      <div class="gate-row">
        <input type="password" id="gate-pw" name="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required>
        <button type="button" class="gate-eye" id="gate-eye" aria-label="Passwort anzeigen" aria-pressed="false" aria-controls="gate-pw">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="gate-slash" d="M4 4l16 16"/></svg>
        </button>
      </div>
      <p class="pw-msg small" id="gate-msg" role="status" aria-live="polite"></p>
      <button type="submit" class="btn primary xl" id="gate-ok">Öffnen</button>
    </form>
    <p class="gate-foot"><a href="datenschutz.html" class="link">Datenschutz</a></p>`;
  document.body.prepend(box);

  const form = $('form', box);
  const input = $('#gate-pw', box);
  const msg = $('#gate-msg', box);
  const eye = $('#gate-eye', box);
  let busy = false;

  eye.onclick = () => {
    const show = eye.getAttribute('aria-pressed') !== 'true';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Passwort verbergen' : 'Passwort anzeigen');
    input.type = show ? 'text' : 'password';
    input.focus();
  };

  const setBusy = (on) => {
    busy = on;
    form.setAttribute('aria-busy', String(on));
    $('#gate-ok', box).disabled = on;
  };

  // Enter im Feld schickt das Formular ab (Standardverhalten), abgeschickt wird nichts: nur lokale Prüfung
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const pw = input.value;
    if (!pw) { msg.textContent = 'Bitte gib das Passwort ein.'; msg.classList.add('err'); input.focus(); return; }
    setBusy(true);
    msg.classList.remove('err');
    msg.textContent = 'Wird geprüft …';
    const started = Date.now();
    let ok = false;
    try {
      ok = await check(pw);
    } catch {
      setBusy(false);
      msg.textContent = 'Die Prüfung braucht eine sichere Verbindung (https). Öffne die App über ihre normale Adresse.';
      msg.classList.add('err');
      return;
    }
    if (ok) {
      try { localStorage.setItem(GATE_KEY, GATE.id); } catch { /* privater Modus: gilt dann nur für diesen Start */ }
      input.value = '';
      openApp();
      return;
    }
    await new Promise((r) => setTimeout(r, Math.max(0, FAIL_DELAY - (Date.now() - started))));
    setBusy(false);
    msg.textContent = 'Falsches Passwort';
    msg.classList.add('err');
    input.select();
    input.focus();
  };

  input.focus();

  // Offline-Fähigkeit auch für den Sperrbildschirm. Neue App-Version (z. B. neues Passwort): einmal neu laden,
  // höchstens alle 30 s (gleicher Schutz wie in js/app.js).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const sw = navigator.serviceWorker;
    let hadController = !!sw.controller;
    const onChange = () => {
      if (!hadController) { hadController = true; return; }
      if (!document.documentElement.classList.contains('gated')) return; // App läuft schon, js/app.js übernimmt
      const last = Number(sessionStorage.getItem('kb-sw-reload')) || 0;
      if (Date.now() - last < 30000) return;
      sessionStorage.setItem('kb-sw-reload', String(Date.now()));
      location.reload();
    };
    sw.addEventListener('controllerchange', onChange);
    sw.register('sw.js').catch(() => {});
  }
}

// In einem fremden Rahmen (iframe) zeigt js/app.js nur einen Hinweis und rendert nichts; dort braucht es
// keine Sperre. Ebenso unter der alten Adresse (Umzugshinweis, siehe oben).
if (framed || location.hostname === OLD_HOST || unlocked()) openApp();
else showGate();
