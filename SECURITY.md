# Sicherheit und Datenschutz

## Sicherheitsproblem melden

Bitte melde Sicherheitsprobleme **nicht** als öffentliches Issue, sondern privat an den Repo-Inhaber:
auf GitHub im Reiter **Security** über **Report a vulnerability** (private Meldung).
Beschreibe kurz, was passiert und wie man es nachstellen kann. Du bekommst eine Antwort, sobald es geprüft ist.

## Welche Daten die App speichert

Die Datenschutzerklärung für Nutzerinnen und Nutzer steht in [`datenschutz.html`](datenschutz.html)
(in der App: Mehr › ganz unten „Datenschutz“). Sie muss zu den Angaben hier passen.

- Alles, was du in der App eingibst oder trainierst (Kettlebells, Trainingstage, Ziele, Einstellungen,
  Gewichte je Übung, Trainingsverlauf), liegt **nur im Browser deines Geräts** (`localStorage`,
  Schlüssel `kettlebell-coach-v1`). Der Service Worker legt außerdem die App-Dateien und Bilder
  im Browser-Cache ab.
- Es gibt **keinen Server, keine Konten, keine Cloud-Synchronisation, keine Analyse- oder Werbe-Tracker,
  keine Cookies** und keine Schriften oder Skripte von fremden Servern.
- Die App lädt nur ihre eigenen Dateien von GitHub Pages. GitHub kann dabei wie jeder Webserver
  technische Zugriffsdaten (z. B. IP-Adresse) protokollieren. Trainingsdaten werden nie übertragen.
- Ein **laufendes Training** wird nach jedem Schritt zusätzlich als Zwischenstand gespeichert
  (Schlüssel `kettlebell-coach-live`), damit es nach einem Anruf oder App-Wechsel weitergehen kann.
  Er gilt bis Mitternacht des Starttags, wird nach Speichern oder Verwerfen gelöscht und ist nicht Teil
  der Sicherung.
- Die **Kalender-Datei** (Einstellungen › Trainingstage) entsteht auf dem Gerät und geht nur über das
  Teilen-Menü oder als Download weiter. Sie enthält Wochentage, Uhrzeit und Titel, keine Trainingsdaten.
- **Beschwerden** („Tut weh“) speichert die App nur als Übungsnamen im Verlauf auf dem Gerät, ohne
  Beschreibung. Sie sind Teil der verschlüsselten Sicherung.
- **Datensicherung:** „Sichern“ erzeugt eine verschlüsselte Datei direkt auf dem Gerät (siehe unten).
  Wohin du sie danach kopierst, entscheidest du. Beim Import wird die Datei nur lokal gelesen und geprüft.
- **Sprachansagen** nutzen die Stimmen des Betriebssystems. Auf dem iPhone arbeiten diese lokal.
  Manche Browser (z. B. Chrome oder Edge am Computer) bieten zusätzlich Online-Stimmen an, die den
  Ansagetext an den Anbieter schicken. Automatisch nimmt die App nur Stimmen, die der Browser als lokal
  meldet (`localService === true`). Gibt es keine lokale deutsche Stimme, bleiben die Ansagen stumm
  (nur Signaltöne), und die Einstellungen zeigen einen Hinweis – die App überlässt die Wahl nie dem
  Browser, der sonst eine Online- oder Standardstimme nehmen könnte. Online-Stimmen sind in der Auswahl
  als „Online“ gekennzeichnet und werden nur genutzt, wenn du sie ausdrücklich wählst.
- „Alle Daten löschen“ in den Einstellungen entfernt die Daten aus dem Browser, auch die Freischaltung der
  Passwort-Sperre (siehe unten).
- **Freischaltung:** Nach dem richtigen App-Passwort speichert die App unter `kettlebell-coach-gate` nur die
  `id` des aktuellen Prüfwerts – nie das Passwort und nie den Prüfwert. Der Schlüssel ist nicht Teil des
  App-Zustands und damit weder in der Sicherung noch beim Import dabei; `normalize()` verwirft zusätzlich
  gleichnamige Felder (`gate`, `kettlebell-coach-gate`) aus einer Sicherung.

## Verschlüsselte Sicherung

