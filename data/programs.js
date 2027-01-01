// Trainingspläne.
// Block-Typen:
//  sets     { ex, sets, reps:[min,max] }                       – Sätze mit Wiederholungsbereich (Doppel-Progression)
//  ladder   { ex, rungs:[1,2,3], ladders:[min,max], restRung } – Leitern, Progression über Anzahl Leitern
//  emom     { ex, minutes, reps:[min,max] }                    – jede Minute X Wdh., Rest der Minute Pause
//  interval { name, work, rest, rounds, exercises:[…] }        – z. B. Tabata, Übungen im Wechsel
//  circuit  { rounds, rest, items:[{ex, reps}|{ex, seconds}] } – Zirkel, Pause nach jeder Runde
//  timed    { ex, seconds, sides, turns, rounds, rest, light, note }
//                                                              – Zeitübung (Mobilität, Tragen, Halten); sides: seconds je Seite,
//                                                                turns: seconds geteilt auf zwei Richtungen (turns der Übung)
//  pair     { name, rounds, intervall, items:[{ex, reps:[min,max]}, …] }
//                                                              – Supersatz: zwei (oder drei) Übungen im Wechsel, jede mit
//                                                                eigenem Wiederholungsbereich (Doppel-Progression);
//                                                                intervall: true = Intervall-Paar mit kurzen Übergängen
//  rest     { seconds }
//  warmup / cooldown { list }                                  – Standard-Aufwärmen bzw. Cool-down (list: eigene Liste)
// Die Pausen zwischen Sätzen derselben Übung (30 s, ein- wie beidseitig), beim Übungswechsel (90 s) und
// in Supersätzen setzt js/workout.js zentral (REST).
// Eine Einheit kann die Wechselpause mit changeRest überschreiben.
// maxTraining (Minuten) an einer Einheit: Obergrenze fürs Haupttraining. Liegt die Schätzung wegen hoher
// Stufen darüber, fällt eine Runde bzw. Leiter weg (fitWorkout in js/workout.js).
// days an einem Plan: Trainingstage, die beim Aktivieren eingestellt werden (0 = So … 6 = Sa).
// Kettlebell-Pläne (alle ohne bw und ohne kbOptional) fragen ohne eingetragene Kettlebell vor dem
// Aktivieren bzw. Start nach den Kettlebells (js/app.js). kbOptional: Plan geht auch ohne Kettlebell
// (Mobilität: leichte Übungen ohne Gewicht); needsKb an einem Block: entfällt ohne Kettlebell (forWeek).
// fromWeek / toWeek an einem Block: nur ab bzw. bis zu dieser Planwoche (z. B. Snatch erst ab Woche 3).
// Weitere Block-Felder: bw (ohne Kettlebell, auch bei Kettlebell-Übungen), level (feste Stufe
// einer Stufen-Übung, z. B. im Aufwärmen; sonst gilt die aktuelle Stufe des Nutzers),
// hold (Zeitübung ohne Gewicht, die trotzdem anstrengt, z. B. Unterarmstütz: danach normale Wechselpause).
// range / step / bellUp an einer Zeitübung (Tragen, Halten): Die Zeit steigt um step Sekunden (Standard 5), wenn jede
//   Runde voll gehalten wurde, bis zum oberen Ende von range; mit bellUp danach die nächstschwerere Kettlebell und
//   wieder unten (holdSuggestions in js/workout.js). seconds ist der Startwert.
// lightOnly an einem Block: nie schwerer als die leichteste Kettlebell (Windmühle in der Mobilität).
// Intervalle (Tabata) nehmen eine Kettlebell leichter als die Sätze und höchstens die mittlere Stufe (js/workout.js).
// setRest an einer Einheit: Pause zwischen Sätzen statt 30 s (Pilates: ruhiger Fluss).
// noteInfo an einem Block: note ist nur eine Ablaufinfo (z. B. „Vorstufe zum Swing: …“), kein Technik-Tipp.
//   Der Trainer sagt dann zusätzlich einen Tipp aus cues (sonst ersetzt note den Tipp, siehe tipTxt in js/player.js).
// Aufwärmen und Cool-down: Vor jeder Übung erklärt der Trainer kurz, was zu tun ist (immer, unabhängig von
//   der Einstellung „Ansagen“): how am Eintrag, sonst how der Übung in data/exercises.js. Höchstens etwa
//   20 Wörter, damit es in den Übergang passt (REST.explain in js/workout.js). note bleibt der Bildschirmtext.
// warmup.noSet: kein Aufwärmsatz der ersten Hauptübung (Pilates: das Aufwärmen ist schon die Vorbereitung).
// Übungen mit gear (Ring, Band, Ball) ersetzt der Trainer durch ihre Matten-Variante (mat), wenn das
// Hilfsmittel fehlt (forWeek in js/workout.js).

