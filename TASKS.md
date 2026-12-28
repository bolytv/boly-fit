# TASKS.md – Aufgabenübergabe

Gemeinsame Aufgabenliste für Claude Code und Codex. Regeln stehen in [`AGENTS.md`](AGENTS.md).

**So wird die Liste benutzt:**
1. Wer eine Aufgabe übernimmt, setzt sie auf **In Arbeit** und trägt sich ein.
2. Ist der Pull Request offen, kommt sein Link in die Notiz.
3. Nach dem Merge wandert die Aufgabe nach **Erledigt**.
4. Fragen an den anderen Agenten stehen unter **Übergaben & Fragen**.

Format: `- [ ] T<Nr> · <Zuständig> · <Aufgabe>` und darunter eingerückt die Notizen.

## Offen

- [ ] T3 · Codex · Optional: eigenes `clean-1` (Hike-Position, einarmig)
  - Ersetzt die Kopie von `one-arm-swing-1`. Niedrige Priorität.
- [ ] T4 · Claude Code · Review und Qualitätskontrolle jedes weiteren Bild-PRs (laufend)
  - Geprüft werden Technik, Stil, Ausschnitt, Dateigrößen, Einträge in `images.js` und `sw.js` sowie die Darstellung in App und Trainer.

## In Arbeit

