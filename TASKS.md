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
- [ ] T19 · Codex · Optional: Nachbesserungen an Bildern (niedrige Priorität)
  - Tisch-Rudern (`table-row*`): in den „oben“-Bildern den Kopf neutraler (Kinn nicht nach oben), in den „unten“-Bildern die Hüfte gerader (Linie Fersen bzw. Knie bis Kopf).
  - Rückenstrecker an den Schläfen (`back-extension-temples`): Ellbogen deutlicher zur Seite statt nach hinten.
  - Ersatzbilder bekommen einen **neuen Dateinamen bzw. Schlüssel** (z. B. `table-row-v2-1.webp`), nicht dieselbe Datei überschreiben: Der Offline-Cache der Frauenbilder bleibt bei App-Updates erhalten und würde sonst das alte Bild behalten.
  - Prüfen mit `node tools/check-codex-pr.mjs origin/main HEAD`, PR auf frischem `codex/…`-Branch. **Kein Merge ohne Freigabe von @bolytv.**

## In Arbeit

– (nichts)

## Erledigt

- [x] Version 1.0: sichtbare Versionsanzeige in den Einstellungen (`js/version.js`, 1.0 = `boly-fit-v75`, danach 1.1, 1.2 …), mit T17 ausgeliefert (#40) – Claude Code, freigegeben von @bolytv
- [x] T17: Rückenstrecker Stufe 2, Hände an den Schläfen (`back-extension-temples`), Mann und Frau (#39, gemergt in #40) – Codex, geprüft von Claude Code
- [x] T18: Tisch-Rudern (`table-row`, `-knees`, `-raised`), 12 Bilder Mann und Frau, Tests angepasst (#37, gemergt in #38) – Codex, geprüft von Claude Code
- [x] Pflicht-Prüfung `pr-check` für `main` (Regel `main-schutz`) und Sicherheits-Runde 2 (#36) – Claude Code und @bolytv
- [x] Trainer-Ansagen: Technik in der Wechselpause, Halo/Kreisen in beide Richtungen, konkrete Seiten (#33) – Claude Code
- [x] T15: Bilder für 5 neue Kettlebell-Übungen (14 Dateien) – Codex, geprüft von Claude Code
- [x] Pilates-Plan und Trainingsmodell Mann/Frau (#14) – Claude Code
- [x] T16: Trainingsmodell Frau für alle Übungen und Pilates-Bilder (Mann und Frau), mit #17 und #21 – Codex, geprüft von Claude Code; #22 geschlossen

- [x] Tisch-Rudern – Claude Code
  - Neue Übung `table-row` (4 Stufen: Knie gebeugt, Beine gestreckt, oben halten, Füße erhöht mit Bank) und Equipment „Stabiler Tisch“ (`table`) mit Sicherheitshinweis. Ohne Rucksack wird Rudern mit Rucksack zu Tisch-Rudern, ohne Rucksack und Tisch wie bisher Y-T-W. Bestandsnutzer bekommen den Tisch einmalig (`profile.equipKnown` in `normalize()`), ein abgewählter Tisch bleibt aus. Bilder: Strichfiguren, Fotos in T18. Tests: `tests/tisch.test.mjs`.
  - Offene Idee für @bolytv: Einheit B des Körpergewicht-Plans zieht nur mit Y-T-W (Intervall 2). Mit Tisch könnte dort Tisch-Rudern stehen. Nicht umgesetzt, um den Plan nicht umzubauen.
- [x] Runde 2: Equipment, Trainingssicherheit, Pläne – Claude Code
  - Equipment: Ohne Rucksack bzw. Bank ersetzt der Trainer Stufen und Übungen (beste Stufe ohne Rucksack, Rudern mit Rucksack → Y-T-W, Bulgarische Kniebeuge ohne Bank → Ausfallschritt rückwärts) und zeigt „ohne Rucksack: …“ in Liste, Plan und Trainer; ohne Matte bzw. Handtuch ein Hinweis. Tests: `tests/equipment.test.mjs`.
  - Sicherheit: Kettlebell-Erfahrung (keine/etwas/viel, ältere Stände „viel“) deckelt Startgewichte; Bodendrücken, Dead Bug und Überkopf-Tragen leicht; „Gewicht passt?“ auch nach erster Leiter/EMOM-Minute, einmal je Kettlebell. Tests: `tests/sicherheit-training.test.mjs`.
  - Pläne: Kraft mit Rudern in A und Bodendrücken in B, Front Squat 3 Sätze statt Kreuzheben in C; Tragen/Halten steigern über die Zeit; Tabata höchstens mittlere Stufe, Kettlebell eine leichter; Entlastung im Körpergewicht-Plan wirklich ⅓ kürzer; Empfehlung Kraft ↔ Kondition ohne Schleife, Pilates-Text korrigiert. Tests: `tests/plaene.test.mjs`.
  - Offen (Entscheidung @bolytv): echte Zugübung ohne Rucksack (z. B. Rudern unter dem Tisch) bräuchte neue Übung, Equipment „Tisch“ und Bilder (dann Bildaufgabe für Codex).

- [x] Neues Design „Kalk & Lindgrün“ – Claude Code
  - Hell/Dunkel nach iPhone, Petrol/Mint für Fortschritt, Signal-Lindgrün nur für Hauptaktionen, kein Orange mehr.
  - Schriften Barlow Condensed und Manrope lokal unter `fonts/` (SIL OFL), Karten mit großem Radius, Pillen-Knöpfe.
  - Trainer: Übungsbild im Kreis mit Fortschrittsring, riesige Zahl, großer „Fertig“-Knopf. Neues App-Icon.
- [x] Paket R3 – Claude Code
  - Teil A, Fehler: Training nach Unterbrechung fortsetzen (Zwischenstand bis Mitternacht), Bewertung und Zählung nur für Hauptübungen, unvollständige Sätze steigern nicht, „ohne Kettlebell“ statt „0 kg“, Wiederholungen im Trainer an einer Stelle, Vibration nur wo verfügbar.
  - Teil B, Sicherheit: nur lokale Stimmen (sonst stumm mit Hinweis), Meldung bei vollem Speicher, Import höchstens 5000 Einträge, Hinweis bei alter unverschlüsselter Sicherung, Schutz vor Einbetten, Stimmen-ID escapt, Bildcache beim Update geleert, Passwort-Empfehlung, `SECURITY.md` ehrlich zu PRs und gemeinsamem Ursprung, Prüfskript `tools/check-codex-pr.mjs`.
  - Teil C, Bedienung: ruhiges Heute nach dem Training, Gesamtbewertung mit „Einzeln anpassen“ und „hat wehgetan“, „Tut weh“ im Trainer (auslassen, leichtere Variante, Nachfrage beim nächsten Mal), Kalender-Datei (.ics), Startgewicht prüfen, Start ohne Kettlebell, Tage in einer Reihe, Barrierefreiheit (Dynamic Type, Bildschirmleser, Kontrast, weniger Bewegung), kürzere Planbeschreibungen mit „Mehr dazu“, Kurz-Erklärung vor dem ersten Training, Verlauf mit Aufwärmen/Cool-down in je einer Zeile, „Minuten diesen Monat“.
- [x] Phase 2 aus `docs/PROJEKTPLAN.md`: P4 Steigerung mit Zwischenstufen (ab +20 %: 1 Satz, 2 Sätze, dann alle schwer), Variante an der schwersten Kettlebell, Entlastungswoche (nach 5 Trainingswochen oder 3× schwer, abwählbar); P5 Kurzcheck „fit · normal · müde“ + „Wenig Zeit“ mit Kurzfassung; P7 Wochenziel mit Serie statt Tages-Streak, Ansagen ausführlich/knapp/automatisch, großes „Fertig“ – Claude Code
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