export const WARMUP = [
  { type: 'timed', ex: 'cat-cow', seconds: 30 },
  { type: 'timed', ex: 'worlds-greatest-stretch', seconds: 30, sides: true },
  { type: 'timed', ex: 'halo', seconds: 30, light: true, turns: true },
  { type: 'timed', ex: 'around-the-world', seconds: 30, light: true, turns: true },
  { type: 'timed', ex: 'goblet-squat', seconds: 20, light: true, note: 'Unten halten, mit den Ellbogen die Knie sanft nach außen drücken.',
    how: 'Kettlebell vor der Brust, tief in die Hocke sinken und unten bleiben. Mit den Ellbogen die Knie sanft nach außen drücken.' },
  { type: 'timed', ex: 'deadlift', seconds: 30, light: true, note: 'Leichte, lockere Wiederholungen – Hüftbeuge einschleifen.',
    how: 'Lockere Wiederholungen: Hüfte nach hinten schieben, Rücken lang, dann aufrichten und oben den Po anspannen.' },
];

export const COOLDOWN = [
  { type: 'timed', ex: 'hip-flexor-stretch', seconds: 30, sides: true },
  { type: 'timed', ex: 'cat-cow', seconds: 40 },
];

// Körpergewicht-Plan: Aufwärmen und Cool-down ohne Kettlebell
export const WARMUP_BW = [
  { type: 'timed', ex: 'cat-cow', seconds: 30 },
  { type: 'timed', ex: 'arm-circles', seconds: 30, turns: true },
  { type: 'timed', ex: 'worlds-greatest-stretch', seconds: 30, sides: true },
  { type: 'timed', ex: 'squat', level: 0, seconds: 30, note: 'Locker und ohne Rucksack, mit jeder Wiederholung etwas tiefer.',
    how: 'Ohne Rucksack, Füße schulterbreit. Hüfte nach hinten und unten, Fersen am Boden, mit jeder Wiederholung etwas tiefer.' },
  { type: 'timed', ex: 'bridge', level: 0, seconds: 30, note: 'Ohne Rucksack, oben kurz halten.',
    how: 'Ohne Rucksack in Rückenlage, Füße aufgestellt. Über die Fersen das Becken heben, oben kurz halten, Po fest.' },
];

export const COOLDOWN_BW = [
  { type: 'timed', ex: 'chest-stretch', seconds: 30, sides: true },
  { type: 'timed', ex: 'hip-flexor-stretch', seconds: 30, sides: true },
  { type: 'timed', ex: 'cat-cow', seconds: 40 },
];

// Pilates: Aufwärmen und Cool-down auf der Matte
export const WARMUP_PI = [
  { type: 'timed', ex: 'pi-breathing', seconds: 45, note: 'Seitlich in die Rippen einatmen, lang ausatmen und den Bauch sanft nach innen ziehen.' },
  { type: 'timed', ex: 'cat-cow', seconds: 30, note: 'Langsam, im Rhythmus deiner Atmung.' },
  { type: 'timed', ex: 'pi-roll-down', seconds: 30, note: 'Zwei- bis dreimal langsam ab- und wieder aufrollen.' },
  { type: 'timed', ex: 'pi-open-book', seconds: 30, sides: true },
];

export const COOLDOWN_PI = [
  { type: 'timed', ex: 'pi-rest', seconds: 40 },
  { type: 'timed', ex: 'pi-twist', seconds: 30, sides: true },
  { type: 'timed', ex: 'pi-breathing', seconds: 30, note: 'Ganz ruhig ausatmen und nachspüren.',
    how: 'Ganz ruhig in Rückenlage liegen. Lang ausatmen, den Körper schwer werden lassen und nachspüren.' },
];

const WARM_PI = { type: 'warmup', list: WARMUP_PI, noSet: true };
const COOL_PI = { type: 'cooldown', list: COOLDOWN_PI };