- Jede Sicherung wird mit einem Passwort verschlüsselt, das du beim Sichern zweimal eingibst
  (mindestens 8 Zeichen, empfohlen mindestens 12 Zeichen oder 4 Wörter – der Dialog zeigt das dezent an).
  Einen unverschlüsselten Export gibt es nicht mehr.
- Verfahren (nur Web Crypto des Browsers, keine Bibliotheken): Schlüssel per **PBKDF2-SHA-256** mit
  600 000 Iterationen und zufälligem 16-Byte-Salt, Verschlüsselung mit **AES-256-GCM** und zufälliger
  12-Byte-IV. GCM prüft die Integrität: Ein falsches Passwort oder eine veränderte Datei wird abgelehnt.
- Dateiformat (JSON, Endung `.json`):
  `{"format":"kettlebell-coach-backup","v":2,"kdf":"PBKDF2-SHA256","iter":600000,"salt":"…","iv":"…","data":"…"}`.
  Beim Import werden nur Iterationen zwischen 100 000 und 2 000 000 sowie die richtigen Salt- und
  IV-Längen akzeptiert. Der entschlüsselte Inhalt wird wie bisher geprüft und bereinigt.
- **Das Passwort wird nicht gespeichert**, weder im `localStorage` noch anderswo. Es wird nach dem
  Ver- bzw. Entschlüsseln aus dem Eingabefeld entfernt. Bewahre es z. B. im Schlüsselbund oder
  Passwort-Manager auf. **Ohne das Passwort lässt sich die Sicherung nicht wiederherstellen**, ein
  verlorenes Passwort bedeutet verlorene Daten.
- Die Verschlüsselung braucht eine sichere Verbindung (https). Fehlt sie, meldet die App das und
  sichert nicht unverschlüsselt.
- Ältere, unverschlüsselte Sicherungen lassen sich weiterhin importieren. Weil sie nicht gegen Veränderung
  geschützt sind, warnt die App vorher: „Unverschlüsselte alte Sicherung – nur einlesen, wenn du sie selbst
  erstellt hast.“
- Beim Import werden höchstens 5000 Verlaufseinträge (je höchstens 100 Übungen) übernommen.
- Ist der Speicher des Geräts voll, meldet die App das verständlich. Die Änderung wird dann verworfen,
  gespeicherter Stand und Anzeige bleiben gleich; ein gerade beendetes Training bleibt offen, bis das
  Speichern gelingt.

## Passwort-Sperre

- **Zweck:** Die App soll nur ein kleiner Personenkreis nutzen. Die Sperre ist **kein Zugriffsschutz**: Der Code
  liegt öffentlich auf GitHub, jede Datei ist ohne Passwort abrufbar, und wer will, kann die Prüfung im Browser
  umgehen. Es gibt keine geheimen Inhalte hinter der Sperre; Trainingsdaten liegen ohnehin nur auf dem Gerät.
- **Ablauf:** `index.html` lädt `js/gate.js`. Ist das Gerät nicht freigeschaltet, zeigt es nur den Sperrbildschirm
  (Passwortfeld, „Öffnen“, Link „Datenschutz“); `js/app.js` wird erst nach dem richtigen Passwort geladen, vorher
  rendert die App weder Ansichten noch Navigation – auch wenn schon Trainingsdaten auf dem Gerät liegen.
  Ein falsches Passwort meldet „Falsches Passwort“ nach etwa 1 s. Es gibt keinen Zähler und keine Übertragung.
- **Prüfwert:** `js/gate-config.js` enthält `{ id, salt, iter, hash }`: PBKDF2-SHA-256 mit zufälligem
  16-Byte-Salt und 600 000 Iterationen (wie bei der Sicherung), 32 Byte, Base64. `id` sind die ersten 12 Zeichen
  des Hashs. Die Prüfung läuft lokal per Web Crypto und funktioniert daher auch offline (`gate-config.js` ist im
  Precache). Das Passwort selbst steht nirgends im Repo, auch nicht in Tests oder Commit-Nachrichten. Gegen
  Durchprobieren schützt nur die Länge des Passworts: Der Prüfwert ist öffentlich und lässt sich offline angreifen.
