// Verschlüsselte Datensicherung: Export, Import und Passwort-Dialog.
// Nur Web Crypto des Browsers, keine Bibliotheken. Das Passwort wird nirgends gespeichert.
//
// Verfahren: Schlüssel per PBKDF2-SHA-256 (600 000 Iterationen, zufälliger Salt mit 16 Byte)
// aus dem Passwort, Verschlüsselung mit AES-256-GCM (zufällige IV mit 12 Byte).
// GCM prüft die Integrität: Falsches Passwort oder veränderte Datei schlagen fehl.
//
// Dateiformat (JSON):
// {"format":"kettlebell-coach-backup","v":2,"kdf":"PBKDF2-SHA256","iter":600000,"salt":"…","iv":"…","data":"…"}
// Ältere, unverschlüsselte Sicherungen (der App-Zustand als JSON) lassen sich weiter importieren.

import { get, update, replaceAll } from './store.js';
import { ICON } from './icons.js';

const FORMAT = 'kettlebell-coach-backup';
const VERSION = 2;
const KDF = 'PBKDF2-SHA256';
const ITER = 600000;
// Erlaubter Bereich beim Import: Eine manipulierte Datei soll das Gerät nicht mit riesigen Werten lahmlegen.
const ITER_MIN = 100000;
const ITER_MAX = 2000000;
const SALT_LEN = 16;
const IV_LEN = 12;
const MIN_PW = 8;
const MAX_FILE = 20 * 1024 * 1024; // 20 MB, echte Sicherungen sind weit kleiner

const MSG = {
  invalid: 'Die Datei ist keine gültige Sicherung.',
  newer: 'Diese Sicherung stammt aus einer neueren Version der App. Bitte aktualisiere die App und versuche es noch einmal.',
  wrong: 'Passwort falsch oder Datei beschädigt.',
  noCrypto: 'Verschlüsselung ist hier nicht verfügbar. Sie funktioniert nur, wenn die App über eine sichere Verbindung (https) geöffnet ist. Öffne die App über ihre normale Adresse und versuche es noch einmal.',
  failed: 'Die Sicherung ist nicht gelungen. Bitte versuche es noch einmal.',
};

const $ = (s, r = document) => r.querySelector(s);
const subtle = () => globalThis.crypto?.subtle;
export const canEncrypt = () => !!(subtle() && globalThis.crypto.getRandomValues && globalThis.isSecureContext !== false);

// ---------------- Base64 (ohne Hilfsbibliothek) ----------------

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(str) {
  if (typeof str !== 'string' || str.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(str)) throw new Error('base64');
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// ---------------- Verschlüsselung ----------------

async function deriveKey(password, salt, iterations, usage) {
  // NFC: gleiche Bytes für Umlaute auf iPhone und Android
  const pw = new TextEncoder().encode(password.normalize('NFC'));
  try {
    const base = await subtle().importKey('raw', pw, 'PBKDF2', false, ['deriveKey']);
    return await subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
  } finally {
    pw.fill(0);
  }
}

/** Verschlüsselt den Text und gibt den Inhalt der Sicherungsdatei zurück. */
async function encrypt(plain, password) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const key = await deriveKey(password, salt, ITER, 'encrypt');
  const data = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain)));
  return JSON.stringify({ format: FORMAT, v: VERSION, kdf: KDF, iter: ITER, salt: toB64(salt), iv: toB64(iv), data: toB64(data) });
}

/** Entschlüsselt eine geprüfte Sicherung (siehe parseFile). Wirft bei falschem Passwort oder veränderter Datei. */
async function decrypt(box, password) {
  const key = await deriveKey(password, box.salt, box.iter, 'decrypt');
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data);
  return new TextDecoder('utf-8', { fatal: true }).decode(plain);
}

class BackupError extends Error {}

