# PREPPER

An independent, offline-first crisis preparedness planner for households that runs entirely in your browser.

Deutsch: [README.de.md](README.de.md)

> PREPPER is not an official authority. In an emergency, follow your local authorities and call your local emergency number. See the [Disclaimer](#disclaimer).

## What it is

PREPPER helps a household answer three questions: what do we need, what do we have, and what should we do next. It compares your household and supplies with the official recommendation for your country, shows how many days your water, food, heat and power would last, and turns the gaps into a short, ranked list of next steps.

- **Offline-first.** One HTML file plus a service worker. After the first visit it works without a connection.
- **No server, no account.** Everything you enter stays on your device. PREPPER has no backend and no analytics.
- **Consent per provider.** Nothing is requested from a third party until you allow that provider (or press a Test connection button for it).
- **Deterministic and explainable.** The Prepper Score is calculated by fixed, documented rules. Every figure has a "How this is calculated" panel with formula, inputs and sources.
- **Official sources first.** Recommendations come from civil-protection authorities in 12 countries plus the EU (state or city level for Australia and Japan), each with a URL and retrieval date. Community and NGO lists are shown separately and labelled.
- **Four languages.** English, German, French and Spanish.
- **Optional AI.** You can add your own AI key for a written second opinion. It is clearly labelled, previewed before sending and never changes the score.

## Feature tour

The app has six sections: Home, Plan, Inventory, Map & Risk, Guides and News. Settings are behind the gear icon in the header. A search palette (Ctrl+K or Cmd+K) jumps to any section, tab or task, and the header button shows the emergency numbers for your country. Where a country has no single general number, the button shows the police and fire numbers instead (Japan: 110 / 119). The screenshots use a fictional demo household.

### Home

![Home dashboard on an iPad in landscape](docs/img/home.png)
*Home: Prepper Score with its label, trend and biggest lever, days of water, food, heat and cooking, and power and light against the national target, then household, items expiring within 30 days and the local risk index.*

### Plan

![Household tab with coverage against the national recommendation](docs/img/plan-household.png)
*Plan > Household: what your food, water and heat supplies cover against the national recommendation, with its official source; people and pets with their daily needs follow below.*

![Score tab with score, biggest lever and next steps](docs/img/plan-score.png)
*Plan > Score: the Prepper Score with its label, trend and biggest lever, and next steps ranked by the points they add. Below them, the eleven weighted areas each show ratio, points, formula and sources.*

The Plan section also has a **Family plan** tab (meeting points, emergency contacts, plan checks, neighbours and community, printable emergency card) and an **Analysis** tab (engine analysis and optional AI second opinion).

### Inventory

![Inventory items list](docs/img/inventory.png)
*Inventory: supplies by category with quantities, storage place and expiry; totals feed the score.*

![Barcode lookup with an Open Food Facts result](docs/img/scan.png)
*Inventory > Scan: a typed barcode looked up in Open Food Facts, with kcal per unit worked out from the package size before you review and add the item. The camera and photo scanner read EAN, UPC and Code 128 barcodes.*

![Heating and cooking estimate](docs/img/heating.png)
*Inventory > Heating & cooking: days of heat and cooking from your appliances and fuel stock, with a low-high range, safety warnings with their official sources (here: a camping stove is for outdoor use only) and the calculation behind each figure.*

The **Expiry** tab groups items into expired, within 30 days and within 90 days.

### Guides

![Nuclear detonation scenario guide](docs/img/scenario.png)
*Guides > Scenarios: scenarios grouped by hazard, and the nuclear detonation guide with steps you can tick, each linked to its official source (phases: before, the first 10 minutes, 24 hours, 72 hours and up to two weeks).*

Guides covers 15 scenarios (nationwide blackout, local power cut, flood, storm or hurricane, wildfire, earthquake, tsunami, volcanic ash, pandemic, supply disruption, chemical release, radiation release, nuclear detonation, solar storm, power cut in winter), the official kit checklist for your country matched against your inventory, a country comparison of recommended days and water, the source list, and printables (emergency card, checklist printout, family plan sheet).

Guides > Knowledge holds 30 illustrated how-to articles that work offline: water (boiling, disinfecting, storing), fire and safe indoor heat, staying warm and emergency shelter, food safety in power cuts and cooking without power, first aid (bleeding, burns, recovery position, CPR, heat illness, hypothermia), map and compass, finding direction with the sun, what to do when lost, signalling for help, knots, tool safety, emergency toilets and hand hygiene, batteries and safe lighting, emergency broadcasts, go-bag and pets. Texts are original summaries of official and openly licensed sources (mostly US government public-domain works and NHS content under the Open Government Licence); illustrations are original SVG drawings or freely licensed photos from Wikimedia Commons, each with its credit. Full list: [SOURCES.md, section 9](SOURCES.md#9-knowledge-articles-and-image-credits).

### Map & Risk

![Map with nearby places](docs/img/map-layers.png)
*Map & Risk > Map: place search, your saved location, the map with nearby infrastructure from OpenStreetMap and a list sorted by distance. The Layers button switches layers for weather and warnings, space weather, hazards, rivers and floods, infrastructure, military sites, nature and your own layers. (The screenshot uses neutral placeholder tiles.)*

![Military sites list](docs/img/military.png)
*Map & Risk > Layers > Publicly mapped military sites (direct link `#/map/layers/military`): publicly mapped sites from OpenStreetMap near your saved location within 5 to 250 km, with distance, direction, a "not a shelter" note, country-specific photography rules and the source line.*

![Blast estimator](docs/img/blast.png)
*Map & Risk > Blast estimator: yield and burst type, then rough, educational radii for a hypothetical ground zero you place on the map, after Glasstone & Dolan and Sublette; not a prediction.*

![Resilience index](docs/img/resilience.png)
*Map & Risk > Risk index: overall exposure band with index, plausible range and data coverage, then nine sub-scores from open data and your own answers.*

The **Compare** tab puts your saved location and a second place side by side under the same scenario. The **Layers** tab opens with the lists of nearby infrastructure and publicly mapped military sites, then lists every layer with provider, data sent, terms, refresh interval, required credit line and your permission status.

### News

![News page with headline ticker](docs/img/news-ticker.png)
*News: the optional headline ticker above the page, topic tabs (Alerts & Warnings, Weather & Nature, Space Weather, Security & Infrastructure, Health, Energy & Supply), region and language filters. A warning banner appears when an official warning is active.*

### Analysis

![Engine analysis next to AI analysis](docs/img/analysis.png)
*Plan > Analysis: the offline engine analysis (30-day plan by week, data-quality tips, scenario notes) next to the optional AI second opinion, labelled "AI-generated, may be wrong" with model and host.*

### Settings

![Keys settings](docs/img/settings-keys.png)
*Settings > Keys: the shared-storage notice for the web origin, the note that keys stay in this browser, and your own CORS proxy template; NASA FIRMS, DONKI and other keys follow, each with Test connection.*

Settings tabs: General (language, country, design, units, motion, news refresh, ticker; design offers Editorial (light), Defcon (dark, tactical) or Follow system), Keys, AI, Feeds, Layers (search radius, Overpass servers, custom layers), Data (backup, restore, storage, delete everything) and About (disclaimer, version, credits).

### Install and phone layout

![Home Screen tip on iPad](docs/img/install-ipad.png)
*iPad: Home shows how to add PREPPER to the Home Screen and why (Safari may delete website data after 7 days without use).*

![Phone layout at 390 px](docs/img/mobile.png)
*Phone layout (390 px): bottom tab bar, same features.*

## How to use

**First run.** Accept the disclaimer, then a four-step setup asks for your country (it selects the official recommendation and emergency numbers), your household (adults, children, seniors, pets), an optional location and a few supplies you already have. Every step can be skipped and changed later. You can restart the setup from Home.

**Household.** In Plan > Household add each person with age group and activity level, and note special needs. For teenagers and adults you can select a pregnancy or breastfeeding stage (2nd or 3rd trimester, breastfeeding months 0 to 6 or 7 to 12); it adds the extra energy from the US Dietary Guidelines. Names are optional. Add pets with a daily water figure from your vet if you want pet water counted; there is no official per-pet figure.

**Inventory.** Add items by hand or scan a barcode. Only name and quantity are required. Enter litres for water, kcal per unit for food and Wh for power banks and batteries so they count towards coverage. Expiry dates feed the Expiry tab and the Home reminder. Record your stoves, heaters and fuel under Heating & cooking; until you do, heating counts as "not recorded".

**Location.** In Map & Risk search for a place (Nominatim), use your device position or tap the map, then save it as your location. This enables the risk index, nearest hospitals and civil-protection points, military sites and location-based warnings. Choose Analyze in the Risk index tab to fetch elevation, river and earthquake data.

**Scenarios.** Open Guides > Scenarios, pick a scenario and tick steps as you prepare them; ticks are saved on the device. Guides > Checklists matches the official kit list for your country against your inventory.

**Backup.** Use Backup on Home or Settings > Data > Download backup. The JSON file contains your household, inventory, plans and settings, but never API keys or cached map data. Restore it under Settings > Data > Choose backup file; this replaces all data on the device. Files over 5 MB are refused. Before restoring, PREPPER lists every external host the backup would contact (AI endpoint, custom feeds, custom layers). Permissions to contact third parties are not restored, all AI redaction switches are turned back on, self-protection stays out of AI requests and exports, and your current AI provider, endpoint and model are kept unless you tick the box to restore them from the backup.

## Run it

This repository contains the source code; it is not hosted anywhere. Download or clone it and run it on your own device:

```sh
git clone https://github.com/marcohildebrandmh-ops/PrepItLikeItsHOT.git
cd PrepItLikeItsHOT
npx http-server -p 8080 -c-1 .   # or: python3 -m http.server 8080
```

Then open <http://localhost:8080/>. The built app is the single file `index.html`; you can also open it directly from disk, but offline caching and installation need it to be served over `http://localhost` or HTTPS. To make it available on other devices, put `index.html`, `manifest.webmanifest`, `sw.js` and `icons/` on any static web server with HTTPS.

## Install as an app

PREPPER is a Progressive Web App. Once opened, the app shell is stored for offline use.

- **Android, Chrome, Edge and other Chromium browsers on desktop:** use the Install app button on Home (shown when the browser offers installation) or the install icon in the address bar.
- **iPhone and iPad (Safari):** tap Share, then Add to Home Screen. Chrome and other browsers on iPadOS and iOS use Apple's WebKit engine; Share sits in the address bar there.
- **iOS storage:** Safari may delete website data after 7 days without use. Adding PREPPER to the Home Screen protects it. Keep backups anyway.
- **Persistent storage:** Protect stored data, in the Install and offline use panel under Settings > Data (also on Home while the app can be installed), asks the browser not to clear your data when space runs low.
- **One-tap backup:** the Backup button on Home downloads a JSON file. Keep a copy offline, for example on a USB stick.

Map tiles are cached only for areas you actually view; PREPPER does not prefetch map areas (OpenStreetMap tile policy).

## Privacy

- **Everything stays on your device.** State is stored in IndexedDB (fallback: localStorage). There is no PREPPER server, no account, no analytics and no tracking.
- **Nothing is fetched from a third party before you allow it** (the only exception is a Test connection button you press yourself). Each provider asks once, names the third party and what is sent, and links its privacy policy. You can withdraw each permission in Settings or in the Layers tab.
- **Keys** you enter are stored in this browser's localStorage. Anyone with access to the device, and browser extensions, can read them. They are never exported and never placed inside AI data.
- **Storage is shared with the whole web origin.** Browser storage belongs to the origin (scheme, host and port), not to this app alone. If you host PREPPER on a shared domain (for example a `github.io` account domain), every other page on that origin can read its keys and saved data. For sensitive use, run PREPPER on its own domain and prefer keys with low spending limits. The app shows this notice in Settings > Keys and Settings > AI.
- **Coordinates are rounded** to 0.01 degrees (about 1 km) before they go to a map layer, Overpass or the risk index, to 0.1 degrees (about 10 km) for location-based warning feeds and, by default, for AI requests.
- **Content Security Policy.** The page allows only its own inline script and stylesheet, identified by SHA-256 hashes (no `'unsafe-inline'`), no frames, no plugins and no form submissions. Text from providers is never inserted as HTML.
- **Self-protection** (an optional factor, off by default) is excluded from backups and from AI requests unless you switch on "Include in backups" or "Include in AI analysis" (or tick "Include self-protection settings" for a single export).

What is sent, and to whom, once you allow it:

| Recipient | When | What is sent |
|---|---|---|
| OpenStreetMap tile servers (OSM Foundation) | After you choose Load map | Tile coordinates of the area you view, your IP address |
| Nominatim (OSM Foundation) | When you search for a place | The text you type |
| Overpass servers (OpenStreetMap queries) | Infrastructure and military layers, risk index | The area around your saved location (centre rounded to 0.01 degrees, about 1 km) and the kinds of places requested: a quick local query (up to about 26 km) and a separate bounding-box query for strategic sites (up to about 100 km). Servers, tried in this order: overpass-api.de (FOSSGIS e.V., Germany) and overpass.private.coffee (community-run), both on by default; maps.mail.ru is operated by VK in Russia and stays off unless you switch it on and confirm |
| Open-Meteo | Risk index, weather, air quality, flood indicator, blast estimator wind | Coordinates rounded to 0.01 degrees |
| USGS | Risk index earthquake count, earthquake layers | Coordinates rounded to 0.01 degrees |
| Other layer providers: NOAA (NWS, NHC, SWPC, tsunami centres), NASA (EONET, FIRMS, DONKI), GDACS, DWD via Bright Sky, BfS, PEGELONLINE, UK Environment Agency, Hub'Eau, EFFIS, Smithsonian GVP, GBIF, iNaturalist, Safecast, MeteoAlarm | When you switch the layer on | Location (rounded to 0.01 degrees) or map area for location-based layers; your key for FIRMS and DONKI |
| Wikidata Query Service | Optional encyclopedic context for military sites | Your country only, no coordinates |
| News and warning feed providers | After you allow each provider | The request itself; location-based warning services receive your saved location rounded to one decimal degree (about 10 km) |
| Open Food Facts | Barcode lookup | The barcode number only |
| Your own AI endpoint | Only after you preview and confirm each request | The redacted summary shown in the preview (or the photo you chose for item recognition) |
| Your own CORS proxy | Only when a direct request fails and you configured one; each permission dialog names the proxy host | The full address it relays, including any key and location inside it |

Your IP address reaches every provider you contact, as with any website. Device position from your browser is used locally and rounded.

## Data sources

Full list with URLs, retrieval and test dates: [SOURCES.md](SOURCES.md).

| Area | Sources |
|---|---|
| Official guidance | National authorities in DE, GB, FR, ES, SE, FI, NO, CH, US, CA, AU (NSW), JP (Tokyo) and the European Commission |
| Energy needs | US Dietary Guidelines 2020-2025, Appendix 2, Tables A2-1, A2-2 and A2-3 (pregnancy and breastfeeding); no national source in the dataset gives kcal per person |
| Safety | CDC carbon monoxide guidance, Ready.gov, BBK, DSB, MCF |
| Nuclear guidance and blast model | Ready.gov, REMM (HHS), Glasstone & Dolan 1977, Sublette (Nuclear Weapons FAQ) |
| Behaviour in disasters | 10 research findings with DOIs and evidence strength |
| Community lists | Red Cross, Croix-Rouge, Johanniter, UFC-Que Choisir, Reddit wikis, Practical Doomsday (labelled, separate) |
| Maps and layers | 63 APIs live-tested on 2026-11-29 (OpenStreetMap, Open-Meteo, NOAA, USGS, NASA, GDACS, EFFIS, BfS, PEGELONLINE, UK EA, Hub'Eau, GBIF, iNaturalist and more) |
| News | 36 feeds tested on 2026-11-29, official and media separated |

## Bring your own keys

All keys are optional and stored only in this browser.

- **AI analysis** (Settings > AI): any OpenAI-compatible chat completions endpoint or Anthropic. Set provider, endpoint (https only, empty = provider default), model and key. Photo recognition for the scanner can use the same settings or its own.
- **NASA FIRMS map key** (Settings > Keys): active fire detections. FIRMS blocks direct browser calls, so it also needs a CORS proxy.
- **NASA DONKI API key** (Settings > Keys): space weather notifications.
- **CORS proxy** (Settings > Keys): an address template that starts with `https://` and contains `{url}`, which is replaced by the encoded target address. It is used only after a direct request fails. The proxy operator can see every address it relays, including keys inside them.
- **Custom layers** (Settings > Layers): WMS service, XYZ tile template with `{z}`, `{x}` and `{y}`, or a GeoJSON URL, with attribution.
- **Custom feeds** (Settings > Feeds): any RSS, Atom or JSON feed.
- **Other keys** (Settings > Keys): named keys for other services or custom layers.

Every key, layer and feed has a **Test connection** button. A test contacts the provider only when you press it; the AI test shows a confirmation first.

## How the Prepper Engine works

The Prepper Engine is deterministic, rule-based and runs offline. It uses no AI and sends nothing.

1. **Needs.** Daily energy per person from the US Dietary Guidelines table by age group and activity, plus the pregnancy or breastfeeding increment where a stage is set; daily water per person from the official figure for your country (EU baseline or the median of national figures where none is stated).
2. **Coverage.** Stored litres, kcal and Wh divided by daily need gives days of water, food and power. Expired items are not counted. Heat and cooking days come from the heating model; with no appliance or fuel recorded, heat counts as "not recorded" and is scored from the items you have (stove, fuel, blankets, warm clothing, CO detector).
3. **Score.** Eleven areas get a ratio from 0 to 1: water and food (15 each), heat and medical (10 each), power and plan (8 each), communication and location (7 each), community (6), light and documents (5 each). Supply areas are days covered divided by recommended days; the others count which recommended items or steps are in place. Weights are scaled to shares that add up to 100 % over the areas included; location resilience is included once the risk index has been analyzed for your saved location; it is read from that cached result, so Home and Plan show the same value. One status scale applies everywhere: ratio 0.9 or more Good, 0.6 Watch, 0.3 Warning, below that Critical. The overall label uses the same bands on the score: 90 or more "Well prepared", 60 "Partly prepared", 30 "Clear gaps to close", below 30 "Just getting started".
4. **Next steps.** Each tip is applied to a copy of your data and the score is recalculated; the difference is the number of points it adds. The largest is the "biggest lever".

The score is a planning aid, not a probability. Full formulas, weights and assumptions: [METHODOLOGY.md](METHODOLOGY.md).

## AI analysis

AI analysis is optional and off until you add your own key.

- The engine result is the reference. AI text appears next to it, is labelled "AI-generated, may be wrong", and never changes the score.
- Before each request you see exactly what will be sent, to which host, with which model and instructions, and must confirm. Cancel sends nothing.
- Redaction defaults: names removed, location rounded to about 10 km (0.1 degrees) with the place label removed, contact details removed, self-protection left out. Stored keys are scrubbed from every payload regardless of settings.
- The model is instructed to use only the data sent, cite engine figures, say "unsure" where data is missing, never estimate probabilities of survival, injury, looting or crime, and give no weapon, self-defence or tactical advice.
- The last reply is kept on the device for offline reading and can be deleted.

## Fork, modify, rebuild

Requirements: Node 22. No runtime dependencies and no bundler.

```sh
node build.mjs           # build index.html and sw.js from src/
node build.mjs --check   # run the build gates only
npm run serve            # serve locally on http://localhost:8080
```

The build inlines everything into one `index.html` and writes `sw.js`. It fails on any emoji, `console.log` or `debugger` in `src/core` or `src/modules`, any raw HTML insertion (`innerHTML`, `insertAdjacentHTML`, or a string passed to a Leaflet tooltip or popup), invalid JSON, or a missing or extra i18n key in any language. It also computes the SHA-256 hashes of the inline script and stylesheet for the Content Security Policy.

Source layout:

| Path | Contents |
|---|---|
| `src/core/` | Registry, store (IndexedDB), i18n, router, shell, UI components, network and consent |
| `src/modules/` | Feature modules: engine, plan, inventory, heating, map, layers-env, infra, risk, guides, news, ai, home, onboarding, pwa, settings |
| `src/i18n/<lang>/` | One JSON file per namespace for `en`, `de`, `fr`, `es` |
| `src/data/` | Official guidance, scenarios, community lists, research findings, tested APIs and feeds |
| `src/icons/` | Lucide icons, one SVG per file |
| `src/styles/` | Design tokens and global CSS |
| `src/vendor/` | Leaflet 1.9.4 and the ZXing 1D barcode subset, with licence headers |
| `src/pwa/` | Service worker source |

**Adding a language.** Copy `src/i18n/en/` to `src/i18n/<lang>/` and translate every file with identical keys (the build enforces parity). Add the code to `LANGS` in `build.mjs` and to `langs` in `src/core/i18n.js`, and add its name under `langNames` in every `shell.json`. Optional: the AI reply language in `LANG_NAMES` (`src/modules/ai/ai.js`), news keywords in `src/modules/news/classify.js`, and per-language fields in `src/data/*.json`.

**Adding a map layer.** Define a module named `layer:<id>`; the map picks up every `layer:` module automatically and asks for consent before the first fetch.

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

Add the `layers.example.*` strings to `layers.json` in all four languages. Optional hooks: `list(data, from)` for a nearest-first list and `status(data)` for a status chip.

**Tests.** `npm install`, then `npx playwright test` (install the browser with `npx playwright install chromium` if Playwright asks for it). The suite serves the repository root on port 4173 and runs in Chromium in four projects: `chromium-desktop`, `ipad-landscape`, `ipad-portrait` and `phone`. Test output goes to the system temp directory; set `PW_OUT` to an absolute path to choose another place. All third-party APIs are mocked.

**Documentation screenshots.** `SCREENSHOTS=1 npx playwright test tests/screenshots.spec.js --project chromium-desktop` regenerates `docs/img/` from a fictional demo household, synthetic API responses and neutral placeholder map tiles.

**Committing changes.** `index.html` and `sw.js` are build output but are committed, so the repository always contains a ready-to-run app. Run `node build.mjs` and commit the rebuilt files together with your changes in `src/`.

## Methodology summary

- **Prepper Score:** weighted areas, official targets, labelled assumptions where no official figure exists (power and light Wh, heating consumption, each with a range).
- **Resilience index:** nine sub-scores (natural hazards, supply dependence, water, food and forage, heat and energy, infrastructure access, evacuation routes, strategic sites nearby, social cohesion) from Open-Meteo, Copernicus GloFAS, USGS, OpenStreetMap and your own answers. Scenario weights re-weight the overall index. Results are exposure bands (low, moderate, elevated, high) with data coverage and a plausible range, never percentages or probabilities.
- **Blast estimator:** reference distances for 1 kt scaled with yield (cube root for overpressure, W^0.4 for the fireball, W^0.41 for burns) and idealized fallout contours for surface bursts, after Glasstone & Dolan (1977) and Sublette. The maximum fireball radius (2 x the breakaway radius) is a labelled assumption, not a Glasstone & Dolan value. Educational, not a prediction.
- **News classification:** deterministic keyword matching in four languages; official sources are kept apart from media.

Details: [METHODOLOGY.md](METHODOLOGY.md).

## Known limitations

- OpenStreetMap is incomplete and unverified. A missing hospital, shelter or military site does not mean there is none.
- Public Overpass servers are often busy or unavailable; PREPPER tries the enabled servers in order and keeps whatever part of the results (local or strategic) did load.
- A layer whose request fails is retried after 1, 2, 4, 8 ... minutes, at most every 30 minutes; after a rate limit it waits 30 minutes or the time the provider names in `Retry-After`. The map shows when the next try is due; a manual refresh tries at once.
- Many feeds and some services block browser requests (CORS) and only work through your own CORS proxy. MeteoAlarm (Atom feeds), the tsunami bulletins and Safecast are proxy-only.
- No national source in the dataset states kcal per person, so the US Dietary Guidelines energy table is used for every country.
- Heating and cooking consumption values are assumptions with typical ranges, not measurements; most are labelled "Rule of thumb, no single source". Power and light needs are labelled assumptions.
- Browser storage is shared by every page on the same origin. If you host it on a shared domain (such as `github.io`), other pages there can read PREPPER's keys and data; use a dedicated domain for sensitive use.
- The resilience index is a heuristic. Its thresholds were chosen for planning, not fitted to outcome data.
- The blast estimator is an educational model for flat terrain and clear air; real effects differ greatly.
- On iPhone and iPad there is no built-in barcode detection, so the camera scanner uses the bundled ZXing decoder, which can be slower.
- AI output may be wrong, incomplete or outdated.
- The browser tests run in Chromium only, with iPad and phone viewports; there is no WebKit (Safari/iOS) test run.

## Credits and licenses

PREPPER's code is released under the MIT License, see [LICENSE](LICENSE).

| Component or data | Licence |
|---|---|
| OpenStreetMap contributors (base map, infrastructure and military data via Overpass, Nominatim) | ODbL 1.0 |
| Open Food Facts | ODbL 1.0 |
| Leaflet 1.9.4 | BSD-2-Clause |
| Lucide icons (lucide-static 0.468.0) | ISC |
| @zxing/library 0.23.0, 1D subset | Apache-2.0 |
| Knowledge photos from Wikimedia Commons (authors listed in SOURCES.md section 9 and in the app) | CC BY-SA 4.0, CC BY-SA 2.0, CC BY 2.0, CC0, public domain |
| ts-custom-error 3.3.1 (bundled with ZXing) | MIT |
| NOAA (NWS, SWPC, NHC, tsunami centres), USGS | US Government work, public domain |
| NASA EONET, FIRMS, DONKI | NASA open data (no copyright, credit requested) |
| Open-Meteo (including Copernicus DEM, GloFAS and CAMS data) | CC BY 4.0 |
| Bright Sky / Deutscher Wetterdienst | DWD open data, CC BY 4.0 |
| GDACS | Free use with disclaimer, no explicit licence |
| EFFIS (Copernicus Emergency Management Service) | Free use with attribution |
| BfS ODL gamma dose rate | Datenlizenz Deutschland - Namensnennung 2.0 (dl-de/by-2-0) |
| PEGELONLINE (WSV) | DL-DE->Zero-2.0 |
| UK Environment Agency | Open Government Licence v3 |
| Hub'Eau | Licence Ouverte / Etalab 2.0 |
| Smithsonian Global Volcanism Program | Citation required |
| Safecast | CC0 |
| GBIF | Per record: CC0, CC BY or CC BY-NC (only CC0 and CC BY records are shown, with creator and licence) |
| iNaturalist | Per observation licence (observer and licence shown for each observation) |
| Wikidata | CC0 1.0 |
| MeteoAlarm | Per MeteoAlarm terms (national met services) |
| News providers | Headline and link only, under each provider's terms |

The credit line each provider asks for is shown in Settings > About and, for each map layer, in Map & Risk > Layers. Official guidance remains the work of the respective authorities; see [SOURCES.md](SOURCES.md).

## Disclaimer

PREPPER is an independent open-source project. It is NOT a government agency or official authority and is not affiliated with any. It does not replace official warnings, guidance, or emergency services. Use at your own risk. Data, models, estimates and AI-generated content may be wrong, outdated or incomplete. No warranty and no liability of any kind for completeness, accuracy, fitness for purpose, damages, injury, or survival or outcome in any situation. Always follow your local authorities and local law.

Full text in four languages: [DISCLAIMER.md](DISCLAIMER.md).

Follow the guidance of your national authority, for example:

- Germany: [BBK](https://www.bbk.bund.de/)
- United States: [Ready.gov (FEMA)](https://www.ready.gov/)
- United Kingdom: [Be Ready](https://beready.campaign.gov.uk/)
- France: [info.gouv.fr/risques (SGDSN)](https://www.info.gouv.fr/risques)
- Spain: [Protección Civil (DGPCE)](https://www.proteccioncivil.es/)
- Sweden: [MCF](https://www.mcf.se/en/)
- Finland: [72 hours](https://72tuntia.fi/en/)
- Norway: [DSB](https://www.dsb.no/sikkerhverdag/egenberedskap/)
- Switzerland: [BWL emergency supplies](https://www.bwl.admin.ch/en/we-advise-emergency-supplies)
- Canada: [Get Prepared](https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared.html)
- Australia (NSW): [NSW SES](https://www.ses.nsw.gov.au/)
- Japan (Tokyo): [Tokyo Stockpiling Navi](https://www.bichiku.metro.tokyo.lg.jp/en/why/)
- European Union: [EU Civil Protection](https://civil-protection-humanitarian-aid.ec.europa.eu/what/civil-protection/preparedness_en)