- **Ausnahmen:** `datenschutz.html` ist ohne Passwort erreichbar. Unter der alten Adresse `bolytv.github.io`
  greift die Sperre nicht, damit dort jeder an den Umzugshinweis und seine Sicherung kommt, auch ohne Passwort.
  (Nach dem Umzug leitet GitHub die alte Adresse ohnehin weiter; dort laufen nur noch installierte Apps aus dem
  Cache.) In einem fremden Rahmen (iframe) zeigt die App wie bisher nur den Hinweis und rendert nichts.
- **„Alle Daten löschen“** entfernt auch die Freischaltung. Die laufende Sitzung bleibt offen, beim nächsten Start
  fragt die App wieder nach dem Passwort.
- **Passwort ändern:**
  1. Im Repo `node tools/make-gate.mjs > js/gate-config.js` ausführen. Das Skript fragt das neue Passwort zweimal
     verdeckt ab (oder liest es von stdin, z. B. aus einem Passwort-Manager per Pipe). Als Argument nimmt es kein
     Passwort an, damit es nicht im Shell-Verlauf landet. Es schreibt einen neuen Salt und Prüfwert.
  2. `VERSION` in `sw.js` erhöhen, committen, per Pull Request nach `main`.
  3. Sobald die neue Version auf einem Gerät ankommt, ändert sich die `id`, und die App fragt einmal nach dem
     neuen Passwort. Trainingsdaten, Verlauf und Einstellungen bleiben unverändert.

## Schutzmaßnahmen

- Strenge Content-Security-Policy in `index.html` (gleich in `datenschutz.html`): nur Dateien vom eigenen
  Ursprung, kein Inline-Script, keine Verbindungen zu fremden Servern. Die Datenschutzseite lädt gar kein
  Script; ihr Link zur Datenschutzerklärung von GitHub ist ein normaler Link (`rel="noopener noreferrer"`),
  keine eingebundene Ressource.
- Schutz vor Einbetten: Läuft die App in einem Rahmen (iframe) einer anderen Seite, zeigt sie ihren Inhalt
  nicht an (`js/gate.js` und `js/app.js`; bis zur Prüfung ist die Seite per CSS unsichtbar). Eine Meta-CSP kann
  `frame-ancestors` nicht setzen, und GitHub Pages erlaubt keine eigenen Header.
- Gespeicherte und importierte Daten werden vor der Anzeige geprüft und bereinigt (`js/store.js`),
  Werte aus dem Browser (z. B. Stimmennamen und -IDs) werden escapt, auch in Attributen.
- **Kein Jekyll:** Die leere Datei `.nojekyll` im Wurzelverzeichnis schaltet die Jekyll-Verarbeitung von
  GitHub Pages ab. Ohne sie würden die `.md`-Dateien (z. B. `TASKS.md`) als HTML-Seiten am Ursprung der App
  ausgeliefert – ohne CSP und mit Skripten von fremden Servern. So kommen sie nur als Text an. Die Datei
  bleibt; Dateien oder Ordner mit `_` am Anfang (`_config.yml`, `_layouts/` …) gehören nicht ins Repo.
- **Service Worker cacht nur die App:** In den App-Cache (`kb-coach-vNN`) kommt nur, was in `APP_FILES` steht,
  in den Laufzeit-Cache (`kb-coach-img`) nur WebP-Bilder unter `img/exercises/` bzw. `img/exercises/w/`.
  Alles andere vom eigenen Ursprung (z. B. `README.md`) reicht er nur aus dem Netz durch. Navigationen fallen
  offline auf `index.html` zurück.
- Beim Versionswechsel löscht der Service Worker die alten App-Dateien. Der Laufzeit-Cache der Bilder
  (`kb-coach-img`) bleibt, damit nachgeladene Bilder offline verfügbar bleiben. Daraus löscht er jedes Bild,
  das nicht (mehr) in `data/images.js` steht. Lässt sich die Liste nicht lesen, löscht er nichts.
- Trainingsmodell „Frau“: Die App lädt deren Bilder (nur die in `data/images.js` gelisteten) im Hintergrund
  vom eigenen Ursprung nach, damit sie offline da sind (höchstens 4 gleichzeitig, nicht während eines
  Trainings; fehlende Bilder bei erneuter Verbindung). Es geht keine Anfrage an fremde Server.
