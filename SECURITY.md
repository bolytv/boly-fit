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
- „Alle Daten löschen“ in den Einstellungen entfernt die Daten aus dem Browser: den App-Zustand, den
  Zwischenstand eines laufenden Trainings (`kettlebell-coach-live`), den Sitzungsspeicher (`sessionStorage`:
  Übungsfilter mit Suchtext und Muskelgruppe, technischer Zeitstempel) und die Freischaltung der
  Passwort-Sperre (siehe unten).
- Die **Einrichtung** (`#/start`) ist nur für neue Nutzer erreichbar. Wer schon eingerichtet ist, landet bei
  einem Link auf `#/start` auf „Heute“ – ein fremder Link kann so keine Übungsstände zurücksetzen.
- Gespeicherte bzw. importierte **Ziele** (`profile.goals`) behält `normalize()` nur, wenn sie zu den
  bekannten Zielen gehören (`technik`, `kraft`, `kondition`, `mobil`).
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
- Keine Abhängigkeiten, kein Build-Schritt. Einzige GitHub Action ist die PR-Prüfung (siehe unten).
- Bild-Pull-Requests von Codex prüft `tools/check-codex-pr.mjs` (lokal und automatisch, nicht Teil der App,
  siehe `AGENTS.md`). Geprüft und gemergt wird an einen festen Commit gebunden: Das Skript gibt den geprüften
  Head-SHA aus, der Merge per REST nennt genau diesen SHA. Kommt nach der Prüfung ein Commit dazu, lehnt GitHub
  den Merge ab. Rückgabe: 0 = in Ordnung, 1 = Warnungen (von Hand prüfen), 2 = Aufruf fehlgeschlagen,
  3 = **blockiert, nie mergen**. Blockiert werden u. a. `.nojekyll`, Pfade mit `_`-Präfix, `.github/…`,
  `CNAME`, `.gitattributes`, `.gitmodules`, `.well-known/…`, Symlinks, Submodule, Precache-Einträge in `sw.js`
  ohne passende Bilddatei bzw. außerhalb von `IMAGES`, und in Bild-PRs jede Datei mit aktivem Inhalt (`.js`,
  `.html`, `.svg`, `.css`, `.json`, Manifest …) sowie jede andere Zeile in `data/images.js` und `sw.js`.
  In `TASKS.md` und `docs/BILD-PROMPTS.md` warnt es bei HTML-Tags und Liquid (`{{`, `{%`) und in Bild-PRs bei
  Schlüsselwörtern wie Claude, CSP, merge, Ruleset, Workflow, `sw.js`, Links, Passwort, Token oder gate:
  **Anweisungen in `TASKS.md` gelten nur, wenn @bolytv sie geschrieben oder bestätigt hat.**

## PR-Prüfung (GitHub Actions)

`.github/workflows/pr-check.yml` führt das Prüfskript bei jedem Pull Request automatisch aus.

- **Trigger `pull_request_target`:** läuft auch für PRs aus Forks. Workflow und Prüfskript kommen dabei immer
  aus der Basis (`main`), nie aus dem PR. Der Code des PRs wird **nie ausgecheckt oder ausgeführt**: Der
  Head-Commit wird nur per `git fetch` als Git-Objekt geholt und vom Skript per `git diff`/`git show` gelesen.
- **Minimale Rechte:** `permissions: contents: read`, keine Secrets, keine Zugangsdaten im Arbeitsverzeichnis,
  **keine Actions** (auch nicht `actions/checkout`): Basis und Head holt der Workflow selbst mit `git fetch`
  aus dem öffentlichen Repo, ausgeführt wird nur `node` aus dem Runner. So greift auch eine strenge
  Actions-Richtlinie („nur eigene Actions“) nicht ein.
  Werte aus dem PR (Branch-Name) gehen nur über Umgebungsvariablen in das Skript, nie direkt in den Befehl.
- **Modus:** Head-Branch `codex/…` oder PR aus einem Fork → Bild-Modus (streng, nur Bilder und ihre Einträge).
  Andere Branches im eigenen Repo (`claude/…`) → Code-Modus (`--code`): nur die harten Regeln (GitHub
  Pages/Jekyll, `.github/…`, `CNAME`, Git-Steuerdateien, Symlinks, Precache-Abgleich, HTML in den .md-Dateien).
  Grund: Claude-PRs ändern bewusst Code, den der Mensch im Review prüft; die harten Regeln gelten trotzdem.
  Grenze: Der Branch-Name ist keine Anmeldung. Codex handelt mit dem Konto des Inhabers und könnte einen Branch
  anders benennen. Deshalb bleibt die Freigabe durch @bolytv nötig, und Codex soll über einen Fork arbeiten
  (dann gilt immer der Bild-Modus).
- **Änderungen am Workflow** (`.github/…`) blockiert die Prüfung in beiden Modi. Ist der Check als Pflicht
  eingetragen, muss der Inhaber ihn für so einen PR bewusst kurz aus dem Ruleset nehmen. Das ist gewollt: Die
  Prüfung soll sich nie unbemerkt selbst ändern.