/** Erkennt das Format der Datei und prüft die Kopfdaten, bevor ein Passwort abgefragt wird. */
function parseFile(text) {
  let o;
  try { o = JSON.parse(text); } catch { throw new BackupError(MSG.invalid); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new BackupError(MSG.invalid);
  if (o.format === FORMAT) {
    if (Number.isInteger(o.v) && o.v > VERSION) throw new BackupError(MSG.newer);
    if (o.v !== VERSION || o.kdf !== KDF) throw new BackupError(MSG.invalid);
    if (!Number.isInteger(o.iter) || o.iter < ITER_MIN || o.iter > ITER_MAX) throw new BackupError(MSG.invalid);
    let salt, iv, data;
    try { salt = fromB64(o.salt); iv = fromB64(o.iv); data = fromB64(o.data); } catch { throw new BackupError(MSG.invalid); }
    // GCM hängt 16 Byte Prüfsumme an, kürzer kann keine echte Sicherung sein
    if (salt.length !== SALT_LEN || iv.length !== IV_LEN || data.length < 17) throw new BackupError(MSG.invalid);
    return { encrypted: true, iter: o.iter, salt, iv, data };
  }
  // Alte, unverschlüsselte Sicherung: der App-Zustand selbst
  if (!o.profile || !Array.isArray(o.history)) throw new BackupError(MSG.invalid);
  return { encrypted: false, state: o };
}

// ---------------- Passwort-Dialog ----------------

/**
 * Schlichter Dialog im App-Design. mode 'export': Passwort zweimal, 'import': einmal.
 * onSubmit(password, ui) wird mit dem Passwort aufgerufen; danach wird das Feld geleert.
 * Gibt ein Objekt mit Hilfsfunktionen zurück; der Dialog schließt sich über ui.close().
 */
function passwordDialog({ mode, title, text, action, busyText, onSubmit, onCancel }) {
  const exp = mode === 'export';
  const ac = exp ? 'new-password' : 'current-password';
  const dlg = document.createElement('div');
  dlg.className = 'sheet dlg';
  dlg.innerHTML = `<form class="sheet-card pw-card" role="dialog" aria-modal="true" aria-labelledby="pw-title" novalidate>
    <h3 id="pw-title">${title}</h3>
    <p class="muted small">${text}</p>
    <input type="text" name="username" autocomplete="username" value="boly-fit Sicherung" hidden readonly>
    <label class="pw-field">Passwort<input type="password" id="pw1" name="password" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" minlength="${MIN_PW}" required></label>
    ${exp ? `<p class="pw-tip small">Empfohlen: mindestens 12 Zeichen oder 4 Wörter.</p>` : ''}
    ${exp ? `<label class="pw-field">Passwort wiederholen<input type="password" id="pw2" name="password2" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" minlength="${MIN_PW}" required></label>` : ''}
    <button type="button" class="link" id="pw-show" aria-pressed="false">Passwort anzeigen</button>
    <p class="pw-note small">Ohne dieses Passwort lässt sich die Sicherung nicht wiederherstellen. Bewahre es sicher auf, z. B. im Schlüsselbund oder Passwort-Manager.</p>
    <p class="pw-msg small" id="pw-msg" role="alert" aria-live="assertive"></p>
    <div class="pw-actions" id="pw-actions">
      <button type="submit" class="btn primary" id="pw-ok">${action}</button>
      <button type="button" class="btn ghost" id="pw-cancel">Abbrechen</button>
    </div>
  </form>`;
  document.body.appendChild(dlg);
  const form = $('form', dlg);
  const msg = $('#pw-msg', dlg);
  let busy = false;
  let closed = false;

  const clear = () => dlg.querySelectorAll('#pw1, #pw2').forEach((i) => (i.value = ''));
  const ui = {
    dlg,
    error(t) { msg.textContent = t; msg.classList.add('err'); },
    status(t) { msg.textContent = t; msg.classList.remove('err'); },
    busy(on, t = '') {
      busy = on;
      dlg.querySelectorAll('button, input').forEach((el) => (el.disabled = on));
      form.setAttribute('aria-busy', String(on));
      if (on) ui.status(t);
    },
    close() {
      if (closed) return;
      closed = true;
      clear();
      document.removeEventListener('keydown', onKey);
      dlg.remove();
    },
  };
  const cancel = () => { if (busy) return; ui.close(); onCancel?.(); };
  const onKey = (e) => { if (e.key === 'Escape') cancel(); };
  document.addEventListener('keydown', onKey);

  $('#pw-show', dlg).onclick = (e) => {
    const show = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(show));
    e.currentTarget.textContent = show ? 'Passwort verbergen' : 'Passwort anzeigen';
    dlg.querySelectorAll('#pw1, #pw2').forEach((i) => (i.type = show ? 'text' : 'password'));
  };
  $('#pw-cancel', dlg).onclick = cancel;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const p1 = $('#pw1', dlg);
    const p2 = $('#pw2', dlg);
    if (!p1) return; // Schritt 2 des Exports: keine Eingabe mehr
    if (p1.value.length < MIN_PW) { ui.error(`Das Passwort braucht mindestens ${MIN_PW} Zeichen.`); p1.focus(); return; }
    if (p2 && p1.value !== p2.value) { ui.error('Die Passwörter stimmen nicht überein.'); p2.focus(); return; }
    let password = p1.value;
    clear(); // Feld sofort leeren, das Passwort lebt nur noch in dieser Funktion
    ui.busy(true, busyText);
    try {
      await onSubmit(password, ui);
    } finally {
      password = null;
      if (!closed) ui.busy(false);
    }
  };
  // Fokus ohne Verzögerung, solange die Nutzer-Geste noch gilt (öffnet auf dem iPhone die Tastatur)
  $('#pw1', dlg).focus();
  return ui;
}

// ---------------- Export ----------------

/** Gerätetyp für den Dateinamen. Den eigenen Gerätenamen („Mein iPhone“) gibt der Browser nicht heraus. */
function deviceType() {
  const ua = navigator.userAgent;
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Gerät';
}
// Lokales Datum (nicht UTC), damit eine Sicherung kurz nach Mitternacht das richtige Datum trägt
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const backupFile = () => `boly-fit-sicherung-${deviceType()}-${today()}.json`;
const markBackup = () => update((s) => (s.settings.lastBackup = new Date().toISOString()));

/**
 * Datei übers Teilen-Menü weitergeben (Dateien, iCloud Drive, AirDrop, Android-Teilen), sonst als Download.
 * Das Teilen-Menü ist eine lokale Funktion des Systems, die App sendet nichts an einen Server.
 * Gibt true zurück, wenn gesichert wurde, false bei Abbruch im Teilen-Menü.
 */
async function deliver(content, name) {
  let file = null;
  try { file = new File([content], name, { type: 'application/json' }); } catch { /* ältere Browser */ }
  if (file && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'boly-fit – Sicherung' });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false; // im Teilen-Menü abgebrochen
      // sonst (z. B. nicht erlaubt): weiter mit dem Download
    }
  }
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

/**
 * Sicherung exportieren: Passwort abfragen, verschlüsseln, dann teilen oder herunterladen.
 * Zwei Schritte, weil das Teilen-Menü einen frischen Fingertipp braucht (die Verschlüsselung dauert etwas).
 * Löst mit true auf, wenn gesichert wurde.
 */
export function exportBackup() {
  if (!canEncrypt()) { alert(MSG.noCrypto); return Promise.resolve(false); }
  return new Promise((resolve) => {
    passwordDialog({
      mode: 'export',
      title: 'Sicherung verschlüsseln',
      text: 'Die Sicherung wird mit einem Passwort verschlüsselt. Das Passwort wird nicht gespeichert, du gibst es beim Wiederherstellen wieder ein.',
      action: 'Verschlüsseln',
      busyText: 'Verschlüssele …',
      onCancel: () => resolve(false),
      onSubmit: async (password, ui) => {
        let content;
        try {
          content = await encrypt(JSON.stringify(get()), password);
        } catch {
          ui.error(MSG.failed);
          return;
        }
        // Schritt 2: verschlüsselte Datei weitergeben
        const name = backupFile();
        const form = $('form', ui.dlg);
        form.querySelectorAll('.pw-field, .pw-tip, #pw-show').forEach((el) => el.remove());
        $('#pw-title', ui.dlg).textContent = 'Sicherung ist verschlüsselt';
        $('p.muted', ui.dlg).textContent = 'Speichere die Datei jetzt, zum Beispiel in Dateien, iCloud Drive oder Google Drive, oder sende sie an ein anderes Gerät.';
        ui.status('');
        const ok = $('#pw-ok', ui.dlg);
        ok.type = 'button';
        ok.innerHTML = `${ICON.share}Sichern`;
        ok.onclick = async () => {
          ui.busy(true);
          let done = false;
          try { done = await deliver(content, name); } catch { ui.error(MSG.failed); }
          if (done) {
            markBackup(); // nur nach erfolgreichem Export
            content = null;
            ui.close();
            resolve(true);
          } else {
            ui.busy(false);
          }
        };
        $('#pw-cancel', ui.dlg).onclick = () => { content = null; ui.close(); resolve(false); };
      },
    });
  });
}

// ---------------- Import ----------------

// Alte Sicherungen sind nicht verschlüsselt und damit auch nicht gegen Veränderung geschützt.
const OLD_WARNING = 'Unverschlüsselte alte Sicherung – nur einlesen, wenn du sie selbst erstellt hast.';

/** Fragt nach und ersetzt die Daten. Gibt true zurück, wenn ersetzt und gespeichert wurde. */
const askReplace = (state, { old = false } = {}) => {
  if (!confirm(`${old ? `${OLD_WARNING}\n\n` : ''}Aktuelle Daten durch die Sicherung ersetzen?`)) return false;
  return replaceAll(state);
};

/** Sicherungsdatei einlesen (verschlüsselt oder alt). Löst mit true auf, wenn die Daten ersetzt wurden. */
export async function importBackup(file) {
  let parsed;
  try {
    if (file.size > MAX_FILE) throw new BackupError(MSG.invalid);
    parsed = parseFile(await file.text());
  } catch (e) {
    alert(e instanceof BackupError ? e.message : MSG.invalid);
    return false;
  }
  if (!parsed.encrypted) return askReplace(parsed.state, { old: true });
  if (!canEncrypt()) { alert(MSG.noCrypto); return false; }

  return new Promise((resolve) => {
    passwordDialog({
      mode: 'import',
      title: 'Sicherung öffnen',
      text: 'Diese Sicherung ist verschlüsselt. Gib das Passwort ein, mit dem du sie erstellt hast.',
      action: 'Öffnen',
      busyText: 'Entschlüssele …',
      onCancel: () => resolve(false),
      onSubmit: async (password, ui) => {
        let state;
        try {
          state = JSON.parse(await decrypt(parsed, password));
          if (!state || typeof state !== 'object' || !state.profile || !Array.isArray(state.history)) throw new Error();
        } catch {
          ui.error(MSG.wrong);
          setTimeout(() => $('#pw1', ui.dlg)?.focus());
          return;
        }
        ui.close();
        resolve(askReplace(state));
      },
    });
  });
}
