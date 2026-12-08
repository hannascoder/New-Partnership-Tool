# Atlas in das Partnership Tool einbauen (Plan, 30.11.2026)

Ziel (Owner): der gesamte Atlas (`hannascoder/UN-Media-Consumption-Map-copy-2`) kommt als neue Kategorie
**"Atlas"** in die obere Leiste (Media | Organisations & NGOs | Disinformation | Get feedback | **Atlas**).
Der Atlas läuft dort unverändert weiter, aktualisiert sich selbst, kostet nichts.

## Was der Atlas ist (geprüft)
- Reine statische Seite, 20 MB, 113 Dateien: 5 Seiten (Map, Topic Explorer, Market Finder, Compare, AI Analyst),
  `ask-engine.js`, `assets/`, `data/` (12 MB), `scripts/` (Python), 7 Workflows. Kein Server, keine Datenbank.
- Alle Pfade sind **relativ** (`data/...`, `assets/...`, `index.html`). `atlas.css` ist schon identisch mit unserer.
- Einziges Geheimnis: `MEDIACLOUD_API_KEY` (kostenlos). Der Cloudflare-Worker des Atlas ist abgeschaltet, wird nicht übernommen.
- Täglich/wöchentlich/monatlich committen die Workflows neue Daten nach `data/`.

## Kernidee: Der Atlas bekommt einen eigenen Ordner `site/atlas/`
Alles (Seiten, assets, data) 1:1 dorthin. Weil die Pfade relativ sind, läuft er dort **unverändert**, und es gibt
keine Kollision mit unseren `site/index.html`, `site/assets/`, `site/data/`. Cloudflare-Limits (25 MiB pro Datei,
20.000 Dateien) sind mit +20 MB / +113 Dateien kein Problem. Der Zugang bleibt über Cloudflare Access geschützt
(Atlas-Daten sind öffentlich, das schadet nicht).

## Stand 08.12.2026: A1-A6 erledigt (alte Repos: Actions aus, alte Seite bleibt online, Archivieren später)

## Schritte (eine pro Sitzung, weiter erst nach "Done when" des Owners)

| # | Schritt | Done when |
|---|---|---|
| A1 | **Kopie**: Atlas-Dateien (Seiten, `ask-engine.js`, `assets/`, `data/`) nach `site/atlas/`. Nichts ändern. Atlas-Repo bleibt unberührt und läuft weiter. | `.../atlas/` zeigt die Karte, Topic Explorer, Finder, Compare, AI Analyst funktionieren wie im Original |
| A2 | **Menüpunkt "Atlas"** in der oberen Leiste aller Seiten (Media, NGOs, Disinformation, Feedback) + in der Atlas-Leiste ein Weg zurück ("Partner Finder"). Gleiches Design (CSS schon gleich). | Man kommt von jeder Seite zum Atlas und zurück |
| A3 | **Selbst-Aktualisierung**: die 7 Workflows nach `.github/workflows/atlas-*.yml`, Pfade auf `site/atlas/...` und `scripts/atlas/...` umgestellt (Skripte aus `scripts/` nach `pipeline/atlas/`), Secret `MEDIACLOUD_API_KEY` neu setzen (Owner, ich führe Klick für Klick). Erst mit Handstart testen, danach die Zeitpläne an. | Ein von Hand gestarteter Lauf schreibt frische Daten in `site/atlas/data/` und die Seite zeigt sie |
| A4 | **Prüfungen mitnehmen**: `validate_atlas.py` und `eval/` (Code gates) laufen weiter, rote Prüfung = kein Veröffentlichen, Issue bei Fehler | Gates laufen grün im neuen Repo |
| A5 | **Dokumentation**: `HANDOVER.md`/`docs/` des Atlas nach `docs/atlas/`, STATUS.md und CLAUDE.md ergänzen | Neue Sitzung findet alles |
| A6 | **Umschalten**: Atlas-Adresse (`dgc-atlas-hanna-extension...workers.dev`) leitet auf `.../atlas/` um oder bleibt parallel, Entscheidung des Owners. Altes Repo erst nach Wochen archivieren. | Owner bestätigt |

Spätere Verbindungen (nach A6, Backlog): Länderprofil im Atlas zeigt passende Medien/NGOs aus dem Partner Finder;
Partner-Finder-Karten verlinken auf das Länderprofil; Themen des Topic Explorer als Filter. Private Partnerdaten
bleiben nur in unserer geschützten Seite, nie in den öffentlichen Atlas-Dateien (der alte Atlas bleibt öffentlich).

## Risiken
- **Zwei Workflow-Gruppen schreiben nach `main`** (täglicher Atlas-Commit + unsere Pipeline). Lösung: Atlas-Workflows
  mit `git pull --rebase` vor `push` und eigene `concurrency`-Gruppe; Commits mit `[skip ci]` nur wenn nötig, jeder Push veröffentlicht neu.
- **GitHub-Pages-Pfade**: Atlas wurde für GitHub Pages gebaut. Falls irgendwo absolute Pfade (`/data/...`) stecken, in A1 prüfen. Bisher gefunden: keine.
- **60-Tage-Schlaf** von GitHub-Zeitplänen: der Atlas-"Watchdog" macht das schon, mitnehmen (A3).
- Aktionsminuten: Repo ist öffentlich, also frei.

## A6 - Umzug abschliessen (Entscheidungen des Owners, 01.12.2026)
- **Alte Adresse** (`dgc-atlas-hanna-extension.hannacstevens.workers.dev`): bleibt als Seite **parallel online**, keine Umleitung (das neue Tool ist hinter Cloudflare Access, Besucher ohne Zugang kämen sonst nicht mehr in den Atlas). Später neu entscheiden.
- **Alte Workflows** (7 im Repo `UN-Media-Consumption-Map-copy-2`): laufen noch **einige Tage parallel**. Danach prüfen, ob die geplanten Läufe hier grün sind (Actions-Liste: `Atlas - ...`, Ereignis `schedule`), dann im alten Repo einzeln ausschalten (Actions -> Workflow -> ⋯ -> Disable workflow), später das alte Repo archivieren (Settings -> Archive).
- Solange beide laufen, nutzen beide denselben Media-Cloud-Key (doppelte Abrufe). Wenn der Press-Job wegen Limit rot wird: alte Workflows sofort ausschalten.
- Prüfliste vor dem Ausschalten: Trend-Engine (täglich 16:05 UTC), Pulse (3x täglich), Code-Prüfung (täglich 12:00 UTC), Länder-Refresh (montags), jeweils mindestens ein geplanter Lauf grün; Issue #64 (Freedom House 2026) ist eine jährliche Handaufgabe, kein Fehler.