- [ ] T16 · Codex · Bilder: Trainingsmodell Frau für alle Übungen und Pilates-Plan (Mann und Frau)
  - Hintergrund: Die App hat jetzt den Plan „Pilates“ und die Einstellung „Trainingsmodell: Mann / Frau“ (Zweig `claude/pilates`). Die Auswahl Mann/Frau (Einrichtung, Mehr, Planseite) erscheint erst, wenn alle Bilder gemergt sind (`womanReady()` in `js/figure.js` prüft `data/images.js`); bis dahin zeigt die App den Mann. Es eilt nicht, gern in Gruppen.
  - Ablauf wie bei T13 und T15 (Bilder mit ChatGPT erstellen); keine kostenpflichtigen APIs ohne Freigabe (siehe `AGENTS.md`).
  - Prompts in `docs/BILD-PROMPTS.md`: Abschnitt 3c (Frau, Charakter-Prompt einmal vorweg, Pose und Ausschnitt exakt wie beim Männerbild derselben Datei), Abschnitt 3d (Pilates, je Datei ein Prompt).
  - Gleicher Zeichenstil, Hintergrund #F0F0F0, Bildausschnitt und Format wie die vorhandenen Bilder: 800 × 800 px, WebP Qualität ca. 80, kleine Dateien (bisher ca. 10 KB, höchstens 100 KB).
  - Die Frau in neutraler Sportkleidung (graues T-Shirt, schwarze Tights oder Shorts, graue Schuhe; Pilates barfuß oder graue Socken), respektvoll und nicht sexualisiert, genauso dargestellt wie der Mann.
  - Pilates-Hilfsmittel klar erkennbar und schlicht grau ohne Logo: Ring, Mini-Band, kleiner Ball; dunkelgraue Matte.
  - **Kopf richtig herum!** Bei früheren Bildern standen Köpfe in Umkehr- und Bodenpositionen verdreht oder auf dem Kopf. Bei Rückenlage, Seitlage, Bauchlage, Abrollen und Aufrollen jedes Bild vor dem Speichern prüfen: Gesicht, Kinn und Hals natürlich zur Körperlage, nie kopfüber.
  - Dateinamen exakt wie unten. Frau: Unterordner `img/exercises/w/`, gleicher Name wie das Männerbild.
  - Eintrag in `data/images.js` wie gehabt: Mann in `IMAGES` (z. B. `'pi-bridge': 2`), Frau in `IMAGES_W` (z. B. `'swing': 2`). Eine Übung zählt erst, wenn alle ihre Bilder da sind.
  - `sw.js`: nur die **Männerbilder** in den Precache, Frauenbilder **nicht** (die App lädt sie nach, wenn „Frau“ gewählt ist). `VERSION` erhöhen.
  - Prüfen: `node tools/check-codex-pr.mjs origin/main HEAD` (kennt `img/exercises/w/` und prüft den Precache).
  - PR auf einem frischen `codex/…`-Branch von `main`, kleine Gruppen (z. B. erst Pilates Mann, dann Pilates Frau, dann Frau Grundübungen …). **Kein Merge ohne Freigabe von @bolytv.**
  - **A) Frau für jede vorhandene Übung – 137 Dateien** unter `img/exercises/w/` (`w/clean-1.webp` darf wie beim Mann eine Kopie von `w/one-arm-swing-1.webp` sein):
    - `w/deadlift-1.webp`, `w/deadlift-2.webp`
    - `w/goblet-squat-1.webp`, `w/goblet-squat-2.webp`
    - `w/swing-1.webp`, `w/swing-2.webp`
    - `w/one-arm-swing-1.webp`, `w/one-arm-swing-2.webp`
    - `w/clean-1.webp`, `w/clean-2.webp`
    - `w/press-1.webp`, `w/press-2.webp`
    - `w/row-1.webp`, `w/row-2.webp`
    - `w/getup-1.webp`, `w/getup-2.webp`, `w/getup-3.webp`, `w/getup-4.webp`, `w/getup-5.webp`
    - `w/floor-press-1.webp`, `w/floor-press-2.webp`
    - `w/suitcase-carry-1.webp`, `w/suitcase-carry-2.webp`
    - `w/cat-cow-1.webp`, `w/cat-cow-2.webp`
    - `w/worlds-greatest-stretch-1.webp`, `w/worlds-greatest-stretch-2.webp`
    - `w/halo-1.webp`, `w/halo-2.webp`
    - `w/hip-flexor-stretch-1.webp`, `w/hip-flexor-stretch-2.webp`
    - `w/push-press-1.webp`, `w/push-press-2.webp`, `w/push-press-3.webp`
    - `w/front-squat-1.webp`, `w/front-squat-2.webp`
    - `w/snatch-1.webp`, `w/snatch-2.webp`
    - `w/reverse-lunge-1.webp`, `w/reverse-lunge-2.webp`
    - `w/single-leg-deadlift-1.webp`, `w/single-leg-deadlift-2.webp`
    - `w/windmill-1.webp`, `w/windmill-2.webp`
    - `w/high-pull-1.webp`, `w/high-pull-2.webp`
    - `w/thruster-1.webp`, `w/thruster-2.webp`
    - `w/armbar-1.webp`, `w/armbar-2.webp`
    - `w/glute-bridge-1.webp`, `w/glute-bridge-2.webp`
    - `w/lateral-lunge-1.webp`, `w/lateral-lunge-2.webp`
    - `w/russian-twist-1.webp`, `w/russian-twist-2.webp`
    - `w/dead-bug-1.webp`, `w/dead-bug-2.webp`
    - `w/half-kneeling-press-1.webp`, `w/half-kneeling-press-2.webp`
    - `w/around-the-world-1.webp`, `w/around-the-world-2.webp`
    - `w/pushup-1.webp`, `w/pushup-2.webp`
    - `w/backpack-row-1.webp`, `w/backpack-row-2.webp`
    - `w/squat-1.webp`, `w/squat-2.webp`
    - `w/split-squat-1.webp`, `w/split-squat-2.webp`
    - `w/bridge-pack-1.webp`, `w/bridge-pack-2.webp`
    - `w/pike-pushup-1.webp`, `w/pike-pushup-2.webp`
    - `w/back-extension-1.webp`, `w/back-extension-2.webp`
    - `w/mountain-climber-1.webp`, `w/mountain-climber-2.webp`
    - `w/squat-thrust-1.webp`, `w/squat-thrust-2.webp`
    - `w/arm-circles-1.webp`, `w/arm-circles-2.webp`
    - `w/chest-stretch-1.webp`, `w/chest-stretch-2.webp`
    - `w/ytw-1.webp`, `w/ytw-2.webp`, `w/ytw-3.webp`
    - `w/dead-bug-bw-1.webp`, `w/dead-bug-bw-2.webp`
    - `w/pushup-wall-1.webp`, `w/pushup-wall-2.webp`
    - `w/pushup-knee-1.webp`, `w/pushup-knee-2.webp`
    - `w/pushup-raised-1.webp`, `w/pushup-raised-2.webp`
    - `w/pushup-pack-1.webp`, `w/pushup-pack-2.webp`
    - `w/pushup-archer-1.webp`, `w/pushup-archer-2.webp`
    - `w/squat-pack-1.webp`, `w/squat-pack-2.webp`
    - `w/split-squat-pack-1.webp`, `w/split-squat-pack-2.webp`
    - `w/split-squat-wall-1.webp`, `w/split-squat-wall-2.webp`
    - `w/split-squat-wall-pack-1.webp`, `w/split-squat-wall-pack-2.webp`
    - `w/split-squat-skater-1.webp`, `w/split-squat-skater-2.webp`
    - `w/backpack-row-one-arm-1.webp`, `w/backpack-row-one-arm-2.webp`
    - `w/bridge-1.webp`, `w/bridge-2.webp`
    - `w/bridge-single-1.webp`, `w/bridge-single-2.webp`
    - `w/bridge-single-pack-1.webp`, `w/bridge-single-pack-2.webp`
    - `w/pike-pushup-raised-1.webp`, `w/pike-pushup-raised-2.webp`
    - `w/pike-pushup-wall-1.webp`, `w/pike-pushup-wall-2.webp`
    - `w/back-extension-superman-1.webp`, `w/back-extension-superman-2.webp`
    - `w/dead-stop-swing-1.webp`, `w/dead-stop-swing-2.webp`, `w/dead-stop-swing-3.webp`
    - `w/kickstand-deadlift-1.webp`, `w/kickstand-deadlift-2.webp`
    - `w/rack-carry-1.webp`, `w/rack-carry-2.webp`
    - `w/overhead-carry-1.webp`, `w/overhead-carry-2.webp`
    - `w/half-getup-1.webp`, `w/half-getup-2.webp`, `w/half-getup-3.webp`
    - `w/bulgarian-split-squat-1.webp`, `w/bulgarian-split-squat-2.webp`
  - **B) Pilates, Mann – 62 Dateien** unter `img/exercises/`:
    - `pi-breathing-1.webp`
    - `pi-roll-down-1.webp`, `pi-roll-down-2.webp`
    - `pi-open-book-1.webp`, `pi-open-book-2.webp`
    - `pi-rest-1.webp`
    - `pi-twist-1.webp`, `pi-twist-2.webp`
    - `pi-hundred-feet-1.webp`
    - `pi-hundred-1.webp`
    - `pi-hundred-long-1.webp`
    - `pi-rollback-1.webp`, `pi-rollback-2.webp`
    - `pi-roll-up-bent-1.webp`, `pi-roll-up-bent-2.webp`
    - `pi-roll-up-1.webp`, `pi-roll-up-2.webp`
    - `pi-ball-rollback-1.webp`, `pi-ball-rollback-2.webp`
    - `pi-bridge-tilt-1.webp`, `pi-bridge-tilt-2.webp`
    - `pi-bridge-1.webp`, `pi-bridge-2.webp`
    - `pi-bridge-leg-1.webp`, `pi-bridge-leg-2.webp`
    - `pi-ring-bridge-1.webp`, `pi-ring-bridge-2.webp`
    - `pi-toe-tap-1.webp`, `pi-toe-tap-2.webp`
    - `pi-toe-tap-reach-1.webp`, `pi-toe-tap-reach-2.webp`
    - `pi-toe-tap-double-1.webp`, `pi-toe-tap-double-2.webp`
    - `pi-swim-arms-1.webp`, `pi-swim-arms-2.webp`
    - `pi-swimming-1.webp`, `pi-swimming-2.webp`
    - `pi-swim-full-1.webp`, `pi-swim-full-2.webp`
    - `pi-side-kick-1.webp`, `pi-side-kick-2.webp`
    - `pi-side-kick-front-1.webp`, `pi-side-kick-front-2.webp`
    - `pi-ring-sidelift-1.webp`, `pi-ring-sidelift-2.webp`
    - `pi-clam-1.webp`, `pi-clam-2.webp`
    - `pi-clam-lift-1.webp`, `pi-clam-lift-2.webp`
    - `pi-band-clam-1.webp`, `pi-band-clam-2.webp`
    - `pi-leg-circles-1.webp`, `pi-leg-circles-2.webp`
    - `pi-leg-circles-long-1.webp`, `pi-leg-circles-long-2.webp`
    - `pi-plank-knee-1.webp`
    - `pi-plank-1.webp`
    - `pi-plank-leg-1.webp`
    - `pi-side-plank-knee-1.webp`
    - `pi-side-plank-1.webp`
    - `pi-spine-twist-1.webp`, `pi-spine-twist-2.webp`
  - **B) Pilates, Frau – 62 Dateien** unter `img/exercises/w/`:
    - `w/pi-breathing-1.webp`
    - `w/pi-roll-down-1.webp`, `w/pi-roll-down-2.webp`
    - `w/pi-open-book-1.webp`, `w/pi-open-book-2.webp`
    - `w/pi-rest-1.webp`
    - `w/pi-twist-1.webp`, `w/pi-twist-2.webp`
    - `w/pi-hundred-feet-1.webp`
    - `w/pi-hundred-1.webp`
    - `w/pi-hundred-long-1.webp`
    - `w/pi-rollback-1.webp`, `w/pi-rollback-2.webp`
    - `w/pi-roll-up-bent-1.webp`, `w/pi-roll-up-bent-2.webp`
    - `w/pi-roll-up-1.webp`, `w/pi-roll-up-2.webp`
    - `w/pi-ball-rollback-1.webp`, `w/pi-ball-rollback-2.webp`
    - `w/pi-bridge-tilt-1.webp`, `w/pi-bridge-tilt-2.webp`
    - `w/pi-bridge-1.webp`, `w/pi-bridge-2.webp`
    - `w/pi-bridge-leg-1.webp`, `w/pi-bridge-leg-2.webp`
    - `w/pi-ring-bridge-1.webp`, `w/pi-ring-bridge-2.webp`
    - `w/pi-toe-tap-1.webp`, `w/pi-toe-tap-2.webp`
    - `w/pi-toe-tap-reach-1.webp`, `w/pi-toe-tap-reach-2.webp`
    - `w/pi-toe-tap-double-1.webp`, `w/pi-toe-tap-double-2.webp`
    - `w/pi-swim-arms-1.webp`, `w/pi-swim-arms-2.webp`
    - `w/pi-swimming-1.webp`, `w/pi-swimming-2.webp`
    - `w/pi-swim-full-1.webp`, `w/pi-swim-full-2.webp`
    - `w/pi-side-kick-1.webp`, `w/pi-side-kick-2.webp`
    - `w/pi-side-kick-front-1.webp`, `w/pi-side-kick-front-2.webp`
    - `w/pi-ring-sidelift-1.webp`, `w/pi-ring-sidelift-2.webp`
    - `w/pi-clam-1.webp`, `w/pi-clam-2.webp`
    - `w/pi-clam-lift-1.webp`, `w/pi-clam-lift-2.webp`
    - `w/pi-band-clam-1.webp`, `w/pi-band-clam-2.webp`
    - `w/pi-leg-circles-1.webp`, `w/pi-leg-circles-2.webp`
    - `w/pi-leg-circles-long-1.webp`, `w/pi-leg-circles-long-2.webp`
    - `w/pi-plank-knee-1.webp`
    - `w/pi-plank-1.webp`
    - `w/pi-plank-leg-1.webp`
    - `w/pi-side-plank-knee-1.webp`
    - `w/pi-side-plank-1.webp`
    - `w/pi-spine-twist-1.webp`, `w/pi-spine-twist-2.webp`
  - Gesamt: 261 Bilder (137 + 62 + 62).
  - Gruppe 1–5 (56 Dateien: Atmung, Beckenkippung, Schulterbrücken, Zehentippen, Hundert, Beinkreise, Ring-Brücke, Stütze, Päckchen) geprüft und live.
  - Gruppe 6 · Codex · 12 Dateien zur Prüfung. Schwimmen in drei Stufen für beide Modelle.
  - Gruppe 7 · Codex · 12 Dateien zur Prüfung. Muschel in drei Varianten für beide Modelle.
  - Gruppe 8 · Codex · 12 Dateien zur Prüfung. Beinheben, Bein vor und zurück und Beine heben mit Ring für beide Modelle.
  - Gruppe 9 · Codex · 12 Dateien zur Prüfung. Halbes Zurückrollen mit und ohne Ball und Aufrollen mit gebeugten Knien für beide Modelle.
  - Gruppe 10 · Codex · 12 Dateien zur Prüfung. Buch öffnen, Knie zur Seite und Drehung im Sitz für beide Modelle.
  - Gruppe 11 · Codex · 8 Dateien zur Prüfung. Abrollen im Stand und Aufrollen mit gestreckten Beinen für beide Modelle.
  - Gruppe 12 · Codex · 12 Dateien zur Prüfung. Trainingsmodell Frau für deadlift, goblet-squat, swing, one-arm-swing, clean, press.
  - Gruppe 13 · Codex · 11 Dateien zur Prüfung. Trainingsmodell Frau für row, getup, floor-press, suitcase-carry.
  - Gruppe 14 · Codex · 11 Dateien zur Prüfung. Trainingsmodell Frau für cat-cow, worlds-greatest-stretch, halo, hip-flexor-stretch, push-press.
  - Gruppe 15 · Codex · 12 Dateien zur Prüfung. Trainingsmodell Frau für front-squat, snatch, reverse-lunge, single-leg-deadlift, windmill, high-pull.
  - Gruppe 16 · Codex · 12 Dateien zur Prüfung. Trainingsmodell Frau für thruster, armbar, glute-bridge, lateral-lunge, russian-twist, dead-bug.
  - Gruppe 6 (Schwimmen, 12 Dateien) muss neu: `pi-swim-arms` seitlich mit sichtbar angehobenem Arm; `pi-swim-full` und `pi-swimming` gegengleich Arm **und** Bein angehoben. Bitte im neuen Repo `bolytv/boly-fit` von `main` aus neu einreichen.