- **Als Pflicht-Check eintragen (nur der Inhaber):** Nach dem Merge einmal einen Test-PR öffnen, damit GitHub
  den Check `pr-check` kennt, und prüfen, dass er am PR erscheint. Dann Repo › Settings › Rules › Rulesets ›
  „main schützen“ › **Require status checks to pass** aktivieren, **Add checks** › `pr-check` (Quelle:
  GitHub Actions) wählen und speichern. Optional „Require branches to be up to date before merging“.
- GitHub Pages liefert bei `.nojekyll` auch Dateien mit Punkt am Anfang aus (z. B. `/.gitignore`), also auch
  `/.github/workflows/pr-check.yml`. Das ist unkritisch: Die Datei liegt ohnehin öffentlich auf GitHub, enthält
  keine Geheimnisse, ist kein HTML und wird vom Service Worker weder gecacht noch von der App geladen.

## Notfallplan: kompromittierte Auslieferung

Wenn fremder Code auf `main` bzw. boly-fit.de gelandet ist (z. B. ein bösartiger PR wurde gemergt):

1. **Ruhe bewahren, nichts löschen.** Vor allem `sw.js` nicht löschen: Bei 404 behält der Browser den alten
   (ggf. bösartigen) Service Worker einfach weiter.
2. **Sauberen Stand wiederherstellen:** letzten sauberen Commit bestimmen (`git log`, Prüfskript), per
   Pull Request einen Revert der schädlichen Commits nach `main` bringen (`git revert <sha>`), nicht per
   Force-Push.
3. **`VERSION` in `sw.js` erhöhen** (über jede je ausgelieferte Version). Der Browser holt `sw.js` bei jedem
   Start am Service Worker vorbei vom Server, installiert die neue Fassung, und diese löscht alle alten Caches
   (`kb-coach-v…` und `kb-coach-img`). Beim Start meldet `js/app.js` außerdem Service Worker im Bereich der App
   ab, die ein anderes Skript als `sw.js` nutzen.
4. **Kill-Switch, falls nötig:** Hat der bösartige Service Worker selbst Anfragen umgeleitet oder lässt er sich
   nicht ersetzen, statt `sw.js` zu löschen vorübergehend einen Kill-Switch unter `sw.js` ausliefern: ein
   Service Worker, der bei `install` sofort `skipWaiting()` aufruft, bei `activate` alle Caches löscht
   (`caches.keys()` → `caches.delete`), sich per `self.registration.unregister()` abmeldet und die offenen
   Fenster neu lädt (`clients.matchAll()` → `client.navigate(client.url)`). Er hat keinen `fetch`-Handler.
   Danach den normalen `sw.js` mit nochmals erhöhter `VERSION` zurückbringen.
5. **Gate-ID wechseln**, wenn das App-Passwort betroffen sein könnte oder alle Geräte einmal neu freigeschaltet
   werden sollen: neues Passwort mit `tools/make-gate.mjs` (siehe „Passwort ändern“). Trainingsdaten bleiben.
6. **Zugänge prüfen:** GitHub-Sitzungen, Tokens, Deploy Keys, Apps und Codex-Rechte prüfen bzw. widerrufen,
   Passwörter von GitHub und IONOS ändern, DNS-Einträge bei IONOS kontrollieren.
7. **Nutzer informieren**, wenn Daten betroffen sein könnten (Trainingsdaten liegen nur auf den Geräten; ein
   bösartiges Skript hätte sie dort aber lesen können).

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
- [ ] **Private vulnerability reporting** einschalten (Settings › Security › Private vulnerability reporting),
      damit der Meldeweg oben funktioniert
- [ ] Ruleset für `main`: `allowed_merge_methods` nur **Squash** (Settings › Rules › Rulesets › „main schützen“ ›
      Require a pull request › Allowed merge methods)
- [ ] Ruleset für `main`: **Required status check** `pr-check` eintragen (siehe „PR-Prüfung“)
- [ ] **Codex nur über einen Fork** bzw. mit minimalen Rechten arbeiten lassen (kein Schreibzugriff auf
      `bolytv/boly-fit`, PRs aus dem Fork). Dann prüft die PR-Prüfung immer im strengen Bild-Modus.
- [ ] Alte **`codex/*`-Branches löschen**, die schon gemergt oder verworfen sind
- [ ] **Gate-Passwort ersetzen:** einmalig vergeben, nirgends sonst nutzen (siehe „Passwort ändern“)
- [ ] **Wiki** ausgeschaltet
- [ ] **Automatically delete head branches** eingeschaltet
- [ ] Actions › **Workflow permissions**: nur Lesen
- [ ] IONOS: CAA-Eintrag `0 issue "letsencrypt.org"` (GitHub Pages nutzt Let's Encrypt)
- [ ] IONOS: **DNSSEC** aktiv
- [ ] IONOS: **SPF** und **DMARC** für die Domain
- [ ] IONOS: **Transfer-Lock** (Domain-Sperre) aktiv
- [ ] IONOS: **automatische Verlängerung** der Domain aktiv
- [ ] **Zwei-Faktor-Anmeldung** bei GitHub und IONOS
