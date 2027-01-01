// Service Worker: macht die App offline-fähig.
// Bei jeder Änderung an App-Dateien VERSION erhöhen, damit Handys die neue Fassung laden.
const VERSION = 'boly-fit-v76';
// Bildercache (Laufzeit, v. a. die nachgeladenen Frauenbilder). Er bleibt über App-Updates erhalten.
// Notfall (SECURITY.md, „Notfallplan“): Generation erhöhen (boly-fit-img-2 …), dann leert activate ihn.
const IMG_CACHE = 'boly-fit-img-1';

const APP_FILES = [
  './',
  './index.html',
  './datenschutz.html',
  './manifest.webmanifest',
  './css/style.css',
  './audio/silence.mp3',
  './audio/tick.mp3',
  './audio/go.mp3',
  './audio/tap.mp3',
  './audio/end.mp3',
  './audio/cd-10.mp3',
  './audio/cd-15.mp3',
  './audio/cd-20.mp3',
  './audio/cd-25.mp3',
  './audio/cd-30.mp3',
  './audio/cd-35.mp3',
  './audio/cd-40.mp3',
  './audio/cd-45.mp3',
  './audio/cd-50.mp3',
  './audio/cd-60.mp3',
  './audio/cd-90.mp3',
  './audio/cd-120.mp3',
  './js/gate.js',
  './js/gate-config.js',
  './js/app.js',
  './js/version.js',
  './js/backup.js',
  './js/calendar.js',
  './js/store.js',
  './js/coach.js',
  './js/figure.js',
  './js/icons.js',
  './js/workout.js',
  './js/stats.js',
  './js/cycle.js',
  './js/player.js',
  './data/exercises.js',
  './data/poses.js',
  './data/images.js',
  './data/programs.js',
  './data/changelog.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  // Schriften (lokal, SIL Open Font License)
  './fonts/manrope-variable.woff2',
  './fonts/barlow-condensed-700.woff2',
  './fonts/barlow-condensed-800.woff2',
  './fonts/barlow-condensed-900.woff2',
  // Übungsbilder (siehe data/images.js)
  './img/exercises/deadlift-1.webp',
  './img/exercises/deadlift-2.webp',
  './img/exercises/goblet-squat-1.webp',
  './img/exercises/goblet-squat-2.webp',
  './img/exercises/swing-1.webp',
  './img/exercises/swing-2.webp',
  './img/exercises/one-arm-swing-1.webp',
  './img/exercises/one-arm-swing-2.webp',
  './img/exercises/clean-1.webp',
  './img/exercises/clean-2.webp',
  './img/exercises/press-1.webp',
  './img/exercises/press-2.webp',
  './img/exercises/cat-cow-1.webp',
  './img/exercises/cat-cow-2.webp',
  './img/exercises/floor-press-1.webp',
  './img/exercises/floor-press-2.webp',
  './img/exercises/getup-1.webp',
  './img/exercises/getup-2.webp',
  './img/exercises/getup-3.webp',
  './img/exercises/getup-4.webp',
  './img/exercises/getup-5.webp',
  './img/exercises/halo-1.webp',
  './img/exercises/halo-2.webp',
  './img/exercises/hip-flexor-stretch-1.webp',
  './img/exercises/hip-flexor-stretch-2.webp',
  './img/exercises/row-1.webp',
  './img/exercises/row-2.webp',
  './img/exercises/suitcase-carry-1.webp',
  './img/exercises/suitcase-carry-2.webp',
  './img/exercises/worlds-greatest-stretch-1.webp',
  './img/exercises/worlds-greatest-stretch-2.webp',
  './img/exercises/armbar-1.webp',
  './img/exercises/armbar-2.webp',
  './img/exercises/front-squat-1.webp',
  './img/exercises/front-squat-2.webp',
  './img/exercises/high-pull-1.webp',
  './img/exercises/high-pull-2.webp',
  './img/exercises/push-press-1.webp',
  './img/exercises/push-press-2.webp',
  './img/exercises/push-press-3.webp',
  './img/exercises/reverse-lunge-1.webp',
  './img/exercises/reverse-lunge-2.webp',
  './img/exercises/single-leg-deadlift-1.webp',
  './img/exercises/single-leg-deadlift-2.webp',
  './img/exercises/snatch-1.webp',
  './img/exercises/snatch-2.webp',
  './img/exercises/thruster-1.webp',
  './img/exercises/thruster-2.webp',
  './img/exercises/windmill-1.webp',
  './img/exercises/windmill-2.webp',
  './img/exercises/glute-bridge-1.webp',
  './img/exercises/glute-bridge-2.webp',
  './img/exercises/lateral-lunge-1.webp',
  './img/exercises/lateral-lunge-2.webp',
  './img/exercises/russian-twist-1.webp',
  './img/exercises/russian-twist-2.webp',
  './img/exercises/dead-bug-1.webp',
  './img/exercises/dead-bug-2.webp',
  './img/exercises/half-kneeling-press-1.webp',
  './img/exercises/half-kneeling-press-2.webp',
  './img/exercises/around-the-world-1.webp',
  './img/exercises/around-the-world-2.webp',
  './img/exercises/pushup-1.webp',
  './img/exercises/pushup-2.webp',
  './img/exercises/backpack-row-1.webp',
  './img/exercises/backpack-row-2.webp',
  './img/exercises/squat-1.webp',
  './img/exercises/squat-2.webp',
  './img/exercises/split-squat-1.webp',
  './img/exercises/split-squat-2.webp',
  './img/exercises/bridge-pack-1.webp',
  './img/exercises/bridge-pack-2.webp',
  './img/exercises/pike-pushup-1.webp',
  './img/exercises/pike-pushup-2.webp',
  './img/exercises/back-extension-1.webp',
  './img/exercises/back-extension-2.webp',
  './img/exercises/back-extension-temples-1.webp',
  './img/exercises/back-extension-temples-2.webp',
  './img/exercises/mountain-climber-1.webp',
  './img/exercises/mountain-climber-2.webp',
  './img/exercises/squat-thrust-1.webp',
  './img/exercises/squat-thrust-2.webp',
  './img/exercises/arm-circles-1.webp',
  './img/exercises/arm-circles-2.webp',
  './img/exercises/chest-stretch-1.webp',
  './img/exercises/chest-stretch-2.webp',
  './img/exercises/ytw-1.webp',
  './img/exercises/ytw-2.webp',
  './img/exercises/ytw-3.webp',
  './img/exercises/dead-bug-bw-1.webp',
  './img/exercises/dead-bug-bw-2.webp',
  './img/exercises/pushup-wall-1.webp',
  './img/exercises/pushup-wall-2.webp',
  './img/exercises/pushup-knee-1.webp',
  './img/exercises/pushup-knee-2.webp',
  './img/exercises/pushup-raised-1.webp',
  './img/exercises/pushup-raised-2.webp',
  './img/exercises/pushup-pack-1.webp',
  './img/exercises/pushup-pack-2.webp',
  './img/exercises/pushup-archer-1.webp',
  './img/exercises/pushup-archer-2.webp',
  './img/exercises/squat-pack-1.webp',
  './img/exercises/squat-pack-2.webp',
  './img/exercises/split-squat-pack-1.webp',
  './img/exercises/split-squat-pack-2.webp',
  './img/exercises/split-squat-wall-1.webp',
  './img/exercises/split-squat-wall-2.webp',
  './img/exercises/split-squat-wall-pack-1.webp',
  './img/exercises/split-squat-wall-pack-2.webp',
  './img/exercises/split-squat-skater-1.webp',
  './img/exercises/split-squat-skater-2.webp',
  './img/exercises/backpack-row-one-arm-1.webp',
  './img/exercises/backpack-row-one-arm-2.webp',
  './img/exercises/table-row-1.webp',
  './img/exercises/table-row-2.webp',
  './img/exercises/table-row-knees-1.webp',
  './img/exercises/table-row-knees-2.webp',
  './img/exercises/table-row-raised-1.webp',
  './img/exercises/table-row-raised-2.webp',
  './img/exercises/bridge-1.webp',
  './img/exercises/bridge-2.webp',
  './img/exercises/bridge-single-1.webp',
  './img/exercises/bridge-single-2.webp',
  './img/exercises/bridge-single-pack-1.webp',
  './img/exercises/bridge-single-pack-2.webp',
  './img/exercises/pike-pushup-raised-1.webp',
  './img/exercises/pike-pushup-raised-2.webp',
  './img/exercises/pike-pushup-wall-1.webp',
  './img/exercises/pike-pushup-wall-2.webp',
  './img/exercises/back-extension-superman-1.webp',
  './img/exercises/back-extension-superman-2.webp',
  './img/exercises/dead-stop-swing-1.webp',
  './img/exercises/dead-stop-swing-2.webp',
  './img/exercises/dead-stop-swing-3.webp',
  './img/exercises/kickstand-deadlift-1.webp',
  './img/exercises/kickstand-deadlift-2.webp',
  './img/exercises/rack-carry-1.webp',
  './img/exercises/rack-carry-2.webp',
  './img/exercises/overhead-carry-1.webp',
  './img/exercises/overhead-carry-2.webp',
  './img/exercises/half-getup-1.webp',
  './img/exercises/half-getup-2.webp',
  './img/exercises/half-getup-3.webp',
  './img/exercises/bulgarian-split-squat-1.webp',
  './img/exercises/bulgarian-split-squat-2.webp',
  './img/exercises/pi-breathing-1.webp',
  './img/exercises/pi-bridge-tilt-1.webp',
  './img/exercises/pi-bridge-tilt-2.webp',
  './img/exercises/pi-bridge-1.webp',
  './img/exercises/pi-bridge-2.webp',
  './img/exercises/pi-toe-tap-1.webp',
  './img/exercises/pi-toe-tap-2.webp',
  './img/exercises/pi-toe-tap-reach-1.webp',
  './img/exercises/pi-toe-tap-reach-2.webp',
  './img/exercises/pi-toe-tap-double-1.webp',
  './img/exercises/pi-toe-tap-double-2.webp',
  './img/exercises/pi-hundred-feet-1.webp',
  './img/exercises/pi-hundred-1.webp',
  './img/exercises/pi-hundred-long-1.webp',
  './img/exercises/pi-bridge-leg-1.webp',
  './img/exercises/pi-bridge-leg-2.webp',
  './img/exercises/pi-leg-circles-1.webp',
  './img/exercises/pi-leg-circles-2.webp',
  './img/exercises/pi-leg-circles-long-1.webp',
  './img/exercises/pi-leg-circles-long-2.webp',
  './img/exercises/pi-ring-bridge-1.webp',
  './img/exercises/pi-ring-bridge-2.webp',
  './img/exercises/pi-plank-1.webp',
  './img/exercises/pi-plank-knee-1.webp',
  './img/exercises/pi-plank-leg-1.webp',
  './img/exercises/pi-rest-1.webp',
  './img/exercises/pi-side-plank-1.webp',
  './img/exercises/pi-side-plank-knee-1.webp',
  './img/exercises/pi-swim-arms-1.webp',
  './img/exercises/pi-swim-arms-2.webp',
  './img/exercises/pi-swimming-1.webp',
  './img/exercises/pi-swimming-2.webp',
  './img/exercises/pi-swim-full-1.webp',
  './img/exercises/pi-swim-full-2.webp',
  './img/exercises/pi-clam-1.webp',
  './img/exercises/pi-clam-2.webp',
  './img/exercises/pi-clam-lift-1.webp',
  './img/exercises/pi-clam-lift-2.webp',
  './img/exercises/pi-band-clam-1.webp',
  './img/exercises/pi-band-clam-2.webp',
  './img/exercises/pi-side-kick-1.webp',
  './img/exercises/pi-side-kick-2.webp',
  './img/exercises/pi-side-kick-front-1.webp',
  './img/exercises/pi-side-kick-front-2.webp',
  './img/exercises/pi-ring-sidelift-1.webp',
  './img/exercises/pi-ring-sidelift-2.webp',
  './img/exercises/pi-rollback-1.webp',
  './img/exercises/pi-rollback-2.webp',
  './img/exercises/pi-ball-rollback-1.webp',
  './img/exercises/pi-ball-rollback-2.webp',
  './img/exercises/pi-roll-up-bent-1.webp',
  './img/exercises/pi-roll-up-bent-2.webp',
  './img/exercises/pi-open-book-1.webp',
  './img/exercises/pi-open-book-2.webp',
  './img/exercises/pi-twist-1.webp',
  './img/exercises/pi-twist-2.webp',
  './img/exercises/pi-spine-twist-1.webp',
  './img/exercises/pi-spine-twist-2.webp',
  './img/exercises/pi-roll-down-1.webp',
  './img/exercises/pi-roll-down-2.webp',
  './img/exercises/pi-roll-up-1.webp',
  './img/exercises/pi-roll-up-2.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(APP_FILES.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      // Alle anderen Caches gehen weg: alte App-Fassungen, Bildercaches anderer Generation und die
      // alten Namen (kb-coach-v…, kb-coach-img). Der Bildercache der aktuellen Generation bleibt (sonst wären
      // die nachgeladenen Frauenbilder nach jedem Update offline wieder weg); daraus fliegt nur, was es nicht
      // mehr gibt.
      const old = keys.filter((k) => k !== VERSION && k !== IMG_CACHE);
      await Promise.all(old.map((k) => caches.delete(k)));
      await pruneRuntime().catch(() => {});
      await self.clients.claim();
      // Einmalige Umstellung: Stände bis v7 laden nach einem Update nicht selbst neu
      // (das macht ab v8 js/app.js). Offene alte Seiten deshalb hier neu laden.
      if (old.some((k) => /^kb-coach-v[1-7]$/.test(k))) {
        const wins = await self.clients.matchAll({ type: 'window' });
        wins.forEach((c) => c.navigate(c.url).catch(() => {}));
      }
    }),
  );
});

