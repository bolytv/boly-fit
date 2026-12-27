// Erzeugt js/gate-config.js für die Passwort-Sperre (nur lokal, nicht Teil der App).
//
// Aufruf (das Passwort nie als Argument übergeben, es landet sonst im Shell-Verlauf):
//   node tools/make-gate.mjs > js/gate-config.js           fragt das Passwort zweimal verdeckt ab
//   printf %s "$PW" | node tools/make-gate.mjs > js/gate-config.js   liest es von stdin
//
// Ausgegeben wird nur ein Prüfwert: PBKDF2-SHA-256 mit zufälligem 16-Byte-Salt und 600 000 Iterationen,
// 32 Byte, Base64 – wie js/gate.js ihn im Browser per Web Crypto nachrechnet. Das Passwort selbst
// steht nirgends. Danach VERSION in sw.js erhöhen; alle Geräte fragen dann einmal neu.

import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { stdin, stderr, stdout, argv, exit } from 'node:process';

const ITER = 600000;
const MIN = 8;

if (argv.length > 2) {
  stderr.write('Bitte kein Passwort als Argument übergeben. Aufruf: node tools/make-gate.mjs > js/gate-config.js\n');
  exit(2);
}

/** Liest eine Zeile verdeckt vom Terminal. */
function askHidden(prompt) {
  return new Promise((resolve, reject) => {
    stderr.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let s = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stderr.write('\n');
          return resolve(s);
        }
        if (ch === '\u0003') { stdin.setRawMode(false); stderr.write('\n'); return reject(new Error('Abgebrochen.')); }
        if (ch === '\u007f' || ch === '\b') s = s.slice(0, -1);
        else s += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function readStdin() {
  const parts = [];
  for await (const c of stdin) parts.push(c);
  return Buffer.concat(parts).toString('utf8').replace(/\r?\n$/, '');
}

async function main() {
  let pw;
  if (stdin.isTTY) {
    pw = await askHidden('Neues Passwort: ');
    const again = await askHidden('Noch einmal: ');
    if (pw !== again) throw new Error('Die Passwörter stimmen nicht überein.');
  } else {
    pw = await readStdin();
  }
  if (pw.length < MIN) throw new Error(`Das Passwort braucht mindestens ${MIN} Zeichen.`);

  const salt = randomBytes(16);
  // NFC wie im Browser: gleiche Bytes für Umlaute auf allen Geräten
  const hash = pbkdf2Sync(Buffer.from(pw.normalize('NFC'), 'utf8'), salt, ITER, 32, 'sha256').toString('base64');
  const id = hash.slice(0, 12);

  stdout.write(`// Passwort-Sperre (siehe SECURITY.md). Erzeugt mit tools/make-gate.mjs – nicht von Hand ändern.
// Nur ein Prüfwert (PBKDF2-SHA-256), nicht das Passwort. Ändert sich id, fragen alle Geräte neu.
export const GATE = Object.freeze({
  id: '${id}',
  salt: '${salt.toString('base64')}',
  iter: ${ITER},
  hash: '${hash}',
});
`);
  stderr.write(`Fertig (id ${id}). Jetzt VERSION in sw.js erhöhen, committen und pushen.\n`);
}

main().catch((e) => { stderr.write(`${e.message}\n`); exit(1); });
