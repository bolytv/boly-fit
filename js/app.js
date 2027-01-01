import { EXERCISES, EX, CATEGORIES, PACK_HINT, GEAR, EQUIP, MUSCLES, MUSCLE } from '../data/exercises.js';
import { PROGRAMS, PROGRAM, WARMUP, COOLDOWN, WARMUP_BW, COOLDOWN_BW } from '../data/programs.js';
import { visualHtml, filmstripHtml, startVisuals, warmModelImages, womanReady, onImageStatus, imageStatus } from './figure.js';
import { get, update, save, exState, bells, hasBells, programProgress, resetAll, loadLive, clearLive } from './store.js';
import { sideText, estimateMinutes, estimateParts, targetFor, weightFor, warmupSet, exAt, levelOf, fitWorkout, forWeek, planWeek, equipNote, blockLevelOf, secondsFor, equipOk, altFor, levelNote,
  adjustWorkout, droppedInShort, rampFor, atTop, variantFor, focusOf } from './workout.js';
import { weekGoal, deloadOffer, deloadActive, deloadDaysLeft, acceptDeload, declineDeload, endDeload } from './cycle.js';
import { planSummary, recommend, REASON, REASON_AGAIN, exerciseSeries, bests, trained } from './stats.js';
import { startWorkout, TIP_SESSIONS } from './player.js';
import * as coach from './coach.js';
import { ICON } from './icons.js';
import { exportBackup, importBackup } from './backup.js';
import { buildIcs, shareIcs } from './calendar.js';
import { versionLabel, buildNumber } from './version.js';
import { CHANGELOG } from '../data/changelog.js';

// Schutz vor Einbetten (Clickjacking): Läuft die App in einem Rahmen (iframe) einer anderen Seite,
// zeigt sie ihren Inhalt nicht an. Bis hierher ist die Seite per CSS unsichtbar (html ohne .app-ok).
const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();
if (framed) {
  const p = document.createElement('p');
  p.className = 'framed';
  p.textContent = 'boly-fit lässt sich nur direkt öffnen, nicht eingebettet in eine andere Seite.';
  document.body.replaceChildren(p);
}
document.documentElement.classList.add('app-ok');

const $ = (s, r = document) => r.querySelector(s);
const view = () => $('#view');
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const GOALS = [
  ['technik', 'Technik lernen'],
  ['kraft', 'Kraft'],
  ['kondition', 'Kondition / Fettabbau'],
  ['mobil', 'Beweglichkeit / Rücken'],
];
const kg = (w) => (w ? `${String(w).replace('.', ',')} kg` : 'ohne Kettlebell');
/** Gewicht einer Übung als Text: Übungen ohne Kettlebell heißen „Körpergewicht“, sonst kg bzw. „ohne Kettlebell“. */
const loadTxt = (exId, w) => (EX[exId]?.load === 'none' ? 'Körpergewicht' : kg(w));
/** Gewicht eines Verlaufseintrags: bei Wechsel innerhalb der Übung alle Gewichte in Satzreihenfolge („12 / 16 kg“). */
const entryKg = (en) => {
  const ws = Array.isArray(en.setWeights) ? [...new Set(en.setWeights)] : [];
  return ws.length > 1 ? `${ws.map((w) => (w ? String(w).replace('.', ',') : 'ohne')).join(' / ')} kg` : null;
};
const dateStr = (iso) => new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
const mins = (s) => `${Math.round(s / 60)} min`;
// Stufe als Text (Index → „Stufe 3“)
const stufe = (lv) => `Stufe ${lv + 1}`;
const gearName = (id) => GEAR.find((g) => g.id === id)?.name ?? '';
/** „Ohne Rucksack“, „Ohne stabilen Tisch“, „Braucht Rucksack oder Bank oder Stuhl“ – needs: Alternativen aus EQUIP (acc: Akkusativ). */
const equipNames = (needs, lead) => `${lead} ${needs.map((id) => { const x = EQUIP.find((q) => q.id === id); return x?.acc ?? x?.name ?? id; }).join(' oder ')}`;
const MODEL_OPTS = [['m', 'Mann'], ['w', 'Frau']];

/** Auswahl „Trainingsmodell: Mann · Frau“ (nur unter Mehr). Erst sichtbar, wenn alle Frauenbilder da sind. */
function modelHtml() {
  if (!womanReady()) return '';
  const cur = get().settings.model;
  return `<div class="seg two" id="model" role="group" aria-label="Trainingsmodell">${MODEL_OPTS.map(([k, t]) => `<button data-model="${k}" class="${cur === k ? 'on' : ''}" aria-pressed="${cur === k}">${t}</button>`).join('')}</div>`;
}

/** Stand „Bilder offline“ unter Mehr › Trainingsmodell (js/figure.js meldet jeden Fortschritt). */
function showImageStatus({ model, done, total, loading, offline }) {
  const el = $('#img-status');
  if (!el) return;
  if (model !== 'w') { el.textContent = ''; $('#img-load').hidden = true; return; } // Mann: Bilder im Precache, nichts zu laden
  const full = done >= total;
  el.textContent = full ? `Alle ${total} Bilder offline verfügbar.`
    : `Bilder offline: ${done} von ${total}${loading ? ' …' : offline ? '. Der Rest lädt, sobald du wieder online bist.' : '.'}`;
  $('#img-load').hidden = full || loading || offline;
}
let imageStatusBound = false;