- **Umzugshinweis (nur unter der alten Adresse `bolytv.github.io`):** Die App fragt beim Start einmal per
  `HEAD` ihr eigenes `manifest.webmanifest` vom Netz ab (am Service Worker vorbei, `redirect: 'manual'`, ohne
  Cookies). Erst wenn GitHub darauf umleitet, also nach dem Umzug, zeigt „Heute“ den Hinweis. Der Weiterleitung wird nicht
  gefolgt, es geht keine Anfrage an einen fremden Server, und es werden keine Daten gesendet.
- Keine Abhängigkeiten, kein Build-Schritt, keine GitHub Actions.
- Bild-Pull-Requests von Codex prüft `tools/check-codex-pr.mjs` (lokal, nicht Teil der App, siehe `AGENTS.md`).
  Geprüft und gemergt wird an einen festen Commit gebunden: Das Skript gibt den geprüften Head-SHA aus, der
  Merge per REST nennt genau diesen SHA. Kommt nach der Prüfung ein Commit dazu, lehnt GitHub den Merge ab.
  In `TASKS.md` und `docs/BILD-PROMPTS.md` meldet das Skript HTML-Tags und Liquid (`{{`, `{%`), außerdem
  jede Änderung an `.nojekyll` und jeden Pfad mit `_`-Präfix.

## Grenzen, ehrlich gesagt

- **Eigener Ursprung:** Die App läuft unter der eigenen Domain `https://boly-fit.de/` (Datei `CNAME`).
  Ihr `localStorage`, ihre Caches und ihr Service Worker gehören damit nur zu diesem Ursprung und nicht mehr
  zum gemeinsamen Ursprung `bolytv.github.io`, den sich alle GitHub-Pages-Seiten des Kontos teilen.
  Voraussetzungen, die der Inhaber in GitHub einrichtet: Domain in den Konto-Einstellungen (Profil, nicht Repository) unter Settings › Pages › **Verified domains**
  verifiziert (schützt vor Übernahme der Domain durch fremde Pages-Seiten) und **Enforce HTTPS** aktiv.
  Die DNS-Einträge liegen bei IONOS; wer dort Zugriff hat, kann die Domain umleiten – Konto mit starkem
  Passwort und Zwei-Faktor-Anmeldung schützen.
- **Alte Adresse:** `bolytv.github.io/kettlebell-coach/` leitet GitHub per 301 auf boly-fit.de weiter. Dort
  installierte Apps laufen aus dem Cache weiter, bekommen aber keine Updates mehr (der Browser lehnt ein
  umgeleitetes `sw.js` ab) und behalten ihre Daten am alten Ursprung. Sie zeigen deshalb den Umzugshinweis
  (siehe oben). Weitere Seiten unter `bolytv.github.io/…` könnten diese alten Daten weiterhin lesen.
- **Änderungen nur über Pull Requests:** Das Ruleset „main schützen“ verhindert Löschen und Force-Push,
  verlangt für jede Änderung an `main` einen Pull Request und eine lineare Historie (Squash oder Rebase).
  Es gibt keine Ausnahmen (Bypass-Liste leer). Direkte Pushes auf `main` werden abgelehnt – auch für Agenten
  wie Codex und Claude Code. Gemergt wird nur nach Prüfung durch Claude Code und Freigabe durch @bolytv.
  Grenze: Codex handelt mit dem Konto des Inhabers und könnte einen PR technisch selbst mergen; die Freigabe
  durch @bolytv bleibt deshalb eine verbindliche Absprache.

## Für den Inhaber

Einstellungen außerhalb des Repos, die nur der Inhaber setzen und prüfen kann:

- [ ] GitHub Pages: **Enforce HTTPS** aktiv
- [ ] Domain `boly-fit.de` unter **Verified domains** verifiziert (Profil › Settings › Pages)
- [ ] Ruleset für `main`: nur **Squash** als Merge-Methode
- [ ] **Wiki** ausgeschaltet
- [ ] **Automatically delete head branches** eingeschaltet
- [ ] Actions › **Workflow permissions**: nur Lesen
- [ ] IONOS: CAA-Eintrag `0 issue "letsencrypt.org"`
- [ ] IONOS: **DNSSEC** aktiv
- [ ] IONOS: **SPF** und **DMARC** für die Domain
- [ ] IONOS: **Transfer-Lock** (Domain-Sperre) aktiv
- [ ] IONOS: **automatische Verlängerung** der Domain aktiv
- [ ] **Zwei-Faktor-Anmeldung** bei GitHub und IONOS