// Nur diese Adressen landen im App-Cache (absolute URLs ohne Suchteil). Alles andere vom eigenen
// Ursprung (z. B. README.md, TASKS.md, Lizenztexte) wird nur aus dem Netz durchgereicht.
const APP_URLS = new Set(APP_FILES.map((u) => new URL(u, self.location).href));
// Übungsbilder (Mann und Frau) im Laufzeit-Cache: nur WebP direkt unter img/exercises/ bzw. img/exercises/w/
const IMG_DIR = new URL('./img/exercises/', self.location).pathname;
const IMG_PATH = /^(?:w\/)?[a-z0-9-]+\.webp$/;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const key = url.origin + url.pathname;

  // Übungsbilder: zuerst aus dem Precache dieser Version (der Bildercache darf ihn nie überdecken), dann aus
  // dem Bildercache, sonst laden und im Bildercache ablegen
  if (url.pathname.startsWith(IMG_DIR) && IMG_PATH.test(url.pathname.slice(IMG_DIR.length))) {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const app = await caches.open(VERSION);
        const hit = (await app.match(key)) || (await cache.match(key));
        if (hit) return hit;
        const res = await fetch(req);
        // Erst ablegen, dann antworten: Ist das Bild bei der App angekommen, liegt es auch offline bereit.
        if (res.ok && res.type === 'basic') await cache.put(key, res.clone()).catch(() => {});
        return res;
      }),
    );
    return;
  }

  // Audiodateien (stille Schleife, Signaltöne, Countdown-Spuren; Ton bei stummem iPhone): Safari fragt
  // Medien in Teilen an (Range) und spielt eine volle 200-Antwort aus dem Cache nicht ab. Aus dem
  // Precache deshalb den angefragten Teil als 206. Nur die festen Dateinamen unter audio/.
  if (/\/audio\/(silence|tick|go|tap|end|cd-\d{1,3})\.mp3$/.test(url.pathname)) {
    event.respondWith(mediaResponse(req));
    return;
  }

  // App-Dateien (APP_FILES): Cache zuerst, sonst Netz (und nachcachen)
  if (APP_URLS.has(key)) {
    event.respondWith(
      caches.match(key).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(key, copy));
          }
          return res;
        }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
      }),
    );
    return;
  }

  // Alles andere: nur Netz, nichts cachen. Offline fällt eine Navigation auf die App zurück.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('./index.html')));
  }
});