function bindModel(root = document, onChange = null) {
  if (!$('#model', root)) return;
  $('#model', root).onclick = (e) => {
    const b = e.target.closest('[data-model]');
    if (!b) return;
    update((s) => (s.settings.model = b.dataset.model));
    $('#model', root).querySelectorAll('[data-model]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    warmModelImages();
    onChange?.();
  };
}

/**
 * Equipment als Chips (an/aus). all: Karte „Mein Equipment“ unter Mehr mit allem aus EQUIP und GEAR;
 * sonst nur die Pilates-Hilfsmittel (Einrichtung). Fehlt etwas, ersetzt der Trainer Übungen bzw. Stufen
 * (forWeek, levelOf in js/workout.js) oder zeigt einen Hinweis (Matte, Handtuch).
 */
function gearHtml(all = false) {
  const { gear, equip } = get().profile;
  const chip = (kind, id, name, on) => `<button class="chip ${on ? 'on' : ''}" data-${kind}="${id}" aria-pressed="${on}">${name}</button>`;
  return `<div class="chips" id="gear" role="group" aria-label="${all ? 'Mein Equipment' : 'Pilates-Hilfsmittel'}">${all ? EQUIP.map((x) => chip('equip', x.id, x.name, equip.includes(x.id))).join('') : ''}${GEAR.map((x) => chip('gear', x.id, x.name, gear.includes(x.id))).join('')}</div>`;
}

// Kettlebell-Erfahrung (Einrichtung, Kettlebell-Abfrage, Mehr): deckelt die Startgewichte (defaultWeight in js/store.js)
const XP_OPTS = [['keine', 'keine'], ['etwas', 'etwas'], ['viel', 'viel']];

function xpHtml() {
  const cur = get().profile.experience;
  return `<div class="field xp">Kettlebell-Erfahrung
    <div class="seg" id="xp" role="group" aria-label="Kettlebell-Erfahrung">${XP_OPTS.map(([k, t]) => `<button data-xp="${k}" class="${cur === k ? 'on' : ''}" aria-pressed="${cur === k}">${t}</button>`).join('')}</div>
    <small class="muted">Danach richten sich die Startgewichte neuer Übungen. Ohne Erfahrung startest du vorsichtig, nach dem ersten Satz fragt der Trainer, ob das Gewicht passt.</small></div>`;
}

function bindXp(root = document) {
  const el = $('#xp', root);
  if (!el) return;
  el.onclick = (e) => {
    const b = e.target.closest('[data-xp]');
    if (!b) return;
    update((s) => (s.profile.experience = b.dataset.xp));
    el.querySelectorAll('[data-xp]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  };
}

function bindGear(root = document) {
  $('#gear', root).onclick = (e) => {
    const b = e.target.closest('[data-gear], [data-equip]');
    if (!b) return;
    const key = b.dataset.gear ? 'gear' : 'equip';
    const id = b.dataset[key];
    update((s) => (s.profile[key] = s.profile[key].includes(id) ? s.profile[key].filter((x) => x !== id) : [...s.profile[key], id]));
    const on = get().profile[key].includes(id);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  };
}

// ---------------- Router ----------------

const routes = {
  heute: renderToday,
  plaene: renderPrograms,
  plan: renderProgram,
  uebungen: renderExercises,
  uebung: renderExercise,
  verlauf: renderHistory,
  einstellungen: renderSettings,
  start: renderSetup,
};

function route() {
  if (framed) return;
  const st = get();
  let [name, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  if (!st.profile.onboarded && name !== 'start') return (location.hash = '#/start');
  // Einrichtung nur für neue Nutzer: Ein (fremder) Link auf #/start darf eingerichtete Stände nicht zurücksetzen.
  if (st.profile.onboarded && name === 'start') return (location.hash = '#/heute');
  if (!Object.hasOwn(routes, name)) name = 'heute';
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name || (name === 'plan' && a.dataset.tab === 'plaene') || (name === 'uebung' && a.dataset.tab === 'uebungen')));
  document.body.classList.toggle('no-tabs', name === 'start');
  routes[name](...args.map((a) => { try { return decodeURIComponent(a); } catch { return ''; } }));
  startVisuals(view());
  window.scrollTo(0, 0);
}

let inAppNav = 0; // Seitenwechsel innerhalb der App (für den Zurück-Link)
window.addEventListener('hashchange', () => { inAppNav++; route(); });

// ---------------- Hilfen ----------------

function nextWorkout(pid) {
  const p = Object.hasOwn(PROGRAM, pid) && PROGRAM[pid];
  const pr = programProgress(pid);
  const index = pr.done % p.workouts.length;
  return { program: p, workout: forWeek(p.workouts[index], planWeek(p, pr.done)), index };
}

// Blöcke, die es nur in bestimmten Planwochen gibt (fromWeek / toWeek)
const weekTxt = (b) => (b.fromWeek ? ` · ab Woche ${b.fromWeek}` : b.toWeek ? ` · Woche 1–${b.toWeek}` : '');

// Aufwärmen und Cool-down: Übungen zum Aufklappen
const EXTRA = {
  warmup: { title: 'Aufwärmen', list: WARMUP },
  cooldown: { title: 'Cool-down', list: COOLDOWN },
};

/** Zeitübung in zwei Richtungen (turns): „15 s linksherum · 15 s rechtsherum“, sonst ''. */
function turnsSub(b) {
  const t = b.turns && EX[b.ex].turns;
  if (t?.length !== 2) return '';
  const half = Math.ceil(secondsFor(b) / 2);
  return t.map((x) => `${half} s ${x.name.toLowerCase()}`).join(' · ');
}

function extraBlock(b, workout) {
  const { title } = EXTRA[b.type];
  const base = b.list ?? EXTRA[b.type].list; // eigener Ablauf, z. B. im Körpergewicht-Plan
  // Am Ende des Aufwärmens: Aufwärmsatz der ersten Hauptübung
  const ws = b.type === 'warmup' && warmupSet(workout);
  const list = ws ? [...base, ws] : base;
  const min = Math.round(estimateParts({ blocks: list.map((x) => ({ ...x, section: title })) })[title] / 60);
  const items = list.map((x) => {
    const e = EX[x.ex].levels ? exAt(x.ex, x.level ?? levelOf(x.ex)) : EX[x.ex];
    const what = e.levels ? (x.level < levelOf(x.ex) ? 'eine Stufe leichter' : stufe(e.level)) : x.weight ? kg(x.weight) : 'ohne Kettlebell';
    const sub = x.type === 'warmset'
      ? `Aufwärmsatz · ${x.reps} Wdh.${e.unilateral ? ' je Seite' : ''} · ${what}`
      : turnsSub(x) || `${x.seconds} s${x.sides ? ' je Seite' : ''}`;
    return `<li><a href="#/uebung/${x.ex}" class="thumb">${visualHtml(e, { size: 'xs' })}</a>
      <div><b>${e.name}</b><br><small>${sub}</small></div></li>`;
  }).join('');
  return `<li class="blk"><details><summary><span class="thumb icon">${ICON.flame}</span>
    <div><b>${title}</b><br><small>${list.length} Übungen · ca. ${min} min</small></div></summary>
    <ul class="blocks sub">${items}</ul></details></li>`;
}

/** Übungen eines Blocks (Intervall, Zirkel, Supersatz: alle, sonst die eine). */
const blockExIds = (b) => (b.exercises ?? b.items?.map((i) => i.ex) ?? (b.ex ? [b.ex] : []));

// Hinweis, wenn fitWorkout einen Block gekürzt hat
const shortTxt = (b, unit) => (b.less ? ` · gekürzt um ${b.less === 1 ? `eine ${unit}` : `${b.less} ${unit}n`}, damit das Training kurz bleibt` : '');

function blockSummary(b) {
  if (b.type === 'rest') return { title: 'Pause', sub: `${b.seconds} s` };
  if (b.type === 'interval') return { title: b.name, sub: `${b.rounds} × ${b.work} s Arbeit / ${b.rest} s Pause · ${b.exercises.map((e) => exAt(e, blockLevelOf(b, e)).name).join(' ↔ ')}`,
    hint: [b.exercises.some((e) => EX[e].levels) && 'Höchstens die mittlere Stufe', !b.bw && b.exercises.some((e) => EX[e].load !== 'none') && 'Kettlebell eine leichter als in den Sätzen'].filter(Boolean).join(' · '), ex: b.exercises[0] };
  if (b.type === 'circuit') return { title: `Zirkel · ${b.rounds} Runden`, sub: b.items.map((i) => `${i.reps ?? i.seconds + ' s'} ${EX[i.ex].name}`).join(', '), ex: b.items[0].ex };
  if (b.type === 'pair') {
    // Supersatz: je Übung aktuelles Ziel und Stufe
    const parts = b.items.map((it) => {
      const e = exAt(it.ex);
      const reps = targetFor({ type: 'sets', ex: it.ex, reps: it.reps });
      return `${reps}${e.unilateral ? ' je Seite' : ''} ${e.name}${e.levels ? ` (${stufe(e.level)})` : ''}`;
    });
    return { title: `${b.name} · ${b.rounds - (b.less ?? 0)} Runden${b.intervall ? ', kurze Pausen' : ''}`, sub: parts.join(' ↔ '),
      hint: `Ziel ${b.items.map((it) => `${it.reps[0]}–${it.reps[1]}`).join(' / ')} Wdh.${shortTxt(b, 'Runde')}`, ex: b.items[0].ex };
  }
  const ex = exAt(b.ex, b.level ?? levelOf(b.ex));
  const w = weightFor(b);
  const wTxt = w ? ` · ${kg(w)}` : ex.levels ? ` · ${stufe(ex.level)}` : ex.bodyweightStart ? ' · ohne Kettlebell' : '';
  // Gewicht bzw. Stufe steht rechts in der Zeile (load), der Rest in der Unterzeile (sub)
  const load = w ? kg(w) : ex.levels ? stufe(ex.level) : '';
  const wSub = load ? '' : wTxt;
  const side = ex.unilateral ? ' pro Seite' : '';
  // Schwerste Kettlebell bzw. höchste Stufe und oberes Ziel erreicht: kurze Empfehlung für eine Variante
  const vTxt = atTop(b) ? ` · Variante: ${variantFor(b.ex, b.type).short}` : '';
  // Zwischenstufe: welche Sätze (Leitern, Minuten) mit welcher Kettlebell
  const n = b.type === 'sets' ? b.sets : b.type === 'emom' ? b.minutes : b.type === 'ladder' ? targetFor(b) - (b.less ?? 0) : 0;
  const ramp = rampFor(b, n);
  if (ramp) {
    const rest = n - ramp.heavy;
    const rTxt = `Zwischenstufe ${ramp.stage} von 2 zu ${kg(ramp.to)}`;
    if (b.type === 'sets') return { title: ex.name, sub: `${ramp.heavy} × ${ramp.reps} Wdh.${side} mit ${kg(ramp.to)}${rest ? `, ${rest} × ${targetFor(b)} mit ${kg(w)}` : ''}`, hint: `${rTxt} · Ziel ${b.reps[0]}–${b.reps[1]}`, ex: b.ex };
    if (b.type === 'ladder') return { title: ex.name, sub: `${n} Leitern (${b.rungs.join('-')})${side}: ${ramp.heavy} mit ${kg(ramp.to)}${rest ? `, ${rest} mit ${kg(w)}` : ''}`, hint: `${rTxt}${shortTxt(b, 'Leiter')}`, ex: b.ex };
    return { title: `${ex.name} – EMOM`, sub: `${ramp.heavy} min je ${ramp.reps} Wdh. mit ${kg(ramp.to)}${rest ? `, ${rest} min je ${targetFor(b)} mit ${kg(w)}` : ''}`, hint: rTxt, ex: b.ex };
  }
  if (b.type === 'sets') return { title: ex.name, sub: `${b.sets} × ${targetFor(b)} Wdh.${side}${wSub}`, load, hint: `Ziel ${b.reps[0]}–${b.reps[1]}${vTxt}`, ex: b.ex };
  if (b.type === 'ladder') return { title: ex.name, sub: `${targetFor(b) - (b.less ?? 0)} Leitern (${b.rungs.join('-')})${side}${wSub}`, load, hint: `Ziel ${b.ladders[0]}–${b.ladders[1]} Leitern${shortTxt(b, 'Leiter')}${vTxt}`, ex: b.ex };
  if (b.type === 'emom') return { title: `${ex.name} – EMOM`, sub: `${b.minutes} min, jede Minute ${targetFor(b)} Wdh.${wSub}`, load, hint: `Ziel ${b.reps[0]}–${b.reps[1]}${vTxt}`, ex: b.ex };
  if (b.type === 'timed') return { title: ex.name, sub: `${b.rounds > 1 ? b.rounds + ' × ' : ''}${turnsSub(b) || `${secondsFor(b)} s`}${b.sides ? ' pro Seite' : ''}${wSub}`, load,
    hint: b.range ? `Ziel ${b.range[0]}–${b.range[1]} s` : '', ex: b.ex };
  return { title: b.type, sub: '' };
}

function workoutList(workout, showHints = false) {
  const warm = get().settings.warmup;
  workout = fitWorkout(workout); // auf hohen Stufen ggf. gekürzt (maxTraining)
  return `<ul class="blocks">${workout.blocks.map((b) => {
    if (b.type === 'warmup' && !warm) return ''; // Aufwärmen in den Einstellungen ausgeschaltet
    if (EXTRA[b.type]) return extraBlock(b, workout);
    const s = blockSummary(b);
    const pic = s.ex ? `<a href="#/uebung/${s.ex}" class="thumb">${visualHtml(exAt(s.ex), { size: 'xs' })}</a>` : `<span class="thumb icon">${b.type === 'rest' ? ICON.pause : ICON.flame}</span>`;
    const hint = `${s.hint ?? ''}${weekTxt(b)}`.replace(/^ · /, '');
    // Ersatz bzw. leichtere Stufe wegen fehlenden Equipments: immer sichtbar („ohne Rucksack: statt Stufe 3“)
    const eq = [...new Set(blockExIds(b).map((id) => equipNote(b, id)).filter(Boolean))].join(' · ');
    return `<li>${pic}<div><b>${s.title}</b><br><small>${s.sub}</small>${eq ? `<br><small class="muted eq">${eq}</small>` : ''}${showHints && hint ? `<br><small class="muted">${hint}</small>` : ''}</div>${s.load ? `<span class="load">${s.load}</span>` : ''}</li>`;
  }).join('')}</ul>`;
}

/** Zeile „Schwerpunkt: Po/Hüfte · Beine · Rücken“ (Hauptmuskeln im Haupttraining, siehe focusOf). */
function focusHtml(workout) {
  const f = focusOf(workout);
  return f.length ? `<p class="focus muted small">Schwerpunkt: ${f.map((g) => MUSCLE[g]).join(' · ')}</p>` : '';
}

/** Entlastungswoche gilt für alle Pläne außer der Mobilitäts-Einheit. */
const deloadFor = (pid) => pid !== 'mobilitaet' && deloadActive();

/**
 * Training starten. Vorher (abschaltbar, nicht bei der Mobilitäts-Einheit) der Kurzcheck:
 * „Wie fühlst du dich? fit · normal · müde“ und „Wenig Zeit“. Ohne Antwort gilt normal.
 * Bei „müde“ oder „Wenig Zeit“ startet die Kurzfassung (adjustWorkout in workout.js).
 */
function begin(pid, wIndex) {
  if (!bellsReady(pid)) return askBells(pid, () => begin(pid, wIndex)); // Kettlebell-Plan ohne Kettlebell
  const program = Object.hasOwn(PROGRAM, pid) && PROGRAM[pid];
  const week = planWeek(program, programProgress(pid).done);
  const base = forWeek(program.workouts[wIndex], week);
  const deload = deloadFor(pid);
  // ein neues Training ersetzt einen alten Zwischenstand (erst beim Start, nicht schon beim Kurzcheck)
  const go = ({ feel, short = false } = {}) => clearLive() || startWorkout({
    program, workout: adjustWorkout(base, { short, deload }), mode: { short, deload, feel }, ref: { wIndex, week },
    onExit: () => { route(); applyUpdate(); },
  });
  if (!get().settings.check || pid === 'mobilitaet') return go();
  quickCheck(base, deload, go);
}

/** Unterbrochenes Training fortsetzen (Zwischenstand aus store.js, schon geprüft). */
function resumeLive(live) {
  const program = PROGRAM[live.programId];
  const base = forWeek(program.workouts[live.wIndex], live.week);
  startWorkout({
    program, workout: adjustWorkout(base, live.mode), mode: live.mode, ref: { wIndex: live.wIndex, week: live.week }, resume: live,
    onExit: () => { route(); applyUpdate(); },
  });
}

/** Schlichte Karte „Training von 18:05 fortsetzen · Verwerfen“, solange es einen Zwischenstand von heute gibt. */
function resumeHtml(live) {
  if (!live) return '';
  const time = new Date(live.begun).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const w = PROGRAM[live.programId].workouts[live.wIndex];
  return `<section class="card resume">
    <p><b>Training von ${time} fortsetzen</b><br><span class="muted small">${w.name}${live.end ? ' · fertig, noch nicht gespeichert' : ''}</span></p>
    <div class="pl-row"><button class="btn primary small" id="resume">Fortsetzen</button><button class="btn ghost small" id="resume-drop">Verwerfen</button></div>
  </section>`;
}

/** Kettlebell-Plan? Alle Pläne außer Körpergewicht, Pilates (bw) und Mobilität (kbOptional). */
const kbPlan = (pid) => Object.hasOwn(PROGRAM, pid) && !PROGRAM[pid].bw && !PROGRAM[pid].kbOptional;
/** Kann der Plan so starten? Kettlebell-Pläne brauchen mindestens eine eingetragene Kettlebell. */
const bellsReady = (pid) => !kbPlan(pid) || hasBells();

/**
 * Noch keine Kettlebell eingetragen (Start ohne Kettlebell oder alle entfernt), aber ein Kettlebell-Plan
 * soll aktiv werden oder starten: erst kurz nach den Kettlebells fragen, dann geht es weiter (then).
 */
function askBells(pid, then) {
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-card kb-ask" role="dialog" aria-labelledby="kb-title">
    <h3 id="kb-title">Welche Kettlebells hast du?</h3>
    <p class="muted small">„${PROGRAM[pid].short}“ ist ein Kettlebell-Plan. Trag deine Kettlebells ein, dann wählt der Trainer passende Startgewichte.</p>
    <div id="kb-bells"></div>
    ${xpHtml()}
    <button class="btn primary xl" id="kb-go" disabled>Weiter</button>
    <button class="link" id="kb-cancel">Abbrechen</button>
  </div>`;
  document.body.appendChild(dlg);
  const go = $('#kb-go', dlg);
  bellEditor($('#kb-bells', dlg), () => (go.disabled = !hasBells()));
  bindXp(dlg);
  const close = () => dlg.remove();
  dlg.onclick = (e) => {
    if (e.target === dlg || e.target.closest('#kb-cancel')) return close();
    if (e.target.closest('#kb-go') && hasBells()) { close(); then(); }
  };
}

const whenBells = (pid, then) => (bellsReady(pid) ? then() : askBells(pid, then));

/** Kurzcheck als Bottom-Sheet: schlicht, eine Zeile Info zur Dauer, „Los geht's“ startet sofort. */
function quickCheck(base, deload, go) {
  let feel = 'normal';
  let lowTime = false;
  const dropped = droppedInShort(base);
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-card check" role="dialog" aria-labelledby="check-title">
    <h3 id="check-title">Wie fühlst du dich?</h3>
    <div class="check-row">
      <div class="seg" id="feel">${[['fit', 'fit'], ['normal', 'normal'], ['muede', 'müde']].map(([k, t]) => `<button data-f="${k}" class="${k === feel ? 'on' : ''}" aria-pressed="${k === feel}">${t}</button>`).join('')}</div>
      <button class="chip" id="lowtime" aria-pressed="false">Wenig Zeit</button>
    </div>
    <p class="muted small" id="check-info"></p>
    <button class="btn primary xl" id="check-go">Los geht's</button>
    <button class="link" id="check-cancel">Abbrechen</button>
  </div>`;
  const info = () => {
    const short = feel === 'muede' || lowTime;
    const min = estimateMinutes(adjustWorkout(base, { short, deload }));
    $('#check-info', dlg).textContent = short
      ? `Kurzfassung · ca. ${min} min · je Übung ein Satz weniger${dropped ? `, ohne ${dropped}` : ''}. Gewicht und Ziel bleiben.`
      : `${deload ? 'Entlastungswoche · ' : ''}ca. ${min} min`;
  };
  info();
  document.body.appendChild(dlg);
  const close = () => dlg.remove();
  dlg.onclick = (e) => {
    if (e.target === dlg || e.target.closest('#check-cancel')) return close();
    const f = e.target.closest('[data-f]');
    if (f) {
      feel = f.dataset.f;
      dlg.querySelectorAll('[data-f]').forEach((b) => { b.classList.toggle('on', b === f); b.setAttribute('aria-pressed', String(b === f)); });
      return info();
    }
    if (e.target.closest('#lowtime')) {
      lowTime = !lowTime;
      const b = $('#lowtime', dlg);
      b.classList.toggle('on', lowTime);
      b.setAttribute('aria-pressed', String(lowTime));
      return info();
    }
    if (e.target.closest('#check-go')) {
      close();
      go({ feel, short: feel === 'muede' || lowTime });
    }
  };
}

/**
 * „Was ist neu“ (Mehr › ganz unten): Änderungen je Version aus data/changelog.js (feste App-Texte), nur auf Wunsch.
 * Schließen über den Knopf, einen Tipp daneben oder Escape; danach zurück zum Auslöser. Speichert nichts.
 */
function whatsNew() {
  const opener = document.activeElement;
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = `<div class="sheet-card news" role="dialog" aria-modal="true" aria-labelledby="news-title" tabindex="-1">
    <h3 id="news-title">Was ist neu</h3>
    ${CHANGELOG.map((e) => `<h4>Version ${e.version}</h4><ul>${e.items.map((t) => `<li>${t}</li>`).join('')}</ul>`).join('')}
    <button class="btn primary xl" id="news-ok">Schließen</button>
  </div>`;
  document.body.appendChild(dlg);
  const close = () => {
    document.removeEventListener('keydown', onKey);
    dlg.remove();
    opener?.focus?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  dlg.onclick = (e) => { if (e.target === dlg || e.target.closest('#news-ok')) close(); };
  $('.news', dlg).focus();
}

function weekDone() {
  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return get().history.filter((h) => new Date(h.date) >= monday && trained(h));
}

// ---------------- Datensicherung ----------------

const DAY_MS = 864e5;

/** Tage seit der letzten Sicherung, null = noch nie. */
function backupAge() {
  const t = Date.parse(get().settings.lastBackup);
  return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / DAY_MS)) : null;
}

function backupAgeTxt() {
  const d = backupAge();
  if (d === null) return 'Bisher keine Sicherung.';
  return `Letzte Sicherung ${d === 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`}.`;
}

// Export und Import (verschlüsselt) stehen in js/backup.js

// ---------------- Installation ----------------

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
/** Läuft im Safari-Browser auf iPhone/iPad, nicht als installierte App. */
const needsInstall = () => isIOS() && !isStandalone();
const installTxt = () => `Zum Home-Bildschirm hinzufügen: Teilen-Symbol <span class="ico-inline">${ICON.share}</span> → „Zum Home-Bildschirm“. Nur installiert bleiben deine Daten dauerhaft gespeichert.`;

// Dauerhaften Speicher anfragen (schützt vor automatischem Löschen), einmal pro Start, ohne Fehler wenn nicht verfügbar
function askPersist() {
  try {
    const sm = navigator.storage;
    if (!sm?.persist) return;
    Promise.resolve(sm.persisted ? sm.persisted() : false).then((p) => p || sm.persist()).catch(() => {});
  } catch { /* nicht verfügbar */ }
}

// ---------------- Heute ----------------

function renderToday() {
  const st = get();
  const { program, workout, index } = nextWorkout(st.activeProgram);
  const today = new Date().getDay();
  const isDay = st.profile.days.includes(today);
  const doneWeek = weekDone();
  const doneToday = doneWeek.some((h) => new Date(h.date).toDateString() === new Date().toDateString());
  const pr = programProgress(st.activeProgram);
  const total = program.weeks ? program.weeks * program.perWeek : 0;
  const order = [1, 2, 3, 4, 5, 6, 0];

  const week = order.map((d) => {
    const done = doneWeek.some((h) => new Date(h.date).getDay() === d);
    return `<div class="day ${st.profile.days.includes(d) ? 'plan' : ''} ${done ? 'done' : ''} ${d === today ? 'today' : ''}">
      <small>${DAYS[d]}</small><span>${done ? '✓' : st.profile.days.includes(d) ? '•' : ''}</span></div>`;
  }).join('');

  // Ausgefallener Trainingstag: nichts gilt als verpasst, der Plan geht mit der nächsten Einheit weiter
  const skipped = !doneToday && st.history.length > 0 && skippedDay(st);
  const status = doneToday
    ? 'Heute schon trainiert – stark! Erholung gehört zum Training.'
    : skipped
      ? `${isDay ? `${DAYS_LONG[today]} ist Trainingstag. ` : ''}Ein Trainingstag ist ausgefallen? Kein Problem: Dein Plan geht einfach mit der nächsten Einheit weiter.`
      : isDay ? `${DAYS_LONG[today]} ist Trainingstag. Auf geht's!` : 'Heute ist kein geplanter Trainingstag. Lust auf eine lockere Mobilitäts-Einheit?';
  const summary = planSummary(program.id);
  const deload = deloadFor(program.id);
  const shown = adjustWorkout(workout, { deload }); // in der Entlastungswoche mit weniger Sätzen
  const offer = !summary && deloadOffer();
  const live = loadLive();
  // Heute schon trainiert: ruhige Karte statt Start-Knopf, „Trotzdem jetzt trainieren“ bleibt möglich
  const calm = doneToday && !summary && program.id !== 'mobilitaet';
  const nd = nextDay(st.profile.days, today);

  view().innerHTML = `
    <header class="top"><small class="kicker">${DAYS_LONG[today]}</small><h1>Heute</h1><p class="muted">${status}</p></header>
    ${movedHtml(st)}
    ${resumeHtml(live)}
    <section class="week">${week}</section>
    ${goalHtml(st)}
    ${deload ? `<p class="hint">Entlastungswoche · noch ${deloadDaysLeft() === 1 ? '1 Tag' : `${deloadDaysLeft()} Tage`}: rund ⅓ weniger Sätze, gleiches Gewicht. <button class="link inline" id="deload-end">Beenden</button></p>` : ''}
    ${offer ? `<section class="card offer"><p><b>Zeit für eine Entlastungswoche?</b><br><span class="muted small">${offer.reason === 'hard' ? 'Deine letzten Einheiten waren schwer.' : `Du trainierst seit ${offer.weeks} Wochen am Stück.`} Eine Woche mit rund ⅓ weniger Sätzen, gleiches Gewicht.</span></p>
      <div class="pl-row"><button class="btn small" id="deload-yes">Annehmen</button><button class="btn ghost small" id="deload-no">Nicht jetzt</button></div></section>` : ''}
    ${!st.history.length && st.settings.intro && !summary ? introHtml() : ''}
    ${summary ? summaryHtml(program, summary) : calm ? `<section class="card calm">
      <p><b>Heute erledigt.</b><br><span class="muted">Nächste Einheit: ${nd === null ? '' : `${nd === (today + 1) % 7 ? 'morgen' : DAYS_LONG[nd]} – `}${workout.name}</span></p>
      <button class="link" id="go-anyway">Trotzdem jetzt trainieren</button>
    </section>` : `<section class="card hero">
      <div class="hero-head">
        <div><small class="muted">${program.short}${total ? ` · nächste Einheit: ${pr.done + 1} von ${total}` : ''}</small>
        <h2>${workout.name}</h2>
        <small class="muted">ca. ${estimateMinutes(shown)} min${deload ? ' · Entlastungswoche' : ''}</small></div>
      </div>
      ${focusHtml(shown)}
      ${workoutList(shown)}
      <button class="btn primary xl" id="go">Training starten</button>
    </section>`}
    ${hintsHtml(st)}
    ${(!isDay || doneToday) && program.id !== 'mobilitaet' ? `<button class="btn ghost wide" id="mob">Lockere Mobilitäts-Einheit (${estimateMinutes(PROGRAM.mobilitaet.workouts[0])} min)</button>` : ''}
  `;
  $('#go') && ($('#go').onclick = () => begin(program.id, index));
  $('#go-anyway') && ($('#go-anyway').onclick = () => begin(program.id, index));
  $('#intro-ok') && ($('#intro-ok').onclick = () => { update((s) => (s.settings.intro = false)); route(); });
  $('#resume') && ($('#resume').onclick = () => { const l = loadLive(); if (l) resumeLive(l); else route(); });
  $('#resume-drop') && ($('#resume-drop').onclick = () => { if (confirm('Das unterbrochene Training verwerfen?')) { clearLive(); route(); } });
  if (summary) {
    const rec = recommend(program.id);
    $('#again').onclick = () => { update((s) => (s.progress[program.id] = { done: 0, startedAt: new Date().toISOString() })); route(); };
    $('#switch') && ($('#switch').onclick = () => whenBells(rec, () => {
      update((s) => {
        activateProgram(s, rec);
        // schon einmal abgeschlossen (z. B. Kraft ↔ Kondition): von vorne beginnen
        const p = PROGRAM[rec];
        if (p.weeks && (s.progress[rec]?.done ?? 0) >= p.weeks * p.perWeek) s.progress[rec] = { done: 0, startedAt: new Date().toISOString() };
      });
      if (dayNote) location.hash = `#/plan/${rec}`; // Trainingstage wurden umgestellt: Hinweis auf der Planseite
      else route();
    }));
  }
  $('#mob') && ($('#mob').onclick = () => begin('mobilitaet', 0));
  $('#deload-yes') && ($('#deload-yes').onclick = () => { acceptDeload(); route(); });
  $('#deload-no') && ($('#deload-no').onclick = () => { declineDeload(); route(); });
  $('#deload-end') && ($('#deload-end').onclick = () => { if (confirm('Entlastungswoche beenden? Ab der nächsten Einheit gilt wieder der volle Plan.')) { endDeload(); route(); } });
  $('#backup-now') && ($('#backup-now').onclick = () => exportBackup().then(() => route()));
  $('#install-hide') && ($('#install-hide').onclick = () => { update((s) => (s.settings.installHint = false)); route(); });
  $('#move-backup') && ($('#move-backup').onclick = () => exportBackup().then(() => route()));
  $('#move-hide') && ($('#move-hide').onclick = () => { update((s) => (s.settings.moveHint = false)); route(); });
}