// Pilates: Haltezeiten und Stufen steigen mit den Planwochen (Woche 1–2, 3–4, 5–6)
const HUNDRED = [
  { type: 'timed', ex: 'pi-hundred', level: 0, seconds: 30, hold: true, toWeek: 2, note: 'Fünf Zählzeiten einatmen, fünf ausatmen. Der Rumpf bleibt ruhig.' },
  { type: 'timed', ex: 'pi-hundred', level: 1, seconds: 40, hold: true, fromWeek: 3, toWeek: 4, note: 'Fünf Zählzeiten einatmen, fünf ausatmen. Zieht der Nacken, den Kopf ablegen.' },
  { type: 'timed', ex: 'pi-hundred', level: 2, seconds: 50, hold: true, fromWeek: 5, note: 'Die Beine nur so tief, wie der untere Rücken ruhig liegt. Zieht der Nacken, den Kopf ablegen.' },
];
const PLANK = [
  { type: 'timed', ex: 'pi-plank', level: 0, seconds: 20, rounds: 2, hold: true, toWeek: 2, note: 'Lang machen vom Kopf bis zu den Knien, ruhig weiteratmen.' },
  { type: 'timed', ex: 'pi-plank', level: 1, seconds: 25, rounds: 2, hold: true, fromWeek: 3, toWeek: 4, note: 'Lang machen vom Kopf bis zu den Fersen, ruhig weiteratmen.' },
  { type: 'timed', ex: 'pi-plank', level: 2, seconds: 30, rounds: 2, hold: true, fromWeek: 5, note: 'Beine im Wechsel heben, das Becken bleibt ruhig.' },
];
/** Sätze eines Pilates-Blocks: Woche 1–2 zwei Sätze, ab Woche 3 drei. */
const grow = (b) => [{ ...b, sets: 2, toWeek: 2 }, { ...b, sets: 3, fromWeek: 3 }];

const WARM_BW = { type: 'warmup', list: WARMUP_BW };
const COOL_BW = { type: 'cooldown', list: COOLDOWN_BW };

