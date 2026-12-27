// Kalender-Datei (.ics, RFC 5545) für die Trainingstage – entsteht auf dem Gerät, wird nirgends hochgeladen.
// Ein wöchentlicher Termin an den gewählten Tagen, 30 Minuten, Erinnerung 15 Minuten vorher.
// Uhrzeit als „schwebende“ Ortszeit (ohne Zeitzone): Der Termin bleibt um 18:00, wo immer das Gerät ist.

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const enc = new TextEncoder();

const pad = (n) => String(n).padStart(2, '0');
const localStamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Text nach RFC 5545 3.3.11 escapen. */
const text = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Zeile nach höchstens 75 Oktetten falten (RFC 5545 3.1), ohne UTF-8-Zeichen zu zerteilen. */
function fold(line) {
  const out = [];
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; len = 0; }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** Erster Termin: der nächste gewählte Wochentag ab heute (heute nur, wenn die Uhrzeit noch kommt). */
function firstDate(days, time, now) {
  const [h, m] = time.split(':').map(Number);
  for (let k = 0; k < 8; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, h, m, 0, 0);
    if (days.includes(d.getDay()) && d > now) return d;
  }
  return null;
}

/**
 * Kalender-Datei als Text.
 * @param {{ days: number[], time: string, title: string, now?: Date, uid?: string }} o
 */
export function buildIcs({ days, time, title, now = new Date(), uid = crypto.randomUUID() }) {
  const sorted = [...new Set(days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const start = firstDate(sorted, time, now);
  if (!sorted.length || !start) return '';
  const end = new Date(start.getTime() + 30 * 60e3);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kettlebell Coach//Trainingstage//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}@kettlebell-coach`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${localStamp(start)}`,
    `DTEND:${localStamp(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${sorted.map((d) => BYDAY[d]).join(',')}`,
    `SUMMARY:${text(title)}`,
    `DESCRIPTION:${text('Dein Training mit Kettlebell Coach. Öffne die App, wenn es losgeht.')}`,
    'TRANSP:OPAQUE',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${text(title)}`,
    'TRIGGER:-PT15M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/**
 * Datei weitergeben: über das Teilen-Menü (iPhone: dort „Kalender“ bzw. die Datei öffnen),
 * sonst als Download. Gibt 'shared', 'download' oder 'cancel' zurück.
 */
export async function shareIcs(ics, name = 'kettlebell-training.ics') {
  const file = new File([ics], name, { type: 'text/calendar' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return 'shared';
    }
  } catch (e) {
    if (e?.name === 'AbortError') return 'cancel';
    // Teilen nicht möglich: weiter mit Download
  }
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'download';
}
