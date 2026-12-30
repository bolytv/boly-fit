import { POSES } from '../data/poses.js';
import { IMAGES, IMAGES_W } from '../data/images.js';
import { EXERCISES } from '../data/exercises.js';
import { get } from './store.js';

const line = (a, b, cls = '') =>
  a && b ? `<line class="${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>` : '';

function kettlebell([x, y]) {
  // Körper der Kettlebell + Griff darüber
  return `<g class="kb">
    <path class="kb-handle" d="M ${x - 7} ${y - 6} L ${x - 7} ${y - 14} Q ${x} ${y - 21} ${x + 7} ${y - 14} L ${x + 7} ${y - 6}"/>
    <circle cx="${x}" cy="${y + 1}" r="10.5"/>
  </g>`;
}

// Rucksack: abgerundetes Rechteck, um die Mitte gedreht (pk = [x, y, Winkel]).
function backpack([x, y, deg = 0]) {
  return `<g class="pack" transform="rotate(${deg} ${x} ${y})"><rect x="${x - 9}" y="${y - 12}" width="18" height="24" rx="5"/></g>`;
}

/** SVG-Strichfigur für eine Pose. */
export function poseSvg(poseId) {
  const p = Object.hasOwn(POSES, poseId) ? POSES[poseId] : null;
  if (!p) return '';
  const torso = p.spine
    ? `<path d="M ${p.hp[0]} ${p.hp[1]} Q ${p.spine[0]} ${p.spine[1]} ${p.s[0]} ${p.s[1]}"/>`
    : line(p.hp, p.s);
  const dx = p.h[0] - p.s[0];
  const dy = p.h[1] - p.s[1];
  const len = Math.hypot(dx, dy) || 1;
  const neckEnd = [p.h[0] - (dx / len) * 12, p.h[1] - (dy / len) * 12];
  return `<svg class="figure" viewBox="0 -14 200 224" aria-hidden="true">
    <line class="ground" x1="0" y1="206" x2="200" y2="206"/>
    ${p.wall !== undefined ? `<line class="wall" x1="${p.wall}" y1="-6" x2="${p.wall}" y2="206"/>` : ''}
    ${p.tbl ? `<line class="wall" x1="${p.tbl[0]}" y1="${p.tbl[2]}" x2="${p.tbl[1]}" y2="${p.tbl[2]}"/><line class="wall" x1="${p.tbl[1] - 4}" y1="${p.tbl[2]}" x2="${p.tbl[1] - 4}" y2="206"/>` : ''}
    ${p.box ? `<rect class="box" x="${p.box[0]}" y="${p.box[2]}" width="${p.box[1] - p.box[0]}" height="${206 - p.box[2]}" rx="2"/>` : ''}
    <g class="limbs back">${line(p.hp, p.k2)}${line(p.k2, p.f2)}${line(p.s, p.e2)}${line(p.e2, p.w2)}</g>
    <g class="limbs">
      ${torso}
      ${line(p.s, neckEnd)}
      ${line(p.hp, p.k)}${line(p.k, p.f)}
      ${p.kb ? kettlebell(p.kb) : ''}
      ${p.pk ? backpack(p.pk) : ''}
      ${line(p.s, p.e)}${line(p.e, p.w)}
    </g>
    <circle class="head" cx="${p.h[0]}" cy="${p.h[1]}" r="12"/>
  </svg>`;
}

// Bild-Schlüssel: Stufen-Übungen haben je Stufe eigene Bilder (ex.img, siehe exAt in js/workout.js).
const imgKey = (ex) => ex.img || ex.id;

// Trainingsmodell (Einstellung „Trainingsmodell“): Mann unter img/exercises/, Frau unter img/exercises/w/.
// Welche Bilder es gibt, steht in data/images.js – geprüft wird nur diese Liste, nie per Netz-Anfrage.
const MODELS = {
  m: { list: IMAGES, dir: 'img/exercises/' },
  w: { list: IMAGES_W, dir: 'img/exercises/w/' },
};

/**
 * Sind alle Frauenbilder da? Jede Übung mit Männerbildern hat gleich viele Frauenbilder, und jede
 * Pilates-Übung (auch jede Stufe mit eigenem Bild) hat beide. Erst dann zeigt die App die Auswahl
 * Mann/Frau; vorher gilt „Mann“, der gespeicherte Wert bleibt unberührt.
 */