/** Nächster geplanter Trainingstag nach heute (0 = So … 6 = Sa), null ohne Trainingstage. */
function nextDay(days, today) {
  for (let k = 1; k <= 7; k++) if (days.includes((today + k) % 7)) return (today + k) % 7;
  return null;
}

/** Einmalige, wegklickbare Erklärung vor dem ersten Training. */
function introHtml() {
  return `<section class="card intro">
    <h3>Kurz erklärt</h3>
    <ul class="plain intro-list">
      <li><b>Satz</b><span>Eine Runde einer Übung am Stück, danach Pause. „3 × 8“ heißt: 3 Sätze mit je 8 Wiederholungen.</span></li>
      <li><b>Wdh.</b><span>Wiederholungen – wie oft du die Bewegung in einem Satz machst.</span></li>
      <li><b>pro Seite</b><span>Die Zahl gilt für jede Seite: meist erst alle Wiederholungen mit links, dann alle mit rechts. Bei manchen Übungen wechselst du ab – das steht dann dabei.</span></li>
    </ul>
    <button class="btn ghost small" id="intro-ok">Verstanden</button>
  </section>`;
}

/** Wochenziel: „2 von 3 diese Woche · 4 Wochen in Folge Ziel erreicht“ – klein, ohne Druck. */
function goalText(st) {
  const g = weekGoal(st);
  const reached = g.done >= g.goal;
  const streak = g.streak >= 2 ? `${g.streak} Wochen in Folge Ziel erreicht`
    : g.streak === 1 ? (reached ? 'Wochenziel erreicht' : 'Letzte Woche Ziel erreicht') : '';
  return { week: `${Math.min(g.done, 99)} von ${g.goal} diese Woche`, streak, g };
}

