# PREPPER methodology

This document describes how PREPPER calculates every number it shows. All figures are taken from the source code (`src/modules/engine/engine.js`, `src/modules/heating/heating.js`, `src/modules/risk/resilience.js`, `src/modules/infra/infra.js`, `src/modules/risk/blast.js`, `src/modules/news/classify.js`, `src/modules/ai/ai.js`) and the datasets in `src/data/`. Sources are listed in [SOURCES.md](SOURCES.md).

Principles:

- **Deterministic.** The same inputs always give the same result. No randomness, no machine learning, no network calls inside the calculations.
- **Official first.** Targets come from national civil-protection guidance. Where no official figure exists, the app uses a labelled assumption and shows it as such.
- **Missing data is never guessed.** Missing inputs are left out and lower the data coverage, or are shown as "not counted".
- **Explainable.** Every score in the app has a "How this is calculated" panel with formula, inputs and sources.
- **No outcome probabilities.** Nothing in PREPPER estimates chances of survival, injury, crime or looting.

Contents:

1. [Prepper Engine and Prepper Score](#1-prepper-engine-and-prepper-score)
2. [Heating and cooking model](#2-heating-and-cooking-model)
3. [Resilience index](#3-resilience-index)
4. [Blast estimator](#4-blast-estimator)
5. [News classification](#5-news-classification)
6. [AI analysis](#6-ai-analysis)
7. [What PREPPER does not do](#7-what-prepper-does-not-do)

## 1. Prepper Engine and Prepper Score

### 1.1 Country values

The country chosen in Settings selects the official recommendation from `src/data/official.json`. For each value (recommended days, water per person per day) the engine resolves:

1. the country's own figure, if it states one;
2. otherwise the EU baseline, marked as derived;
3. otherwise the median of all national figures in the dataset, marked as derived.

With no country set, or a country without data, the EU baseline is used. The EU states 3 days but no litre figure, so the water value falls back to the median of the national figures (3 L). The app also shows the range across countries: 3 to 10 days and 2 to 5 L per person per day.

| Country | Days | Water L/person/day |
|---|---|---|
| EU (baseline) | 3 | not stated (median used) |
| Germany | 10 (3 to 10) | 2 |
| United Kingdom | 3 | 3 |
| France | 3 | 2 (derived from 6 L for 72 h) |
| Spain | 3 | not stated (median used) |
| Sweden | 7 | 4 (3 to 5) |
| Finland | 3 | 2 |
| Norway | 7 | 2.9 (derived from 20 L per week) |
| Switzerland | 7 (3 to 7) | 3 (derived from 9 L for 3 days) |
| United States | not stated (EU baseline 3 used) | 3.8 (1 US gallon) |
| Canada | 3 | 4 |
| Australia (NSW) | 3 (3 to 7) | 3 |
| Japan (Tokyo) | 3 (3 to 7) | 3 |

### 1.2 Needs

**Energy.** No national source in the dataset states kcal per person. The engine therefore uses the US Dietary Guidelines for Americans 2020-2025, Appendix 2 (Tables A2-1 and A2-2):

| Age group | Low activity | Moderate | High |
|---|---|---|---|
| Infant (value applies from 12 months) | 900 | 900 | 900 |
| Child (2 to 12) | 1350 | 1550 | 1750 |
| Teenager (13 to 17) | 2000 | 2300 | 2650 |
| Adult (18 to 64) | 2050 | 2250 | 2550 |
| Senior (65+) | 1800 | 2000 | 2250 |

`kcal per day = sum over members of (kcal[ageGroup][activity] + pregnancy or breastfeeding increment)`

**Pregnancy and breastfeeding.** Each teenager or adult can be given a stage in Plan > Household (a select field on the member). The extra energy per day comes from the same publication, Appendix 2, Table A2-3:

| Stage | Extra kcal per day |
|---|---|
| None | 0 |
| Pregnant, 2nd trimester | +340 |
| Pregnant, 3rd trimester | +452 |
| Breastfeeding, months 0 to 6 | +330 |
| Breastfeeding, months 7 to 12 | +400 |

The 1st trimester needs no extra energy and is therefore not offered as a separate stage. The values apply to a healthy prepregnancy weight. Backups from older versions that only stored "pregnant or breastfeeding" are read as the 2nd trimester.

**Water.** `litres per day = members x official L/person/day + sum over pets of (litres per animal x count)`. The official figure is applied to every member regardless of age.

Notes and assumptions shown in the app:

- No members entered: needs are calculated for one adult with moderate activity.
- Pregnancy and breastfeeding: the energy increment above is added and shown with its source. No extra water is added; Ready.gov notes that nursing mothers may need more water, so the app suggests a margin.
- Infants under 12 months need breast milk or formula as advised by a paediatrician; the 900 kcal reference applies from 12 months.
- Pets: no official per-pet water figure exists. Pet water counts only when you enter litres per day.

### 1.3 Coverage

Only items with a quantity above zero and not past their expiry date count. Expired items are listed as not counted.

| Quantity | Formula |
|---|---|
| Water | Items in category Drinking water. Litres = quantity x litres per unit; if no litres per unit is set, the unit is used (l, ml, cl, gal with 1 gal = 3.785 L). Items without a convertible unit are not counted. `water days = stored litres / litres per day` |
| Food | Every item with kcal per unit, except pet food (matched by keywords). `food days = sum(quantity x kcal per unit) / kcal per day` |
| Power | Items in categories Power and Batteries with Wh per unit. `power days = stored Wh / assumed Wh per day` |
| Light | Items in category Light. `light days = Wh in lights / 12 + (number of lights without a Wh figure) x 3` |
| Heat and cooking | From the heating model, section 2 |

Power need (assumption, no official figure): `Wh per day = phones x 15 Wh + lamp 12 Wh + radio 4 Wh`, where phones = number of teenagers, adults and seniors (at least 1). 15 Wh is one smartphone charge (about 4,000 mAh x 3.85 V); 12 Wh is a 3 W LED lamp for 4 hours; 4 Wh is a 1 W radio for 4 hours.

Light (assumption): one LED lamp uses 12 Wh per evening; a battery light without a stated capacity lasts 3 evenings.

### 1.4 Areas and ratios

Every area gets a ratio from 0 to 1. For supply areas:

`ratio = min(1, days covered / recommended days)`

| Area | Base weight | Ratio |
|---|---|---|
| Water | 15 | days ratio |
| Food | 15 | days ratio |
| Heat and cooking | 10 | see below |
| Health (medical) | 10 | presence |
| Power | 8 | days ratio (assumption-based need) |
| Family plan | 8 | presence |
| Communication | 7 | presence |
| Location resilience | 7 | from the resilience band, only when available |
| Neighbours and community | 6 | presence |
| Light | 5 | days ratio (assumption-based need) |
| Documents and cash | 5 | presence |
| Self-protection (optional) | user share, 0 to 5 % | see 1.7 |

**Heat and cooking.**

- When heat and cooking days are available from the heating model: `ratio = 0.7 x mean(days ratio of heating, days ratio of cooking) + 0.3 x (0.4 blankets or sleeping bags + 0.3 warm clothing + 0.3 CO detector)`.
- Without heating data: `ratio = 0.3 cooking or heat source + 0.2 fuel reserve + 0.2 blankets or sleeping bags + 0.15 warm clothing + 0.15 CO detector`.

The heating model returns no day counts when nothing is recorded, that is, when no appliance is chosen (not even "none") and no fuel stock is entered. The area then uses the second formula and the heating factor is shown as "not recorded". As soon as an appliance or a fuel amount is recorded, the first formula applies, even if the result is 0 days.

**Location resilience.** `ratio = 1.0 (low), 0.7 (moderate), 0.4 (elevated), 0.15 (high)` from the band of the resilience index for your saved location (section 3). The band is taken synchronously from the data cached by the last Analyze run for the saved location, re-evaluated with your current answers and selected scenario, so Home and Plan always show the same value. The area is left out until such data exists.

### 1.5 Presence-based areas

Each item or step present counts with its weight; the ratio is the sum of the weights present.

| Area | Items and weights |
|---|---|
| Communication | Battery or crank radio 0.45, spare batteries 0.20, paper contact list 0.20, warning station known 0.15 |
| Health | First aid kit 0.40, regular medication 0.30, hygiene supplies 0.30 |
| Documents and cash | Document copies 0.50, cash reserve 0.50 |
| Family plan | Meeting point 0.25, out-of-area contact or meeting point 0.20, contacts with phone numbers 0.15, written plan 0.25, practised 0.15 |
| Neighbours and community | Neighbours known (0 to 3, counted as a fraction of 3) 0.50, check-in with a neighbour 0.20, local group 0.10, shared resources 0.10, volunteer fire brigade or aid group 0.10 |

How presence is detected:

- **Plan checks** (Family plan tab): written plan, practised, documents copied, cash reserve, warning station known, check-in with a neighbour. Documents and cash also count when a matching inventory item exists.
- **Meeting point:** any meeting point with a place or address. **Out-of-area:** a contact marked out-of-area with a name or phone, or an out-of-area meeting point.
- **Heating:** a recorded appliance counts as a cooking or heat source, recorded fuel as a fuel reserve, the CO alarm switch as a CO detector.
- **Inventory items** are matched by category and keywords. Names and notes are lower-cased and accents are removed. An item matches when its category is in the allowed list and its name or notes contain one keyword, or when its category alone is sufficient:

| Kit item | Categories | Keywords (en, de, fr, es; substring match) |
|---|---|---|
| Battery or crank radio | Radio & communication, Power, Tools, Light, Batteries | radio, kurbel, crank, dynamo, manivelle, manivela, weltempfanger, transistor |
| Spare batteries | Batteries (any item), or Power, Tools, Light, Radio with keyword | batter, akku, pile, pila |
| Paper contact list | Documents, Radio & communication | contact, kontakt, telefonliste, phone list, numero, contacto, adressbuch, notfallnummer |
| First aid kit | Medical | first aid, first-aid, erste hilfe, erste-hilfe, verband, premiers secours, trousse, botiquin, primeros auxilios, pansement, bandage |
| Regular medication | Medical | medic, medik, prescription, rezept, arznei, tablet, pill, insulin, ordonnance, receta, farmaco, pastill |
| Hygiene supplies | Hygiene (any item) | - |
| Document copies | Documents | cop, kopie, dokument, document, documento, passport, reisepass, ausweis, passeport, pasaporte, id card |
| Cash | Cash (any item) | - |
| Cooking or heat source | Heating & cooking gear, Fuel, Tools | stove, kocher, rechaud, hornillo, cooker, camping, grill, herd, cocina, fondue, esbit |
| Fuel reserve | Fuel (any item) | - |
| Blankets or sleeping bags | any | blanket, decke, schlafsack, sleeping bag, couverture, sac de couchage, manta, saco de dormir, rettungsdecke |
| Warm clothing | any | cloth, kleidung, jacke, jacket, vetement, ropa, abrigo, pullover, fleece, thermo, thermal, wool, wolle, laine, lana |
| CO detector | any | co detector, co alarm, co-melder, co melder, co-warnmelder, kohlenmonoxid, carbon monoxide, monoxyde, monoxido, detecteur de co, detector de co |
| Pet food (excluded from human food) | Pets & baby, Food | dog, cat, pet, hund, katze, tierfutter, futter, chien, chat, croquette, perro, gato, mascota, pienso |

Keyword matching can miss items or match loosely. The checklist in Guides lets you tick items you keep elsewhere.

### 1.6 Shares and total

Areas without data (location before a band is available, self-protection when switched off) are excluded. The remaining base weights are scaled to shares:

`share_i = (1 - selfProtectionShare) x weight_i / sum of weights of included areas`

`points_i = share_i x ratio_i x 100`

`Prepper Score = round(sum of points_i)`

Base weights add up to 96 with location and 89 without. Effective shares:

| Area | Weight | Share with location | Share without location | Share with location and self-protection at 3 % |
|---|---|---|---|---|
| Water | 15 | 15.6 % | 16.9 % | 15.2 % |
| Food | 15 | 15.6 % | 16.9 % | 15.2 % |
| Heat and cooking | 10 | 10.4 % | 11.2 % | 10.1 % |
| Health | 10 | 10.4 % | 11.2 % | 10.1 % |
| Power | 8 | 8.3 % | 9.0 % | 8.1 % |
| Family plan | 8 | 8.3 % | 9.0 % | 8.1 % |
| Communication | 7 | 7.3 % | 7.9 % | 7.1 % |
| Location resilience | 7 | 7.3 % | - | 7.1 % |
| Neighbours and community | 6 | 6.2 % | 6.7 % | 6.1 % |
| Light | 5 | 5.2 % | 5.6 % | 5.1 % |
| Documents and cash | 5 | 5.2 % | 5.6 % | 5.1 % |
| Self-protection | - | - | - | 3.0 % |

### 1.7 Self-protection (optional)

Off by default. When switched on in Plan > Score, it asks two things only: whether the household feels able to protect itself (yes or no) and how many members could help. It never asks about equipment and gives no advice.

`ratio = 0 if not able; otherwise 0.5 + 0.5 x min(1, members able / (teenagers + adults + seniors, at least 1))`

Its share is set by the user from 0 to 5 % (default 3 %); the other areas share the rest. The research behind it is weak (see SOURCES.md, finding `self-protection-weak`), which is why it is optional and capped. It is excluded from backups and AI requests unless you opt in separately for each.

### 1.8 Status thresholds

One status scale is used everywhere in the app (areas, coverage rows on Home and Plan, heating days, analysis):

| Ratio | Status | Overall score | Overall label |
|---|---|---|---|
| 0.9 or more | Good | 90 or more | Well prepared |
| 0.6 to below 0.9 | Watch | 60 to 89 | Partly prepared |
| 0.3 to below 0.6 | Warning | 30 to 59 | Clear gaps to close |
| below 0.3 | Critical | below 30 | Just getting started |
| excluded or missing | Unknown | not calculated | Not calculated yet |

The overall label applies the same thresholds to score / 100 and is identical on Home and in Plan > Score.

### 1.9 Next steps and their impact

The engine builds a list of candidate tips from the gaps: missing litres (rounded up to whole litres), missing kcal (rounded up to 100 kcal), missing Wh (rounded up to 10 Wh), missing lights (one light per 3 evenings), missing kit items, plan checks, meeting points, contacts, neighbour steps, CO detector, and enough fuel for the recommended days.

For each tip the engine applies the step to a copy of your data, recalculates the score and records:

`impact = score with the step applied - current score` (rounded to 0.1 points)

Tips with zero or negative impact are dropped. Tips are sorted by impact (ties by id); the first is the **biggest lever**. Data-quality tips (for example "enter litres for 2 water items") have no impact value and are listed separately. The engine analysis in Plan > Analysis groups the top steps into a 30-day plan, two per week.

### 1.10 Score history and trend

The score is recorded once per day (the day's entry is replaced when the score changes) at start-up and 1.5 seconds after relevant data changes. Up to 90 entries are kept. The trend compares the latest entry with the most recent entry at least 7 days old, or with the oldest earlier entry if there is none yet.

## 2. Heating and cooking model

`src/modules/heating/heating.js` estimates how many days your recorded appliances and fuel could provide heat and cooking without mains power.

1. **Fuel energy:** `kWh = amount x kg per unit x kWh per kg` for each fuel entry. Entries that cannot be converted (unknown unit or type "other") are not counted and flagged.
2. **Daily need:** `heat = useful heat per room and day x heated rooms` (default 1 room); `cooking = useful cooking heat per person and day x people` (at least 1).
3. **Appliances:** heating uses the most efficient selected heater first. Cooking prefers fuels that heating does not need, then the most efficient cooker. `fuel used = heat needed / efficiency`.
4. **Simulation:** heating and cooking draw from one shared stock day by day until it runs out, capped at 730 days. Partial days count as fractions.
5. **Range:** the low estimate uses the high end of each demand and the low end of every efficiency and energy value; the high estimate the reverse. Values you changed yourself are kept in both.

You can change every assumption in the app; values are limited to between a quarter of the typical minimum and four times the typical maximum. Values without a citable source are labelled "Rule of thumb, no single source" in the app.

Fuel can be entered in kg, l, m3, cartridges or bottles, and with imperial units also in lb and US gal (1 lb = 0.4536 kg, 1 gal = 3.785 L, converted before the calculation). If no appliance and no fuel is recorded, the model returns no day counts ("not recorded", see 1.4).

| Assumption | Default | Typical range | Source |
|---|---|---|---|
| Useful heat per room and day | 15 kWh | 8 to 30 | Rule of thumb, no single source |
| Useful cooking heat per person and day | 0.3 kWh | 0.2 to 0.6 | Rule of thumb, no single source |
| Wood stove efficiency | 65 % | 50 to 80 % | SINTEF |
| Open fireplace efficiency | 10 % | 5 to 20 % | US EPA Burn Wise |
| Tiled or masonry stove efficiency | 80 % | 70 to 90 % | SINTEF |
| Pellet stove efficiency | 80 % | 70 to 90 % | Rule of thumb, no single source |
| Indoor gas heater efficiency | 90 % | 85 to 95 % | Rule of thumb, no single source |
| Kerosene heater efficiency | 90 % | 85 to 95 % | Rule of thumb, no single source |
| Cooking on a wood stove, share reaching the pot | 15 % | 10 to 30 % | Rule of thumb, no single source |
| Gas stove, share reaching the pot | 40 % | 25 to 55 % | Rule of thumb, no single source |
| Spirit stove, share reaching the pot | 30 % | 20 to 40 % | Rule of thumb, no single source |
| Rocket stove, share reaching the pot | 25 % | 15 to 35 % | Rule of thumb, no single source |
| Open fire, share reaching the pot | 10 % | 5 to 15 % | Rule of thumb, no single source |
| Charcoal grill, share reaching the pot | 15 % | 10 to 25 % | Rule of thumb, no single source |
| Firewood energy (about 20 % moisture) | 4.1 kWh/kg | 3.5 to 4.5 | HSY |
| Firewood per stacked cubic metre | 370 kg | 320 to 410 | HSY |
| Wood pellet energy | 4.7 kWh/kg | 4.6 to 5.0 | Rule of thumb, no single source |
| Pellets per cubic metre | 650 kg | 600 to 700 | Rule of thumb, no single source |
| Charcoal energy | 8.0 kWh/kg | 7.2 to 8.6 | Rule of thumb, no single source |
| Propane/butane energy | 12.8 kWh/kg | 12.4 to 13.0 | GREET (Argonne), Biomass Energy Data Book |
| Gas per cartridge | 0.227 kg | 0.1 to 0.45 | Rule of thumb, no single source |
| Gas per bottle | 11 kg | 5 to 33 | Rule of thumb, no single source |
| Liquid gas density | 0.51 kg/l | 0.50 to 0.58 | GREET |
| Kerosene energy | 11.9 kWh/kg | 11.6 to 12.0 | GREET |
| Kerosene density | 0.80 kg/l | 0.78 to 0.82 | Rule of thumb, no single source |
| Ethanol energy | 7.5 kWh/kg | 7.0 to 7.5 | GREET |
| Ethanol density | 0.79 kg/l | 0.78 to 0.80 | GREET |

A solar cooker is noted but not counted (it works only in direct sun).

**Safety warnings** are generated from the recorded appliances and equipment: no CO alarm with any fuel-burning appliance (danger); outdoor-only appliances such as camping stoves, grills, rocket stoves, fire pits and generators (danger: never indoors); generator at least 6 m from openings; chimney inspection unknown or older than 12 months; ventilation for unflued heaters and spirit stoves; no smoke alarm or extinguisher with indoor combustion; pellet stoves that need power; fuel without a matching appliance and the reverse. The warnings cite CDC, Ready.gov, BBK, MCF and DSB guidance.

## 3. Resilience index

The resilience index (Map & Risk > Risk index) is a transparent planning heuristic, not a prediction. It shows how exposed a location is in nine areas, so you can decide where preparation helps most. All factor scores run from 0 to 1, where higher means more resilient.

### 3.1 Data

When you choose Analyze, PREPPER asks for permission and then requests, with coordinates rounded to 0.01 degrees (about 1 km), as for map layers and Overpass queries:

| Input | Source | Request |
|---|---|---|
| Elevation (m) | Open-Meteo Elevation (Copernicus DEM GLO-90) | point elevation |
| River discharge | Open-Meteo Flood API (Copernicus GloFAS) | daily discharge for the past 92 days and a 30-day forecast at the nearest river cell |
| Earthquakes | USGS FDSN event count | M4.0 and above within 100 km over the last 20 years |
| Places and land use | OpenStreetMap via Overpass (from the infrastructure module) | nearest hospital, pharmacy, fire station, police, supermarket, fuel, water point, nuclear plant, military site, dam, substation, chemical works, airport, port; counts within 1, 5, 25 and 100 km; roads and land-use polygons within 5 km; towns and cities with a population tag within 150 km |
| Heat days | Your heating inventory | section 2; missing when nothing is recorded |
| Social answers | Your own answers | sliders and plan checks |

The places are fetched with separate Overpass queries, so a busy server can fail one part without losing the other:

- **Local query** (`timeout:30`): hospitals, pharmacies, fire stations, police, shelters and assembly points, fuel, supermarkets and water points, each as a circle around the rounded centre (local kinds 2 to 10 km, services 5 to 25 km, depending on the chosen radius, plus 1 km slack; at most about 26 km). Cached for 24 hours.
- **Strategic query** (`timeout:90`): nuclear plants, dams, airports (25 to 100 km) and substations, ports, railway stations and chemical works (25 to 50 km), as a bounding box, which is far cheaper for Overpass than a large circle. Results are cut to the circle afterwards. Cached for 7 days, because these sites change rarely.
- **Context query**: roads and land-use polygons within 5 km and towns and cities within 150 km.
- **Military query**: see SOURCES.md, section 7.

If only one part has loaded, missing kinds count as "not loaded" rather than "none", and data coverage is lower.

Derived inputs: **flood ratio** = highest forecast discharge / median discharge of the past 92 days (10 if the normal flow is near zero and the peak is above 0.5 m3/s); **river size** = that median discharge; **land-use shares** = number of land-use polygons of each kind within 5 km divided by all counted polygons (farmland, meadow, forest, wood, residential, industrial, commercial, retail). Wood (`natural=wood`) counts as forest and meadow as farmland, so every counted polygon falls into a share; residential, industrial, commercial and retail form the built-up share. This is a polygon count proxy, not an area share.

Distances: if no place of a kind lies within a counted radius (5, 25 or 100 km) and the source reported a count, the factor uses 1.5 x that radius. If there is no data, the factor is missing.

### 3.2 Sub-scores and factors

Each factor score comes from a piecewise-linear curve (input -> score, linear in between, flat beyond the ends). These thresholds are judgements for planning, not values fitted to outcome data.

`sub-score = sum(factor weight x factor score) / sum(weights of factors with data)`

`data coverage = sum(weights of factors with data) / sum(all factor weights)`

A sub-score with coverage below 0.2 has no band.

| Sub-score | Factor (weight) | Curve (input -> score) |
|---|---|---|
| Natural hazards | Elevation (0.20) | 0 m -> 0.20, 5 -> 0.40, 15 -> 0.60, 40 -> 0.80, 100 -> 0.90 |
| | Flood ratio (0.25) | 1 -> 1.00, 1.5 -> 0.95, 3 -> 0.60, 6 -> 0.25, 10 -> 0.15 |
| | River size, m3/s (0.25) | 1 -> 1.00, 10 -> 0.85, 100 -> 0.65, 1000 -> 0.45, 5000 -> 0.35 |
| | Earthquakes M4+ (0.30) | 0 -> 1.00, 2 -> 0.85, 10 -> 0.65, 50 -> 0.45, 300 -> 0.20 |
| Supply dependence | Supermarket km (0.30) | 1 -> 0.90, 3 -> 0.80, 10 -> 0.60, 30 -> 0.30 |
| | Fuel station km (0.20) | 2 -> 0.85, 8 -> 0.70, 20 -> 0.50, 50 -> 0.30 |
| | Farmland share (0.25) | 0 -> 0.35, 0.1 -> 0.50, 0.3 -> 0.75, 0.5 -> 0.85 |
| | Built-up share (0.25) | 0 -> 0.80, 0.2 -> 0.75, 0.5 -> 0.55, 0.8 -> 0.40 |
| Water | Water points within 5 km (0.45) | 0 -> 0.30, 1 -> 0.55, 3 -> 0.75, 8 -> 0.90 |
| | Nearest water point km (0.30) | 0.5 -> 0.90, 2 -> 0.75, 5 -> 0.55, 15 -> 0.30 |
| | River present, m3/s (0.25) | 0 -> 0.35, 0.5 -> 0.50, 5 -> 0.70, 50 -> 0.85 |
| Food and forage | Farmland share (0.55) | 0 -> 0.30, 0.1 -> 0.50, 0.3 -> 0.75, 0.5 -> 0.90 |
| | Forest share (0.45) | 0 -> 0.35, 0.1 -> 0.55, 0.3 -> 0.80, 0.5 -> 0.85 |
| Heat and energy | Heat days (0.60) | 0 -> 0.15, 3 -> 0.45, 7 -> 0.70, 14 -> 0.85, 30 -> 0.95 |
| | Heating without grid power, your answer 0 to 1 (0.40) | 0 -> 0.10, 1 -> 1.00 |
| Infrastructure access | Hospital km (0.35) | 3 -> 0.90, 10 -> 0.75, 25 -> 0.50, 60 -> 0.25 |
| | Pharmacy km (0.20) | 1 -> 0.90, 5 -> 0.70, 15 -> 0.45, 30 -> 0.30 |
| | Fire station km (0.25) | 2 -> 0.90, 8 -> 0.70, 20 -> 0.45, 40 -> 0.30 |
| | Police km (0.20) | 3 -> 0.85, 10 -> 0.70, 25 -> 0.50, 50 -> 0.35 |
| Evacuation routes | Roads within 5 km (0.50) | 0 -> 0.15, 3 -> 0.40, 10 -> 0.65, 30 -> 0.85, 80 -> 0.90 |
| | Town of 50,000+ km (0.25) | 0 -> 0.55, 5 -> 0.65, 15 -> 0.80, 60 -> 0.80, 150 -> 0.55 |
| | City of 250,000+ km (0.25) | 0 -> 0.50, 10 -> 0.60, 30 -> 0.80, 120 -> 0.75, 300 -> 0.50 |
| Strategic sites nearby | Nuclear power plant km (0.30) | 2 -> 0.15, 10 -> 0.35, 30 -> 0.60, 80 -> 0.85, 150 -> 0.95 |
| | Military site km (0.25) | 1 -> 0.30, 5 -> 0.50, 15 -> 0.75, 40 -> 0.92 |
| | Dam km (0.15) | 1 -> 0.50, 5 -> 0.75, 15 -> 0.92 |
| | Chemical works km (0.12) | 1 -> 0.40, 3 -> 0.60, 10 -> 0.90 |
| | High-voltage substation km (0.08) | 0.3 -> 0.60, 1 -> 0.75, 3 -> 0.90 |
| | Airport km (0.05) | 2 -> 0.60, 8 -> 0.80, 20 -> 0.95 |
| | Port km (0.05) | 2 -> 0.60, 8 -> 0.80, 20 -> 0.95 |
| Social cohesion and security | see 3.3 | |

Strategic-site proximity describes how close mapped facilities are. It is not a statement that a site is a target or that any threat exists.

### 3.3 Social sub-score

The social sub-score uses only your own answers (Risk index > Community and household, and the Family plan tab).

`cohesion = 0.35 x neighbourhood ties slider + 0.25 x (neighbours known / 3) + 0.15 x min(1, people you could count on / 4) + 0.10 local group + 0.10 shared resources + 0.05 volunteer fire service or rescue group`

`isolation = weighted mean of: 0.4 check-in with a neighbour, 0.3 at least one emergency contact, 0.3 x (1 - 0.5 x remoteness) (only if remoteness is answered)`

`coordination = share of: written plan, meeting point, warning station known, plan practised`

`social = (0.50 x cohesion + 0.25 x isolation + 0.15 x coordination [+ w x security]) / (0.90 [+ w])`

- Home security basics count only when self-protection is enabled: `security = 1` if the household feels able to protect itself, otherwise 0.4, with weight `w = min(0.10, self-protection weight)`.
- If cohesion is below 0.3, the sub-score is capped at 0.6: security measures cannot make up for weak neighbourhood ties.
- Urban or rural setting is shown for context only and has weight 0.
- Coverage is 1.0, or 0.9 when remoteness is not answered.

Research behind these weights (details and DOIs in SOURCES.md, section 4): people overwhelmingly cooperate in disasters (strong evidence), social ties are associated with fewer deaths and faster recovery (moderate, observational), social isolation raises mortality in heat waves (moderate), urban versus rural shows no general advantage (mixed), and there is no good evidence that arming a household improves safety (weak). The weights are a judgement based on the strength of the evidence, not estimated from data, and the findings are population-level, not predictions for a street or household.

### 3.4 Overall index, bands and uncertainty

`overall index = sum(scenario weight x sub-score) / sum(scenario weights of sub-scores with a score)`

`overall coverage = sum(scenario weight x sub-score coverage) / sum(all scenario weights)`

Below 0.2 overall coverage no band is shown.

| Index | Band |
|---|---|
| 0.75 or more | Low exposure |
| 0.55 to below 0.75 | Moderate |
| 0.35 to below 0.55 | Elevated |
| below 0.35 | High |

`plausible range = index +/- (0.07 + 0.25 x (1 - coverage))`, clipped to 0..1. The range widens when data is missing. In Compare, overlapping ranges mean a difference between two places may not be real.

Scenario weights change only how much each sub-score counts towards the overall index, not the sub-scores themselves:

| Sub-score | General | Blackout | Flood | Nuclear | Solar storm | Supply disruption | Winter outage |
|---|---|---|---|---|---|---|---|
| Natural hazards | 1.00 | 0.50 | 2.00 | 0.25 | 0.25 | 0.25 | 0.50 |
| Supply dependence | 1.00 | 1.00 | 0.75 | 0.75 | 1.25 | 2.00 | 1.00 |
| Water | 1.00 | 1.25 | 1.00 | 1.00 | 1.25 | 0.75 | 1.00 |
| Food and forage | 0.75 | 0.75 | 0.50 | 0.50 | 0.75 | 1.50 | 0.75 |
| Heat and energy | 0.75 | 1.50 | 0.50 | 0.50 | 1.25 | 0.75 | 2.00 |
| Infrastructure access | 1.00 | 1.00 | 1.00 | 0.75 | 1.00 | 0.50 | 1.00 |
| Evacuation routes | 0.75 | 0.50 | 1.50 | 1.00 | 0.50 | 0.25 | 0.75 |
| Strategic sites nearby | 0.50 | 0.25 | 0.50 | 2.00 | 0.25 | 0.25 | 0.25 |
| Social cohesion and security | 1.25 | 1.25 | 1.00 | 1.00 | 1.00 | 1.25 | 1.25 |

Each sub-score lists up to three tips, taken from its weakest factors (score below 0.6), with links to the matching guide, checklist or tab. Results can be exported as JSON together with the method (bands, weights, curves).

## 4. Blast estimator

The blast estimator (Map & Risk > Blast estimator) is a rough educational model for a hypothetical nuclear explosion. **It is not a prediction.** It assumes flat terrain, sea-level air, clear visibility and no shielding; buildings, terrain and weather change real effects greatly. Yield can be set from 0.01 kt to 100,000 kt (presets 15 kt, 100 kt, 1 Mt).

### 4.1 Radii

Every effect is a reference distance for 1 kt, scaled with yield W in kt:

`r(W) = r(1 kt) x W^exponent`

| Effect | Air burst, 1 kt | Surface burst, 1 kt | Exponent | Basis |
|---|---|---|---|---|
| Fireball (maximum radius) | 0.0671 km | 0.0884 km | 0.4 | Assumption: 2 x breakaway radius, 2 x 110 W^0.4 ft (air) and 2 x 145 W^0.4 ft (surface). The breakaway radius is from Glasstone & Dolan section 2.127; the factor 2 is not from G&D |
| Heavy blast, 20 psi | 0.28 km | 0.216 km | 1/3 | Air: Sublette NWFAQ 5.6.2 (G&D Fig. 3.73b peak about 0.29 km). Surface: about 710 ft at height of burst 0, G&D Fig. 3.73b |
| Moderate blast, 5 psi | 0.71 km | 0.451 km | 1/3 | Air: NWFAQ 5.6.2 (G&D Fig. 3.73c about 0.70 km). Surface: about 1,480 ft, interpolated between the 4 and 6 psi curves of Fig. 3.73c |
| Light blast, 1 psi | 2.2 km | 1.152 km | 1/3 | Air: NWFAQ 5.6.2 (G&D Fig. 3.73c about 2.13 km). Surface: about 3,780 ft, Fig. 3.73c |
| Third-degree burns | 0.67 km | 0.510 km | 0.41 | 0.67 Y^0.41 km in clear air (NWFAQ 5.6.1.1). Surface: same formula with W x 0.18/0.35 (effective thermal partition 0.18 instead of 0.35, G&D sections 7.88 and 7.101) |

The fireball line is labelled as an assumption in the app: "maximum radius taken as 2 x breakaway radius (110 W^0.4 ft, G&D section 2.127); G&D section 2.03 gives a smaller 1 Mt maximum (about 0.87 km)." The fireball ring is therefore likely larger than the real maximum fireball.

"Air burst" is the largest ground range for each overpressure at its optimum height of burst; "surface burst" is a contact burst. Readings from the figures are accurate to about +/-5 %.

Example, 15 kt: air burst fireball 0.20 km, 20 psi 0.69 km, 5 psi 1.75 km, burns 2.03 km, 1 psi 5.43 km; surface burst fireball 0.26 km, 20 psi 0.53 km, 5 psi 1.11 km, burns 1.55 km, 1 psi 2.84 km.

### 4.2 Fallout (surface bursts only)

Air bursts at optimum height produce little local fallout, so no shape is drawn for them. For surface bursts the estimator draws the idealized unit-time (H+1) dose-rate contours of Glasstone & Dolan Table 9.93 (contact surface burst, 15 mph effective wind, all-fission yield):

| Contour | Downwind distance (mi) | Maximum width (mi) | Ground-zero width (mi) |
|---|---|---|---|
| 100 rad/h | 8.9 W^0.45 | 0.38 W^0.60 | 0.39 W^0.42 |
| 10 rad/h | 24 W^0.45 | 1.4 W^0.53 | 0.68 W^0.41 |
| 1 rad/h | 40 W^0.45 | 3.3 W^0.48 | 1.5 W^0.41 |

Downwind length is multiplied by the wind factor F (G&D section 9.97), with the wind limited to the 8 to 45 mph range for which the rule was stated:

`F = 1 + (v - 15) / 60` for v of 15 mph or more, `F = 1 + (v - 15) / 30` below 15 mph.

Wind: the reference is a west wind of 15 mph (24 km/h). With permission, the estimator fetches the current upper-level wind at the ground-zero point from Open-Meteo (500 hPa, falling back to 850 hPa). The shape is illustrative: a semicircle upwind, widening to the maximum width at about 40 % of the downwind distance and closing at the tip. Rain, terrain, wind shear and weapon design change real fallout greatly.

The estimator also lists mapped nuclear plants and military sites near the point from the loaded OpenStreetMap data, and links to the nuclear detonation guide ("Get inside, stay inside, stay tuned").

Citations: Glasstone, S. and Dolan, P. J. (eds.), *The Effects of Nuclear Weapons*, 3rd ed., US Department of Defense and Energy Research and Development Administration, 1977 ([OSTI 6852629](https://www.osti.gov/biblio/6852629); chapter mirrors: [ch. 2](https://www.fourmilab.ch/etexts/www/effects/eonw_2.pdf), [ch. 3](https://www.fourmilab.ch/etexts/www/effects/eonw_3.pdf), [ch. 7](https://www.fourmilab.ch/etexts/www/effects/eonw_7.pdf), [ch. 9](https://www.fourmilab.ch/etexts/www/effects/eonw_9.pdf)). Sublette, C., *Nuclear Weapons Frequently Asked Questions*, section 5.6 ([nuclearweaponarchive.org](https://nuclearweaponarchive.org/Nwfaq/Nfaq5.html)).

## 5. News classification

Headlines are sorted into topics by a deterministic keyword classifier (`src/modules/news/classify.js`). No AI is involved.

- **Topics:** Alerts & Warnings, Weather & Nature, Space Weather, Security & Infrastructure, Health, Energy & Supply.
- **Keywords** exist in English, German, French and Spanish. A headline is checked against the keywords of its feed's language plus English (all four languages if the language is unknown). Text is lower-cased, accents removed and German sharp s written as ss.
- **Matching rules:** a plain keyword matches at the start of a word ("flood" matches "flooding"); keywords marked for compounds match anywhere (German "Hochwasser" inside "Hochwasserwarnung"); some match whole words only; acronyms such as WHO or OMS are matched case-sensitively. Multi-word phrases weigh more (one point per word) and are blanked out once matched, so "solar storm" is not also counted as a weather "storm".
- **Topic assignment:** every topic with at least one hit is assigned. Each feed has default topics; for official feeds the first default topic is always kept, for media feeds the defaults only break ties.
- **Primary topic:** Alerts if the item has alert keywords and comes from an official source (or has no other topic); otherwise the highest-scoring topic.
- **Warning level:** words such as red, rot, rouge, rojo, extreme or severe give critical; orange, warning, Warnung, alerte, alerta give warning; yellow, gelb, jaune, amarillo, watch, advisory, vigilance, aviso give watch.
- **Official versus media:** every feed is labelled in `src/data/feeds.json` as official (public authorities and international agencies) or media (newsrooms). They are listed separately in Settings > Feeds. Official warnings take precedence.

Only headline, source, time and link are shown, never the article text.

## 6. AI analysis

AI analysis is optional and uses the user's own provider and key (OpenAI-compatible chat completions or Anthropic Messages). There is no built-in AI and no PREPPER server.

**What is sent.** A JSON payload with:

- the engine summary: country code, recommended days, water figure and whether values are derived; household counts by age group and activity, number of members who are pregnant or breastfeeding with their stage and extra kcal per day, number of members with special needs, pets by kind and count; daily kcal (including the pregnancy increment and its source) and water needs; inventory item counts by category, totals of litres, kcal and Wh, number of expired items and items expiring within 30 days; coverage in days; the score with each area's ratio, status and share; the top five tips with their impact; plan checks, meeting-point kinds, number of contacts and whether an out-of-area contact exists; community answers; selected scenario; resilience band; location;
- for a news briefing, up to 25 current headlines (title up to 220 characters, source, time, level, topic);
- the reply language.

**Redaction defaults** (Settings > AI, changeable in the panel before each request):

| Setting | Default | Effect |
|---|---|---|
| Remove names | on | Household and contact names are not sent; any occurrence in text becomes [redacted] |
| Round location | on | Coordinates rounded to 0.1 degrees (about 10 km), place label removed |
| Remove contact details | on | Phone numbers, e-mail addresses, meeting-point places and addresses are left out |
| Leave out self-protection | on | Sent only if this is switched off and "Include in AI analysis" is on in Plan > Score |

Stored keys are scrubbed from every payload regardless of these settings, and the key travels only in the authorization header.

**Preview and confirmation.** Before each request the app shows the recipient host, provider, model, the exact JSON and the instructions. Nothing is sent until you choose Send; Cancel sends nothing.

**Instructions given to the model** (system prompt, in summary): use only the JSON data, do not invent facts; treat the Prepper Engine as the primary source, cite its numbers and never recalculate or replace the score; write "unsure" where data is missing and name what would help; never estimate probabilities of survival, death, injury, looting, crime or violence; give no weapon, self-defence or tactical advice; follow official civil-protection guidance and refer to local authorities; plain text with fixed sections (Assessment, Top gaps with the engine figure for each, 30-day plan from week 1 to 4, Scenario notes; or for news: Summary, Relevance for this household, Actions now, Scenario notes); reply in the app language. News items are to be treated as unverified headlines.

**Labelling.** Every AI text is labelled "AI-generated, may be wrong", shown next to the engine result and followed by a note to check it against the engine figures and official guidance. AI output never changes the score.

**Photo recognition** (optional): sends the chosen photo, after a preview, and asks for a JSON list of clearly visible supplies; suggestions must be reviewed before they are added.

## 7. What PREPPER does not do

- It does not estimate probabilities or chances of survival, death, injury, crime or looting, in the score, the resilience index or the AI instructions.
- It gives no advice on weapons, self-defence or tactics. The optional self-protection factor is a yes/no question and a count, capped at 5 % of the score.
- Military sites are shown only from public OpenStreetMap (and optionally Wikidata) data, with name, type and operator where mapped. They are **not shelters**; entering them is prohibited and dangerous unless officials direct you there. Their presence or absence is **not a statement about threat**, and the app does not infer targeting importance.
- It never encourages visiting, photographing or flying drones near military sites, and shows country-specific legal notes.
- It does not use fear of other people as a motivator. Research shows most people help each other in disasters, and following evacuation orders always comes before protecting property.
- It does not replace official warnings, guidance or emergency services. See [DISCLAIMER.md](DISCLAIMER.md).