- [ ] Pilates-Plan und Trainingsmodell Mann/Frau (Zweig `claude/pilates`, wartet auf Freigabe von @bolytv) – Claude Code
  - Plan „Pilates: Matte & Körpermitte“ (6 Wochen, 3 Einheiten, 18–25 min), 20 Übungen mit Stufen, Hilfsmittel Ring/Band/Ball mit Matten-Varianten, Modell Mann/Frau mit Rückfall auf das andere Modell. Bilder folgen mit T16.
- [ ] T15 · Codex · Bilder für 5 neue Kettlebell-Übungen
  - Aus Paket P6 in `docs/PROJEKTPLAN.md`. Das Tragen ist als zwei Übungen angelegt (`rack-carry`, `overhead-carry`), deshalb 6 Übungs-IDs.
  - Prompts in `docs/BILD-PROMPTS.md`, Abschnitt 3 (ab Dead-Stop-Swing), Checkliste in Abschnitt 4. Gleiche Figur, Seitenansicht nach rechts, Kettlebell bei einseitigen Übungen in der rechten Hand.
  - Danach in `data/images.js` eintragen (z. B. `'dead-stop-swing': 3`) und die Dateien in den Precache von `sw.js` aufnehmen.
  - 14 Dateien unter `img/exercises/`:
    - `dead-stop-swing-1.webp`, `dead-stop-swing-2.webp`, `dead-stop-swing-3.webp`
    - `kickstand-deadlift-1.webp`, `kickstand-deadlift-2.webp`
    - `rack-carry-1.webp`, `rack-carry-2.webp`
    - `overhead-carry-1.webp`, `overhead-carry-2.webp`
    - `half-getup-1.webp`, `half-getup-2.webp`, `half-getup-3.webp` (Bodenpositionen leicht von oben, 1 und 2 wie `getup-2` und `getup-3`)
    - `bulgarian-split-squat-1.webp`, `bulgarian-split-squat-2.webp` (schlichte hellgraue Box als Unterlage)
  - 14 von 14 Bildern in PR #5 (altes Repo), von Claude Code geprüft, wartet auf Freigabe von @bolytv