function goalHtml(st) {
  if (!st.history.length) return '';
  const t = goalText(st);
  const g = t.g;
  // Große Zahl „1/3“, daneben klein „diese Woche“ und die Serie
  return `<div class="goal"><span class="goal-n" aria-hidden="true">${Math.min(g.done, 99)}<small>/${g.goal}</small></span>
    <p><span class="sr-only">${Math.min(g.done, 99)} von ${g.goal} </span>diese Woche${t.streak ? `<br><b>${t.streak}</b>` : ''}</p></div>`;
}

/** Gab es seit dem letzten geplanten Trainingstag (in den letzten 6 Tagen, vor heute) kein Training? */
function skippedDay(st) {
  for (let k = 1; k <= 6; k++) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - k);
    if (st.profile.days.includes(d.getDay())) return !st.history.some((h) => new Date(h.date) >= d && trained(h));
  }
  return false;
}

const dateShort = (iso) => new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

/** Ruhige Bilanz nach der letzten Einheit eines Plans, dazu eine Empfehlung für den nächsten Plan. */
function summaryHtml(program, sum) {
  const rec = recommend(program.id);
  const recP = rec && PROGRAM[rec];
  const span = sum.from && sum.to ? ` · ${dateShort(sum.from)} – ${dateShort(sum.to)}` : '';
  const lines = sum.lines.length
    ? `<ul class="plain">${sum.lines.map((l) => `<li><span>${l.name}</span><span>${l.change}</span></li>`).join('')}</ul>`
    : '';
  const again = `<button class="btn ${recP && rec !== program.id ? 'ghost' : 'primary'}" id="again">Weitermachen</button>`;
  return `<section class="card summary">
    <small class="muted">Plan abgeschlossen</small>
    <h2>${program.short} geschafft</h2>
    <p class="muted small">${sum.units} Einheiten${span}</p>
    ${lines}
    ${recP ? `<p class="small rec">${rec === program.id ? 'Empfehlung: noch einmal' : `Empfehlung: <b>${recP.name}</b>`}<br><span class="muted">${(rec === program.id ? REASON_AGAIN[rec] : REASON[rec]) ?? ''}</span></p>` : ''}
    <div class="pl-row">${recP && rec !== program.id ? '<button class="btn primary" id="switch">Plan wechseln</button>' : ''}${again}</div>
    <p class="muted small">„Weitermachen“ startet „${program.short}“ von vorne, mit deinen aktuellen ${program.bw ? 'Stufen' : 'Gewichten'}.</p>
  </section>`;
}

/** Sanfte Hinweise unter dem Training: Sicherung (älter als 30 Tage oder noch nie) und Installation. */
function hintsHtml(st) {
  const out = [];
  const age = backupAge();
  if (st.history.length && (age === null || age > 30)) {
    out.push(`<p class="hint">${age === null ? 'Noch keine Sicherung' : `Letzte Sicherung vor ${age} Tagen`} · <button class="link inline" id="backup-now">Jetzt sichern</button></p>`);
  }
  if (needsInstall() && st.settings.installHint) {
    out.push(`<p class="hint">${installTxt()} <button class="link inline" id="install-hide">Ausblenden</button></p>`);
  }
  return out.join('');
}

// ---------------- Umzug nach boly-fit.de ----------------
// Nach dem Umzug leitet GitHub die alte Adresse (bolytv.github.io/kettlebell-coach/) per 301 auf
// boly-fit.de weiter. Dort installierte Apps starten weiter aus dem Cache (der Browser lehnt ein
// umgeleitetes sw.js beim Update ab, der alte Service Worker bleibt), bekommen aber keine Updates mehr.
// Ihre Daten liegen am alten Ursprung und ziehen nicht mit um. Deshalb zeigt die App dort einen Hinweis –
// erst, wenn die Weiterleitung wirklich steht; vorher wäre boly-fit.de noch nicht erreichbar.
const OLD_HOST = 'bolytv.github.io';
let moved = false;

