# Sicherheit und Datenschutz

## Sicherheitsproblem melden

Bitte melde Sicherheitsprobleme **nicht** als öffentliches Issue, sondern privat an den Repo-Inhaber:
auf GitHub im Reiter **Security** über **Report a vulnerability** (private Meldung).
Beschreibe kurz, was passiert und wie man es nachstellen kann. Du bekommst eine Antwort, sobald es geprüft ist.

## Welche Daten die App speichert

- Alles, was du in der App eingibst oder trainierst (Kettlebells, Trainingstage, Ziele, Einstellungen,
  Gewichte je Übung, Trainingsverlauf), liegt **nur im Browser deines Geräts** (`localStorage`,
  Schlüssel `kettlebell-coach-v1`). Der Service Worker legt außerdem die App-Dateien und Bilder
  im Browser-Cache ab.
- Es gibt **keinen Server, keine Konten, keine Cloud-Synchronisation, keine Analyse- oder Werbe-Tracker,
  keine Cookies** und keine Schriften oder Skripte von fremden Servern.
- Die App lädt nur ihre eigenen Dateien von GitHub Pages. GitHub kann dabei wie jeder Webserver
  technische Zugriffsdaten (z. B. IP-Adresse) protokollieren. Trainingsdaten werden nie übertragen.
- **Datensicherung:** „Sichern“ erzeugt eine verschlüsselte Datei direkt auf dem Gerät (siehe unten).
  Wohin du sie danach kopierst, entscheidest du. Beim Import wird die Datei nur lokal gelesen und geprüft.
- **Sprachansagen** nutzen die Stimmen des Betriebssystems. Auf dem iPhone arbeiten diese lokal.
  Manche Browser (z. B. Chrome oder Edge am Computer) bieten zusätzlich Online-Stimmen an, die den
  Ansagetext an den Anbieter schicken. Die App wählt solche Stimmen nie automatisch; sie sind in der
  Auswahl als „Online“ gekennzeichnet.
- „Alle Daten löschen“ in den Einstellungen entfernt die Daten aus dem Browser.

## Verschlüsselte Sicherung

- Jede Sicherung wird mit einem Passwort verschlüsselt, das du beim Sichern zweimal eingibst
  (mindestens 8 Zeichen). Einen unverschlüsselten Export gibt es nicht mehr.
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
- Ältere, unverschlüsselte Sicherungen lassen sich weiterhin importieren.

## Schutzmaßnahmen

- Strenge Content-Security-Policy in `index.html`: nur Dateien vom eigenen Ursprung, kein Inline-Script,
  keine Verbindungen zu fremden Servern.
- Gespeicherte und importierte Daten werden vor der Anzeige geprüft und bereinigt (`js/store.js`).
- Keine Abhängigkeiten, kein Build-Schritt, keine GitHub Actions.
- Änderungen kommen nur über Pull Requests nach `main`, die der Inhaber prüft und freigibt.