/**
 * Bildercache aufräumen: Welche Bilder es gibt, steht in data/images.js (IMAGES Mann, IMAGES_W
 * Frau; „'<id>': <Anzahl>,“). Die Datei kommt aus dem gerade installierten Precache. Gelöscht wird jeder
 * Eintrag, der dort nicht (mehr) vorkommt. Lässt sich die Liste nicht lesen, bleibt alles, wie es ist.
 */
async function pruneRuntime() {
  const res = await caches.match(new URL('./data/images.js', self.location).href);
  if (!res) return;
  const src = await res.text();
  const cut = src.indexOf('export const IMAGES_W');
  if (cut < 0) return;
  const valid = new Set();
  [[src.slice(0, cut), ''], [src.slice(cut), 'w/']].forEach(([part, sub]) => {
    for (const [, id, n] of part.matchAll(/'([a-z0-9-]+)':\s*(\d+)/g)) {
      for (let i = 1; i <= Number(n); i++) valid.add(new URL(`./img/exercises/${sub}${id}-${i}.webp`, self.location).href);
    }
  });
  if (valid.size < 50) return; // Liste offenbar nicht lesbar: nichts löschen
  const cache = await caches.open(IMG_CACHE);
  const keys = await cache.keys();
  await Promise.all(keys.filter((r) => !valid.has(r.url)).map((r) => cache.delete(r)));
}

/** Antwort für eine Mediendatei aus dem Precache, bei Range-Anfragen als 206 (Teilinhalt). */
async function mediaResponse(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (!hit) return fetch(req).catch(() => Response.error());
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!range) return hit;
  const buf = await hit.arrayBuffer();
  const size = buf.byteLength;
  let start = range[1] === '' ? Math.max(0, size - Number(range[2] || 0)) : Number(range[1]);
  let end = range[1] !== '' && range[2] !== '' ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (range[1] === '' && range[2] === '') { start = 0; end = size - 1; }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