/** Prüft unter der alten Adresse einmal pro Start, ob GitHub schon weiterleitet. */
function checkMoved() {
  if (location.hostname !== OLD_HOST || !get().settings.moveHint) return;
  // HEAD-Anfrage ans Netz: Der Service Worker lässt sie durch (er bedient nur GET aus dem Cache).
  // Vorher antwortet GitHub mit 200, nach dem Umzug mit einer Weiterleitung. redirect: 'manual' folgt
  // ihr nicht – es geht also keine Anfrage an einen fremden Server.
  fetch('manifest.webmanifest', { method: 'HEAD', cache: 'no-store', redirect: 'manual', credentials: 'omit' })
    .then((r) => {
      if (r.type !== 'opaqueredirect') return;
      moved = true;
      if (/^#\/?(heute)?$/.test(location.hash) && $('#player').hidden) route();
    })
    .catch(() => {}); // offline: nächstes Mal
}

function movedHtml(st) {
  if (!moved || !st.settings.moveHint) return '';
  return `<section class="card offer moved"><p><b>Die App ist umgezogen nach boly-fit.de</b><br><span class="muted small">Unter dieser Adresse bekommt sie keine Updates mehr, und deine Daten ziehen nicht von selbst mit. Exportiere zuerst eine Sicherung. Öffne dann <a href="https://boly-fit.de/" target="_blank" rel="noopener noreferrer">boly-fit.de</a>, füge die App dort neu zum Home-Bildschirm hinzu und lies die Sicherung unter Mehr › Datensicherung ein.</span></p>
    <div class="pl-row"><button class="btn small" id="move-backup">${ICON.share}Sicherung exportieren</button><button class="link" id="move-hide">Ausblenden</button></div></section>`;
}

// ---------------- Pläne ----------------

function renderPrograms() {
  const st = get();
  view().innerHTML = `
    <header class="top"><h1>Trainingspläne</h1><p class="muted">Tippe auf einen Plan für Details.</p></header>
    ${PROGRAMS.map((p) => {
      const pr = st.progress[p.id];
      return `<a class="card plan-card ${st.activeProgram === p.id ? 'active' : ''}" href="#/plan/${p.id}">
        <div class="tag">${p.goal}</div>
        <h2>${p.name}</h2>
        <p class="muted small">${p.level} · ${p.weeks ? `${p.weeks} Wochen · ` : ''}${p.perWeek}× pro Woche · ${p.workouts.length} Einheit${p.workouts.length > 1 ? 'en' : ''}</p>
        ${st.activeProgram === p.id ? '<span class="badge">Aktiver Plan</span>' : ''}
        ${pr?.done ? `<small class="muted">${pr.done} Einheiten absolviert</small>` : ''}
      </a>`;
    }).join('')}`;
}

const DEFAULT_DAYS = [1, 3, 5];
const daysTxt = (days) => [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAYS[d]).join(', ');
let dayNote = ''; // kurzer Hinweis nach dem Aktivieren, einmal auf der Planseite

/**
 * Plan aktivieren. Pläne mit eigenen Trainingstagen (days, z. B. Körpergewicht: Mo, Di, Do, Fr)
 * stellen die Tage um und merken sich die bisherigen in profile.kbDays. Beim Wechsel zurück zu einem
 * Kettlebell-Plan kommen diese Tage zurück, sonst die üblichen 3 Tage (Mo, Mi, Fr).
 */
function activateProgram(s, pid) {
  const from = PROGRAM[s.activeProgram];
  const to = PROGRAM[pid];
  s.activeProgram = pid;
  dayNote = '';
  if (to.days) {
    if (!from?.days) s.profile.kbDays = [...s.profile.days];
    s.profile.days = [...to.days];
  } else if (from?.days) {
    s.profile.days = s.profile.kbDays?.length ? [...s.profile.kbDays] : [...DEFAULT_DAYS];
    delete s.profile.kbDays;
  } else return;
  dayNote = `Trainingstage auf ${daysTxt(s.profile.days)} gestellt. Ändern kannst du sie in den <a href="#/einstellungen">Einstellungen</a>.`;
}

function renderProgram(pid) {
  const p = Object.hasOwn(PROGRAM, pid) && PROGRAM[pid];
  if (!p) return (location.hash = '#/plaene');
  const st = get();
  const pr = programProgress(pid);
  // Nur die Übungen der aktuellen Planwoche zeigen (sonst stehen Wochen-Varianten doppelt da)
  const wk = planWeek(p, pr.done);
  const hasWeeks = p.workouts.some((w) => w.blocks.some((b) => b.fromWeek || b.toWeek));
  const thisWeek = (w) => { const f = forWeek(w, wk); return { ...f, blocks: f.blocks.map(({ fromWeek, toWeek, ...b }) => b) }; };
  view().innerHTML = `
    <header class="top"><a href="#/plaene" class="back">‹ Pläne</a><h1>${p.name}</h1>
    <p class="muted small">${p.level} · ${p.weeks ? `${p.weeks} Wochen · ` : ''}${p.perWeek}× pro Woche</p></header>
    <p>${p.description}</p>
    ${p.more ? `<details class="more"><summary>Mehr dazu</summary><p>${p.more}</p></details>` : ''}
    ${p.safety ? `<p class="muted small">${p.safety}</p>` : ''}
    ${st.activeProgram === pid ? '<p class="badge">Das ist dein aktiver Plan</p>' : `<button class="btn primary" id="activate">Als aktiven Plan wählen</button>`}
    ${dayNote && st.activeProgram === pid ? `<p class="note muted small" id="daynote">${dayNote}</p>` : ''}
    ${p.workouts.map((w, i) => `
      <section class="card">
        <div class="row-between"><h2>${w.name}</h2><small class="muted">${hasWeeks ? `Woche ${wk} · ` : ''}ca. ${estimateMinutes(forWeek(w, wk))} min</small></div>
        ${focusHtml(forWeek(w, wk))}
        ${workoutList(thisWeek(w), true)}
        <button class="btn" data-start="${i}">Diese Einheit starten</button>
      </section>`).join('')}
    ${pr.done ? `<button class="link" id="reset">Fortschritt in diesem Plan zurücksetzen (${pr.done} Einheiten)</button>` : ''}
  `;
  dayNote = ''; // nur einmal zeigen
  $('#activate') && ($('#activate').onclick = () => whenBells(pid, () => {
    update((s) => activateProgram(s, pid));
    route();
    $('#daynote')?.scrollIntoView({ block: 'center' }); // Hinweis zu den Trainingstagen sichtbar machen
  }));
  view().querySelectorAll('[data-start]').forEach((b) => (b.onclick = () => begin(pid, Number(b.dataset.start))));
  $('#reset') && ($('#reset').onclick = () => {
    if (confirm('Zähler für diesen Plan auf 0 setzen? (Verlauf und Gewichte bleiben erhalten)')) {
      update((s) => (s.progress[pid] = { done: 0, startedAt: new Date().toISOString() }));
      route();
    }
  });
}

// ---------------- Übungen ----------------

// Filter der Übungsliste: Suche und Muskelgruppe. Bleibt beim Zurücknavigieren erhalten (auch nach
// einem Neuladen in derselben Sitzung, sessionStorage; der gespeicherte Wert wird geprüft).
const EX_FILTER_KEY = 'boly-fit-uebungen-filter';
const exFilter = (() => {
  try {
    const f = JSON.parse(sessionStorage.getItem(EX_FILTER_KEY));
    return { q: typeof f?.q === 'string' ? f.q.slice(0, 60) : '', g: Object.hasOwn(MUSCLE, f?.g) ? f.g : '' };
  } catch { return { q: '', g: '' }; }
})();
const saveExFilter = () => { try { sessionStorage.setItem(EX_FILTER_KEY, JSON.stringify(exFilter)); } catch { /* privat: nur im Speicher */ } };
const groupsTxt = (e) => e.groups.main.map((g) => MUSCLE[g]).join(' · ');

/** Kachel der Übungsliste. aux: Gruppen-ID, wenn die Übung nur als Nebenmuskel zum Filter passt („auch Rücken“). */
function exTile(e, aux = '') {
  return `<a class="ex-tile" href="#/uebung/${e.id}">${visualHtml(e, { size: 'sm' })}<b>${e.name}</b><small class="muted">${e.en}</small>
    <small class="groups">${groupsTxt(e)}</small>${aux ? `<small class="aux">auch ${MUSCLE[aux]}</small>` : ''}</a>`;
}

function renderExercises() {
  view().innerHTML = `
    <header class="top"><h1>Übungen</h1>
    <input type="search" id="q" placeholder="Übung suchen …" autocomplete="off">
    <div class="chips muscle-filter" id="mfilter" role="group" aria-label="Nach Muskelgruppe filtern">${MUSCLES.map((m) => `<button class="chip" data-m="${m.id}" aria-pressed="false">${m.name}</button>`).join('')}</div></header>
    <div id="exlist"></div>`;
  const draw = () => {
    const q = exFilter.q.toLowerCase();
    const g = exFilter.g;
    view().querySelectorAll('[data-m]').forEach((b) => { const on = b.dataset.m === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const found = EXERCISES.filter((e) => `${e.name} ${e.en}`.toLowerCase().includes(q));
    if (g) {
      // Muskelgruppe gewählt: erst die Übungen mit der Gruppe als Hauptmuskel, dann als Nebenmuskel
      const main = found.filter((e) => e.groups.main.includes(g));
      const aux = found.filter((e) => e.groups.aux.includes(g));
      $('#exlist').innerHTML = [
        main.length ? `<h3 class="cat">${MUSCLE[g]} · Hauptmuskel</h3><div class="ex-grid">${main.map((e) => exTile(e)).join('')}</div>` : '',
        aux.length ? `<h3 class="cat">${MUSCLE[g]} · zusätzlich beteiligt</h3><div class="ex-grid">${aux.map((e) => exTile(e, g)).join('')}</div>` : '',
      ].join('') || '<p class="muted">Keine Übung gefunden.</p>';
    } else {
      $('#exlist').innerHTML = CATEGORIES.map((c) => {
        const list = found.filter((e) => e.cat === c.id);
        if (!list.length) return '';
        return `<h3 class="cat">${c.name}</h3><div class="ex-grid">${list.map((e) => exTile(e)).join('')}</div>`;
      }).join('') || '<p class="muted">Keine Übung gefunden.</p>';
    }
    startVisuals(view());
  };
  $('#q').value = exFilter.q;
  draw();
  $('#q').oninput = (e) => { exFilter.q = e.target.value.slice(0, 60); saveExFilter(); draw(); };
  view().querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
    exFilter.g = exFilter.g === b.dataset.m ? '' : b.dataset.m;
    saveExFilter();
    draw();
  }));
}

