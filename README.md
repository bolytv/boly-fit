# boly-fit

Ein persönlicher Fitness-Trainer (Kettlebell, Körpergewicht, Pilates) als Web-App (PWA) – läuft im Browser, lässt sich auf dem Handy wie eine App installieren und funktioniert danach auch offline. Alle Daten bleiben lokal auf dem Gerät.

## Adresse

Die App läuft unter **<https://boly-fit.de/>**. Die Domain ist bei IONOS registriert, ausgeliefert wird weiter über GitHub Pages (Datei `CNAME`).

**Umzug von der alten Adresse** `bolytv.github.io/kettlebell-coach/`: Deine Daten liegen in der alten App und ziehen nicht von selbst mit. Die alte App zeigt dazu auf „Heute“ einen Hinweis.

1. Die **alte App** öffnen und unter Mehr › Datensicherung (oder im Hinweis) **eine Sicherung exportieren**, z. B. in Dateien oder iCloud Drive. Passwort merken.
2. In Safari **boly-fit.de** öffnen → Teilen-Symbol → **Zum Home-Bildschirm**.
3. Die neue App öffnen, Mehr › Datensicherung › **Importieren** und die Sicherung einlesen.
4. Erst danach die alte App vom Home-Bildschirm löschen.

**Passwort:** Die App ist privat und fragt beim ersten Öffnen auf jedem Gerät nach einem Passwort. Das hält nur den Personenkreis klein und ist kein echter Zugriffsschutz (der Code ist öffentlich). Das Passwort ändern: `node tools/make-gate.mjs > js/gate-config.js`, dann `VERSION` in `sw.js` erhöhen. Details in [`SECURITY.md`](SECURITY.md#passwort-sperre).

## Was die App kann

- **Einrichtung in vier Schritten:** vorhandene Kettlebells, Trainingstage, Ziele, Trainingsmodell. Mit „Ich starte ohne Kettlebell“ entfällt die Kettlebell-Auswahl; dann „Körpergewicht“ (Mo, Di, Do, Fr) oder „Pilates“ (mit Auswahl der Hilfsmittel). Die sieben Tage stehen gleich breit in einer Reihe.
- **Heute:** Wochenübersicht und das nächste Workout des aktiven Plans. Vor dem ersten Training erklärt eine kleine, wegklickbare Karte „Satz“, „Wdh.“ und „pro Seite“. Ist heute schon trainiert, bleibt „Heute“ ruhig: kein Start-Knopf, nur „Nächste Einheit: Mittwoch – B – …“, die lockere Mobilitäts-Einheit und der Link „Trotzdem jetzt trainieren“.
- **Training fortsetzen:** Der Trainer sichert nach jedem Schritt einen Zwischenstand. Wird die App unterbrochen (Anruf, App-Wechsel, iOS beendet sie), zeigt „Heute“ bis Mitternacht „Training von 18:05 fortsetzen“ oder „Verwerfen“; eine laufende Pause beginnt dabei neu.
- **7 Trainingspläne:** Grundlagen (Technik & Basis), Aufbau (einarmig & explosiv), Kraft, Kondition (EMOM, Tabata, Zirkel), Mobilität & Rücken, Körpergewicht (ohne Kettlebell) und Pilates.
- **Pilates: Matte & Körpermitte:** 6 Wochen, 3 Einheiten pro Woche (A Mitte & Rücken, B Seitlage & Hüfte, C Fluss & Drehung), je etwa 18–25 Minuten mit Aufwärmen und Cool-down auf der Matte (oben im Zielbereich mit der Variante „noch langsamer“ länger, bis etwa 35 Minuten). Ruhiges Tempo im Rhythmus der Atmung, kurze Pausen (20 s zwischen Sätzen, 30 s beim Wechsel). Stufen und Doppel-Progression wie im Körpergewicht-Plan (z. B. Halbes Zurückrollen → Aufrollen mit gebeugten Knien → Aufrollen); Hundert und Unterarmstütz steigen in Woche 3 und 5 in Stufe und Haltezeit, ab Woche 3 gibt es einen Satz mehr. Bewertung nach Kontrolle („leicht: ruhig und sauber, mit Reserve · schwer: Tempo, Atmung oder Haltung gingen verloren“), ruhigere Ansagen, oben im Zielbereich als Variante „noch langsamer“. „Tut weh“ führt eine Stufe tiefer, auf der ersten Stufe zu einer leichteren Übung (z. B. Hundert → Atmung). Kurze Sicherheitshinweise auf der Planseite.
- **Mein Equipment:** Unter Mehr › Mein Equipment steht alles, was in den Trainings vorkommt: Matte, Rucksack, Bank oder Stuhl, Handtuch, stabiler Tisch, Pilates-Ring, Mini-Band und kleiner Ball, je als Chip an/aus. Ring, Band und Ball sind auch in der Einrichtung wählbar (Standard: aus), die übrigen Teile sind Standard an. Der Trainer nimmt nur, was du hast, und zeigt in Übungsliste, Plan und Trainer kurz an, was er ersetzt („ohne Rucksack: statt Stufe 3“): Ohne Ring, Band bzw. Ball die Matten-Variante (Schulterbrücke mit Ring → Schulterbrücke, Muschel mit Band → Muschel, Zurückrollen mit Ball → Aufrollen, Beine heben mit Ring → Beinheben in Seitlage). Ohne Rucksack die beste Stufe ohne Last (Kniebeuge, Split Squat, Beckenheben, Liegestütz), die Steigerung überspringt Rucksack-Stufen, statt Rudern mit Rucksack das Tisch-Rudern (Rudern im Liegen unter einem stabilen Tisch, 4 Stufen, die oberste mit erhöhten Füßen braucht eine Bank), ohne Tisch Y-T-W. Der Tisch ist für neue Nutzer an; Bestandsnutzer bekommen ihn mit dem Update einmal dazu (`equipKnown` im Profil), ein später abgewählter Tisch bleibt aus. Hinweis unter Mein Equipment und auf der Übungsseite: Der Tisch muss stabil sein und darf nicht kippen, keine Glasplatte, keine Klapptische. Erhöhte Füße gehen mit Rucksack oder Bank (Treppenstufe). Ohne Bank oder Stuhl der Ausfallschritt rückwärts statt der Bulgarischen Kniebeuge mit Kettlebell. Ohne Matte bzw. Handtuch nur ein Hinweis (weiche Unterlage; Kissen statt Handtuch beim Skater Squat).
- **Trainingsmodell Mann / Frau:** Eine Einstellung für alle Übungsbilder, wählbar unter Mehr › Trainingsmodell (Standard: Mann). Die Auswahl erscheint erst, wenn alle Frauenbilder da sind (`womanReady()` prüft `data/images.js`); bis dahin zeigt die App den Mann.
- **Plan „Aufbau“:** die Brücke von Grundlagen zu Kraft und Kondition. 4 Wochen, 3 Einheiten pro Woche, je etwa 15–20 Minuten Haupttraining (mit Varianten an der schwersten Kettlebell etwas mehr). Neu sind Einarmiger Swing, Clean und Push Press; Einheit C hat in Woche 1–2 den High Pull als Vorstufe, ab Woche 3 wenige, vorsichtige Snatches (erst wenn Clean und Einarmiger Swing sicher sitzen). Dazu Goblet Squat, Bulgarische Kniebeuge, Rudern, Get-up, Dead Bug und Rack-Tragen. Explosive Übungen kommen immer zuerst.
- **Lernstufen und neue Kettlebell-Übungen:** Dead-Stop-Swing (Vorstufe zum Swing) und Halber Get-up (Lernstufe zum Get-up) in Woche 1–2 der Grundlagen, Kickstand-Kreuzheben (Brücke zum Einbeinigen Kreuzheben) in Woche 1–2 von Kraft, dazu Rack-Tragen, Überkopf-Tragen und Bulgarische Kniebeuge (hinterer Fuß auf einer stabilen Unterlage wie Sofa, Stuhl oder Stufe).
- **Roter Faden:** Nach der letzten Einheit eines Plans zeigt „Heute“ eine ruhige Bilanz (Einheiten, Zeitraum, bis zu 4 Fortschritte aus dem Verlauf, z. B. „Swing 12 → 16 kg“) und *eine* Empfehlung: Grundlagen → Aufbau, Aufbau → Kraft oder Kondition (nach deinen Zielen), Kraft → Kondition und umgekehrt, sind beide geschafft, der Plan zum Hauptziel noch einmal; Körpergewicht und Pilates → noch einmal (Körpergewicht mit Kettlebell-Erfahrung: Grundlagen). Dazu „Plan wechseln“ oder „Weitermachen“ (Plan von vorne). Fällt ein Trainingstag aus, gilt nichts als verpasst: Der Plan geht einfach mit der nächsten Einheit weiter.
- **Bestwerte & Fortschritt:** Bestwert je Übung aus dem Verlauf (Kettlebell: Gewicht, dann Wiederholungen in einem Satz; Körpergewicht: Stufe, dann Wiederholungen). Ein neuer Bestwert erscheint als schlichte Zeile auf dem Abschluss-Bildschirm. Auf der Übungsseite zeigt eine kleine Grafik Gewicht bzw. Stufe und Wiederholungen über die Zeit, dazu Bestwert und schwerste Kettlebell bzw. höchste Stufe.
- **Körpergewicht-Plan:** 6 Wochen, 4 Einheiten pro Woche (Mo, Di, Do, Fr) mit je 15–20 Minuten Haupttraining. Beim Aktivieren stellt die App die Trainingstage auf diese 4 Tage um; beim Wechsel zurück zu einem Kettlebell-Plan kommen die vorherigen Tage zurück. Auf hohen, vor allem einseitigen und langsamen Stufen fällt automatisch eine Runde oder Leiter weg, damit das Haupttraining möglichst bei 20 Minuten bleibt; jede Übung behält mindestens 2 Runden bzw. Leitern, auf den höchsten Stufen kann es deshalb etwas länger dauern. Die Zeitschätzung rechnet mit dem Tempo jeder Stufe (z. B. Tempo-Kniebeuge 3 s ab, 2 s halten) und dem langsameren Tempo empfohlener Varianten. Nur Boden, Wand und ein beladbarer Rucksack (leicht etwa 5 kg, mittel etwa 10 kg, schwer 15 kg oder mehr). Supersätze, Intervall-Paare, Leitern und Tabata; auf jedes Drücken kommt ein Ziehen (Rudern mit Rucksack, Y-T-W, Rückenstrecker). Eigenes Aufwärmen, Dead Bug und Cool-down ohne Kettlebell.
- **Geführtes Training (Trainer-Modus):** Schritt für Schritt mit Bild, Ziel und Gewicht, Countdowns für Pausen und Zeitübungen, Sprachansagen auf Deutsch, Signaltöne, Vibration (Android) und Bildschirm-wach-Halten. Jeder Satz bzw. jede Runde nennt das Ziel (z. B. „Satz zwei von drei, acht Wiederholungen“ bzw. „Runde zwei, vierzig Sekunden“). Pausen: 30 s zwischen Sätzen derselben Übung (ein- wie beidseitig, damit der Pump bleibt), 90 s beim Übungswechsel.
- **Ton bei stummem iPhone:** Mit „Ansagen auch im Stumm-Modus“ (Mehr › Trainer, Standard an) meldet sich die App während des Trainings als Medienwiedergabe an (Audio Session API `playback` und eine lokale stille Schleife `audio/silence.mp3`). Die Signaltöne kommen dann als MP3-Dateien statt über Web Audio und sind auch bei stummem iPhone zu hören. Bei Zeitschritten (Pause, Zeitübung, Vorbereitung) spielt eine vorgerenderte Countdown-Spur (`audio/cd-<Sekunden>.mp3`: Stille, Töne bei 3-2-1 und der Schlusston), damit die Töne auch bei gesperrtem Bildschirm kommen, wenn JavaScript ruht. Der Sperrbildschirm zeigt Übung, Satz bzw. Pause, Einheit, Bild und die Restzeit; vor/zurück steuern Weiter bzw. Fertig und Zurück, Pause/Wiedergabe hält den Countdown an. Grenzen: Sprachansagen bleiben je nach iOS-Version im Stumm-Modus stumm und kommen bei gesperrtem Bildschirm erst nach dem Entsperren; Musik nebenher pausiert eventuell. Erzeugt werden die Dateien mit `node tools/make-countdowns.mjs` (ffmpeg). Aus = wie bisher.
- **Aufwärmen nach dem RAMP-Prinzip:** Nach den Mobilitätsübungen folgt ein lockerer Aufwärmsatz der ersten Hauptübung (etwa 5 Wdh., beim Get-up 1 je Seite) mit der nächstleichteren Kettlebell. Er zählt nicht für Verlauf und Steigerung und entfällt, wenn das Aufwärmen ausgeschaltet ist.
- **Stufen statt Kettlebell:** Körpergewicht-Übungen haben Stufen von leicht nach schwer, z. B. Liegestütz an der Wand → Knie → Boden → Füße erhöht → mit Rucksack → Archer. Am oberen Ende des Wiederholungsbereichs schlägt der Trainer die nächste Stufe vor (wer schon in allen Sätzen das obere Ziel schafft, steigt direkt auf), bei wiederholten Problemen eine Stufe zurück. Die Stufe lässt sich auf der Übungsseite und im Trainer wählen; der Aufwärmsatz nutzt die nächstleichtere Stufe.
- **Automatische Steigerung (Doppel-Progression):** Nach dem Training fragt die App „Wie war's insgesamt? leicht · gut · schwer“ – das gilt für alle Hauptübungen; „Einzeln anpassen“ klappt die Liste je Übung auf. Daneben steht „hat wehgetan“ (getrennt von „schwer“): Diese Übungen werden nicht gesteigert und nicht als Fehlversuch gezählt. Bewertet werden nur Hauptübungen, nicht Aufwärmen oder Cool-down. Der Trainer erhöht erst die Wiederholungen bis zum oberen Zielbereich – hast du mehr geschafft als geplant, übernimmt er diese Zahl – und schlägt dann die nächstschwerere Kettlebell vor – oder nimmt bei wiederholten Problemen etwas zurück.
- **Zwischenstufen beim Gewichtssprung:** Ist die nächste Kettlebell mindestens 20 % schwerer (z. B. 12 → 16 kg, 16 → 20 kg, von „ohne“ zur ersten Kettlebell), geht es in Zwischenstufen hoch: Stufe 1 = der erste Satz mit der schweren Kettlebell (unten im Wiederholungsbereich), die übrigen wie bisher; Stufe 2 = zwei Sätze schwer; dann alle Sätze schwer, wieder unten im Bereich. Bei Leitern zählen Leitern, beim EMOM ein bzw. zwei Drittel der Minuten. Eine Stufe rückt vor, wenn alle Sätze geschafft sind und die Bewertung nicht „schwer“ ist; zweimal „schwer“ führt eine Stufe zurück. Übersicht und Trainer zeigen, welcher Satz mit welchem Gewicht dran ist („Satz 1: 16 kg · Satz 2–4: 12 kg“). Körpergewicht-Übungen haben keine Zwischenstufen (ihre Stufen sind schon kleine Schritte, und Supersätze und Leitern mit gemischten Stufen wären unübersichtlich).
- **Schwerste Kettlebell erreicht:** Statt mehr Gewicht eine kurze Empfehlung für eine Variante: schnelle Übungen (Swing, Clean, Snatch …) mehr Dichte (Pause auf etwa 15 s kürzen), Kniebeugen, Brücken, Rudern und Get-up eine Pause am Umkehrpunkt, Drücken und Kreuzheben 3 s ablassen. Gleiches gilt auf der höchsten Körpergewicht-Stufe.
- **Entlastungswoche:** „Heute“ bietet sie an nach 5 zusammenhängenden, abgeschlossenen Kalenderwochen mit Training seit der letzten Entlastung (bzw. dem ersten Training; eine Woche ganz ohne Training gilt als Erholung und beginnt die Zählung neu) oder wenn die letzten 3 regulären Einheiten je mindestens ein „schwer“ hatten. „Nicht jetzt“ blendet das Angebot 14 Tage aus. Angenommen gilt sie 7 Tage (vorzeitig beendbar): rund ⅓ weniger Sätze, Runden, Leitern und EMOM-Minuten bei gleichem Gewicht. Im Körpergewicht-Plan zählt die Dauer nach dem 20-Minuten-Deckel: Es fallen Runden weg, bis etwa ⅔ davon übrig sind. Ziele und Gewichte bleiben in dieser Woche unverändert, nichts zählt negativ. Die Mobilitäts-Einheit ist ausgenommen.
- **Kurzcheck und Kurzfassung:** Vor dem Start fragt ein schlichtes Fenster „Wie fühlst du dich? fit · normal · müde“, daneben „Wenig Zeit“ (ohne Antwort gilt normal, in den Einstellungen abschaltbar, nicht bei der Mobilitäts-Einheit). Bei „müde“ oder „Wenig Zeit“ gibt es die Kurzfassung: je Übung ein Satz (Runde, Leiter) weniger, mindestens 1, beim EMOM ein Drittel weniger Minuten; die letzte Hauptübung entfällt; Gewicht und Ziel bleiben; Aufwärmen und Cool-down bleiben. Die geschätzte Dauer steht im Fenster. Die Kurzfassung ist im Verlauf markiert und zählt nicht negativ: Rückschritte und Fehlversuche fallen weg, Fortschritt zählt.
- **Wochenziel statt Tages-Streak:** Ziel ist die Zahl der geplanten Trainingstage. „Heute“ zeigt klein „2 von 3 diese Woche · 4 Wochen in Folge Ziel erreicht“, der Verlauf ebenso. Mehrere Einheiten an einem Tag zählen einmal, Ruhetage sind kein Bruch, und die laufende Woche bricht die Serie nicht, solange sie läuft. Lockere Mobilitäts-Einheiten zählen nur, wenn Mobilität der aktive Plan ist.
- **Ansagen werden knapper:** Einstellung „Ansagen: ausführlich / knapp / automatisch“ (Standard automatisch). Automatisch sagt Technik-Tipps je Übung nur in den ersten 5 Einheiten mit dieser Übung an, ausführlich immer, knapp nie. Der frühere Schalter „Technik-Tipps ansagen“ geht darin auf (aus → knapp). Ist die Notiz am Block nur eine Ablaufinfo (z. B. „Vorstufe zum Swing: …“), kommt zusätzlich ein Technik-Tipp; im Zirkel kommt er in der ersten Runde, beim Intervall in der Pause davor.
- **Erklärung im Aufwärmen und Cool-down:** Vor jeder Übung sagt der Trainer in einem Übergang von 15 s (am Anfang 20 s) kurz, was zu tun ist, mit Technik-Hinweis, dann startet der Countdown. Liegt davor ohnehin eine Pause (z. B. vor dem Cool-down), kommt die Erklärung dort. Das gilt immer, auch bei „Ansagen: knapp“.
- **„Tut weh“ im Trainer:** Neben „Überspringen“. Das Blatt erinnert: „Stechender oder ausstrahlender Schmerz, Taubheit, Schwindel: aufhören.“ und bietet „Übung für heute auslassen“, eine leichtere Variante (z. B. Swing → Dead-Stop-Swing, Press → Floor Press; bei Stufen-Übungen eine Stufe tiefer; Zuordnung in `EASIER` in `data/exercises.js`) oder „Training beenden“. Die Übung wird an diesem Tag nicht gesteigert, der Verlauf zeigt „Beschwerden“. Beim nächsten Mal fragt der Trainer vor der Übung: „Letztes Mal hat es wehgetan – wieder normal / leichtere Variante / auslassen“.
- **Startgewicht prüfen:** Nach der ersten Runde einer neuen Kettlebell-Hauptübung (Satz 1, erste Leiter, erste EMOM-Minute) fragt der Trainer „Gewicht passt? passt · zu leicht · zu schwer“ und nimmt für den Rest und künftig die nächste vorhandene Kettlebell – höchstens einmal je Kettlebell und Training. Rudern startet für neue Nutzer mit der leichtesten Kettlebell.
- **Kettlebell-Erfahrung:** keine · etwas · viel (Einrichtung, Kettlebell-Abfrage, Mehr › Meine Kettlebells). Sie deckelt die Startgewichte neuer Übungen: ohne Erfahrung Swing, Goblet Squat & Co. höchstens 12 kg, Kreuzheben und Tragen höchstens 16 kg; etwas: 16 bzw. 24 kg. Drücken, Get-up, Rudern und Übungen mit der Kettlebell über dem Gesicht (Bodendrücken) starten ohne viel Erfahrung mit der leichtesten. Ältere Stände gelten als „viel“ (keine Änderung). Dead Bug startet ohne Kettlebell und geht höchstens bis zur leichtesten, Überkopf-Tragen und die Windmühle in der Mobilität bleiben ebenfalls leicht.
- **Tragen und Halten:** Koffer- und Rack-Tragen steigen von 30 über 45 auf 60 s, dann folgt die nächste Kettlebell mit wieder 30 s; Überkopf-Tragen (30–45 s) und Dead Bug (30–45 s) in 5-s-Schritten, ohne mehr Gewicht. Treffer heißt: jede Runde die volle Zeit gehalten.
- **Tabata:** höchstens die mittlere Stufe ohne Tempovorgabe und eine Kettlebell leichter als in den Sätzen.
- **Großes „Fertig“:** Im Trainer sitzt „Fertig“ groß unten im Daumenbereich, mit „Geschafft −/+“ direkt darüber, gut mit einer Hand bedienbar.
- **Übungsbibliothek:** 48 Übungen mit Ablauf, Trainer-Hinweisen und typischen Fehlern. Solange keine echten Bilder hinterlegt sind, zeigen animierte Strichfiguren die Bewegung.
- **Verlauf:** absolvierte Trainings mit Sätzen und Gewichten; Aufwärmen und Cool-down stehen je in einer Zeile. Oben: Trainings, Wochenziel und „Minuten diesen Monat“.
- **Wann ein Training zählt:** wenn im Haupttraining tatsächlich etwas erbracht wurde – mindestens ein Satz mit mehr als 0 Wdh. oder eine Zeitübung mit gelaufener Zeit (Aufwärmen und Cool-down zählen nicht). Die Regel gilt gleich für Planfortschritt, Wochenziel und Serie, Entlastungswoche, die Zahlen im Verlauf und die Empfehlungen, egal ob vollständig oder vorzeitig beendet. Alles übersprungen oder sofort abgebrochen zählt nicht: Es gibt keine Vorschläge, und ohne Beschwerde wird nichts gespeichert (mit Beschwerde steht die Einheit als „zählt nicht“ im Verlauf, damit der Trainer beim nächsten Mal nachfragt). Vorzeitig beendete Trainings stehen als „vorzeitig beendet“ im Verlauf; übersprungene oder unvollständige Übungen werden nicht gesteigert.
- **Volumen:** je Satz Wdh. × Gewicht (pro Seite doppelt). Wird die Kettlebell oder Stufe mitten in einer Übung gewechselt, gilt der Wechsel nur für die folgenden Sätze; der Verlauf zeigt dann beide Gewichte („12 / 16 kg“).
- **Einstellungen:** Kettlebells, Trainingstage, Sprachausgabe, verschlüsselte Sicherung und Import der Daten.
- **Kalender:** Unter Trainingstage legt „In den Kalender eintragen“ eine Kalender-Datei (.ics) an: wöchentlich an den gewählten Tagen, Uhrzeit wählbar (Standard 18:00), 30 Minuten, Erinnerung 15 Minuten vorher, Titel „Kettlebell-Training“ (Körpergewicht-Plan: „Training“). Auf dem iPhone übers Teilen-Menü, sonst als Download. Die Datei entsteht auf dem Gerät.
- **Sprachansagen nur mit lokaler Stimme:** Die App nimmt automatisch nur Stimmen, die auf dem Gerät arbeiten. Gibt es keine, bleibt sie stumm (Signaltöne laufen weiter) und sagt das in den Einstellungen.
- **Barrierefreiheit:** Schrift folgt auf dem iPhone der Textgröße aus den Systemeinstellungen (Dynamic Type), die großen Trainer-Ziffern bleiben groß. Bildschirmleser hören Phasen- und Satzwechsel (nicht jede Sekunde), alle Symbol-Knöpfe haben Namen, grauer Text hat mindestens 4,5 : 1 Kontrast. Bei „Bewegung reduzieren“ sind Animationen und Übergänge aus; die Übungsbilder wechseln dann per Tippen.
- **Pläne:** Jede Planbeschreibung hat 2–3 Sätze, Einzelheiten (z. B. die Rucksack-Gewichte) stehen hinter „Mehr dazu“.
- **Daten absichern:** „Sichern“ öffnet das Teilen-Menü des iPhones: Die Sicherung lässt sich in Dateien oder iCloud Drive speichern oder per AirDrop senden (ohne Teilen-Menü: Download). Die App sendet dabei nichts an einen Server. Die Sicherung ist immer mit einem Passwort verschlüsselt (PBKDF2-SHA-256 mit 600 000 Iterationen, AES-256-GCM, nur Web Crypto des Browsers). Das Passwort wird nicht gespeichert und bei jeder Sicherung und jedem Import neu eingegeben; ohne Passwort lässt sich die Sicherung nicht wiederherstellen. Ältere, unverschlüsselte Sicherungen lassen sich weiter importieren. Details in [`SECURITY.md`](SECURITY.md). Gibt es Trainings und ist die letzte Sicherung älter als 30 Tage (oder gab es noch keine), erinnert „Heute“ mit einer Zeile daran. Die App bittet den Browser um dauerhaften Speicher. Läuft sie in Safari und nicht vom Home-Bildschirm, erklärt ein kurzer, wegklickbarer Hinweis, wie man sie installiert – nur installiert bleiben die Daten auf dem iPhone dauerhaft gespeichert.

## Ordnerstruktur

```
index.html             Einstiegsseite (Tab-Leiste, Container für Ansichten und Trainer)
datenschutz.html       Datenschutzerklärung (statisch, ohne Script, in der App unter Mehr verlinkt)
manifest.webmanifest   PWA-Manifest (Name, Icons, Farben)
sw.js                  Service Worker (Offline-Cache)
js/gate.js             Passwort-Sperre, Einstieg vor js/app.js
js/gate-config.js      Prüfwert der Passwort-Sperre (erzeugt mit tools/make-gate.mjs)
css/style.css          Gestaltung
js/app.js              Router und Ansichten (Heute, Pläne, Übungen, Verlauf, Einstellungen)
js/player.js           Trainer-Modus (geführtes Training, Abschluss, Bewertung)
js/workout.js          Plan → Schrittfolge, Dauer-Schätzung, Steigerungslogik
js/stats.js            Auswertungen: Bilanz eines Plans, Empfehlung, Bestwerte, Verlauf je Übung
js/cycle.js            Wochenziel mit Serie, Entlastungswoche
js/coach.js            Sprachausgabe, Signaltöne, Vibration, Wake Lock
js/figure.js           Strichfiguren und Bildwechsel
js/icons.js            Linien-Icons
js/store.js            Datenspeicherung (localStorage)
js/backup.js           Verschlüsselte Sicherung (Export, Import, Passwort-Dialog)
js/calendar.js         Kalender-Datei (.ics) für die Trainingstage
data/exercises.js      Übungen (dazu EASIER: leichtere Variante bei Beschwerden)
data/programs.js       Trainingspläne
data/poses.js          Posen der Strichfiguren
data/images.js         Liste der vorhandenen echten Übungsbilder (IMAGES Mann, IMAGES_W Frau)
data/changelog.js      „Was ist neu“: Änderungen je Version (in der App unter Mehr, ganz unten)
icons/                 App-Icons (Kettlebell in Lindgrün auf Dunkel, auch maskable und Apple-Touch-Icon)
fonts/                 Schriften Barlow Condensed und Manrope (woff2, lokal) mit Lizenztexten (SIL OFL)
audio/                 stille Schleife, Signaltöne und Countdown-Spuren als MP3 (Ton bei stummem iPhone)
img/exercises/         (optional) Übungsbilder, Frau im Unterordner w/
docs/BILD-PROMPTS.md   Prompts zum Erzeugen der Übungsbilder
tools/check-codex-pr.mjs  Prüfskript für Pull Requests (lokal und per GitHub Action, nicht Teil der App)
```

Kein Build-Schritt, keine Abhängigkeiten – reines HTML, CSS und JavaScript (ES-Module).

## Design

„Kalk & Lindgrün“: ruhige, weiche Karten mit viel Raum, dazu schmale, fette Überschriften in Großbuchstaben und große Zahlen. Hell oder dunkel folgt der Einstellung des iPhones.

- **Farben:** Hintergrund Kalk `#EDEAE3` bzw. `#111513`, Karten `#F7F5F0` bzw. `#1A201E`. Petrol `#16756A` bzw. Mint `#5CCFB8` für Fortschritt, aktive Tabs und Links. Signal-Lindgrün `#CDF23A` mit dunkler Schrift nur für Hauptaktionen (Training starten, Fertig, Los geht's), den heutigen Tag und die aktive Auswahl.
- **Schriften:** Barlow Condensed für Überschriften, Zahlen, Gewichte und Knöpfe, Manrope für Fließtext. Beide liegen unter `fonts/` (SIL Open Font License) und werden nicht von fremden Servern geladen.
- **Trainer:** Übungsbild im Kreis mit dezentem Fortschrittsring (Sätze bzw. ablaufende Zeit), riesige Zahl, großer „Fertig“-Knopf im Daumenbereich.

## Lokal testen

```bash
python3 -m http.server 8000
```

Dann <http://localhost:8000> öffnen. (Direkt per Doppelklick auf `index.html` funktioniert es nicht, weil ES-Module einen Webserver brauchen.)

## Veröffentlichen mit GitHub Pages

1. Repository auf GitHub öffnen → **Settings** → **Pages**.
2. Unter *Build and deployment* → *Source*: **Deploy from a branch**.
3. Branch **main**, Ordner **/ (root)** wählen → **Save**.
4. Nach ein bis zwei Minuten ist die App unter `https://<benutzername>.github.io/<repository>/` erreichbar.
5. Eigene Domain (hier boly-fit.de): Datei `CNAME` mit dem Domainnamen im Repo-Root, beim Domain-Anbieter die DNS-Einträge für GitHub Pages setzen (A-Einträge `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, optional AAAA und `www` als CNAME auf `bolytv.github.io`), im Repository unter Settings › Pages die Domain eintragen, in den Konto-Einstellungen unter Settings › Pages › *Verified domains* verifizieren und **Enforce HTTPS** einschalten. Die App nutzt nur relative Pfade und läuft deshalb unter `/` wie unter `/<repository>/`.

Hinweis: Für **private** Repositories ist GitHub Pages nur mit einem bezahlten GitHub-Plan verfügbar. Mit einem kostenlosen Konto muss das Repository öffentlich sein.

## Auf das Handy bringen

- **iPhone (Safari):** Seite öffnen → **Teilen**-Symbol → **Zum Home-Bildschirm**.
- **Android (Chrome):** Seite öffnen → Menü **⋮** → **App installieren** (bzw. *Zum Startbildschirm hinzufügen*).

Danach startet die App im Vollbild und funktioniert auch ohne Internet. Tipp für iPhone: Für Sprachansagen muss eine deutsche Stimme installiert sein (Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen). Der Stummschalter kann die Signaltöne unterdrücken.

## Eigene (KI-)Bilder einbinden

Die Prompts für die Übungsbilder stehen in [`docs/BILD-PROMPTS.md`](docs/BILD-PROMPTS.md).

1. Bilder pro Übung in der Reihenfolge der Positionen erzeugen (siehe `poses` in `data/exercises.js`).
2. Als WebP speichern unter `img/exercises/<id>-<n>.webp`, z. B. `img/exercises/swing-1.webp`, `img/exercises/swing-2.webp`. Format: quadratisch 800 × 800 px, Hintergrund #F0F0F0 – Details in `AGENTS.md`.
3. In `data/images.js` die Anzahl eintragen:

   ```js
   export const IMAGES = {
     swing: 2,
   };
   ```

Übungen ohne Eintrag zeigen weiterhin die Strichfigur. Bilder werden beim ersten Anzeigen offline zwischengespeichert.

Frauen-Varianten liegen unter `img/exercises/w/<id>-<n>.webp` und stehen in `IMAGES_W`. Sie sind nicht im Precache; ist „Frau“ gewählt, lädt die App sie einmal im Hintergrund vom eigenen Server nach.

## Updates

Änderungen werden in **Paketen** ausgeliefert: je Paket ein Sprung von `VERSION` in `sw.js` (sichtbar als 1.1, 1.2 …) und ein Eintrag in `data/changelog.js` („Was ist neu“ unter Mehr, neueste Version oben, kurz und in du-Form). Ausnahme: Sicherheitsrelevante Korrekturen und Änderungen, die ein Gesundheitsrisiko beheben, gehen sofort einzeln live – ebenfalls mit Changelog-Eintrag.

## Updates ausliefern

Nach Änderungen an App-Dateien in `sw.js` die Konstante `VERSION` erhöhen (z. B. `boly-fit-v71`), damit installierte Apps die neue Fassung laden. Die sichtbare Version in den Einstellungen („Version 1.0“, „1.1“ …) ergibt sich daraus über `js/version.js` (1.0 = `boly-fit-v75`); nur für ein großes Update (2.0) dort `MAJOR` erhöhen und `BASE` auf die neue Nummer setzen.

## Datenschutz

Die Datenschutzerklärung steht in [`datenschutz.html`](datenschutz.html) und ist in der App unter **Mehr** ganz unten verlinkt. Sie ist eine statische Seite im App-Design, lädt kein Script und ist offline verfügbar (Precache). Ändert sich etwas an Datenflüssen (Hosting, Sicherung, Sprachausgabe, neue Speicherorte), muss sie mit angepasst werden. Technische Details in [`SECURITY.md`](SECURITY.md).

## Hinweis

Training auf eigene Verantwortung. Bei stechendem oder ausstrahlendem Schmerz, Taubheit, Schwindel oder Brustenge sofort aufhören. Bei Bluthochdruck, Herz-Kreislauf-Erkrankungen, Schwangerschaft sowie akuten Rücken- oder Schulterbeschwerden vorher ärztlich abklären lassen. Die App ersetzt keine Einweisung durch Trainer:innen oder ärztlichen Rat.
