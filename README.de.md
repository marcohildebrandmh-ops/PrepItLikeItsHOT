# PREPPER

Ein unabhängiger, offline-fähiger Vorsorgeplaner für Haushalte, der vollständig im Browser läuft.

English: [README.md](README.md)

> PREPPER ist keine Behörde. Im Notfall folge den Anweisungen deiner örtlichen Behörden und wähle die örtliche Notrufnummer. Siehe [Haftungsausschluss](#haftungsausschluss).

## Was ist PREPPER?

PREPPER hilft einem Haushalt bei drei Fragen: Was brauchen wir, was haben wir, und was sollten wir als Nächstes tun? Die App vergleicht Haushalt und Vorräte mit der offiziellen Empfehlung deines Landes, zeigt, wie viele Tage Wasser, Lebensmittel, Wärme und Strom reichen würden, und macht aus den Lücken eine kurze, nach Wirkung sortierte Liste nächster Schritte.

- **Offline zuerst.** Eine HTML-Datei plus Service Worker. Nach dem ersten Aufruf funktioniert die App ohne Verbindung.
- **Kein Server, kein Konto.** Alles, was du eingibst, bleibt auf deinem Gerät. PREPPER hat kein Backend und keine Analyse-Tools.
- **Zustimmung je Anbieter.** Kein Dritter wird kontaktiert, bevor du diesem Anbieter zustimmst (oder selbst auf „Verbindung testen“ tippst).
- **Nachvollziehbar und deterministisch.** Der Vorsorge-Score wird nach festen, dokumentierten Regeln berechnet. Jede Zahl hat ein Feld „So wird das berechnet“ mit Formel, Eingaben und Quellen.
- **Amtliche Quellen zuerst.** Die Empfehlungen stammen von Bevölkerungsschutzbehörden aus 12 Ländern und der EU (für Australien und Japan auf Ebene von Bundesstaat bzw. Stadt), jeweils mit URL und Abrufdatum. Listen von Hilfsorganisationen und Communitys werden getrennt und gekennzeichnet angezeigt.
- **Vier Sprachen.** Deutsch, Englisch, Französisch und Spanisch.
- **KI optional.** Mit einem eigenen KI-Schlüssel bekommst du eine schriftliche Zweitmeinung. Sie ist klar gekennzeichnet, wird vor dem Senden angezeigt und ändert nie den Score.

## Rundgang

Die App hat sechs Bereiche: Übersicht, Plan, Vorräte, Karte & Risiko, Ratgeber und Meldungen. Die Einstellungen erreichst du über das Zahnrad in der Kopfzeile. Eine Suchpalette (Strg+K bzw. Cmd+K) springt zu jedem Bereich, Tab oder jeder Aufgabe, und eine Schaltfläche in der Kopfzeile zeigt die Notrufnummern deines Landes. Gibt es in einem Land keine einheitliche allgemeine Nummer, zeigt sie stattdessen die Nummern von Polizei und Feuerwehr (Japan: 110 / 119). Die Screenshots zeigen die englische Oberfläche mit einem erfundenen Demo-Haushalt.

### Übersicht

![Übersicht auf einem iPad im Querformat](docs/img/home.png)
*Übersicht: Vorsorge-Score mit Einstufung, Trend und größtem Hebel, Tage mit Wasser, Lebensmitteln, Heizen und Kochen sowie Strom und Licht im Vergleich zum Landesziel, darunter Haushalt, in 30 Tagen ablaufende Artikel und lokaler Risikoindex.*

### Plan

![Tab Haushalt mit Reichweite im Vergleich zur Landesempfehlung](docs/img/plan-household.png)
*Plan > Haushalt: wie lange Lebensmittel, Wasser und Wärme im Vergleich zur Empfehlung deines Landes reichen, mit amtlicher Quelle; darunter folgen Personen und Haustiere mit ihrem Tagesbedarf.*

![Tab Wert mit Score, größtem Hebel und nächsten Schritten](docs/img/plan-score.png)
*Plan > Wert: der Vorsorge-Score mit Einstufung, Trend und größtem Hebel und die nächsten Schritte, sortiert nach den Punkten, die sie bringen. Darunter zeigen die elf gewichteten Bereiche jeweils Anteil, Punkte, Formel und Quellen.*

Außerdem gibt es den Tab **Familienplan** (Treffpunkte, Notfallkontakte, Plan-Checks, Nachbarschaft und Gemeinschaft, Notfallkarte zum Ausdrucken) und den Tab **Analyse** (Engine-Analyse und optionale KI-Zweitmeinung).

### Vorräte

![Artikelliste der Vorräte](docs/img/inventory.png)
*Vorräte: Artikel nach Kategorie mit Menge, Lagerort und Haltbarkeit; die Summen fließen in den Score ein.*

![Barcode-Suche mit Treffer bei Open Food Facts](docs/img/scan.png)
*Vorräte > Scannen: ein eingetippter Barcode, nachgeschlagen bei Open Food Facts, mit kcal pro Einheit aus der Packungsgröße, bevor du den Artikel prüfst und hinzufügst. Der Kamera- und Fotoscanner liest EAN-, UPC- und Code-128-Barcodes.*

![Schätzung für Heizen und Kochen](docs/img/heating.png)
*Vorräte > Heizen & Kochen: Tage mit Wärme und Kochmöglichkeit aus deinen Geräten und Brennstoffen, mit Spanne, Sicherheitswarnungen samt amtlicher Quelle (hier: ein Campingkocher gehört nur ins Freie) und der Berechnung hinter jeder Zahl.*

Der Tab **Haltbarkeit** gruppiert Artikel in „Abgelaufen“, „In 30 Tagen“ und „In 90 Tagen“.

### Ratgeber

![Szenario-Leitfaden Atomare Detonation](docs/img/scenario.png)
*Ratgeber > Szenarien: Szenarien nach Gefahrenart gruppiert und der Leitfaden „Atomare Detonation“ mit Schritten zum Abhaken, jeweils mit amtlicher Quelle (Phasen: vorher, die ersten 10 Minuten, 24 Stunden, 72 Stunden und bis zu 2 Wochen).*

Die Ratgeber umfassen 15 Szenarien (großflächiger Stromausfall, lokaler Stromausfall, Hochwasser, Sturm oder Hurrikan, Wald- und Flächenbrand, Erdbeben, Tsunami, Vulkanasche, Pandemie, Versorgungsengpass, Chemieunfall oder Gasaustritt, Freisetzung von Radioaktivität, atomare Detonation, Sonnensturm, Stromausfall im Winter), die amtliche Checkliste deines Landes abgeglichen mit deinen Vorräten, einen Ländervergleich zu empfohlenen Tagen und Wassermengen, die Quellenliste und Druckvorlagen (Notfallkarte, Checkliste zum Ausdrucken, Familien-Notfallplan).

Ratgeber > Wissen enthält 30 bebilderte Anleitungen, die auch offline funktionieren: Wasser (abkochen, desinfizieren, lagern), Feuer und sicheres Heizen in Innenräumen, warm bleiben und Notunterkunft, Lebensmittelsicherheit bei Stromausfall und Kochen ohne Strom, Erste Hilfe (Blutungen, Verbrennungen, stabile Seitenlage, Wiederbelebung, Hitzeerkrankungen, Unterkühlung), Karte und Kompass, Himmelsrichtung mit der Sonne, Verhalten bei Orientierungsverlust, Hilfe signalisieren, Knoten, sicherer Umgang mit Werkzeug, Nottoilette und Händehygiene, Akkus und sichere Beleuchtung, Notfallsender, Notgepäck und Haustiere. Die Texte sind eigene Zusammenfassungen amtlicher und frei lizenzierter Quellen (überwiegend gemeinfreie Werke von US-Behörden und NHS-Inhalte unter der Open Government Licence); die Abbildungen sind eigene SVG-Zeichnungen oder frei lizenzierte Fotos von Wikimedia Commons, jeweils mit Bildnachweis. Vollständige Liste: [SOURCES.md, Abschnitt 9](SOURCES.md#9-knowledge-articles-and-image-credits).

### Karte & Risiko

![Karte mit Orten in der Nähe](docs/img/map-layers.png)
*Karte & Risiko > Karte: Ortssuche, dein gespeicherter Standort, die Karte mit Infrastruktur aus OpenStreetMap in der Nähe und eine Liste nach Entfernung. Über die Schaltfläche Ebenen schaltest du Ebenen für Wetter und Warnungen, Weltraumwetter, Gefahren, Flüsse und Hochwasser, Infrastruktur, Militär, Natur und eigene Ebenen zu. (Der Screenshot nutzt neutrale Platzhalter-Kacheln.)*

![Liste militärischer Standorte](docs/img/military.png)
*Karte & Risiko > Ebenen > Öffentlich kartierte militärische Standorte (direkter Link `#/map/layers/military`): in OpenStreetMap eingetragene Standorte im Umkreis von 5 bis 250 km um deinen Standort, mit Entfernung, Richtung, dem Hinweis „kein Schutzraum“, den Fotografierregeln des Landes und der Quellenangabe.*

![Druckwellen-Schätzer](docs/img/blast.png)
*Karte & Risiko > Druckwellen-Schätzer: Sprengkraft und Detonationsart, dann grobe Radien um einen hypothetischen Nullpunkt, den du auf der Karte setzt, nach Glasstone & Dolan und Sublette, als Lernmodell; keine Vorhersage.*

![Resilienzindex](docs/img/resilience.png)
*Karte & Risiko > Risikoindex: Gesamtstufe der Exposition mit Index, plausibler Spanne und Datenabdeckung, darunter neun Teilwerte aus offenen Daten und deinen eigenen Angaben.*

Der Tab **Vergleich** stellt deinen Standort und einen zweiten Ort im selben Szenario nebeneinander. Der Tab **Ebenen** beginnt mit den Listen der Infrastruktur in der Nähe und der öffentlich kartierten militärischen Standorte und führt dann jede Ebene mit Anbieter, gesendeten Daten, Nutzungsbedingungen, Aktualisierungsintervall, geforderter Quellenangabe und deinem Zustimmungsstatus auf.

### Meldungen

![Meldungen mit Nachrichtenticker](docs/img/news-ticker.png)
*Meldungen: der optionale Nachrichtenticker über der Seite, Themen-Tabs (Warnungen, Wetter & Natur, Weltraumwetter, Sicherheit & Infrastruktur, Gesundheit, Energie & Versorgung) sowie Filter für Region und Sprache. Ist eine amtliche Warnung aktiv, erscheint ein Warnbanner.*

### Analyse

![Engine-Analyse neben KI-Analyse](docs/img/analysis.png)
*Plan > Analyse: die Offline-Engine-Analyse (30-Tage-Plan nach Wochen, Hinweise zur Datenqualität, Szenario-Hinweise) neben der optionalen KI-Zweitmeinung, gekennzeichnet mit „KI-generiert, kann falsch sein“ sowie Modell und Host.*

### Einstellungen

![Einstellungen, Tab Schlüssel](docs/img/settings-keys.png)
*Einstellungen > Schlüssel: der Hinweis, dass der Speicher zum ganzen Web-Ursprung gehört, der Hinweis, dass Schlüssel in diesem Browser bleiben, und deine eigene CORS-Proxy-Vorlage; darunter folgen NASA-FIRMS-, DONKI- und weitere Schlüssel, jeweils mit „Verbindung testen“.*

Tabs der Einstellungen: Allgemein (Sprache, Land, Design, Einheiten, Bewegung, Aktualisierung der Meldungen, Ticker), Schlüssel, KI, Quellen, Ebenen (Suchradius, Overpass-Server, eigene Ebenen), Daten (Sicherung, Wiederherstellung, Speicher, alles löschen) und Über (Haftungsausschluss, Version, Danksagungen). Beim Design hast du die Wahl zwischen Editorial (hell), Defcon (dunkel, taktisch) und Systemeinstellung.

### Installation und Smartphone-Ansicht

![Hinweis zum Home-Bildschirm auf dem iPad](docs/img/install-ipad.png)
*iPad: Die Übersicht erklärt, wie du PREPPER zum Home-Bildschirm hinzufügst und warum (Safari kann Website-Daten nach 7 Tagen ohne Nutzung löschen).*

![Smartphone-Ansicht mit 390 px](docs/img/mobile.png)
*Smartphone-Ansicht (390 px): Tableiste unten, gleicher Funktionsumfang.*

## Bedienung

**Erster Start.** Bestätige den Haftungsausschluss. Danach fragt eine Einrichtung in vier Schritten nach deinem Land (es bestimmt die amtliche Empfehlung und die Notrufnummern), deinem Haushalt (Erwachsene, Kinder, Senioren, Haustiere), einem optionalen Standort und ein paar Vorräten, die du schon hast. Jeder Schritt lässt sich überspringen und später ändern. Die Einrichtung kannst du in der Übersicht neu starten.

**Haushalt.** Unter Plan > Haushalt trägst du jede Person mit Altersgruppe und Aktivität ein und kannst besondere Bedürfnisse vermerken. Für Jugendliche und Erwachsene kannst du eine Phase von Schwangerschaft oder Stillzeit wählen (2. oder 3. Schwangerschaftsdrittel, Stillen Monat 0 bis 6 oder 7 bis 12); sie rechnet die zusätzliche Energie aus den US Dietary Guidelines hinzu. Namen sind freiwillig. Für Haustiere kannst du eine tägliche Wassermenge von deiner Tierarztpraxis eintragen; eine amtliche Angabe pro Tier gibt es nicht.

**Vorräte.** Füge Artikel von Hand hinzu oder scanne einen Barcode. Nur Name und Menge sind Pflicht. Gib Liter für Wasser, kcal pro Einheit für Lebensmittel und Wh für Powerbanks und Batterien an, damit sie in die Reichweite einfließen. Haltbarkeitsdaten erscheinen im Tab Haltbarkeit und als Erinnerung in der Übersicht. Öfen, Heizgeräte und Brennstoffe erfasst du unter Heizen & Kochen; bis dahin gilt Heizen als „nicht erfasst“.

**Standort.** Suche unter Karte & Risiko nach einem Ort (Nominatim), nutze die Geräteposition oder tippe auf die Karte und speichere den Ort als deinen Standort. Damit werden Risikoindex, nächste Krankenhäuser und Bevölkerungsschutz-Punkte, militärische Standorte und ortsbezogene Warnungen möglich. Wähle im Tab Risikoindex „Analysieren“, um Höhen-, Fluss- und Erdbebendaten abzurufen.

**Szenarien.** Öffne Ratgeber > Szenarien, wähle ein Szenario und hake erledigte Schritte ab; die Haken werden auf dem Gerät gespeichert. Ratgeber > Checklisten gleicht die amtliche Liste deines Landes mit deinen Vorräten ab.

**Sicherung.** Nutze „Sicherung“ in der Übersicht oder Einstellungen > Daten > „Sicherung herunterladen“. Die JSON-Datei enthält Haushalt, Vorräte, Pläne und Einstellungen, aber nie API-Schlüssel oder zwischengespeicherte Kartendaten. Wiederherstellen kannst du sie unter Einstellungen > Daten > „Sicherungsdatei wählen“; dabei werden alle Daten auf dem Gerät ersetzt. Dateien über 5 MB werden abgelehnt. Vor dem Wiederherstellen listet PREPPER jeden externen Host auf, den die Sicherung kontaktieren würde (KI-Endpunkt, eigene Feeds, eigene Ebenen). Zustimmungen zu Drittanbietern werden nicht übernommen, alle Schwärzungsoptionen der KI werden wieder eingeschaltet, Selbstschutz bleibt aus KI-Anfragen und Sicherungen heraus, und dein aktueller KI-Anbieter mit Endpunkt und Modell bleibt erhalten, außer du setzt den Haken, um ihn aus der Sicherung zu übernehmen.

## Starten

Dieses Repository enthält den Quellcode; die App wird nirgends gehostet. Lade es herunter oder klone es und starte die App auf deinem eigenen Gerät:

```sh
git clone https://github.com/marcohildebrandmh-ops/PrepItLikeItsHOT.git
cd PrepItLikeItsHOT
npx http-server -p 8080 -c-1 .   # oder: python3 -m http.server 8080
```

Öffne dann <http://localhost:8080/>. Die fertige App ist die einzelne Datei `index.html`; du kannst sie auch direkt von der Festplatte öffnen, Offline-Speicher und Installation funktionieren aber nur, wenn sie über `http://localhost` oder HTTPS ausgeliefert wird. Für andere Geräte legst du `index.html`, `manifest.webmanifest`, `sw.js` und `icons/` auf einen beliebigen statischen Webserver mit HTTPS.

## Als App installieren

PREPPER ist eine Progressive Web App. Nach dem ersten Öffnen wird die App für die Offline-Nutzung gespeichert.

- **Android, Chrome, Edge und andere Chromium-Browser auf dem Desktop:** Nutze die Schaltfläche „App installieren“ in der Übersicht (sie erscheint, wenn der Browser die Installation anbietet) oder das Installationssymbol in der Adressleiste.
- **iPhone und iPad (Safari):** Tippe auf Teilen und dann auf „Zum Home-Bildschirm“. Chrome und andere Browser auf iPadOS und iOS nutzen Apples WebKit-Engine; dort befindet sich Teilen in der Adressleiste.
- **Speicher unter iOS:** Safari kann Daten von Websites löschen, die 7 Tage lang nicht genutzt wurden. Auf dem Home-Bildschirm sind deine Daten geschützt. Lege trotzdem Sicherungen an.
- **Dauerhafter Speicher:** „Gespeicherte Daten schützen“ im Bereich „Installation und Offline-Nutzung“ unter Einstellungen > Daten (solange die App installiert werden kann, auch in der Übersicht) bittet den Browser, deine Daten auch bei knappem Speicher nicht zu löschen.
- **Sicherung mit einem Tipp:** Die Schaltfläche „Sicherung“ in der Übersicht lädt eine JSON-Datei herunter. Bewahre eine Kopie offline auf, etwa auf einem USB-Stick.

Kartenkacheln werden nur für Gebiete zwischengespeichert, die du tatsächlich ansiehst; PREPPER lädt keine Kartengebiete vorab (Nutzungsrichtlinie der OpenStreetMap-Kachelserver).

## Datenschutz

- **Alles bleibt auf deinem Gerät.** Die Daten liegen in IndexedDB (Ersatz: localStorage). Es gibt keinen PREPPER-Server, kein Konto, keine Analyse und kein Tracking.
- **Kein Abruf bei Dritten ohne deine Zustimmung** (einzige Ausnahme: eine „Verbindung testen“-Schaltfläche, die du selbst drückst). Jeder Anbieter fragt einmal, nennt den Dritten und die gesendeten Daten und verlinkt seine Datenschutzerklärung. Jede Zustimmung kannst du in den Einstellungen oder im Tab Ebenen widerrufen.
- **Schlüssel** werden im localStorage dieses Browsers gespeichert. Jeder mit Zugriff auf das Gerät und Browser-Erweiterungen können sie lesen. Sie werden nie exportiert und nie in KI-Daten eingefügt.
- **Der Speicher gehört zum ganzen Web-Ursprung.** Browserspeicher gehört zum Ursprung (Schema, Host und Port), nicht nur zu dieser App. Wenn du PREPPER auf einer gemeinsam genutzten Domain hostest (zum Beispiel einer `github.io`-Kontodomain), kann jede andere Seite unter diesem Ursprung die Schlüssel und Daten lesen. Für sensible Nutzung betreibe PREPPER unter einer eigenen Domain und verwende Schlüssel mit niedrigem Ausgabelimit. Die App zeigt diesen Hinweis unter Einstellungen > Schlüssel und Einstellungen > KI.
- **Koordinaten werden gerundet:** auf 0,01 Grad (etwa 1 km), bevor sie an eine Kartenebene, Overpass oder den Risikoindex gehen, auf 0,1 Grad (etwa 10 km) für ortsbezogene Warnfeeds und standardmäßig für KI-Anfragen.
- **Content Security Policy.** Die Seite erlaubt nur ihr eigenes eingebettetes Skript und Stylesheet, erkannt an SHA-256-Hashes (kein `'unsafe-inline'`), keine Frames, keine Plugins und keine Formularübermittlung. Texte von Anbietern werden nie als HTML eingefügt.
- **Selbstschutz** (ein optionaler Faktor, standardmäßig aus) ist von Sicherungen und KI-Anfragen ausgeschlossen, solange du nicht „In Sicherungen einbeziehen“ bzw. „In KI-Analyse einbeziehen“ einschaltest (oder für eine einzelne Sicherung „Selbstschutz-Einstellungen einschließen“ ankreuzt).

Was nach deiner Zustimmung an wen gesendet wird:

| Empfänger | Wann | Was gesendet wird |
|---|---|---|
| OpenStreetMap-Kachelserver (OSM Foundation) | Nach „Karte laden“ | Kachelkoordinaten des angezeigten Gebiets, deine IP-Adresse |
| Nominatim (OSM Foundation) | Bei der Ortssuche | Der eingegebene Text |
| Overpass-Server (OpenStreetMap-Abfragen) | Ebenen Infrastruktur und Militär, Risikoindex | Das Gebiet um deinen Standort (Mittelpunkt auf 0,01 Grad, etwa 1 km, gerundet) und die gesuchten Ortsarten: eine schnelle lokale Abfrage (bis etwa 26 km) und eine eigene Abfrage per Begrenzungsrechteck für strategische Orte (bis etwa 100 km). Server, in dieser Reihenfolge: overpass-api.de (FOSSGIS e.V., Deutschland) und overpass.private.coffee (Community-Betrieb), beide standardmäßig aktiv; maps.mail.ru wird von VK in Russland betrieben und bleibt aus, bis du es einschaltest und bestätigst |
| Open-Meteo | Risikoindex, Wetter, Luftqualität, Hochwasserindikator, Wind im Druckwellen-Schätzer | Koordinaten, auf 0,01 Grad gerundet |
| USGS | Erdbebenzahl im Risikoindex, Erdbeben-Ebenen | Koordinaten, auf 0,01 Grad gerundet |
| Weitere Ebenen-Anbieter: NOAA (NWS, NHC, SWPC, Tsunami-Warnzentren), NASA (EONET, FIRMS, DONKI), GDACS, DWD über Bright Sky, BfS, PEGELONLINE, UK Environment Agency, Hub'Eau, EFFIS, Smithsonian GVP, GBIF, iNaturalist, Safecast, MeteoAlarm | Wenn du die Ebene einschaltest | Standort (auf 0,01 Grad gerundet) oder Kartenausschnitt bei ortsbezogenen Ebenen; bei FIRMS und DONKI dein Schlüssel |
| Wikidata Query Service | Optionaler enzyklopädischer Kontext zu militärischen Standorten | Nur dein Land, keine Koordinaten |
| Anbieter von Nachrichten- und Warnfeeds | Nach deiner Zustimmung je Anbieter | Die Anfrage selbst; ortsbezogene Warndienste erhalten deinen Standort auf eine Dezimalstelle gerundet (etwa 10 km) |
| Open Food Facts | Barcode-Suche | Nur die Barcode-Nummer |
| Dein eigener KI-Endpunkt | Nur nach Vorschau und Bestätigung jeder Anfrage | Die in der Vorschau gezeigte, geschwärzte Zusammenfassung (oder das Foto, das du zur Artikelerkennung wählst) |
| Dein eigener CORS-Proxy | Nur wenn eine direkte Anfrage scheitert und du einen eingerichtet hast; jede Zustimmungsabfrage nennt den Proxy-Host | Die vollständige weitergeleitete Adresse, einschließlich darin enthaltener Schlüssel und Standortdaten |

Wie bei jeder Website erreicht deine IP-Adresse jeden Anbieter, den du kontaktierst. Die Geräteposition aus dem Browser wird lokal verwendet und gerundet.

## Datenquellen

Vollständige Liste mit URLs, Abruf- und Testdaten: [SOURCES.md](SOURCES.md) (Englisch).

| Bereich | Quellen |
|---|---|
| Amtliche Empfehlungen | Behörden in DE, GB, FR, ES, SE, FI, NO, CH, US, CA, AU (NSW), JP (Tokio) und die Europäische Kommission |
| Energiebedarf | US Dietary Guidelines 2020-2025, Anhang 2, Tabellen A2-1, A2-2 und A2-3 (Schwangerschaft und Stillzeit); keine nationale Quelle im Datensatz nennt kcal pro Person |
| Sicherheit | CDC (Kohlenmonoxid), Ready.gov, BBK, DSB, MCF |
| Atomare Detonation und Druckwellenmodell | Ready.gov, REMM (HHS), Glasstone & Dolan 1977, Sublette (Nuclear Weapons FAQ) |
| Verhalten in Katastrophen | 10 Forschungsbefunde mit DOI und Evidenzstärke |
| Community-Listen | Rotes Kreuz, Croix-Rouge, Johanniter, UFC-Que Choisir, Reddit-Wikis, Practical Doomsday (gekennzeichnet, getrennt) |
| Karten und Ebenen | 63 APIs, live getestet am 2026-11-29 (OpenStreetMap, Open-Meteo, NOAA, USGS, NASA, GDACS, EFFIS, BfS, PEGELONLINE, UK EA, Hub'Eau, GBIF, iNaturalist und mehr) |
| Meldungen | 36 Feeds, getestet am 2026-11-29, amtliche Quellen und Medien getrennt |

## Eigene Schlüssel

Alle Schlüssel sind optional und werden nur in diesem Browser gespeichert.

- **KI-Analyse** (Einstellungen > KI): jeder OpenAI-kompatible Chat-Completions-Endpunkt oder Anthropic. Anbieter, Endpunkt (nur https, leer = Standard des Anbieters), Modell und Schlüssel festlegen. Die Fotoerkennung im Scanner kann dieselben Einstellungen oder eigene nutzen.
- **NASA-FIRMS-Kartenschlüssel** (Einstellungen > Schlüssel): aktive Feuer aus Satellitendaten. FIRMS blockiert direkte Browseranfragen und braucht deshalb zusätzlich einen CORS-Proxy.
- **NASA-DONKI-API-Schlüssel** (Einstellungen > Schlüssel): Meldungen zum Weltraumwetter.
- **CORS-Proxy** (Einstellungen > Schlüssel): eine Adressvorlage, die mit `https://` beginnt und `{url}` enthält; `{url}` wird durch die kodierte Zieladresse ersetzt. Der Proxy wird nur genutzt, wenn eine direkte Anfrage scheitert. Wer den Proxy betreibt, sieht jede weitergeleitete Adresse, auch darin enthaltene Schlüssel.
- **Eigene Ebenen** (Einstellungen > Ebenen): WMS-Dienst, XYZ-Kachelvorlage mit `{z}`, `{x}` und `{y}` oder eine GeoJSON-Adresse, jeweils mit Quellenangabe.
- **Eigene Feeds** (Einstellungen > Quellen): beliebige RSS-, Atom- oder JSON-Feeds.
- **Weitere Schlüssel** (Einstellungen > Schlüssel): benannte Schlüssel für andere Dienste oder eigene Ebenen.

Jeder Schlüssel, jede Ebene und jeder Feed hat eine Schaltfläche **Verbindung testen**. Ein Test kontaktiert den Anbieter nur, wenn du sie drückst; der KI-Test fragt vorher noch einmal nach.

## So funktioniert die Prepper Engine

Die Prepper Engine ist deterministisch, regelbasiert und läuft offline. Sie nutzt keine KI und sendet nichts.

1. **Bedarf.** Energie pro Person und Tag aus der Tabelle der US Dietary Guidelines nach Altersgruppe und Aktivität, plus den Zuschlag für Schwangerschaft oder Stillzeit, wenn eine Phase gewählt ist; Wasser pro Person und Tag aus der amtlichen Angabe deines Landes (EU-Basiswert oder Median der nationalen Angaben, falls keine genannt ist).
2. **Reichweite.** Gelagerte Liter, kcal und Wh geteilt durch den Tagesbedarf ergeben die Tage für Wasser, Lebensmittel und Strom. Abgelaufene Artikel zählen nicht. Tage für Heizen und Kochen liefert das Heizmodell; sind weder Gerät noch Brennstoff erfasst, gilt Wärme als „nicht erfasst“ und wird nach den vorhandenen Dingen bewertet (Kocher, Brennstoff, Decken, warme Kleidung, CO-Melder).
3. **Score.** Elf Bereiche erhalten einen Anteil von 0 bis 1: Wasser und Lebensmittel (je 15), Wärme und Gesundheit (je 10), Strom und Familienplan (je 8), Kommunikation und Standort (je 7), Gemeinschaft (6), Licht sowie Dokumente und Bargeld (je 5). Bei Vorräten ist das die Zahl der abgedeckten Tage geteilt durch die empfohlenen Tage, bei den übrigen Bereichen, welche empfohlenen Dinge oder Schritte vorhanden sind. Die Gewichte werden über die einbezogenen Bereiche auf 100 % skaliert; die Standort-Resilienz zählt, sobald der Risikoindex für deinen Standort analysiert wurde; sie wird aus diesem zwischengespeicherten Ergebnis gelesen, deshalb zeigen Übersicht und Plan denselben Wert. Überall gilt eine Statusskala: Anteil ab 0,9 „Gut“, ab 0,6 „Beobachten“, ab 0,3 „Warnung“, darunter „Kritisch“. Die Gesamteinstufung nutzt dieselben Stufen für den Score: ab 90 „Gut vorbereitet“, ab 60 „Teilweise vorbereitet“, ab 30 „Deutliche Lücken“, darunter „Gerade erst begonnen“.
4. **Nächste Schritte.** Jeder Tipp wird auf eine Kopie deiner Daten angewendet und der Score neu berechnet; die Differenz ist die Zahl der Punkte, die er bringt. Der größte Wert ist der „größte Hebel“.

Der Score ist eine Planungshilfe, keine Wahrscheinlichkeit. Alle Formeln, Gewichte und Annahmen: [METHODOLOGY.md](METHODOLOGY.md) (Englisch).

## KI-Analyse

Die KI-Analyse ist optional und bleibt aus, bis du einen eigenen Schlüssel hinterlegst.

- Das Ergebnis der Engine ist die Referenz. KI-Text erscheint daneben, ist mit „KI-generiert, kann falsch sein“ gekennzeichnet und ändert nie den Score.
- Vor jeder Anfrage siehst du genau, was gesendet wird, an welchen Host, mit welchem Modell und welchen Anweisungen, und musst bestätigen. Abbrechen sendet nichts.
- Standardmäßige Schwärzung: Namen entfernt, Standort auf etwa 10 km (0,1 Grad) gerundet und Ortsbezeichnung entfernt, Kontaktdaten entfernt, Selbstschutz weggelassen. Gespeicherte Schlüssel werden unabhängig von diesen Einstellungen aus jeder Anfrage entfernt.
- Das Modell wird angewiesen, nur die gesendeten Daten zu verwenden, Engine-Zahlen zu zitieren, bei fehlenden Daten „unsicher“ zu schreiben, nie Wahrscheinlichkeiten für Überleben, Verletzungen, Plünderungen oder Kriminalität zu schätzen und keine Ratschläge zu Waffen, Selbstverteidigung oder Taktik zu geben.
- Die letzte Antwort bleibt zum Offline-Lesen auf dem Gerät und kann gelöscht werden.

## Forken, ändern, neu bauen

Voraussetzung: Node 22. Keine Laufzeit-Abhängigkeiten, kein Bundler.

```sh
node build.mjs           # index.html und sw.js aus src/ bauen
node build.mjs --check   # nur die Build-Prüfungen ausführen
npm run serve            # lokal unter http://localhost:8080 ausliefern
```

Der Build bettet alles in eine einzige `index.html` ein und schreibt `sw.js`. Er bricht ab bei Emoji, `console.log` oder `debugger` in `src/core` oder `src/modules`, bei direktem Einfügen von HTML (`innerHTML`, `insertAdjacentHTML` oder einem Text als Leaflet-Tooltip oder -Popup), bei ungültigem JSON oder einem fehlenden oder überzähligen i18n-Schlüssel in einer Sprache. Außerdem berechnet er die SHA-256-Hashes des eingebetteten Skripts und Stylesheets für die Content Security Policy.

Aufbau der Quellen:

| Pfad | Inhalt |
|---|---|
| `src/core/` | Registry, Speicher (IndexedDB), i18n, Router, Shell, UI-Komponenten, Netzwerk und Zustimmung |
| `src/modules/` | Funktionsmodule: engine, plan, inventory, heating, map, layers-env, infra, risk, guides, news, ai, home, onboarding, pwa, settings |
| `src/i18n/<lang>/` | Eine JSON-Datei pro Namensraum für `en`, `de`, `fr`, `es` |
| `src/data/` | Amtliche Empfehlungen, Szenarien, Community-Listen, Forschungsbefunde, getestete APIs und Feeds |
| `src/icons/` | Lucide-Icons, ein SVG pro Datei |
| `src/styles/` | Design-Tokens und globales CSS |
| `src/vendor/` | Leaflet 1.9.4 und die ZXing-1D-Barcode-Teilmenge, mit Lizenzkopf |
| `src/pwa/` | Quelltext des Service Workers |

**Sprache hinzufügen.** Kopiere `src/i18n/en/` nach `src/i18n/<lang>/` und übersetze alle Dateien mit identischen Schlüsseln (der Build prüft das). Ergänze den Code in `LANGS` in `build.mjs` und in `langs` in `src/core/i18n.js` und trage den Namen unter `langNames` in jeder `shell.json` ein. Optional: die Antwortsprache der KI in `LANG_NAMES` (`src/modules/ai/ai.js`), Schlagwörter für Meldungen in `src/modules/news/classify.js` und sprachabhängige Felder in `src/data/*.json`.

**Kartenebene hinzufügen.** Definiere ein Modul mit dem Namen `layer:<id>`; die Karte übernimmt jedes `layer:`-Modul automatisch und fragt vor dem ersten Abruf nach Zustimmung.

```js
P.define('layer:example', (use) => ({
  id: 'example', order: 90, group: 'hazard', icon: 'activity',
  labelKey: 'layers.example.name', noteKey: 'layers.example.note',
  provider: { name: 'Example provider', url: 'https://example.org/', terms: 'https://example.org/terms' },
  sendsCoords: true, ttlMin: 60,
  fetch: (ctx) => use('net').fetchJSON(`https://example.org/api?lat=${ctx.lat}&lon=${ctx.lon}`,
    { layerId: 'example', cacheId: 'layer:example' }),
  render: (L, map, data) => L.geoJSON(data),
}));
```

Ergänze die Texte `layers.example.*` in `layers.json` in allen vier Sprachen. Optionale Funktionen: `list(data, from)` für eine Liste nach Entfernung und `status(data)` für eine Statusanzeige.

**Tests.** `npm install`, danach `npx playwright test` (den Browser installierst du mit `npx playwright install chromium`, falls Playwright danach fragt). Die Tests liefern das Repository auf Port 4173 aus und laufen in Chromium in vier Projekten: `chromium-desktop`, `ipad-landscape`, `ipad-portrait` und `phone`. Testergebnisse landen im temporären Verzeichnis des Systems; mit `PW_OUT` (absoluter Pfad) legst du einen anderen Ort fest. Alle Drittanbieter-APIs werden simuliert.

**Screenshots für die Dokumentation.** `SCREENSHOTS=1 npx playwright test tests/screenshots.spec.js --project chromium-desktop` erzeugt `docs/img/` neu, aus einem erfundenen Demo-Haushalt, synthetischen API-Antworten und neutralen Platzhalter-Kartenkacheln.

**Änderungen einchecken.** `index.html` und `sw.js` sind Build-Ergebnisse, werden aber mit eingecheckt, damit das Repository immer eine sofort lauffähige App enthält. Führe `node build.mjs` aus und checke die neu gebauten Dateien zusammen mit deinen Änderungen in `src/` ein.

## Methodik in Kürze

- **Vorsorge-Score:** gewichtete Bereiche, amtliche Zielwerte, gekennzeichnete Annahmen, wo es keine amtliche Zahl gibt (Wh für Strom und Licht, Brennstoffverbrauch, jeweils mit Spanne).
- **Resilienzindex:** neun Teilwerte (Naturgefahren, Versorgungsabhängigkeit, Wasser, Nahrung und Sammeln, Wärme und Energie, Erreichbarkeit der Infrastruktur, Evakuierungswege, strategische Orte in der Nähe, sozialer Zusammenhalt) aus Open-Meteo, Copernicus GloFAS, USGS, OpenStreetMap und deinen eigenen Angaben. Szenariogewichte gewichten den Gesamtindex neu. Ergebnisse sind Expositionsstufen (gering, mäßig, erhöht, hoch) mit Datenabdeckung und plausibler Spanne, nie Prozente oder Wahrscheinlichkeiten.
- **Druckwellen-Schätzer:** Referenzentfernungen für 1 kt, mit der Sprengkraft skaliert (Kubikwurzel für Überdruck, W^0,4 für den Feuerball, W^0,41 für Verbrennungen), und idealisierte Fallout-Konturen für Bodendetonationen nach Glasstone & Dolan (1977) und Sublette. Der maximale Feuerballradius (2 x Breakaway-Radius) ist eine gekennzeichnete Annahme, kein Wert von Glasstone & Dolan. Ein Lernmodell, keine Vorhersage.
- **Einordnung der Meldungen:** deterministischer Schlagwortabgleich in vier Sprachen; amtliche Quellen werden von Medien getrennt.

Details: [METHODOLOGY.md](METHODOLOGY.md) (Englisch).

## Bekannte Grenzen

- OpenStreetMap ist unvollständig und ungeprüft. Fehlt ein Krankenhaus, ein Schutzraum oder ein militärischer Standort, heißt das nicht, dass es keinen gibt.
- Öffentliche Overpass-Server sind oft ausgelastet oder nicht erreichbar; PREPPER probiert die aktivierten Server der Reihe nach und behält den Teil der Ergebnisse (lokal oder strategisch), der geladen wurde.
- Scheitert die Anfrage einer Ebene, versucht PREPPER es nach 1, 2, 4, 8 ... Minuten erneut, höchstens alle 30 Minuten; nach einer Ratenbegrenzung wartet es 30 Minuten oder die Zeit, die der Anbieter in `Retry-After` nennt. Die Karte zeigt, wann der nächste Versuch fällig ist; manuelles Aktualisieren versucht es sofort.
- Viele Feeds und manche Dienste blockieren Browseranfragen (CORS) und funktionieren nur über deinen eigenen CORS-Proxy. MeteoAlarm (Atom-Feeds), die Tsunami-Meldungen und Safecast gehen nur über einen Proxy.
- Keine nationale Quelle im Datensatz nennt kcal pro Person, deshalb wird für alle Länder die Energietabelle der US Dietary Guidelines verwendet.
- Verbrauchswerte für Heizen und Kochen sind Annahmen mit typischen Spannen, keine Messwerte; die meisten sind als „Faustwert, keine einzelne Quelle“ gekennzeichnet. Der Bedarf an Strom und Licht ist eine gekennzeichnete Annahme.
- Browserspeicher teilen sich alle Seiten mit demselben Ursprung. Wenn du sie auf einer gemeinsam genutzten Domain (etwa `github.io`) hostest, können andere Seiten dort die Schlüssel und Daten von PREPPER lesen; nutze für sensible Zwecke eine eigene Domain.
- Der Resilienzindex ist eine Heuristik. Seine Schwellen wurden für die Planung gewählt, nicht an Ergebnisdaten angepasst.
- Der Druckwellen-Schätzer ist ein Lernmodell für flaches Gelände und klare Luft; reale Auswirkungen weichen stark ab.
- Auf iPhone und iPad gibt es keine eingebaute Barcode-Erkennung, deshalb nutzt der Kamerascanner den mitgelieferten ZXing-Decoder, der langsamer sein kann.
- KI-Antworten können falsch, unvollständig oder veraltet sein.
- Die Browsertests laufen nur in Chromium, mit iPad- und Smartphone-Ansichten; es gibt keinen WebKit-Testlauf (Safari/iOS).

## Danksagungen und Lizenzen

Der Code von PREPPER steht unter der MIT-Lizenz, siehe [LICENSE](LICENSE).

| Komponente oder Daten | Lizenz |
|---|---|
| OpenStreetMap-Mitwirkende (Grundkarte, Infrastruktur- und Militärdaten über Overpass, Nominatim) | ODbL 1.0 |
| Open Food Facts | ODbL 1.0 |
| Leaflet 1.9.4 | BSD-2-Clause |
| Lucide-Icons (lucide-static 0.468.0) | ISC |
| @zxing/library 0.23.0, 1D-Teilmenge | Apache-2.0 |
| Fotos im Bereich Wissen von Wikimedia Commons (Urheber in SOURCES.md Abschnitt 9 und in der App) | CC BY-SA 4.0, CC BY-SA 2.0, CC BY 2.0, CC0, gemeinfrei |
| ts-custom-error 3.3.1 (mit ZXing gebündelt) | MIT |
| NOAA (NWS, SWPC, NHC, Tsunami-Warnzentren), USGS | Werke der US-Regierung, gemeinfrei |
| NASA EONET, FIRMS, DONKI | NASA Open Data (kein Urheberrecht, Nennung erbeten) |
| Open-Meteo (einschließlich Copernicus-DEM-, GloFAS- und CAMS-Daten) | CC BY 4.0 |
| Bright Sky / Deutscher Wetterdienst | DWD Open Data, CC BY 4.0 |
| GDACS | Freie Nutzung mit Haftungsausschluss, keine ausdrückliche Lizenz |
| EFFIS (Copernicus-Katastrophen- und Krisenmanagementdienst) | Freie Nutzung mit Quellenangabe |
| BfS ODL-Gamma-Ortsdosisleistung | Datenlizenz Deutschland - Namensnennung 2.0 (dl-de/by-2-0) |
| PEGELONLINE (WSV) | DL-DE->Zero-2.0 |
| UK Environment Agency | Open Government Licence v3 |
| Hub'Eau | Licence Ouverte / Etalab 2.0 |
| Smithsonian Global Volcanism Program | Zitierpflicht |
| Safecast | CC0 |
| GBIF | Je Datensatz: CC0, CC BY oder CC BY-NC (angezeigt werden nur CC0- und CC-BY-Datensätze, mit Urheber und Lizenz) |
| iNaturalist | Lizenz je Beobachtung (Beobachter und Lizenz werden je Beobachtung angezeigt) |
| Wikidata | CC0 1.0 |
| MeteoAlarm | Nach den Bedingungen von MeteoAlarm (nationale Wetterdienste) |
| Nachrichtenanbieter | Nur Schlagzeile und Link, nach den Bedingungen des jeweiligen Anbieters |

Die Quellenangabe, die jeder Anbieter verlangt, steht unter Einstellungen > Über und für jede Kartenebene unter Karte & Risiko > Ebenen. Die amtlichen Empfehlungen bleiben Werke der jeweiligen Behörden; siehe [SOURCES.md](SOURCES.md).

## Haftungsausschluss

PREPPER ist ein unabhängiges Open-Source-Projekt. Es ist KEINE Regierungsbehörde oder offizielle Stelle und mit keiner verbunden. Es ersetzt keine amtlichen Warnungen, Empfehlungen oder Notdienste. Die Nutzung erfolgt auf eigene Gefahr. Daten, Modelle, Schätzungen und KI-generierte Inhalte können falsch, veraltet oder unvollständig sein. Keinerlei Gewährleistung und keinerlei Haftung für Vollständigkeit, Richtigkeit, Eignung für einen bestimmten Zweck, Schäden, Verletzungen oder für Überleben oder Ausgang in irgendeiner Situation. Befolge stets die Anweisungen deiner örtlichen Behörden und das örtlich geltende Recht.

Volltext in vier Sprachen: [DISCLAIMER.md](DISCLAIMER.md).

Folge den Empfehlungen deiner nationalen Behörde, zum Beispiel:

- Deutschland: [BBK](https://www.bbk.bund.de/)
- Vereinigte Staaten: [Ready.gov (FEMA)](https://www.ready.gov/)
- Vereinigtes Königreich: [Be Ready](https://beready.campaign.gov.uk/)
- Frankreich: [info.gouv.fr/risques (SGDSN)](https://www.info.gouv.fr/risques)
- Spanien: [Protección Civil (DGPCE)](https://www.proteccioncivil.es/)
- Schweden: [MCF](https://www.mcf.se/en/)
- Finnland: [72 hours](https://72tuntia.fi/en/)
- Norwegen: [DSB](https://www.dsb.no/sikkerhverdag/egenberedskap/)
- Schweiz: [BWL Notvorrat](https://www.bwl.admin.ch/en/we-advise-emergency-supplies)
- Kanada: [Get Prepared](https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared.html)
- Australien (NSW): [NSW SES](https://www.ses.nsw.gov.au/)
- Japan (Tokio): [Tokyo Stockpiling Navi](https://www.bichiku.metro.tokyo.lg.jp/en/why/)
- Europäische Union: [EU-Katastrophenschutz](https://civil-protection-humanitarian-aid.ec.europa.eu/what/civil-protection/preparedness_en)