function renderExercise(id) {
  const e = Object.hasOwn(EX, id) && EX[id];
  if (!e) return (location.hash = '#/uebungen');
  const s = exState(id);
  const lv = levelOf(id);
  const cur = exAt(id, lv); // Stufen-Übung: Bilder, Anleitung und Hinweise der aktuellen Stufe
  const hist = get().history.flatMap((h) => h.entries.filter((en) => en.ex === id && en.sets?.length).map((en) => ({ ...en, date: h.date }))).slice(0, 8);
  view().innerHTML = `
    <header class="top"><a href="#/uebungen" class="back">‹ Zurück</a><h1>${e.name}</h1><p class="muted small">${e.en} · ${e.muscles}</p>
    ${e.gear ? `<p class="muted small">Mit ${gearName(e.gear)}. ${get().profile.gear.includes(e.gear) ? '' : `Ohne ${gearName(e.gear)} nimmt der Trainer: ${EX[e.mat].name}.`}</p>` : ''}
    ${e.needs && !e.gear && altFor(id) ? `<p class="muted small">${equipNames(e.needs, 'Ohne')} nimmt der Trainer: ${EX[altFor(id).ex].name}.</p>` : ''}
    ${e.safety ? `<p class="muted small"><b>Sicherheit:</b> ${e.safety}</p>` : ''}</header>
    ${visualHtml(cur, { size: 'lg' })}
    ${filmstripHtml(cur)}
    ${e.levels ? `<section class="card"><h3>Stufen</h3>
      <p class="muted small">Deine Stufe: <b>${stufe(lv)} · ${cur.name}</b>${s.reps ? ` · Ziel ${s.reps} Wdh.` : ''}${levelNote(id) ? ` (${levelNote(id)})` : ''}. Hast du das obere Ziel geschafft, schlägt dir der Trainer die nächste Stufe vor. Tippe auf eine Stufe, um selbst zu wechseln.</p>
      <ol class="levels">${e.levels.map((l, i) => { const ok = equipOk(l.needs); return `<li><button class="${i === lv ? 'on' : ''}" data-lv="${i}"${ok ? '' : ' disabled aria-disabled="true"'}><b>${i + 1} · ${l.name}</b><small>${l.hint}${ok ? '' : ` ${equipNames(l.needs, 'Braucht')} (Mehr › Mein Equipment).`}</small></button></li>`; }).join('')}</ol>
      ${e.levels.some((l) => /Rucksack/.test(l.name + l.hint)) ? `<p class="muted small">${PACK_HINT}</p>` : ''}</section>` : ''}
    ${e.load !== 'none' ? `<section class="card row-between"><div><small class="muted">Dein Gewicht</small><br><b>${s.weight ? kg(s.weight) : 'ohne Kettlebell'}</b>${s.reps ? ` · Ziel ${s.reps} Wdh.` : ''}</div>
      <div class="chips">${e.bodyweightStart ? `<button class="chip ${s.weight === 0 ? 'on' : ''}" data-w="0">ohne</button>` : ''}${bells().map((b) => `<button class="chip ${b === s.weight ? 'on' : ''}" data-w="${b}">${b}</button>`).join('')}${hasBells() ? '' : '<a class="chip" href="#/einstellungen">Kettlebells eintragen</a>'}</div></section>` : ''}
    <section class="card"><h3>So geht's</h3><ol>${cur.steps.map((x) => `<li>${x}</li>`).join('')}</ol>
      ${cur.unilateral && cur.left ? `<p class="muted small"><b>Linke Seite:</b> ${sideText(cur, 'links')}<br><b>Rechte Seite:</b> ${sideText(cur, 'rechts')}</p>` : ''}
      ${cur.turns ? `<p class="muted small">${cur.turns.map((t) => `<b>${t.name}:</b> ${t.how}`).join('<br>')}</p>` : ''}</section>
    <section class="card"><h3>Trainer-Hinweise</h3><ul class="cues">${cur.cues.map((x) => `<li>${x}</li>`).join('')}</ul>
      <button class="btn ghost small" id="speak">Vorlesen</button></section>
    <section class="card warn"><h3>Typische Fehler</h3><ul>${cur.mistakes.map((x) => `<li>${x}</li>`).join('')}</ul></section>
    ${hist.length ? `<section class="card"><h3>Dein Verlauf</h3>${progressChart(id)}<ul class="plain">${hist.map((h) => `<li><span>${dateStr(h.date)}</span><span>${h.sets.join(' · ')} Wdh. · ${Number.isInteger(h.level) ? stufe(h.level) : entryKg(h) ?? loadTxt(id, h.weight)}</span></li>`).join('')}</ul></section>` : ''}
  `;
  view().querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { update(() => (exState(id).weight = Number(b.dataset.w))); route(); }));
  // Stufe wechseln: Ziel wieder unten beginnen, Fehlversuche zurücksetzen
  view().querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => {
    const n = Number(b.dataset.lv);
    if (n === lv || b.disabled) return;
    update(() => { const st = exState(id); st.level = n; delete st.reps; delete st.ladders; st.fails = 0; });
    route();
  }));
  $('.back').onclick = (ev) => { if (inAppNav > 0) { ev.preventDefault(); history.back(); } };
  $('#speak').onclick = () => { coach.unlock(); coach.say(`${coach.spokenName(cur)}. ${cur.cues.join(' ')}`, { interrupt: true }); };
}

// ---------------- Verlaufsgrafik (Übungsseite) ----------------

/**
 * Kleine Grafik als Inline-SVG: oben Gewicht bzw. Stufe, darunter die meisten Wiederholungen in einem Satz,
 * jeweils als Stufenlinie über die Zeit. Zwei getrennte Bänder statt zwei Achsen. Darunter Bestwert und
 * schwerste Kettlebell bzw. höchste Stufe. Erst ab 2 Trainings. Nur Zahlen aus dem geprüften Verlauf.
 */
function progressChart(exId) {
  const pts = exerciseSeries(exId).slice(-30);
  if (pts.length < 2) return '';
  const lv = !!EX[exId].levels;
  const W = 320, L = 4, R = 262; // rechts Platz für den letzten Wert
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = (p, i) => L + (R - L) * (t1 > t0 ? (p.t - t0) / (t1 - t0) : i / (pts.length - 1));
  const band = (vals, top, bottom) => {
    const lo = Math.min(...vals), hi = Math.max(...vals);
    return (v) => (hi === lo ? (top + bottom) / 2 : bottom - ((v - lo) / (hi - lo)) * (bottom - top));
  };
  const f = (n) => Math.round(n * 10) / 10;
  const step = (vals, y) => pts.map((p, i) => (i ? `H${f(x(p, i))}V${f(y(vals[i]))}` : `M${f(x(p, i))} ${f(y(vals[i]))}`)).join('');
  const main = pts.map((p) => (lv ? (p.level ?? 0) + 1 : p.weight));
  const reps = pts.map((p) => p.top);
  const y1 = band(main, 32, 62), y2 = band(reps, 106, 126);
  const n = pts.length - 1;
  const lastX = f(x(pts[n], n));
  const mainTxt = (v) => (lv ? `Stufe ${v}` : v ? `${String(v).replace('.', ',')} kg` : 'ohne');
  const day = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const svg = `<svg class="chart" viewBox="0 0 ${W} 154" role="img" aria-label="Verlauf: ${lv ? 'Stufe' : 'Gewicht'} und Wiederholungen">
    <text x="${L}" y="12">${lv ? 'Stufe' : 'Gewicht'}</text>
    <text x="${L}" y="${f(y1(main[0]) - 7)}">${mainTxt(main[0])}</text>
    <line class="grid" x1="${L}" x2="${R}" y1="70" y2="70"/>
    <path class="line" d="${step(main, y1)}"/>
    <circle class="dot" cx="${lastX}" cy="${f(y1(main[n]))}" r="4"/>
    <text class="val" x="${R + 10}" y="${f(y1(main[n]) + 4)}">${mainTxt(main[n])}</text>
    <text x="${L}" y="88">Wdh. im besten Satz</text>
    <text x="${L}" y="${f(y2(reps[0]) - 7)}">${Number(reps[0])}</text>
    <line class="grid" x1="${L}" x2="${R}" y1="134" y2="134"/>
    <path class="line reps" d="${step(reps, y2)}"/>
    <circle class="dot reps" cx="${lastX}" cy="${f(y2(reps[n]))}" r="4"/>
    <text class="val" x="${R + 10}" y="${f(y2(reps[n]) + 4)}">${Number(reps[n])}</text>
    <text x="${L}" y="150">${day(t0)}</text>
    <text x="${R}" y="150" text-anchor="end">${day(t1)}</text>
  </svg>`;
  const b = bests().get(exId);
  const top = Math.max(...main);
  const best = b ? (lv ? `${Number(b.top)} Wdh. auf Stufe ${(b.level ?? 0) + 1}` : `${Number(b.top)} Wdh. ${b.weight ? `mit ${kg(b.weight)}` : 'ohne Kettlebell'}`) : '';
  const facts = [best && `Bestwert: ${best}`, lv ? `Höchste Stufe: ${top}` : top ? `Schwerste Kettlebell: ${kg(top)}` : ''].filter(Boolean).join(' · ');
  return `${svg}${facts ? `<p class="muted small chart-facts">${facts}</p>` : ''}`;
}

// ---------------- Verlauf ----------------

function renderHistory() {
  const h = get().history;
  const goal = goalText(get());
  view().innerHTML = `
    <header class="top"><h1>Verlauf</h1></header>
    <section class="stats">
      <div><b>${h.filter(trained).length}</b><small>Trainings</small></div>
      <div><b>${goal.g.done}/${goal.g.goal}</b><small>diese Woche</small></div>
      <div><b>${monthMinutes(h)}</b><small>Minuten diesen Monat</small></div>
    </section>
    ${goal.streak ? `<p class="hint center">${goal.streak}</p>` : ''}
    ${h.length ? h.map((x) => `
      <details class="card hist">
        <summary><div><b>${x.workoutName}</b><br><small class="muted">${dateStr(x.date)} · ${mins(x.duration)}${x.volume ? ` · ${x.volume.toLocaleString('de-DE')} kg` : ''}${x.short ? ' · Kurzfassung' : ''}${x.deload ? ' · Entlastungswoche' : ''}${x.early ? ' · vorzeitig beendet' : ''}${trained(x) ? '' : ' · zählt nicht'}${x.pain ? ' · Beschwerden' : ''}</small></div></summary>
        <ul class="plain">${histLines(x)}</ul>
        <button class="link danger" data-del="${x.id}">Eintrag löschen</button>
      </details>`).join('') : '<p class="muted">Noch keine Trainings. Dein erstes wartet unter „Heute“.</p>'}
  `;
  view().querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
    if (confirm('Diesen Eintrag löschen?')) { update((s) => (s.history = s.history.filter((x) => x.id !== b.dataset.del))); route(); }
  }));
}

/** Trainingsminuten im laufenden Kalendermonat. */
function monthMinutes(h) {
  const now = new Date();
  const sec = h.filter((x) => { const d = new Date(x.date); return trained(x) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); })
    .reduce((t, x) => t + (x.duration || 0), 0);
  return Math.round(sec / 60).toLocaleString('de-DE');
}

/**
 * Aufwärmen und Cool-down. Neue Einträge tragen part; bei älteren gelten Aufwärm-Übungen vor der ersten
 * bewerteten Übung und Cool-down-Übungen nach der letzten als Aufwärmen bzw. Cool-down.
 */
const WARM_IDS = new Set([...WARMUP, ...WARMUP_BW].map((x) => x.ex));
const COOL_IDS = new Set([...COOLDOWN, ...COOLDOWN_BW].map((x) => x.ex));
function partsOf(entries) {
  if (entries.some((en) => en.part)) return entries.map((en) => en.part);
  const first = entries.findIndex((en) => en.rating);
  if (first < 0) return entries.map(() => undefined);
  const last = entries.findLastIndex((en) => en.rating);
  return entries.map((en, i) => (i < first && WARM_IDS.has(en.ex) ? 'warm' : i > last && COOL_IDS.has(en.ex) ? 'cool' : undefined));
}

/** Zeilen eines Verlaufseintrags: Aufwärmen und Cool-down je eine Zeile, Hauptübungen einzeln. */
function histLines(x) {
  const RATE = { leicht: 'leicht', gut: 'gut', schwer: 'schwer', weh: 'tut weh' };
  const line = (en) => `<li><span>${EX[en.ex]?.name ?? en.ex}</span><span>${en.sets?.length ? en.sets.join(' · ') + ' Wdh.' : en.seconds ? en.seconds + ' s' : ''}${entryKg(en) ? ' · ' + entryKg(en) : en.weight ? ' · ' + kg(en.weight) : ''}${Number.isInteger(en.level) ? ' · ' + stufe(en.level) : ''}${en.rating ? ` · ${RATE[en.rating]}` : ''}${en.pain && en.rating !== 'weh' ? ' · Beschwerden' : ''}</span></li>`;
  const parts = { warm: [], cool: [] };
  const main = [];
  const pt = partsOf(x.entries);
  x.entries.forEach((en, i) => (pt[i] ? parts[pt[i]] : main).push(en));
  const sum = (list, name) => {
    if (!list.length) return '';
    const sec = list.reduce((t, en) => t + (en.seconds || 0), 0);
    return `<li class="part"><span>${name}</span><span>${list.length} ${list.length === 1 ? 'Übung' : 'Übungen'}${sec >= 60 ? ` · ${Math.round(sec / 60)} min` : ''}</span></li>`;
  };
  const pained = (x.pain ?? []).filter((id) => !main.some((en) => en.ex === id && (en.pain || en.rating === 'weh')));
  return sum(parts.warm, 'Aufwärmen') + main.map(line).join('')
    + pained.map((id) => `<li><span>${EX[id]?.name ?? id}</span><span>ausgelassen · Beschwerden</span></li>`).join('')
    + sum(parts.cool, 'Cool-down');
}