let ready = null;
export function womanReady() {
  if (ready === null) {
    const pilates = EXERCISES.filter((e) => e.cat === 'pilates').flatMap((e) => [e.id, ...(e.levels ?? []).map((l) => l.img).filter(Boolean)]);
    ready = Object.entries(IMAGES).every(([k, n]) => IMAGES_W[k] === n)
      && pilates.every((k) => Object.hasOwn(IMAGES, k) && Object.hasOwn(IMAGES_W, k));
  }
  return ready;
}

/** Modell, das die App gerade zeigt: 'w' nur, wenn gewählt und alle Frauenbilder da sind. */
export const activeModel = () => (womanReady() && get().settings.model === 'w' ? 'w' : 'm');

/**
 * Bilder einer Übung: gewähltes Modell, sonst das andere, sonst null (Strichfigur). { n, base, alt }
 * alt: gleiche Bilder im anderen Modell (gleiche Anzahl) als Rückfall, wenn ein Bild offline fehlt.
 */
function images(ex) {
  const key = imgKey(ex);
  const order = activeModel() === 'w' ? ['w', 'm'] : ['m', 'w'];
  for (const [j, m] of order.entries()) {
    const { list, dir } = MODELS[m];
    if (!Object.hasOwn(list, key)) continue;
    const o = MODELS[order[1 - j]];
    const alt = j === 0 && o.list[key] === list[key] ? `${o.dir}${key}` : '';
    return { n: list[key], base: `${dir}${key}`, alt };
  }
  return null;
}
const hasImages = (ex) => !!images(ex);

/** Erstes Bild einer Übung im aktiven Modell (relative URL), ohne Bild ''. Für den Sperrbildschirm. */
export const firstImage = (ex) => { const img = images(ex); return img ? `${img.base}-1.webp` : ''; };

/** Anzahl der Positionen (Bilder) einer Übung. */
export const frameCount = (ex) => images(ex)?.n ?? ex.poses.length;

/** Einzelnes Bild (echtes KI-Bild falls vorhanden, sonst Strichfigur). */
export function frameHtml(ex, i) {
  const img = images(ex);
  if (img) {
    const alt = img.alt ? ` data-alt="${img.alt}-${i + 1}.webp"` : '';
    return `<img src="${img.base}-${i + 1}.webp" alt="${ex.name} – Position ${i + 1}" data-pose="${ex.poses[i] || ex.poses[0] || ''}"${alt} loading="lazy" decoding="async">`;
  }
  return poseSvg(ex.poses[i]);
}

/** Alle Bild-Adressen eines Modells (relativ), in der Reihenfolge von data/images.js. */
const modelUrls = (m) => Object.entries(MODELS[m].list)
  .flatMap(([key, n]) => Array.from({ length: n }, (_, i) => `${MODELS[m].dir}${key}-${i + 1}.webp`));

/**
 * Bilder offline verfügbar machen: sw.js precacht nur das Standardmodell (Mann). Ist „Frau“ gewählt,
 * lädt die App alle Bilder aus IMAGES_W vom eigenen Ursprung; der Service Worker legt sie im
 * Bildercache ab (boly-fit-img-<Generation>, bleibt bei App-Updates erhalten). Geladen wird nur, was noch fehlt,
 * höchstens 4 gleichzeitig, mit niedriger Priorität und nie während eines Trainings. Abgebrochene
 * Durchläufe (offline, Training gestartet) gehen beim nächsten Start, bei „online“ oder nach dem
 * Training weiter. Fortschritt: onImageStatus(cb) → { model, done, total, loading, offline }.
 */
const PARALLEL = 4;
let warming = null;
let status = null;
const listeners = new Set();
const emit = (s) => { status = s; listeners.forEach((cb) => cb(s)); };
const inWorkout = () => document.body.classList.contains('in-workout');
const cached = async (url) => !!(await caches.match(url));

/** Fortschritt beobachten (sofort mit dem letzten Stand). Gibt eine Abmelde-Funktion zurück. */
export function onImageStatus(cb) {
  listeners.add(cb);
  if (status) cb(status);
  else imageStatus();
  return () => listeners.delete(cb);
}

/** Wie viele Bilder des aktiven Modells liegen schon im Cache? (aktualisiert die Beobachter) */
export async function imageStatus() {
  if (!('caches' in window)) return null;
  if (warming) { if (status?.model === activeModel()) emit(status); return status; } // läuft gerade: letzten Stand melden
  const model = activeModel();
  const urls = modelUrls(model);
  const have = await Promise.all(urls.map(cached));
  const s = { model, done: have.filter(Boolean).length, total: urls.length, loading: !!warming, offline: !navigator.onLine };
  if (!warming) emit(s);
  return s;
}