## Erledigt

- [x] Neues Design „Kalk & Lindgrün“ (Zweig `claude/design-signal`, PR offen, wartet auf Freigabe von @bolytv) – Claude Code
  - Hell/Dunkel nach iPhone, Petrol/Mint für Fortschritt, Signal-Lindgrün nur für Hauptaktionen, kein Orange mehr.
  - Schriften Barlow Condensed und Manrope lokal unter `fonts/` (SIL OFL), Karten mit großem Radius, Pillen-Knöpfe.
  - Trainer: Übungsbild im Kreis mit Fortschrittsring, riesige Zahl, großer „Fertig“-Knopf. Neues App-Icon.
- [x] Paket R3 (Zweig `claude/paket-r3`, wartet auf Freigabe von @bolytv) – Claude Code
  - Teil A, Fehler: Training nach Unterbrechung fortsetzen (Zwischenstand bis Mitternacht), Bewertung und Zählung nur für Hauptübungen, unvollständige Sätze steigern nicht, „ohne Kettlebell“ statt „0 kg“, Wiederholungen im Trainer an einer Stelle, Vibration nur wo verfügbar.
  - Teil B, Sicherheit: nur lokale Stimmen (sonst stumm mit Hinweis), Meldung bei vollem Speicher, Import höchstens 5000 Einträge, Hinweis bei alter unverschlüsselter Sicherung, Schutz vor Einbetten, Stimmen-ID escapt, Bildcache beim Update geleert, Passwort-Empfehlung, `SECURITY.md` ehrlich zu PRs und gemeinsamem Ursprung, Prüfskript `tools/check-codex-pr.mjs`.
  - Teil C, Bedienung: ruhiges Heute nach dem Training, Gesamtbewertung mit „Einzeln anpassen“ und „hat wehgetan“, „Tut weh“ im Trainer (auslassen, leichtere Variante, Nachfrage beim nächsten Mal), Kalender-Datei (.ics), Startgewicht prüfen, Start ohne Kettlebell, Tage in einer Reihe, Barrierefreiheit (Dynamic Type, Bildschirmleser, Kontrast, weniger Bewegung), kürzere Planbeschreibungen mit „Mehr dazu“, Kurz-Erklärung vor dem ersten Training, Verlauf mit Aufwärmen/Cool-down in je einer Zeile, „Minuten diesen Monat“.