// ---------------- Einstellungen / Einrichtung ----------------

/** Kettlebells eintragen und entfernen. Eine leere Liste ist erlaubt; empty: Hinweis, solange keine eingetragen ist. */
function bellEditor(container, onChange, empty = '') {
  const draw = () => {
    const b = bells();
    container.innerHTML = `${!b.length && empty ? `<p class="muted small">${empty}</p>` : ''}<div class="chips">${b.map((x) => `<button class="chip on" data-rm="${x}" aria-label="${x} kg entfernen">${x} kg <span aria-hidden="true">✕</span></button>`).join('')}</div>
      <div class="add-bell">
        <select id="bell-add">${[4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48].filter((x) => !b.includes(x)).map((x) => `<option value="${x}">${x} kg</option>`).join('')}</select>
        <button class="btn small" id="bell-add-btn">+ Hinzufügen</button>
      </div>`;
    container.querySelectorAll('[data-rm]').forEach((el) => (el.onclick = () => {
      update((s) => (s.profile.bells = s.profile.bells.filter((x) => x !== Number(el.dataset.rm))));
      draw(); onChange && onChange();
    }));
    $('#bell-add-btn', container).onclick = () => {
      const v = Number($('#bell-add', container).value);
      if (v) update((s) => (s.profile.bells = [...new Set([...s.profile.bells, v])]));
      draw(); onChange && onChange();
    };
  };
  draw();
}

function dayEditor(container, onChange) {
  const draw = () => {
    const d = get().profile.days;
    container.innerHTML = `<div class="chips days" role="group" aria-label="Trainingstage">${[1, 2, 3, 4, 5, 6, 0].map((x) => `<button class="chip ${d.includes(x) ? 'on' : ''}" data-d="${x}" aria-pressed="${d.includes(x)}" aria-label="${DAYS_LONG[x]}">${DAYS[x]}</button>`).join('')}</div>`;
    container.querySelectorAll('[data-d]').forEach((el) => (el.onclick = () => {
      const x = Number(el.dataset.d);
      update((s) => (s.profile.days = s.profile.days.includes(x) ? s.profile.days.filter((y) => y !== x) : [...s.profile.days, x]));
      draw();
      onChange && onChange();
    }));
  };
  draw();
}