export function warmModelImages() {
  if (warming) return warming;
  if (activeModel() !== 'w' || !('caches' in window) || !navigator.serviceWorker?.controller || inWorkout()) {
    if (listeners.size) imageStatus();
    return Promise.resolve();
  }
  warming = (async () => {
    const model = 'w';
    const urls = modelUrls(model);
    const missing = [];
    for (const u of urls) if (!(await cached(u))) missing.push(u);
    let done = urls.length - missing.length;
    let stop = false;
    const report = () => emit({ model, done, total: urls.length, loading: !stop && done < urls.length, offline: !navigator.onLine });
    report();
    const worker = async () => {
      while (missing.length && !stop) {
        if (activeModel() !== model || inWorkout() || !navigator.onLine) { stop = true; break; }
        const url = missing.shift();
        try {
          const res = await fetch(url, { priority: 'low' });
          if (!res.ok) continue;
          await res.arrayBuffer(); // ganz laden; der Service Worker hat die Antwort da schon abgelegt
          if (await cached(url)) { done++; report(); }
        } catch {
          stop = true; // offline oder Netzfehler: später weiter
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  })().finally(() => { warming = null; imageStatus(); });
  return warming;
}

// Wieder online, App wieder sichtbar oder Training vorbei: fehlende Bilder nachladen.
addEventListener('online', () => warmModelImages());
addEventListener('offline', () => { if (listeners.size) imageStatus(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') warmModelImages(); });
// Neuer Service Worker: Er übernimmt schon, bevor sein activate die alten Caches gelöscht hat. Deshalb kurz warten,
// sonst zählten Bilder im gleich gelöschten Bildercache noch als vorhanden (z. B. nach neuer Generation).
navigator.serviceWorker?.addEventListener('controllerchange', () => setTimeout(warmModelImages, 3000));
let wasInWorkout = false;
new MutationObserver(() => {
  const now = inWorkout();
  if (wasInWorkout && !now) warmModelImages();
  wasInWorkout = now;
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// Bild lädt nicht (z. B. offline und nicht im Cache): zuerst das andere Modell (data-alt, beim Mann im
// Precache), sonst Strichfigur statt kaputtem Bild.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.pose) return;
  if (img.dataset.alt) {
    const alt = img.dataset.alt;
    delete img.dataset.alt;
    img.src = alt;
    return;
  }
  img.closest('.visual')?.classList.remove('photo');
  img.outerHTML = poseSvg(img.dataset.pose);
}, true);

/**
 * Animierte Darstellung: wechselt zwischen allen Positionen.
 * Die Animation wird über startVisuals() im DOM gestartet.
 */
export function visualHtml(ex, { size = 'md', animate = true } = {}) {
  const n = frameCount(ex);
  const frames = Array.from({ length: n }, (_, i) =>
    `<div class="frame${i === 0 ? ' on' : ''}">${frameHtml(ex, i)}</div>`).join('');
  const photo = hasImages(ex) ? ' photo' : '';
  const placeholder = photo ? '' : '<span class="ph-badge">Platzhalter</span>';
  return `<div class="visual ${size}${photo}" ${animate && n > 1 ? 'data-animate' : ''}>${frames}${placeholder}</div>`;
}

/** Statischer Bildstreifen aller Positionen (für die Übungs-Detailseite). */
export function filmstripHtml(ex) {
  const n = frameCount(ex);
  const photo = hasImages(ex) ? ' photo' : '';
  return `<div class="filmstrip">${Array.from({ length: n }, (_, i) =>
    `<figure><div class="visual sm${photo}">${frameHtml(ex, i)}</div><figcaption>${i + 1}</figcaption></figure>`).join('')}</div>`;
}

let timer = null;
const step = (v) => {
  const frames = v.querySelectorAll('.frame');
  const cur = [...frames].findIndex((f) => f.classList.contains('on'));
  frames[cur]?.classList.remove('on');
  frames[(cur + 1) % frames.length]?.classList.add('on');
};
const tapRoots = new WeakSet();

export function startVisuals(root = document) {
  clearInterval(timer);
  // Weniger Bewegung (Systemeinstellung): kein automatischer Bildwechsel, nächstes Bild per Tippen
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (!tapRoots.has(root)) {
      tapRoots.add(root);
      root.addEventListener('click', (e) => { const v = e.target.closest?.('.visual[data-animate]'); if (v) step(v); });
    }
    return;
  }
  timer = setInterval(() => root.querySelectorAll('.visual[data-animate]').forEach(step), 1100);
}