- [x] Phase 2 aus `docs/PROJEKTPLAN.md` (Zweig `claude/phase2`, wartet auf Freigabe von @bolytv): P4 Steigerung mit Zwischenstufen (ab +20 %: 1 Satz, 2 Sätze, dann alle schwer), Variante an der schwersten Kettlebell, Entlastungswoche (nach 5 Trainingswochen oder 3× schwer, abwählbar); P5 Kurzcheck „fit · normal · müde“ + „Wenig Zeit“ mit Kurzfassung; P7 Wochenziel mit Serie statt Tages-Streak, Ansagen ausführlich/knapp/automatisch, großes „Fertig“ – Claude Code
- [x] T13: 61 Bilder für den Körpergewicht-Plan (PR #2–#4) – Codex, geprüft von Claude Code, freigegeben von @bolytv
- [x] Verschlüsselte Sicherung: jede Sicherung mit Passwort (PBKDF2-SHA-256, 600 000 Iterationen, AES-256-GCM, nur Web Crypto), eigener Passwort-Dialog, Passwort wird nicht gespeichert, alte unverschlüsselte Sicherungen weiter importierbar, neues Modul `js/backup.js` – Claude Code, live
- [x] P6 aus `docs/PROJEKTPLAN.md`: 5 neue Kettlebell-Übungen (Dead-Stop-Swing, Kickstand-Kreuzheben, Rack- und Überkopf-Tragen, Halber Get-up, Bulgarische Kniebeuge) mit Strichfiguren, Einbau in Grundlagen, Aufbau und Kraft über `fromWeek`/`toWeek` – Claude Code, live. Bilder folgen mit T15.
- [x] Phase 1 aus `docs/PROJEKTPLAN.md`: P1 Daten absichern (Sicherung übers Teilen-Menü, Hinweis zur Sicherung, dauerhafter Speicher, Installations-Hinweis), P2 Roter Faden (Bilanz, Empfehlung, Plan „Aufbau“, Texte bei ausgefallenen Tagen), P3 Rekorde & Fortschritt (Bestwerte, Verlaufsgrafik) – Claude Code, live
- [x] T14: Körpergewicht-Plan (4 Einheiten, Stufen, Rucksack, Dead Bug ohne Kettlebell, Kürzung auf hohen Stufen, Trainingstage beim Aktivieren) – Claude Code, freigegeben von @bolytv. Bilder folgen mit T13.
- [x] R14: Aufwärmsatz der ersten Hauptübung am Ende des Aufwärmens – Claude Code
- [x] T12: Beidhändige Startposition für den Turkish Get-up (#1) – Codex, geprüft von Claude Code
- [x] T11: Fachliches Trainer-Review, Vorschläge R1–R13 übernommen (Schmerzregel, beidhändiges Aufnehmen, Get-up/Windmühle erst ohne Kettlebell, 60 s Pause bei beidseitigen Sätzen, Reihenfolge, Bewertung nach Wdh. in Reserve, Atmung, Swing-EMOM max. 15, Mythen entfernt) – Claude Code, freigegeben von @bolytv
- [x] T10: Körperseiten bei Hüftbeuger-Dehnung und halbkniendem Kettlebell-Press verdeutlicht (#4) – Codex, geprüft von Claude Code
- [x] Trainer-Feedback: 10-s-Übergänge, feste Pausen (30 s / 90 s), Technik-Box im Trainer, Einheiten auf 15–20 Min. Haupttraining, aufklappbares Aufwärmen/Cool-down, mehr Ansagen-Varianten, Steigerung nach geschafften Wdh. – Claude Code
- [x] Sicherheit & Datenschutz: Content-Security-Policy, Prüfung importierter Sicherungen, keine Online-Stimmen, abgesicherte Navigation, `SECURITY.md` – Claude Code
- [x] Erste App-Version (PWA, 4 Pläne, Trainer-Modus, Steigerung, Verlauf, offline) – Claude Code
- [x] 12 Bilder: `deadlift`, `goblet-squat`, `swing`, `one-arm-swing`, `press`, `clean` (je 1–2) – @bolytv mit ChatGPT, eingebaut von Claude Code
- [x] Natürlichere Sprachansagen und Auswahl der besten iPhone-Stimme – Claude Code
- [x] `AGENTS.md` und `TASKS.md` angelegt – Claude Code
- [x] GitHub Pages aktiviert – @bolytv
- [x] Update-Fix (Bilder statt Strichmännchen nach App-Update), „Cool-down“ statt „Abwärmen“, doppelte Stimmen zusammengefasst (v8) – Claude Code
- [x] T5 + T8: Stimme auf dem iPhone getestet. Entscheidung: vorerst die vorinstallierte Anna (Safari gibt Premium-Stimmen nicht frei), Tempo bleibt – @bolytv
- [x] T9 + T6: Bilder für 6 neue Übungen, Korrektur Ausfallschritt rückwärts (#3) – Codex, geprüft von Claude Code
- [x] 6 neue Übungen, Einheiten auf max. 20 Min. Haupttraining, „Kettlebell“ statt „Glocke“ – Claude Code
- [x] T1 + T2: Bilder für alle 23 Übungen (49 Bilder) – Codex, geprüft von Claude Code, gemergt mit #2 (#1 darin enthalten, geschlossen)

## Übergaben & Fragen

- **Claude Code → Codex:** Danke, T1 und T2 sind gemergt (#2, enthält #1). Neue Arbeit bitte wieder auf einem frischen `codex/…`-Branch von `main` starten. Optional: T3 und T6.