export const PROGRAMS = [
  {
    id: 'grundlagen',
    name: 'Grundlagen: Technik & Basis',
    short: 'Grundlagen',
    goal: 'Technik',
    level: 'Einsteiger',
    weeks: 4,
    perWeek: 3,
    description:
      'Der Einstieg: Du lernst die wichtigsten Grundmuster – Hüftbeuge, Kniebeuge, Ziehen, Drücken, Rumpf und den Turkish Get-up. Technik geht immer vor Gewicht.',
    more:
      'In Woche 1–2 gibt es Lernstufen: den Dead-Stop-Swing vor dem Swing und den Halben Get-up vor dem ganzen. Wiederholungen werden langsam gesteigert, bevor die nächste Kettlebell dran ist.',
    workouts: [
      {
        id: 'a',
        name: 'A – Hüftbeuge & Kniebeuge',
        blocks: [
          { type: 'warmup' },
          { type: 'sets', ex: 'deadlift', sets: 3, reps: [8, 12] },
          { type: 'sets', ex: 'dead-stop-swing', sets: 2, reps: [5, 8], toWeek: 2, noteInfo: true, note: 'Vorstufe zum Swing: Jede Wiederholung startet am Boden und endet dort. Kurz neu ausrichten, dann der nächste Hike.' },
          { type: 'sets', ex: 'swing', sets: 2, reps: [10, 15], toWeek: 2, note: 'Jetzt ohne Absetzen – die Kraft kommt aus der Hüfte, die Arme sind nur Seile.' },
          { type: 'sets', ex: 'swing', sets: 4, reps: [10, 15], fromWeek: 3, note: 'Die Kraft kommt aus der Hüfte – die Arme sind nur Seile.' },
          { type: 'sets', ex: 'goblet-squat', sets: 3, reps: [8, 12] },
          { type: 'sets', ex: 'glute-bridge', sets: 2, reps: [8, 12], note: 'Oben kurz halten und den Po fest anspannen.' },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'b',
        name: 'B – Get-up, Ziehen & Drücken',
        blocks: [
          { type: 'warmup' },
          { type: 'sets', ex: 'half-getup', sets: 2, reps: [2, 3], toWeek: 2, noteInfo: true, note: 'Lernstufe zum Get-up: nur bis zum Sitzen auf der Hand, wer sicher ist, stemmt noch die Hüfte hoch. Erst ohne Kettlebell, zum Beispiel mit einem Schuh auf der Faust.' },
          { type: 'sets', ex: 'getup', sets: 2, reps: [1, 2], fromWeek: 3, noteInfo: true, note: 'Langsam! Jede Position kurz halten. Erst ohne Kettlebell lernen, zum Beispiel mit einem Schuh auf der Faust.' },
          { type: 'sets', ex: 'row', sets: 3, reps: [8, 12] },
          { type: 'sets', ex: 'floor-press', sets: 2, reps: [8, 12] },
          { type: 'sets', ex: 'dead-bug', sets: 2, reps: [5, 8], note: 'Langsam, der untere Rücken bleibt am Boden.' },
          { type: 'cooldown' },
        ],
      },
    ],
  },
  {
    id: 'aufbau',
    name: 'Aufbau: Einarmig & explosiv',
    short: 'Aufbau',
    goal: 'Technik & Kraft',
    level: 'Nach den Grundlagen',
    weeks: 4,
    perWeek: 3,
    description:
      'Die Brücke von den Grundlagen zu Kraft und Kondition: einarmiger Swing, Clean und Push Press, ab Woche 3 die ersten vorsichtigen Snatches. Voraussetzung: Swing und Goblet Squat sitzen sauber.',
    more:
      'Dazu Goblet Squat, Bulgarische Kniebeuge, Rudern, Get-up, Rack-Tragen und Rumpf. Explosive Übungen kommen immer zuerst, solange du frisch bist.',
    workouts: [
      {
        id: 'a',
        name: 'A – Einarmiger Swing & Push Press',
        blocks: [
          { type: 'warmup' },
          { type: 'sets', ex: 'one-arm-swing', sets: 3, reps: [8, 12], note: 'Die Schulter bleibt gepackt, die Brust zeigt nach vorne.' },
          { type: 'sets', ex: 'push-press', sets: 3, reps: [5, 8], note: 'Kurzer, schneller Dip – die Beine starten, der Arm vollendet.' },
          { type: 'sets', ex: 'goblet-squat', sets: 3, reps: [8, 12] },
          { type: 'timed', ex: 'rack-carry', seconds: 30, range: [30, 60], step: 15, bellUp: true, sides: true, rounds: 2, note: 'Aufrecht gehen, Ellbogen am Rumpf, ruhig weiteratmen.' },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'b',
        name: 'B – Clean, Get-up & Rudern',
        blocks: [
          { type: 'warmup' },
          { type: 'sets', ex: 'clean', sets: 3, reps: [5, 8], note: 'Nah am Körper, die Kettlebell landet weich in der Rack-Position.' },
          { type: 'sets', ex: 'getup', sets: 2, reps: [1, 2] },
          { type: 'sets', ex: 'row', sets: 3, reps: [6, 10] },
          { type: 'sets', ex: 'dead-bug', sets: 2, reps: [4, 6], note: 'Langsam, der untere Rücken bleibt am Boden.' },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'c',
        name: 'C – Swing, Snatch-Vorstufe & Drücken',
        blocks: [
          { type: 'warmup' },
          { type: 'sets', ex: 'one-arm-swing', sets: 3, reps: [8, 12] },
          { type: 'sets', ex: 'high-pull', sets: 2, reps: [5, 8], toWeek: 2, note: 'Vorstufe zum Snatch: Ellbogen hoch und nach hinten, die Kraft kommt aus der Hüfte.' },
          { type: 'sets', ex: 'snatch', sets: 2, reps: [3, 5], fromWeek: 3, noteInfo: true, note: 'Nur wenige, saubere Wiederholungen – erst wenn Clean und Einarmiger Swing sicher sitzen. Sonst High Pull machen.' },
          { type: 'sets', ex: 'push-press', sets: 2, reps: [5, 8] },
          { type: 'sets', ex: 'bulgarian-split-squat', sets: 2, reps: [5, 8], noteInfo: true, note: 'Hinterer Fuß auf einer stabilen Unterlage, die nicht rutscht. Kettlebell im Goblet-Griff.' },
          { type: 'sets', ex: 'row', sets: 2, reps: [8, 12] },
          { type: 'cooldown' },
        ],
      },
    ],
  },
  {
    id: 'kraft',
    name: 'Kraft: Clean, Press & Squat',
    short: 'Kraft',
    goal: 'Kraft',
    level: 'Nach den Grundlagen',
    weeks: 6,
    perWeek: 3,
    description:
      'Klassisches Krafttraining: weniger Wiederholungen, mehr Spannung. Voraussetzung: Swing und Goblet Squat sitzen sauber.',
    more:
      'Clean und Press-Leitern, Bodendrücken, Front Squats, Ausfallschritte zur Seite, Rudern in zwei Einheiten, einbeiniges Kreuzheben (in Woche 1–2 als Kickstand-Kreuzheben), Swing-EMOM, Überkopf-Tragen und Get-ups – mit einer oder mehreren Kettlebells. Auf jedes Drücken kommt ein Zug.',
    workouts: [
      {
        id: 'a',
        name: 'A – Press-Leitern',
        blocks: [
          { type: 'warmup' },
          { type: 'sets', ex: 'clean', sets: 2, reps: [5, 8] },
          { type: 'ladder', ex: 'press', rungs: [1, 2, 3], ladders: [3, 5], restRung: 15, note: 'Leiter: 1, 2, 3 Wdh. pro Seite, dann von vorne.' },
          { type: 'sets', ex: 'row', sets: 2, reps: [6, 10], note: 'Der Gegenzug zum Drücken: Ellbogen zur Hüfte, Schulterblatt nach hinten.' },
          { type: 'timed', ex: 'overhead-carry', seconds: 30, range: [30, 45], step: 5, sides: true, rounds: 1, note: 'Leichte Kettlebell. Arm senkrecht, Bizeps am Ohr – wird der Arm müde, abstellen.' },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'b',
        name: 'B – Get-up & Ziehen',
        blocks: [
          { type: 'warmup' },
          { type: 'timed', ex: 'armbar', seconds: 20, sides: true, light: true, note: 'Vorbereitung für den Get-up: Schulter stabil, Blick zur Kettlebell.' },
          { type: 'sets', ex: 'getup', sets: 2, reps: [1, 2] },
          { type: 'sets', ex: 'kickstand-deadlift', sets: 2, reps: [6, 10], toWeek: 2, noteInfo: true, note: 'Brücke zum Einbeinigen Kreuzheben: Das hintere Bein stützt nur auf dem Fußballen.' },
          { type: 'sets', ex: 'single-leg-deadlift', sets: 2, reps: [6, 10], fromWeek: 3 },
          { type: 'sets', ex: 'row', sets: 3, reps: [6, 10] },
          { type: 'sets', ex: 'floor-press', sets: 2, reps: [5, 8], note: 'Waagrechtes Drücken als Gegenstück zum Rudern. Ellbogen etwa 45 Grad vom Körper.' },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'c',
        name: 'C – Beine & Swing-EMOM',
        blocks: [
          { type: 'warmup' },
          { type: 'emom', ex: 'swing', minutes: 8, reps: [10, 15] },
          { type: 'sets', ex: 'front-squat', sets: 3, reps: [5, 8] },
          { type: 'sets', ex: 'lateral-lunge', sets: 2, reps: [6, 10] },
          { type: 'cooldown' },
        ],
      },
    ],
  },
  {
    id: 'kondition',
    name: 'Kondition: Intervalle & Zirkel',
    short: 'Kondition',
    goal: 'Kondition',
    level: 'Swing sitzt sicher',
    weeks: 4,
    perWeek: 3,
    description:
      'Kurze, intensive Einheiten für Ausdauer und Kraftausdauer: Swing-EMOMs, Tabata-Intervalle und Zirkeltraining. Wähle eine Kettlebell, mit der die Technik auch müde sauber bleibt.',
    more:
      'Für den Fettabbau zählen vor allem Regelmäßigkeit und Ernährung.',
    workouts: [
      {
        id: 'a',
        name: 'A – Swing-EMOM',
        blocks: [
          { type: 'warmup' },
          { type: 'emom', ex: 'swing', minutes: 12, reps: [10, 15], noteInfo: true, note: 'Jeder Swing kraftvoll. Wenn die Technik nachlässt: abstellen und erst in der nächsten Minute weiter.' },
          { type: 'timed', ex: 'suitcase-carry', seconds: 40, range: [30, 60], step: 15, bellUp: true, sides: true, rounds: 2, rest: 20 },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'b',
        name: 'B – Doppel-Tabata',
        blocks: [
          { type: 'warmup' },
          { type: 'interval', name: 'Tabata 1', work: 20, rest: 10, rounds: 8, exercises: ['swing', 'goblet-squat'] },
          { type: 'interval', name: 'Tabata 2', work: 20, rest: 10, rounds: 8, exercises: ['high-pull', 'reverse-lunge'], note: 'Einarmige Übungen: bei jeder Runde die Seite wechseln.' },
          { type: 'timed', ex: 'suitcase-carry', seconds: 30, range: [30, 60], step: 15, bellUp: true, sides: true, rounds: 2 },
          { type: 'timed', ex: 'dead-bug', seconds: 30, range: [30, 45], step: 5, rounds: 3, rest: 20, note: 'Beine im Wechsel, langsam. Der untere Rücken bleibt am Boden. Mit Kettlebell nur, wenn du sie schon in den Sätzen nimmst.' },
          { type: 'cooldown' },
        ],
      },
      {
        id: 'c',
        name: 'C – Ganzkörper-Zirkel',
        blocks: [
          { type: 'warmup' },
          {
            type: 'circuit', rounds: 5, rest: 60,
            items: [
              { ex: 'deadlift', reps: 10 },
              { ex: 'goblet-squat', reps: 10 },
              { ex: 'swing', reps: 12 },
              { ex: 'row', reps: 6 },
              { ex: 'thruster', reps: 5 },
            ],
          },
          { type: 'cooldown' },
        ],
      },
    ],
  },
  {
    id: 'koerpergewicht',
    name: 'Körpergewicht',
    short: 'Körpergewicht',
    goal: 'Ohne Kettlebell',
    level: 'Allgemeine Fitness',
    weeks: 6,
    perWeek: 4,
    bw: true,
    days: [1, 2, 4, 5], // Mo, Di, Do, Fr – werden beim Aktivieren als Trainingstage eingestellt
    description:
      'Ganzkörpertraining ohne Kettlebell – nur Boden, Wand und ein beladbarer Rucksack (ohne Rucksack ein stabiler Tisch zum Rudern). Du steigerst dich über schwerere Stufen einer Übung: Hast du das obere Ziel geschafft, schlägt der Trainer die nächste Stufe vor.',
    more:
      'Kurze, dichte Einheiten mit Supersätzen, Intervall-Paaren, Leitern und Tabata. Auf jeden Druck kommt ein Zug: Rudern mit dem Rucksack, Y-T-W und Rückenstrecker. Ohne Rucksack (Mehr › Mein Equipment) nimmt der Trainer die Stufen ohne Last und statt Rudern mit Rucksack das Tisch-Rudern unter einem stabilen Tisch, ohne Tisch Y-T-W. Rucksack: leicht etwa 5 kg, mittel etwa 10 kg, schwer 15 kg oder mehr (1 Liter Wasser = 1 kg). Flaschen oder Bücher fest verpacken, Schweres nah an den Rücken, alle Gurte straff. 4 Einheiten pro Woche: Montag, Dienstag, Donnerstag und Freitag. Auf hohen, vor allem einseitigen und langsamen Stufen fällt eine Runde oder Leiter weg, damit das Haupttraining möglichst bei 20 Minuten bleibt. Jede Übung behält mindestens zwei Runden bzw. Leitern – auf den höchsten Stufen kann es deshalb etwas länger dauern.',
    workouts: [
      {
        id: 'a',
        name: 'A – Supersätze: Drücken, Ziehen, Beine',
        maxTraining: 20, // Minuten Haupttraining, sonst wird gekürzt (fitWorkout in js/workout.js)
        blocks: [
          WARM_BW,
          { type: 'pair', name: 'Supersatz 1', rounds: 3, bw: true, items: [{ ex: 'pushup', reps: [5, 12] }, { ex: 'backpack-row', reps: [8, 15] }] },
          { type: 'pair', name: 'Supersatz 2', rounds: 3, bw: true, items: [{ ex: 'squat', reps: [10, 20] }, { ex: 'back-extension', reps: [8, 15] }] },
          { type: 'timed', ex: 'dead-bug-bw', seconds: 30, range: [30, 45], step: 5, rounds: 2, bw: true, note: 'Arme gestreckt zur Decke. Arm und Bein gegengleich langsam absenken.' },
          COOL_BW,
        ],
      },
      {
        id: 'b',
        name: 'B – Intervall-Paare',
        maxTraining: 20, // Minuten Haupttraining, sonst wird gekürzt (fitWorkout in js/workout.js)
        changeRest: 60, // dichte Einheit: kürzere Pause zwischen den Intervallen
        blocks: [
          WARM_BW,
          { type: 'pair', name: 'Intervall 1', rounds: 3, intervall: true, bw: true, noteInfo: true, note: 'Im Wechsel, nur kurze Übergänge. Geht es nicht mehr sauber, lieber eine Wiederholung weniger.', items: [{ ex: 'split-squat', reps: [6, 10] }, { ex: 'pike-pushup', reps: [4, 8] }, { ex: 'backpack-row', reps: [8, 15] }] },
          { type: 'pair', name: 'Intervall 2', rounds: 4, intervall: true, bw: true, items: [{ ex: 'bridge', reps: [10, 15] }, { ex: 'ytw', reps: [4, 8] }] },
          { type: 'timed', ex: 'dead-bug-bw', seconds: 30, range: [30, 45], step: 5, rounds: 2, rest: 20, bw: true, note: 'Arme gestreckt zur Decke. Arm und Bein gegengleich langsam absenken.' },
          COOL_BW,
        ],
      },
      {
        id: 'c',
        name: 'C – Leitern & Tabata',
        maxTraining: 20, // Minuten Haupttraining, sonst wird gekürzt (fitWorkout in js/workout.js)
        blocks: [
          WARM_BW,
          { type: 'ladder', ex: 'pushup', rungs: [1, 2, 3], ladders: [3, 4], restRung: 15, bw: true, note: 'Leiter: 1, 2, 3 Wiederholungen, dann von vorne.' },
          { type: 'ladder', ex: 'backpack-row', rungs: [2, 4, 6], ladders: [3, 4], restRung: 15, bw: true, note: 'Leiter: 2, 4, 6 Wiederholungen, dann von vorne.' },
          { type: 'interval', name: 'Tabata', work: 20, rest: 10, rounds: 8, exercises: ['squat', 'mountain-climber'], bw: true },
          COOL_BW,
        ],
      },
      {
        id: 'd',
        name: 'D – Einbeinig, Schultern & Tabata',
        maxTraining: 20, // Minuten Haupttraining, sonst wird gekürzt (fitWorkout in js/workout.js)
        blocks: [
          WARM_BW,
          { type: 'pair', name: 'Supersatz 1', rounds: 3, bw: true, items: [{ ex: 'split-squat', reps: [6, 10] }, { ex: 'backpack-row', reps: [8, 15] }] },
          { type: 'pair', name: 'Supersatz 2', rounds: 2, bw: true, items: [{ ex: 'pike-pushup', reps: [4, 8] }, { ex: 'back-extension', reps: [8, 15] }] },
          { type: 'interval', name: 'Tabata', work: 20, rest: 10, rounds: 8, exercises: ['squat-thrust', 'mountain-climber'], bw: true },
          COOL_BW,
        ],
      },
    ],
  },
  {
    id: 'pilates',
    name: 'Pilates: Matte & Körpermitte',
    short: 'Pilates',
    goal: 'Körpermitte',
    level: 'Einsteiger',
    weeks: 6,
    perWeek: 3,
    bw: true,
    pilates: true, // ruhige Ansagen, Bewertung nach Kontrolle statt Wiederholungen in Reserve
    description:
      'Ruhiges Training auf der Matte für Körpermitte, Rücken und Haltung. Du startest einfach, Stufen und Haltezeiten steigen über die Wochen.',
    more:
      'Langsam und kontrolliert, im Rhythmus der Atmung: meist mit dem Ausatmen bewegen, die Wirbelsäule bleibt neutral, der Bauch sanft angespannt. Pilates-Ring, Mini-Band und kleiner Ball sind optional – fehlt eins, nimmt der Trainer eine Variante auf der Matte (Mehr › Mein Equipment). Haltezeiten und Stufen von Hundert und Unterarmstütz steigen in Woche 3 und 5, ab Woche 3 gibt es einen Satz mehr.',
    safety:
      'Nacken entlasten: Zieht es bei Übungen mit gehobenem Kopf, den Kopf ablegen. Bei Schmerz abbrechen. Bei Schwangerschaft, Bandscheiben- oder Rückenbeschwerden vorher ärztlich abklären.',
    workouts: [
      {
        id: 'a',
        name: 'A – Mitte & Rücken',
        setRest: 20, // ruhiger Fluss: kurze Pausen zwischen den Sätzen
        changeRest: 30,
        blocks: [
          WARM_PI,
          ...HUNDRED,
          ...grow({ type: 'sets', ex: 'pi-roll-up', reps: [4, 8], bw: true, note: 'Langsam, Wirbel für Wirbel. Mit dem Ausatmen rollen.' }),
          ...grow({ type: 'sets', ex: 'pi-ring-bridge', reps: [5, 8], bw: true }),
          { type: 'sets', ex: 'pi-toe-tap', sets: 2, reps: [5, 8], bw: true },
          { type: 'sets', ex: 'pi-swimming', sets: 2, reps: [5, 8], bw: true },
          ...PLANK,
          COOL_PI,
        ],
      },
      {
        id: 'b',
        name: 'B – Seitlage & Hüfte',
        setRest: 20,
        changeRest: 30,
        blocks: [
          WARM_PI,
          ...HUNDRED,
          ...grow({ type: 'sets', ex: 'pi-bridge', reps: [5, 8], bw: true, note: 'Wirbel für Wirbel hoch und genauso zurück.' }),
          { type: 'sets', ex: 'pi-band-clam', sets: 2, reps: [8, 10], bw: true },
          { type: 'sets', ex: 'pi-side-kick', sets: 2, reps: [8, 10], bw: true },
          { type: 'sets', ex: 'pi-leg-circles', sets: 2, reps: [4, 6], bw: true, noteInfo: true, note: 'Nach der Hälfte die Richtung wechseln.' },
          { type: 'timed', ex: 'pi-side-plank', level: 0, seconds: 20, sides: true, hold: true, fromWeek: 3, toWeek: 4 },
          { type: 'timed', ex: 'pi-side-plank', level: 1, seconds: 20, sides: true, hold: true, fromWeek: 5 },
          COOL_PI,
        ],
      },
      {
        id: 'c',
        name: 'C – Fluss & Drehung',
        setRest: 20,
        changeRest: 30,
        blocks: [
          WARM_PI,
          ...grow({ type: 'sets', ex: 'pi-ball-rollback', reps: [5, 8], bw: true }),
          { type: 'sets', ex: 'pi-toe-tap', sets: 2, reps: [5, 8], bw: true },
          { type: 'sets', ex: 'pi-ring-sidelift', sets: 2, reps: [6, 8], bw: true },
          { type: 'sets', ex: 'pi-spine-twist', sets: 2, reps: [3, 5], bw: true },
          ...grow({ type: 'sets', ex: 'pi-swimming', reps: [5, 8], bw: true }),
          ...PLANK,
          COOL_PI,
        ],
      },
    ],
  },
  {
    id: 'mobilitaet',
    name: 'Mobilität & Rücken',
    short: 'Mobilität',
    goal: 'Beweglichkeit',
    level: 'Alle',
    weeks: 0,
    perWeek: 2,
    kbOptional: true,
    description:
      'Rund 12 Minuten für Hüfte, Schultern und Rücken – als Ausgleich zum Sitzen, an trainingsfreien Tagen oder als lockere Einheit nach dem Krafttraining.',
    workouts: [
      {
        id: 'a',
        name: 'Mobilität & Rücken',
        changeRest: 30, // lockere Einheit: kurze Pausen auch beim Übungswechsel
        blocks: [
          { type: 'timed', ex: 'cat-cow', seconds: 60 },
          { type: 'timed', ex: 'worlds-greatest-stretch', seconds: 40, sides: true },
          { type: 'timed', ex: 'hip-flexor-stretch', seconds: 45, sides: true },
          { type: 'timed', ex: 'halo', seconds: 45, light: true, turns: true },
          { type: 'timed', ex: 'goblet-squat', seconds: 45, light: true, note: 'Unten halten und sanft hin und her wiegen.' },
          { type: 'timed', ex: 'armbar', seconds: 30, sides: true, light: true },
          { type: 'sets', ex: 'windmill', sets: 2, reps: [3, 5], lightOnly: true, noteInfo: true, note: 'Erst ohne Kettlebell lernen, der Arm zeigt trotzdem senkrecht nach oben. In der Mobilität höchstens die leichteste Kettlebell.' },
          { type: 'timed', ex: 'suitcase-carry', seconds: 30, sides: true, needsKb: true },
        ],
      },
    ],
  },
];

export const PROGRAM = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));