function renderSetup() {
  view().innerHTML = `
    <header class="top center"><div class="logo">${ICON.kettlebell}</div><h1>boly-fit</h1><p class="muted">Dein persönlicher Trainer für Kettlebell, Körpergewicht und Pilates. Ein paar kurze Fragen, dann geht's los.</p></header>
    <section class="card"><h3>1. Welche Kettlebells hast du?</h3>
      <div id="bells"></div>
      <div id="xp-box">${xpHtml()}</div>
      <label class="toggle nokb"><span>Ich starte ohne Kettlebell</span><input type="checkbox" id="nokb"><i></i></label>
      <div id="nokb-box" hidden>
        <div class="seg two" id="start-plan" role="group" aria-label="Plan ohne Kettlebell">${[['koerpergewicht', 'Körpergewicht'], ['pilates', 'Pilates']].map(([k, t], i) => `<button data-plan="${k}" class="${i ? '' : 'on'}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
        <p class="muted small" id="nokb-info">Du startest mit dem Plan „Körpergewicht“: Boden, Wand und ein Rucksack genügen. Kettlebells kannst du später in den Einstellungen eintragen.</p>
        <div id="gear-box" hidden><p class="muted small">Eine Matte genügt. Was hast du außerdem?</p>${gearHtml()}</div>
      </div>
    </section>
    <section class="card"><h3>2. An welchen Tagen willst du trainieren?</h3><p class="muted small">2–3 Tage mit Pause dazwischen sind für den Anfang ideal.</p><div id="days"></div></section>
    <section class="card"><h3>3. Was sind deine Ziele?</h3><div class="chips" id="goals">${GOALS.map(([id, n]) => `<button class="chip ${get().profile.goals.includes(id) ? 'on' : ''}" data-g="${id}">${n}</button>`).join('')}</div></section>
    <section class="card note" id="reco"><b>Empfehlung:</b> Starte mit <b>„Grundlagen: Technik & Basis“</b> (4 Wochen). Danach Kraft oder Kondition – Mobilität passt jederzeit dazu.</section>
    <button class="btn primary xl" id="done">Los geht's</button>
    <p class="disclaimer">Training auf eigene Verantwortung. Bei Bluthochdruck, Herz-Kreislauf-Erkrankungen, Schwangerschaft, akuten Rücken- oder Schulterbeschwerden vorher ärztlich abklären lassen. Wenn möglich, die Grundübungen einmal von einer Trainerin oder einem Trainer prüfen lassen.</p>`;
  bellEditor($('#bells'), null, 'Keine Kettlebell? Dann wähle „Ich starte ohne Kettlebell“.');
  bindGear();
  bindXp();
  let noKb = false;
  let plan = 'koerpergewicht'; // Plan ohne Kettlebell: Körpergewicht oder Pilates
  let daysTouched = false;
  dayEditor($('#days'), () => (daysTouched = true));
  const NOKB_INFO = {
    koerpergewicht: 'Du startest mit dem Plan „Körpergewicht“: Boden, Wand und ein Rucksack genügen. Kettlebells kannst du später in den Einstellungen eintragen.',
    pilates: 'Du startest mit dem Plan „Pilates“: 3 ruhige Einheiten pro Woche auf der Matte, je etwa 20 bis 25 Minuten.',
  };
  const sync = () => {
    $('#bells').hidden = noKb;
    $('#xp-box').hidden = noKb; // gefragt wird erst vor einem Kettlebell-Plan (askBells)
    $('#nokb-box').hidden = !noKb;
    $('#reco').hidden = noKb;
    $('#nokb-info').textContent = NOKB_INFO[plan];
    $('#gear-box').hidden = plan !== 'pilates';
    // Körpergewicht-Plan: seine 4 Tage vorschlagen, solange die Tage noch nicht von Hand gewählt sind
    if (!daysTouched) {
      update((s) => (s.profile.days = noKb && PROGRAM[plan].days ? [...PROGRAM[plan].days] : [...DEFAULT_DAYS]));
      dayEditor($('#days'), () => (daysTouched = true));
    }
  };
  $('#nokb').onchange = (e) => { noKb = e.target.checked; sync(); };
  $('#start-plan').onclick = (e) => {
    const b = e.target.closest('[data-plan]');
    if (!b) return;
    plan = b.dataset.plan;
    $('#start-plan').querySelectorAll('[data-plan]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    sync();
  };
  $('#goals').onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    const g = b.dataset.g;
    update((s) => (s.profile.goals = s.profile.goals.includes(g) ? s.profile.goals.filter((x) => x !== g) : [...s.profile.goals, g]));
    b.classList.toggle('on');
  };
  $('#done').onclick = () => {
    if (!noKb && !hasBells()) return alert('Trag mindestens eine Kettlebell ein oder wähle „Ich starte ohne Kettlebell“.');
    update((s) => {
      s.profile.onboarded = true;
      if (noKb) s.profile.bells = []; // ohne Kettlebell: wirklich keine (gefragt wird erst vor einem Kettlebell-Plan)
      s.activeProgram = noKb ? plan : 'grundlagen';
      s.ex = {};
      if (noKb && PROGRAM[plan].days) s.profile.kbDays = [...DEFAULT_DAYS]; // Wechsel zu einem Kettlebell-Plan: Mo, Mi, Fr
    });
    location.hash = '#/heute';
  };
}

function renderSettings() {
  const st = get();
  view().innerHTML = `
    <header class="top"><h1>Einstellungen</h1></header>
    <section class="card"><h3>Meine Kettlebells</h3><div id="bells"></div>${xpHtml()}</section>
    <section class="card"><h3>Trainingstage</h3><div id="days"></div>
      <div class="cal-row">
        <button class="btn ghost small" id="cal">In den Kalender eintragen</button>
        <label class="cal-time">um <input type="time" id="cal-time" value="${st.settings.calTime}" required></label>
      </div>
      <p class="muted small" id="cal-msg" aria-live="polite"></p>
    </section>
    ${womanReady() ? `<section class="card"><h3>Trainingsmodell</h3>${modelHtml()}
      <p class="muted small">Wer zeigt die Übungen? Gilt für alle Übungsbilder.</p>
      <p class="muted small" id="img-status" aria-live="polite"></p>
      <button class="btn ghost small" id="img-load" hidden>Bilder für offline laden</button></section>` : ''}
    <section class="card"><h3>Mein Equipment</h3><p class="muted small">Was hast du zu Hause?</p>${gearHtml(true)}
      <p class="muted small">Der Trainer nimmt nur, was du hast: Ohne Rucksack gelten die Stufen ohne Last und statt Rudern mit Rucksack das Tisch-Rudern (ohne stabilen Tisch Y-T-W), ohne Bank oder Stuhl der Ausfallschritt statt der Bulgarischen Kniebeuge mit Kettlebell. Fehlen Ring, Band oder Ball, nimmt er eine Variante auf der Matte. Ohne Matte und Handtuch bekommst du einen Hinweis, was stattdessen geht.</p>
      ${EQUIP.filter((x) => x.safety).map((x) => `<p class="muted small">${x.safety}</p>`).join('')}</section>
    <section class="card"><h3>Trainer</h3>
      ${toggle('voice', 'Sprachansagen', st.settings.voice)}
      <div class="field">Ansagen
        <div class="seg" id="cues">${CUES.map(([k, t]) => `<button data-cues="${k}" class="${st.settings.cues === k ? 'on' : ''}" aria-pressed="${st.settings.cues === k}">${t}</button>`).join('')}</div>
        <small class="muted">Automatisch: Technik-Tipps in den ersten ${TIP_SESSIONS} Einheiten mit einer Übung, danach knapper.</small>
      </div>
      ${toggle('beep', 'Signaltöne (Countdown)', st.settings.beep)}
      ${toggle('silentOk', 'Ansagen auch im Stumm-Modus<small class="muted toggle-sub">Signaltöne auch bei stummem iPhone. Sprachansagen bleiben je nach iOS-Version stumm. Musik pausiert eventuell.</small>', st.settings.silentOk)}
      ${typeof navigator.vibrate === 'function' ? toggle('vibrate', 'Vibration', st.settings.vibrate) : ''}
      ${toggle('warmup', 'Aufwärmen automatisch einbauen', st.settings.warmup)}
      ${toggle('check', 'Kurzcheck vor dem Training', st.settings.check)}
      <label class="field">Sprechtempo <input type="range" id="rate" min="0.7" max="1.3" step="0.05" value="${st.settings.voiceRate}"></label>
      <div id="voice-box"></div>
      <button class="btn ghost" id="test">Probehören</button>
    </section>
    <section class="card"><h3>Gewichte, Stufen & Ziele je Übung</h3>
      <ul class="plain">${Object.entries(st.ex).map(([id, s]) => EX[id] && (EX[id].load !== 'none' || s.reps || (EX[id].levels && Number.isInteger(s.level))) ? `<li><span>${EX[id].name}</span><span>${EX[id].levels ? stufe(levelOf(id)) : loadTxt(id, s.weight)}${s.reps ? ` · ${s.reps} Wdh.` : ''}${s.emom ? ` · EMOM ${s.emom}` : ''}${s.ladders ? ` · ${s.ladders} Leitern` : ''}</span></li>` : '').join('') || '<li class="muted">Noch keine – wird nach dem ersten Training gefüllt.</li>'}</ul>
    </section>
    <section class="card"><h3>Datensicherung</h3>
      <p class="muted small">Deine Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig, zum Beispiel in Dateien, iCloud Drive oder Google Drive. Die Sicherung wird mit einem Passwort verschlüsselt. ${backupAgeTxt()}</p>
      ${needsInstall() ? `<p class="muted small install">${installTxt()}${st.settings.installHint ? '' : ' <button class="link inline" id="install-hint-on">Auf Heute wieder zeigen</button>'}</p>` : ''}
      <div class="pl-row"><button class="btn" id="export">${ICON.share}Sichern</button>
      <label class="btn ghost">Importieren<input type="file" id="import" accept="application/json,.json" hidden></label></div>
      <button class="link danger" id="reset">Alle Daten löschen</button>
    </section>
    <p class="disclaimer">Stechender oder ausstrahlender Schmerz, Taubheit, Schwindel oder Brustenge: sofort aufhören. Muskelbrennen und Anstrengung sind normal. Die App ersetzt keine Einweisung durch Trainer:innen oder ärztlichen Rat.<br>boly-fit · Version <span id="app-version">${versionLabel(null)}</span> · <button class="link inline" id="whats-new" aria-haspopup="dialog">Was ist neu</button> · <a href="datenschutz.html">Datenschutz</a></p>`;
  buildNumber().then((n) => { const el = $('#app-version'); if (el) el.textContent = versionLabel(n); });
  bellEditor($('#bells'), null, 'Keine Kettlebell eingetragen. Körpergewicht, Pilates und Mobilität gehen ohne. Vor einem Kettlebell-Plan fragt die App nach deinen Kettlebells.');
  dayEditor($('#days'));
  bindXp();
  bindModel(view(), () => { const y = scrollY; route(); scrollTo(0, y); }); // sofort neu zeichnen, Position bleibt
  if ($('#img-status')) {
    $('#img-load').onclick = () => warmModelImages();
    if (!imageStatusBound) { imageStatusBound = true; onImageStatus(showImageStatus); } else imageStatus();
  }
  bindGear();
  $('#cal-time').onchange = (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) update((s) => (s.settings.calTime = e.target.value)); };
  $('#cal').onclick = async () => {
    const s = get();
    const ics = buildIcs({ days: s.profile.days, time: s.settings.calTime, title: kbPlan(s.activeProgram) ? 'Kettlebell-Training' : 'Training' });
    const msg = $('#cal-msg');
    if (!ics) { msg.textContent = 'Wähle zuerst mindestens einen Trainingstag.'; return; }
    const how = await shareIcs(ics);
    if (!$('#cal-msg')) return;
    msg.textContent = how === 'cancel' ? '' : isIOS()
      ? 'Im Teilen-Menü „Kalender“ wählen oder die Datei öffnen und „Hinzufügen“ tippen. Ändern sich die Tage, den alten Termin im Kalender löschen.'
      : 'Die Datei öffnen, um den wöchentlichen Termin in deinen Kalender zu übernehmen. Ändern sich die Tage, den alten Termin im Kalender löschen.';
  };
  view().querySelectorAll('[data-toggle]').forEach((el) => (el.onchange = () => update((s) => (s.settings[el.dataset.toggle] = el.checked))));
  $('#cues').onclick = (e) => {
    const b = e.target.closest('[data-cues]');
    if (!b) return;
    update((s) => (s.settings.cues = b.dataset.cues));
    $('#cues').querySelectorAll('[data-cues]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  };
  $('#rate').onchange = (e) => { update((s) => (s.settings.voiceRate = Number(e.target.value))); preview(); };
  drawVoices();
  const off = coach.onVoices(() => ($('#voice-box') ? drawVoices() : off()));
  $('#test').onclick = preview;
  $('#export').onclick = () => exportBackup().then(() => route());
  $('#whats-new').onclick = whatsNew;
  $('#install-hint-on') && ($('#install-hint-on').onclick = () => { update((s) => (s.settings.installHint = true)); route(); });
  $('#import').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = ''; // dieselbe Datei lässt sich erneut wählen
    if (f && (await importBackup(f))) route();
  };
  $('#reset').onclick = () => {
    if (confirm('Wirklich alle Daten (Verlauf, Gewichte, Einstellungen) löschen?')) { resetAll(); exFilter.q = ''; exFilter.g = ''; location.hash = '#/start'; route(); }
  };
}

// Typische Coach-Ansagen zum Probehören
const SAMPLES = [
  'Goblet Skwott. Drei Sätze, je zehn Wiederholungen, mit 12 Kilo. Denk dran: Knie nach außen.',
  'Gut gemacht. Kurz durchschnaufen, eine Minute. Als Nächstes: Swings.',
  'Letzter Satz. Gib alles, aber sauber.',
  'Noch zehn Sekunden, mach dich bereit.',
];

function preview() {
  coach.unlock();
  coach.say(coach.vary('sample', SAMPLES), { interrupt: true });
}

const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

/** Stimmenauswahl – beste Stimme zuerst, mit Qualitätshinweis. */
function drawVoices() {
  const box = $('#voice-box');
  if (!box) return;
  const voices = coach.germanVoices();
  const cur = get().settings.voiceName;
  const local = coach.hasLocalVoice();
  const load = isApple() ? ' Auf dem iPhone etwa unter Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen › Deutsch eine Stimme laden, z. B. „Anna“ (Premium oder Erweitert), und die App neu öffnen.' : '';
  const hint = !local
    ? `<p class="muted small">Keine lokale deutsche Stimme gefunden. Die Ansagen bleiben deshalb stumm, die Signaltöne laufen weiter.${load}${voices.length ? ' Eine Online-Stimme kannst du ausdrücklich wählen; sie schickt den Ansagetext an ihren Anbieter.' : ''}</p>`
    : !coach.hasGoodVoice() && isApple()
      ? `<p class="muted small">Natürlicher klingt eine Premium- oder erweiterte Stimme: in den iPhone-Einstellungen etwa unter Bedienungshilfen › Gesprochene Inhalte › Stimmen › Deutsch z. B. „Anna“ in der Variante Premium oder Erweitert laden. Danach die App neu öffnen.</p>`
      : '';
  // Werte aus dem Browser (Name, ID) nur escapt einsetzen, auch im value-Attribut
  box.innerHTML = voices.length
    ? `<label class="field">Stimme <select id="voiceName">
        <option value="">Automatisch: ${local ? coach.voiceLabel(voices[0]) : 'keine (nur Signaltöne)'}</option>
        ${voices.map((v, i) => `<option value="${coach.esc(coach.voiceId(v))}" ${coach.voiceId(v) === cur || v.name === cur ? 'selected' : ''}>${coach.voiceLabel(v, local && i === 0 && coach.voiceTier(v) > 0)}</option>`).join('')}
      </select></label>${hint}`
    : hint;
  $('#voiceName') && ($('#voiceName').onchange = (e) => { update((s) => (s.settings.voiceName = e.target.value)); preview(); });
}

// Ansagen: ausführlich / knapp / automatisch (Standard)
const CUES = [['voll', 'ausführlich'], ['knapp', 'knapp'], ['auto', 'automatisch']];

const toggle = (key, label, on) =>
  `<label class="toggle"><span>${label}</span><input type="checkbox" data-toggle="${key}" ${on ? 'checked' : ''}><i></i></label>`;

// ---------------- Start ----------------

// Neue App-Version: Sobald ein neuer Service Worker übernimmt, einmal neu laden,
// damit nicht alte Module (z. B. alte Bilderliste) weiterlaufen. Nie mitten im Training.
let updateReady = false;
function applyUpdate() {
  if (!updateReady || !$('#player').hidden) return;
  updateReady = false;
  // Schutz gegen Reload-Schleifen: höchstens einmal pro 30 s
  const last = Number(sessionStorage.getItem('kb-sw-reload')) || 0;
  if (Date.now() - last < 30000) return;
  sessionStorage.setItem('kb-sw-reload', String(Date.now()));
  location.reload();
}

if (!framed && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  const sw = navigator.serviceWorker;
  let hadController = !!sw.controller; // erster Besuch: beim ersten Übernehmen nicht neu laden
  sw.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    updateReady = true;
    applyUpdate();
  });
  sw.register('sw.js').then((reg) => {
    // iOS hält Home-Screen-Apps lange im Speicher: beim Zurückkehren nach Updates schauen
    document.addEventListener('visibilitychange', () => {
      applyUpdate();
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
  // Notfallplan (SECURITY.md): Service Worker im Bereich der App, die ein anderes Skript als sw.js nutzen
  // (z. B. nach einer kompromittierten Auslieferung), abmelden. Andere Pfade des Ursprungs bleiben unberührt.
  const ownSw = new URL('sw.js', location.href).href;
  const appBase = new URL('./', location.href).href;
  sw.getRegistrations?.().then((regs) => regs.forEach((r) => {
    const url = (r.active || r.waiting || r.installing)?.scriptURL;
    if (url && url !== ownSw && r.scope.startsWith(appBase)) r.unregister().catch(() => {});
  })).catch(() => {});
}
if (!framed) {
  save();
  askPersist();
  checkMoved();
  // Trainingsmodell „Frau“: deren Bilder im Hintergrund für offline nachladen (sobald der Service Worker steuert)
  navigator.serviceWorker?.ready.then(() => setTimeout(warmModelImages, 3000)).catch(() => {});
  // Unterbrochenes Training von heute: beim Öffnen zuerst „Heute“ mit der Karte zum Fortsetzen zeigen
  if (get().profile.onboarded && loadLive() && !/^#\/?(heute)?$/.test(location.hash)) history.replaceState(null, '', '#/heute');
  route();
}
