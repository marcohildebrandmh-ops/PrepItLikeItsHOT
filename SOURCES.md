# PREPPER sources

Every number, recommendation and data layer in PREPPER can be traced to a source listed here. The machine-readable versions live in `src/data/` (`official.json`, `scenarios.json`, `community.json`, `social.json`, `apis.json`, `feeds.json`). How the sources are used in calculations is described in [METHODOLOGY.md](METHODOLOGY.md).

Official guidance always takes precedence. Community and NGO lists (section 3) are kept separate and labelled. Retrieval and test dates refer to the state of each source on that day; pages and services change, so check the current version with your national authority.

Contents:

1. [Official guidance per country](#1-official-guidance-per-country)
2. [International and scientific sources](#2-international-and-scientific-sources)
3. [Community and NGO lists (not official)](#3-community-and-ngo-lists-not-official)
4. [Research on behaviour in disasters](#4-research-on-behaviour-in-disasters)
5. [APIs and map layers](#5-apis-and-map-layers)
6. [News and warning feeds](#6-news-and-warning-feeds)
7. [Military site data and legal notes](#7-military-site-data-and-legal-notes)
8. [Dropped and unavailable sources](#8-dropped-and-unavailable-sources)

## 1. Official guidance per country

All values below are copied from `src/data/official.json` (dataset version 2026-11-29). "Derived" means the value was calculated from an official total for several days (for example 6 L for 72 hours = 2 L per day). Where a country states no figure, the app falls back to the EU baseline, and where the EU gives none either, to the median of the national figures; the app labels such values as derived.

| Country | Authority | Days | Water (L per person per day) | Warning channels | Emergency numbers |
|---|---|---|---|---|---|
| European Union (EU) | [European Commission (Preparedness Union Strategy)](https://civil-protection-humanitarian-aid.ec.europa.eu/what/civil-protection/preparedness_en) | 3 | not stated | 112, National public warning systems (EU-Alert cell broadcast) | general 112, police 112, fire 112, ambulance 112 |
| Germany (DE) | [Bundesamt für Bevölkerungsschutz und Katastrophenhilfe (BBK)](https://www.bbk.bund.de/) | 10 (3-10) | 2 | NINA, Cell Broadcast, Sirens, Radio | general 112, police 110, fire 112, ambulance 112 |
| United Kingdom (GB) | [UK Government - Be Ready (formerly Prepare)](https://beready.campaign.gov.uk/) | 3 | 3 | Emergency Alerts, Met Office warnings, Flood warnings, Radio | general 999, police 999, fire 999, ambulance 999, alternative 112 |
| France (FR) | [SGDSN / Gouvernement (guide 'Tous responsables')](https://www.info.gouv.fr/risques) | 3 | 2 (derived) | FR-Alert, Sirens, Radio, TV | general 112, police 17, fire 18, ambulance 15, SMS/text (deaf) 114 |
| Spain (ES) | [Dirección General de Protección Civil y Emergencias (DGPCE)](https://www.proteccioncivil.es/) | 3 | not stated | ES-Alert, Radio | general 112, police 112, fire 112, ambulance 112 |
| Sweden (SE) | [Swedish Civil Defence and Resilience Agency (MCF, formerly MSB)](https://www.mcf.se/en/) | 7 | 4 (3-5) | VMA (Important Public Announcement), SE-Alert, Outdoor sirens, Sveriges Radio P4 | general 112, police 112, fire 112, ambulance 112 |
| Finland (FI) | [72 hours concept (SPEK, Finnish National Rescue Association, with authorities)](https://72tuntia.fi/en/) | 3 | 2 | 112 Suomi app, Public warning signal (sirens), Radio, TV | general 112, police 112, fire 112, ambulance 112 |
| Norway (NO) | [Direktoratet for samfunnssikkerhet og beredskap (DSB)](https://www.dsb.no/sikkerhverdag/egenberedskap/) | 7 | 2.9 (derived) | Nødvarsel (cell broadcast), Sirens (tyfoner), NRK P1 (DAB radio) | general 112, police 112, fire 110, ambulance 113 |
| Switzerland (CH) | [Federal Office for National Economic Supply (FONES/BWL); Federal Office for Civil Protection (FOCP/BABS, Alertswiss)](https://www.bwl.admin.ch/en/we-advise-emergency-supplies) | 7 (3-7) | 3 (derived) | Alertswiss app, Sirens, Radio (SRG ICARO) | general 112, police 117, fire 118, ambulance 144 |
| United States (US) | [FEMA / Ready.gov](https://www.ready.gov/) | not stated | 3.8 | Wireless Emergency Alerts (WEA), Emergency Alert System (EAS), NOAA Weather Radio | general 911, police 911, fire 911, ambulance 911 |
| Canada (CA) | [Government of Canada - Get Prepared (Public Safety Canada)](https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared.html) | 3 | 4 | Alert Ready (TV, radio, wireless) | general 911, police 911, fire 911, ambulance 911 |
| Australia (AU) | [NSW State Emergency Service (NSW SES) / NSW Government](https://www.ses.nsw.gov.au/) | 3 (3-7) | 3 | Australian Warning System, Emergency Alert (phone text/voice), Hazards Near Me app | general 000, police 000, fire 000, ambulance 000 |
| Japan (JP) | [Tokyo Metropolitan Government (Disaster Preparedness Tokyo / Tokyo Stockpiling Navi)](https://www.bichiku.metro.tokyo.lg.jp/en/why/) | 3 (3-7) | 3 | J-ALERT, Earthquake Early Warning, Municipal disaster radio | police 110, fire 119, ambulance 119 |

The dataset covers 12 countries plus the EU (Australia at the level of New South Wales, Japan at the level of Tokyo), and a shared group of international sources (`INTL`, section 2). Where a country has no single general emergency number (Japan), the app shows the police and fire numbers instead, for example 110 / 119; without a country it shows 112.

Range across the national figures in the dataset: 3 to 10 days, 2 to 5 L of water per person per day. Countries count water differently: some include only drinking and cooking, others also hygiene.

### European Union (EU)

Authority: [European Commission (Preparedness Union Strategy)](https://civil-protection-humanitarian-aid.ec.europa.eu/what/civil-protection/preparedness_en)

- Days: At least 72 h as minimum baseline (source `eu1`)
- Water: Commission sets no litre figure; 'stored water for essential use (drinking, basic cooking, hygiene)' (source `eu3`)
- Notes: Six basics: water, food, warmth, hygiene, medicine, information/communication. Keep cash in small notes and coins.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `eu1` | [Commission press release IP/25/856: Preparedness Union Strategy](https://ec.europa.eu/commission/presscorner/detail/en/ip_25_856) | en | 2026-11-29 |
| `eu2` | [112 - the EU's emergency phone number](https://digital-strategy.ec.europa.eu/en/policies/112) | en | 2026-11-29 |
| `eu3` | [SWD(2026) 826: Population Preparedness Guidelines on reaching self-sufficiency of at least 72 hours (Council doc 15243/26 ADD 2)](https://data.consilium.europa.eu/doc/document/ST-15243-2026-ADD-2/en/pdf) | en | 2026-11-29 |
| `eu4` | [EU Civil Protection: Preparedness](https://civil-protection-humanitarian-aid.ec.europa.eu/what/civil-protection/preparedness_en) | en | 2026-11-29 |

### Germany (DE)

Authority: [Bundesamt für Bevölkerungsschutz und Katastrophenhilfe (BBK)](https://www.bbk.bund.de/)

- Days: 10 days ideal; at least 3 days already helps (source `de1`)
- Water: min. 1.5 L drinking + 0.5 L cooking (source `de2`)
- Notes: Regular medication: stock for at least 10 days. Remember pets. kcal not stated by BBK (refers to BLE stock calculator, not retrieved).

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `de1` | [Essen und Trinken bevorraten](https://www.bbk.bund.de/DE/Warnung-Vorsorge/Vorsorge/So-koennen-Sie-sich-vorbereiten/Bevorraten/bevorraten_node.html) | de | 2026-11-29 |
| `de2` | [Ratgeber: Vorsorgen für Krisen und Katastrophen (PDF)](https://www.bbk.bund.de/SharedDocs/Downloads/DE/Mediathek/Publikationen/Buergerinformationen/Ratgeber/BBK-Vorsorgen-fuer-Krisen-und-Katastrophen.pdf?__blob=publicationFile&v=44) | de | 2026-11-29 |
| `de3` | [Checklisten zur Vorsorge für Krisen und Katastrophen (PDF)](https://www.bbk.bund.de/SharedDocs/Downloads/DE/Mediathek/Publikationen/Buergerinformationen/Ratgeber/Checklisten-zur-Vorsorge-Krisen-und-Katastrophen.pdf?__blob=publicationFile&v=19) | de | 2026-11-29 |

### United Kingdom (GB)

Authority: [UK Government - Be Ready (formerly Prepare)](https://beready.campaign.gov.uk/)

- Water: 3 L drinking only; more needed for cooking and washing (source `gb1`)
- Notes: Infants: ready-to-feed formula is best. Pets: pet food and bottled water. Request repeat prescriptions up to 5 working days ahead. Power cut line: 105 (GB).

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `gb1` | [Be ready for emergencies (checklist)](https://beready.campaign.gov.uk/be-ready-for-emergencies/) | en | 2026-11-29 |
| `gb2` | [Be Ready checklist (PDF)](https://beready.campaign.gov.uk/wp-content/uploads/sites/252/2026/10/Be-Ready-Checklist_English.pdf) | en | 2026-11-29 |
| `gb3` | [Power cuts](https://beready.campaign.gov.uk/be-informed-about-hazards/power-cuts/) | en | 2026-11-29 |
| `gb4` | [Hazardous substance and radiation exposure](https://beready.campaign.gov.uk/be-informed-about-hazards/hazardous-substance-and-radiation-exposure/) | en | 2026-11-29 |
| `gb5` | [Flooding](https://beready.campaign.gov.uk/be-informed-about-hazards/flooding/) | en | 2026-11-29 |
| `gb6` | [Storms](https://beready.campaign.gov.uk/be-informed-about-hazards/storms/) | en | 2026-11-29 |
| `gb7` | [Wildfires](https://beready.campaign.gov.uk/be-informed-about-hazards/wildfires/) | en | 2026-11-29 |
| `gb8` | [Cold weather, snow and ice](https://beready.campaign.gov.uk/be-informed-about-hazards/cold-weather-snow-ice/) | en | 2026-11-29 |
| `gb9` | [Alerts and warnings](https://beready.campaign.gov.uk/be-ready-for-emergencies/alerts-and-warnings/) | en | 2026-11-29 |
| `gb10` | [Water supply interruptions or outages](https://beready.campaign.gov.uk/be-informed-about-hazards/water-supply-interruptions-or-outages/) | en | 2026-11-29 |
| `gb11` | [Infectious disease outbreaks](https://beready.campaign.gov.uk/be-informed-about-hazards/infectious-disease-outbreaks/) | en | 2026-11-29 |
| `gb12` | [Met Office: What are the different types of space weather](https://www.metoffice.gov.uk/blog/2025/what-are-different-types-of-space-weather-and-how-do-they-affect-us) | en | 2026-11-29 |

### France (FR)

Authority: [SGDSN / Gouvernement (guide 'Tous responsables')](https://www.info.gouv.fr/risques)

- Days: Kit for the first 72 h (source `fr1`)
- Water: 6 L bottled water per person for the 72 h kit (6/3 = 2 L/day, derived) (source `fr1`)
- Notes: Infant milk: liquid ready-to-use. Iodine tablet only on prefect's instruction. Water purification tablets as last resort.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `fr1` | [SGDSN - Guide 'Tous responsables' (PDF)](https://www.ecologie.gouv.fr/sites/default/files/documents/SGDSN_Guide_Tous%20responsables.pdf) | fr | 2026-11-29 |

### Spain (ES)

Authority: [Dirección General de Protección Civil y Emergencias (DGPCE)](https://www.proteccioncivil.es/)

- Days: 'Kit básico de emergencias (72 horas)' (source `es1`)
- Water: Bottled water listed, no quantity on retrieved DGPCE pages; Interior PDF 'El enlace en las emergencias' returned 403 (source `es1`)
- Notes: Family plan template records pet data and medical data per person.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `es1` | [Plan Familiar de Emergencias (PDF)](https://ficheros.proteccioncivil.es/unidadesFormativas/Plan_Familiar_Emergencias_Creacion_propia_UnidadPsicologiaDGPCYE.pdf) | es | 2026-11-29 |
| `es2` | [ES-Alert: Public Warning System](https://www.proteccioncivil.es/coordinacion/redes/ran/public-warning-system) | es | 2026-11-29 |

### Sweden (SE)

Authority: [Swedish Civil Defence and Resilience Agency (MCF, formerly MSB)](https://www.mcf.se/en/)

- Days: 'At least a week' (source `se1`)
- Water: 3-5 L per adult per day for drinking, cooking and basic hygiene (value = midpoint) (source `se3`)
- Notes: Long-term prescription medicines: one month's supply. Pets: supplies for at least a week. Use stoves preferably outdoors; ventilate.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `se1` | [Home preparedness](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/) | en | 2026-11-29 |
| `se2` | [Basics of home preparedness (checklist)](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/basics-of-home-emergency-preparedness/) | en | 2026-11-29 |
| `se3` | [Access to water during a crisis](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/access-to-water-during-a-crisis/) | en | 2026-11-29 |
| `se4` | [Access to heat during a crisis](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/access-to-heat-during-a-crisis/) | en | 2026-11-29 |
| `se5` | [Access to food during a crisis](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/food/access-to-food-during-a-crisis/) | en | 2026-11-29 |
| `se6` | [One month's supply of medicines at home](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/one-months-supply-of-medicines-at-home/) | en | 2026-11-29 |
| `se7` | [Preparedness for your pets](https://www.mcf.se/en/advice-for-individuals/home-preparedness--prepping-for-at-least-a-week/preparedness-for-your-pets/) | en | 2026-11-29 |
| `se8` | [Public service announcement and other warnings](https://www.mcf.se/en/advice-for-individuals/civil-defence-shelters-evacuation-and-warning-systems/public-service-announcement-and-other-varnings/) | en | 2026-11-29 |
| `se9` | [Krisinformation.se: Stay informed in a crisis](https://www.krisinformation.se/en/get-prepared/stay-informed-in-a-crisis/) | en | 2026-11-29 |
| `se10` | [Krisinformation.se: Solar storms and space weather](https://www.krisinformation.se/en/get-prepared/make-a-plan/extreme-weather-and-natural-disasters/solar-storms-and-space-weather/) | en | 2026-11-29 |
| `se11` | [Krisinformation.se: Checklist for before, during and after a power cut](https://www.krisinformation.se/en/get-prepared/make-a-plan/power-cuts/) | en | 2026-11-29 |

### Finland (FI)

Authority: [72 hours concept (SPEK, Finnish National Rescue Association, with authorities)](https://72tuntia.fi/en/)

- Days: 'At least three days' / 72 h (source `fi1`)
- Water: ~2 L clean drinking water/day; 1-2 buckets/day incl. cooking and hygiene; kit: min. 5 L bottled per person (source `fi2`)
- Notes: Iodine tablets recommended at home for people up to 40; take only when authorities say so. Cater for allergies, special diets, pets.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `fi1` | [72 hours - home preparedness (official-recommendation-ngo)](https://72tuntia.fi/en/) | en | 2026-11-29 |
| `fi2` | [Water (official-recommendation-ngo)](https://72tuntia.fi/en/water/) | en | 2026-11-29 |
| `fi3` | [Home emergency food supply (kit list) (official-recommendation-ngo)](https://72tuntia.fi/en/home-emergency-food-supply/) | en | 2026-11-29 |
| `fi4` | [Power outage (official-recommendation-ngo)](https://72tuntia.fi/en/power-outage/) | en | 2026-11-29 |
| `fi5` | [Sheltering indoors (official-recommendation-ngo)](https://72tuntia.fi/en/sheltering-indoors/) | en | 2026-11-29 |
| `fi6` | [Communication in a disruption and reliable information (official-recommendation-ngo)](https://72tuntia.fi/en/communication-in-a-disruption-and-reliable-information/) | en | 2026-11-29 |

### Norway (NO)

Authority: [Direktoratet for samfunnssikkerhet og beredskap (DSB)](https://www.dsb.no/sikkerhverdag/egenberedskap/)

- Days: 'Klare seg selv i en uke' (source `no1`)
- Water: ~20 L drinking water per person covers the minimum for one week (20/7 = 2.9 L/day, derived) (source `no2`)
- Notes: Iodine tablets for children, adults under 40, pregnant and breastfeeding. Pets: food for at least one week, water for pets too. Arrange where to stay if no alternative heating.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `no1` | [Slik bidrar du til Norges beredskap (sjekkliste)](https://www.dsb.no/sikkerhverdag/egenberedskap/slik-bidrar-du-til-norges-beredskap/) | no | 2026-11-29 |
| `no2` | [Vann i beredskap](https://www.dsb.no/sikkerhverdag/egenberedskap/vann-i-beredskap/) | no | 2026-11-29 |
| `no3` | [Egenberedskap for kjæledyr](https://www.dsb.no/sikkerhverdag/egenberedskap/egenberedskap-for-kjaledyr/) | no | 2026-11-29 |
| `no4` | [Slik beholder du varme og lys hvis strømmen går](https://www.dsb.no/sikkerhverdag/egenberedskap/slik-beholder-du-varme-og-lys-hvis-strommen-gar/) | no | 2026-11-29 |
| `no5` | [Varsling i kriser](https://www.dsb.no/sikkerhverdag/egenberedskap/varsling-i-kriser/) | no | 2026-11-29 |
| `no6` | [Nødmeldetjenesten](https://www.dsb.no/brannsikkerhet/nodmelding/nodmeldetjenesten/) | no | 2026-11-29 |

### Switzerland (CH)

Authority: [Federal Office for National Economic Supply (FONES/BWL); Federal Office for Civil Protection (FOCP/BABS, Alertswiss)](https://www.bwl.admin.ch/en/we-advise-emergency-supplies)

- Days: Food for about 1 week; 9 L water covers drinking and cooking for 3 days (source `ch1`)
- Water: 9 L (six-pack of 1.5 L) per person for 3 days, drinking and cooking only (9/3 = 3 L/day, derived); Alertswiss plan: 9 L for 3-4 days (source `ch1`)
- Notes: 50 face masks per person. Water does not include hygiene/toilet flushing. Water suppliers must provide minimum drinking water from day 4.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `ch1` | [We advise - emergency supplies](https://www.bwl.admin.ch/en/we-advise-emergency-supplies) | en | 2026-11-29 |
| `ch2` | [Alertswiss Notfallplan (PDF)](https://www.alert.swiss/content/dam/alertswiss-internet/de/notfallplan/alertswiss-notfallplan.pdf) | de | 2026-11-29 |
| `ch3` | [ch.ch: Notfälle in der Schweiz](https://www.ch.ch/de/sicherheit-und-recht/gefahren-und-notfalle/) | de | 2026-11-29 |
| `ch4` | [Alertswiss](https://www.alert.swiss/en/home.html) | en | 2026-11-29 |

### United States (US)

Authority: [FEMA / Ready.gov](https://www.ready.gov/)

- Days: Ready.gov kit page (2026-11-29) says 'several days'; no fixed number (source `us1`)
- Water: 1 US gallon per person per day for drinking and sanitation (1 gal = 3.785 L, unit conversion) (source `us2`)
- Notes: Children, nursing mothers, sick people and hot climates may need more water. Infants: ready-to-feed formula. Pets: several days of food and water (no amount stated).

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `us1` | [Build A Kit](https://www.ready.gov/kit) | en | 2026-11-29 |
| `us2` | [Water](https://www.ready.gov/water) | en | 2026-11-29 |
| `us3` | [Food](https://www.ready.gov/food) | en | 2026-11-29 |
| `us4` | [Power Outages](https://www.ready.gov/power-outages) | en | 2026-11-29 |
| `us5` | [Nuclear Explosion](https://www.ready.gov/nuclear-explosion) | en | 2026-11-29 |
| `us6` | [Space Weather](https://www.ready.gov/space-weather) | en | 2026-11-29 |
| `us7` | [Prepare Your Pets for Disasters](https://www.ready.gov/pets) | en | 2026-11-29 |
| `us8` | [Emergency Alerts](https://www.ready.gov/alerts) | en | 2026-11-29 |
| `us9` | [Home Fires](https://www.ready.gov/home-fires) | en | 2026-11-29 |
| `us10` | [Earthquakes](https://www.ready.gov/earthquakes) | en | 2026-11-29 |
| `us11` | [Tsunamis](https://www.ready.gov/tsunamis) | en | 2026-11-29 |
| `us12` | [Floods](https://www.ready.gov/floods) | en | 2026-11-29 |
| `us13` | [Hurricanes](https://www.ready.gov/hurricanes) | en | 2026-11-29 |
| `us14` | [Wildfires](https://www.ready.gov/wildfires) | en | 2026-11-29 |
| `us15` | [Volcanoes](https://www.ready.gov/volcanoes) | en | 2026-11-29 |
| `us16` | [Chemical Emergencies](https://www.ready.gov/chemical) | en | 2026-11-29 |
| `us17` | [Pandemic](https://www.ready.gov/pandemic) | en | 2026-11-29 |
| `us18` | [Winter Weather](https://www.ready.gov/winter-weather) | en | 2026-11-29 |
| `us19` | [Radiation Emergencies](https://www.ready.gov/radiation) | en | 2026-11-29 |

### Canada (CA)

Authority: [Government of Canada - Get Prepared (Public Safety Canada)](https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared.html)

- Days: 'At least 72 hours' (source `ca1`)
- Water: About 4 L per person per day for drinking, cooking and sanitation (source `ca1`)
- Notes: Medication for a couple of weeks if possible; cash for a few weeks. Corded phone suggested.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `ca1` | [Make an emergency kit](https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/emergency-kits.html) | en | 2026-11-29 |
| `ca2` | [Make an emergency plan](https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/make-plan.html) | en | 2026-11-29 |
| `ca3` | [Alert Ready (official-partner)](https://www.alertready.ca/) | en | 2026-11-29 |

### Australia (AU)

Authority: [NSW State Emergency Service (NSW SES) / NSW Government](https://www.ses.nsw.gov.au/)

- Days: NSW: pack for 3 days; take supplies for 3-7 days if told to evacuate (source `au2`)
- Water: At least 3 L drinking water per person per day (NSW evacuation guidance) (source `au2`)
- Notes: State-level guidance (no single national figure retrieved). Medications for 5 days when leaving. NSW SES 132 500 for flood/storm/tsunami help.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `au1` | [NSW SES: Put together an emergency kit](https://www.ses.nsw.gov.au/plan-and-prepare/emergency-kit) | en | 2026-11-29 |
| `au2` | [NSW Government: Be ready for an emergency evacuation](https://www.nsw.gov.au/emergency/prepare/be-ready-for-evacuation) | en | 2026-11-29 |
| `au3` | [NSW SES: During a flood](https://www.ses.nsw.gov.au/during-emergency/during-flood) | en | 2026-11-29 |
| `au4` | [NSW SES: During a tsunami](https://www.ses.nsw.gov.au/during-emergency/during-tsunami) | en | 2026-11-29 |
| `au5` | [NSW SES: During a storm](https://www.ses.nsw.gov.au/during-emergency/during-storm) | en | 2026-11-29 |

### Japan (JP)

Authority: [Tokyo Metropolitan Government (Disaster Preparedness Tokyo / Tokyo Stockpiling Navi)](https://www.bichiku.metro.tokyo.lg.jp/en/why/)

- Days: Aim for at least 3 days first; plan with one week and beyond in mind (source `jp1`)
- Water: 3 L per person per day (source `jp2`)
- Notes: 'Everyday stockpiling' (rolling stock). Emergency toilet for ~45 uses in example family. Prescription drugs: 1-month supply; baby/elderly food at least 1 week (Tokyo guide example). Tokyo-level, not national.

| ID | Document or page | Language | Retrieved |
|---|---|---|---|
| `jp1` | [Tokyo Stockpiling Navi: Why Stockpiling Matters](https://www.bichiku.metro.tokyo.lg.jp/en/why/) | en | 2026-11-29 |
| `jp2` | [Let's Build Daily Stockpiles (leaflet, PDF)](https://www.bousai.metro.tokyo.lg.jp/_res/common/bichiku/lief-e_r4_11.pdf) | en | 2026-11-29 |
| `jp3` | [Disaster Preparedness Tokyo: Let's Get Prepared (PDF)](https://www.bousai.metro.tokyo.lg.jp/book/pdf/en/02_Lets_Get_Prepared.pdf) | en | 2026-11-29 |
| `jp4` | [Tokyo Metropolitan Police Department (English)](https://www.keishicho.metro.tokyo.lg.jp/multilingual/english/index.html) | en | 2026-11-29 |
| `jp5` | [Tokyo Fire Department: 119 calls](https://www.tfd.metro.tokyo.lg.jp/lfe/119/index.html) | ja | 2026-11-29 |
| `jp6` | [FDMA: About Us - Mission (J-ALERT, PDF)](https://www.fdma.go.jp/en/items/AboutUs_Mission5.pdf) | en | 2026-11-29 |

## 2. International and scientific sources

### Shared official sources

| ID | Document or page | Retrieved |
|---|---|---|
| `intl1` | [Dietary Guidelines for Americans 2020-2025 (USDA/HHS), Appendix 2](https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf) | 2026-11-29 |
| `intl2` | [REMM (HHS): Nuclear Detonation](https://remm.hhs.gov/nuclearexplosion.htm) | 2026-11-29 |
| `intl3` | [CDC: Potassium Iodide (KI)](https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html) | 2026-11-29 |
| `intl4` | [CDC: Carbon Monoxide Poisoning Basics](https://www.cdc.gov/carbon-monoxide/about/index.html) | 2026-11-29 |
| `intl5` | [CDC: Avoiding Carbon Monoxide Poisoning (PSA toolkit)](https://www.cdc.gov/natural-disasters/psa-toolkit/avoiding-carbon-monoxide-poisoning.html) | 2026-11-29 |
| `intl6` | [NOAA SWPC: Space Weather Impacts](https://www.swpc.noaa.gov/impacts) | 2026-11-29 |

### Energy reference (kcal per person per day)

No national source in the dataset states a calorie figure per person, so the app uses Dietary Guidelines for Americans 2020-2025, Appendix 2, Table A2-2 'Estimated Calorie Needs per Day, by Age, Sex, and Physical Activity Level, Ages 2 and Older' and Table A2-1 (Ages 12 Through 23 Months) (source `intl1`). Values used:

| Age group | Low activity | Moderate | High |
|---|---|---|---|
| Infant (from 12 months) | 900 | 900 | 900 |
| Child | 1350 | 1550 | 1750 |
| Teenager | 2000 | 2300 | 2650 |
| Adult | 2050 | 2250 | 2550 |
| Senior | 1800 | 2000 | 2250 |

Note from the dataset: low=Sedentary, moderate=Moderately Active, high=Active. Each value = mean of male and female values, averaged over every single year of age in the group (multi-year rows weighted by years covered), rounded to nearest 50 kcal. child=ages 2-12, teen=13-17, adult=18-64 (61-65 row counted for 61-64), senior=65-80 (65 from row 61-65; '76 and up' treated as 76-80). infant: DGA gives no values under 12 months; value is the mean of Table A2-1 (12-23 months, both sexes, 800-1000 kcal), no activity split. Infants under 12 months: breast milk/formula per pediatric guidance.

Pregnancy and breastfeeding: the same publication, Appendix 2, Table A2-3 (source `intl1`), gives the extra energy per day compared with prepregnancy needs. The app adds it for teenagers and adults when a stage is selected in Plan > Household:

| Stage | Extra kcal per day |
|---|---|
| Pregnant, 1st trimester | 0 (not offered as a separate stage) |
| Pregnant, 2nd trimester | +340 |
| Pregnant, 3rd trimester | +452 |
| Breastfeeding, months 0 to 6 | +330 |
| Breastfeeding, months 7 to 12 | +400 |

The values apply to a healthy prepregnancy weight. No extra water is added; Ready.gov (`us2`) notes that nursing mothers may need more water.

Pet water: No official per-pet litre figure found: Ready.gov pets says 'several days' supply of water'; DSB/MCF/GB say store water for pets too; Canada kit page has no amount. The app therefore counts pet water only when you enter a figure.

### Heating and cooking safety

The safety notes shown in Inventory > Heating & cooking are taken from these official sources (IDs refer to the tables above):

- Never use generators, grills, camp stoves or other gasoline-, propane- or charcoal-burning devices inside the home, garage or carport. (`intl5`)
- Run generators outdoors at least 20 ft (6 m) from doors, windows and vents. (`us4`)
- Never heat the home with a gas oven or range. (`intl4`)
- Install battery or battery-backup CO detectors near every sleeping area and on every level; check batteries twice a year. (`intl4`)
- Have heating serviced and chimney checked or cleaned every year. (`intl4`)
- Do not use portable flameless chemical heaters indoors; never burn charcoal indoors. (`intl4`)
- Indoors use only devices approved for indoor use; camping stoves and gas/charcoal grills only outdoors. (`de2`)
- Lack of oxygen during combustion produces CO; install tested CO alarms. (`de2`)
- Use only gas or paraffin heaters designed for indoor use; fireplace and chimney must be approved and in good condition. (`no4`)
- Ventilate regularly; do not use stoves or candles while sleeping; keep candles away from curtains. (`se4`)
- Keep combustibles at least 3 ft (1 m) from portable heaters; use certified heaters with thermostat. (`us9`)
- Have heating and cooking appliances checked by a registered engineer; fit an audible CO alarm (EN 50291). (`gb8`)
- CO symptoms: headache, dizziness, weakness, nausea, vomiting, chest pain, confusion. (`intl4`)
- More open flames raise fire risk: keep working smoke alarms and approved extinguishing equipment. (`no4`)

### Heating model assumptions

Assumption values and ranges are listed in [METHODOLOGY.md](METHODOLOGY.md#2-heating-and-cooking-model). Values with a source:

- [HSY: Acquiring firewood (energy content at 20 % moisture)](https://hsy.fi/en/burn-wood-cleanly/acquiring-firewood) - firewood energy and density
- [SINTEF: Everything you need to know about wood logs](https://blog.sintef.com/energy/everything-you-need-to-know-about-wood-logs-and-wood-briquettes/) - wood and tiled stove efficiency
- [US EPA Burn Wise: Choosing the right fireplace](https://www.epa.gov/burnwise/choosing-right-fireplace) - open fireplace efficiency
- [Biomass Energy Data Book, Appendix A: heating values (GREET, Argonne)](https://courses.grainger.illinois.edu/npre470/sp2018/web/Lower_and_Higher_Heating_Values_of_Gas_Liquid_and_Solid_Fuels.pdf) - energy content and density of propane/butane, kerosene and ethanol
All other heating values, including the useful heat per room, the cooking heat per person and every cooking efficiency, have no single citable source. The app labels them "Rule of thumb, no single source"; each can be changed in the app.

### Nuclear detonation guidance and blast model

- Scenario guidance: [Ready.gov: Nuclear Explosion](https://www.ready.gov/nuclear-explosion) (`us5`), [REMM (HHS): Nuclear Detonation](https://remm.hhs.gov/nuclearexplosion.htm) (`intl2`), [CDC: Potassium Iodide (KI)](https://www.cdc.gov/radiation-emergencies/treatment/potassium-iodide.html) (`intl3`).
- Blast estimator: Glasstone, S. and Dolan, P. J. (eds.), The Effects of Nuclear Weapons, 3rd ed., US DoD / ERDA, 1977 ([OSTI 6852629](https://www.osti.gov/biblio/6852629)); chapters used: [2, sections 2.03 (fireball size) and 2.127 (breakaway radius)](https://www.fourmilab.ch/etexts/www/effects/eonw_2.pdf), [3, section 3.73 and Figs. 3.73b/c (overpressure, cube-root scaling)](https://www.fourmilab.ch/etexts/www/effects/eonw_3.pdf), [7, sections 7.88 and 7.101 (thermal partition)](https://www.fourmilab.ch/etexts/www/effects/eonw_7.pdf), [9, sections 9.93-9.97 and Table 9.93 (idealized fallout)](https://www.fourmilab.ch/etexts/www/effects/eonw_9.pdf).
- Sublette, C., Nuclear Weapons FAQ, [section 5.6 (scaling constants for blast and burns)](https://nuclearweaponarchive.org/Nwfaq/Nfaq5.html).
- The maximum fireball radius is an assumption of the app, not a Glasstone & Dolan value: it is taken as 2 x the breakaway radius of section 2.127 (110 W^0.4 ft for an air burst, 145 W^0.4 ft for a surface burst). Section 2.03 gives a smaller maximum for 1 Mt (about 0.87 km). The app labels this line as an assumption.

### Resilience index data

- [Open-Meteo Elevation API (Copernicus DEM GLO-90)](https://open-meteo.com/en/docs/elevation-api)
- [Open-Meteo Flood API (Copernicus GloFAS)](https://open-meteo.com/en/docs/flood-api)
- [USGS Earthquake Catalog (FDSN event service)](https://earthquake.usgs.gov/fdsnws/event/1/)
- [OpenStreetMap contributors, via Overpass](https://www.openstreetmap.org/copyright)
- Space weather and carbon monoxide background: [NOAA SWPC: Space Weather Impacts](https://www.swpc.noaa.gov/impacts) (`intl6`), [CDC: Carbon Monoxide Poisoning Basics](https://www.cdc.gov/carbon-monoxide/about/index.html) (`intl4`).

## 3. Community and NGO lists (not official)

These lists come from non-governmental organisations and online communities. They are shown in the app in a separate, labelled group and are never merged with official guidance; where they differ, official guidance takes precedence. Source: `src/data/community.json` (2026-11-29).

| Name | Type | Language | What it adds | Caution | Retrieved |
|---|---|---|---|---|---|
| [American Red Cross: Survival Kit Supplies](https://www.redcross.org/get-help/how-to-prepare-for-emergencies/survival-kit-supplies.html) | NGO | en | Two clear tiers (3-day supply to take along, 2-week supply at home), copies of key documents, current photos of family members, and tailoring the kit to the risks most likely where you live. | Non-governmental organisation, not a government agency. US-centric (gallons, NOAA weather radio, US emergency numbers); check your national official guidance. | 2026-11-29 |
| [Cruz Roja Americana: Esté preparado de acuerdo con la Cruz Roja (hoja informativa)](https://www.redcross.org/content/dam/redcross/get-help/pdfs/142108-Espanol-Be-Red-Cross-Ready-Factsheet-FINAL.pdf) | NGO | es | One-page Spanish checklist that goes beyond supplies: at least one household member trained in CPR/AED, a practised family plan, and taking steps to help your community prepare. | NGO material written for Spanish speakers in the US, not for Spain or Latin America; quantities and phone numbers differ. Check national civil protection guidance. | 2026-11-29 |
| [Croix-Rouge française : Sac d'urgence et trousse de secours](https://www.croix-rouge.fr/sac-durgence-et-trousse-de-secours-croix-rouge-francaise) | NGO | fr | Lists what to add to any emergency bag (usual medication, document copies, cash, spare keys, hygiene items, notepad), plus guides for car, workplace and hiking kits and links to first-aid training. | Primarily a sales page for paid kits (Catakit). Buying a commercial kit is not necessary; a self-assembled kit following official French guidance works just as well. | 2026-11-29 |
| [UFC-Que Choisir : Kit de survie, pas besoin de dépenser des centaines d'euros](https://www.quechoisir.org/actualite-kit-de-survie-pas-besoin-de-depenser-des-centaines-d-euros-n166408/) | NGO | fr | Consumer-association view on cost: a do-it-yourself 72-hour kit instead of expensive commercial kits, with extras such as a child's comfort toy, pet supplies, a backup drive of documents, and storing the kit somewhere easy to reach rather than the attic or cellar. | News article from May 2025, not a maintained checklist; it also covers private bunkers, which households do not need. Cross-check against current official French guidance. | 2026-11-29 |
| [Johanniter-Unfall-Hilfe: Für alle Fälle – Was Sie für den Katastrophenfall zu Hause haben sollten](https://acht.johanniter.de/wp-content/uploads/2025/05/P250072_Katschutz_Broschuere_250520.pdf) | NGO | de | Printable tick-box checklists with quantities for a 10-day stock per person (based on the federal BBK list), plus hygiene, home first-aid and grab-bag lists from an aid organisation that also offers first-aid courses and volunteer roles. | Regional brochure hosted by one local association (the link may change); content largely mirrors the official BBK guide, which takes precedence. | 2026-11-29 |
| [r/preppers wiki (Reddit community)](https://www.reddit.com/r/preppers/wiki/index/) | Community | en | Crowd-sourced FAQ and a 'starting out' path that recommends a balanced, gradual approach tailored to your situation, plus many practical tips from long-time members. | Anonymous, unvetted and US-heavy; quality varies widely. Some threads cover weapons and extreme scenarios, which this app does not relay. Reddit may require a login. | 2026-11-29 |
| [r/EuroPreppers wiki (Reddit community)](https://www.reddit.com/r/EuroPreppers/wiki/index/) | Community | en | European context: metric units, EU-style 72-hour messaging, a starter guide, and member-collected links to each country's official preparedness pages. | Volunteer-moderated and still being built; check every country link against the national authority's own site. Reddit may require a login. | 2026-11-29 |
| [Michał Zalewski: Practical Doomsday (book page with free sample chapters, plus his older free guide)](https://lcamtuf.coredump.cx/prep/) | Community | en | Risk-based thinking that puts common, everyday hardships (job loss, house fires, illness) and financial resilience such as an emergency fund ahead of apocalyptic scenarios. | Commercial book (No Starch Press, 2022); only parts are free. US-centric, and it includes chapters on physical confrontation and firearms that this app does not relay. | 2026-11-29 |

## 4. Research on behaviour in disasters

Source: `src/data/social.json` (2026-11-29). Evidence strength is a judgement by the project based on study design and consistency: strong, moderate, weak or mixed. These findings shape wording and the weights of the social sub-score; they are population-level results, not predictions for any household or street.

Summary: The best-supported finding is that people overwhelmingly cooperate in disasters, and that knowing and relying on neighbours is one of the most protective things a household can do. Social isolation, especially among older, ill or housebound people, is a well-documented risk, so check-in arrangements matter. Widespread looting is rare and context-dependent, although some specific offences such as domestic violence and burglary of evacuated homes can rise in particular events. There is no good evidence that arming a household improves disaster safety, so self-protection should stay a minor, non-violent part of planning, and following evacuation orders always comes before protecting property.

### looting-myth (evidence: strong)

After disasters, widespread looting, panic and lawlessness are much rarer than news coverage and public opinion suggest; most survivors stay calm and act sensibly.

How the app uses it: Baseline assumption of the social sub-score: do not imply that looting or violence is likely. Never use fear of other people as a motivator in copy. Applies mainly to natural and technological disasters in societies with functioning institutions.

- Quarantelli, E. L.; Dynes, R. R. (1977). Response to Social Crisis and Disaster. Annual Review of Sociology 3:23-49. DOI [10.1146/annurev.so.03.080177.000323](https://doi.org/10.1146/annurev.so.03.080177.000323).
- Quarantelli, E. L. (2008). Conventional Beliefs and Counterintuitive Realities. Social Research: An International Quarterly 75(3):873-904. DOI [10.1353/sor.2008.0003](https://doi.org/10.1353/sor.2008.0003).
- Tierney, K.; Bevc, C.; Kuligowski, E. (2006). Metaphors Matter: Disaster Myths, Media Frames, and Their Consequences in Hurricane Katrina. The ANNALS of the American Academy of Political and Social Science 604(1):57-81. DOI [10.1177/0002716205285589](https://doi.org/10.1177/0002716205285589).
- Fischer, H. W. (2008). Response to Disaster: Fact Versus Fiction and Its Perpetuation (3rd ed.). University Press of America (book). DOI [10.5040/9780761892151](https://doi.org/10.5040/9780761892151). Not peer-reviewed.
- Nogami, T.; Yoshida, F. (2014). Disaster myths after the Great East Japan Disaster and the effects of information sources on belief in such myths. Disasters 38(s2). DOI [10.1111/disa.12073](https://doi.org/10.1111/disa.12073).
- Clarke, L. (2002). Panic: Myth or Reality? Contexts 1(3):21-26. DOI [10.1525/ctx.2002.1.3.21](https://doi.org/10.1525/ctx.2002.1.3.21).

### looting-conditions (evidence: moderate)

Looting does occur in some catastrophes, mostly where deep inequality, existing crime and weak or distrusted policing come together, and it has mainly targeted shops rather than private homes.

How the app uses it: Optional context only, never a score driver. If the topic is shown, frame it as rare and context-dependent, and pair it with the message that private citizens should not take the law into their own hands. Evidence is largely case studies (St. Croix after Hurricane Hugo, New Orleans after Katrina).

- Quarantelli, E. L. (2007). The Myth and the Realities: Keeping the 'Looting' Myth in Perspective. Natural Hazards Observer 31(4) (practitioner newsletter, not peer-reviewed). [Link](https://hazards.colorado.edu/uploads/observer/2007/mar07/mar07.pdf). Not peer-reviewed.
- Frailing, K. (2007). The Myth of a Disaster Myth: Potential Looting Should Be Part of Disaster Plans. Natural Hazards Observer 31(4) (practitioner newsletter, not peer-reviewed). [Link](https://hazards.colorado.edu/uploads/observer/2007/mar07/mar07.pdf). Not peer-reviewed.
- Rodríguez, H.; Trainor, J.; Quarantelli, E. L. (2006). Rising to the Challenges of a Catastrophe: The Emergent and Prosocial Behavior following Hurricane Katrina. The ANNALS of the American Academy of Political and Social Science 604(1):82-101. DOI [10.1177/0002716205284677](https://doi.org/10.1177/0002716205284677).

### prosocial-emergence (evidence: strong)

In emergencies people mostly help one another: shared danger creates a sense of 'us' that drives mutual aid, even among strangers, and selfish behaviour is uncommon.

How the app uses it: Justifies making cohesion the largest weight in the social sub-score and framing neighbours as a resource, not a threat. Suggest concrete cooperative actions (agree a check-in with neighbours, share skills and tools).

- Drury, J.; Cocking, C.; Reicher, S. (2009). Everyone for themselves? A comparative study of crowd solidarity among emergency survivors. British Journal of Social Psychology 48(3):487-506. DOI [10.1348/014466608X357893](https://doi.org/10.1348/014466608X357893).
- Drury, J.; Cocking, C.; Reicher, S. (2009). The Nature of Collective Resilience: Survivor Reactions to the 2005 London Bombings. International Journal of Mass Emergencies & Disasters 27(1):66-95. DOI [10.1177/028072700902700104](https://doi.org/10.1177/028072700902700104).
- Drury, J. (2018). The role of social identity processes in mass emergency behaviour: An integrative review. European Review of Social Psychology 29(1):38-81. DOI [10.1080/10463283.2018.1471948](https://doi.org/10.1080/10463283.2018.1471948).
- Rodríguez, H.; Trainor, J.; Quarantelli, E. L. (2006). Rising to the Challenges of a Catastrophe: The Emergent and Prosocial Behavior following Hurricane Katrina. The ANNALS of the American Academy of Political and Social Science 604(1):82-101. DOI [10.1177/0002716205284677](https://doi.org/10.1177/0002716205284677).
- Solnit, R. (2009). A Paradise Built in Hell: The Extraordinary Communities That Arise in Disaster. Viking (non-fiction book, not peer-reviewed), ISBN 978-0-670-02107-9. [Link](https://openlibrary.org/works/OL24215594W). Not peer-reviewed.

### social-capital-recovery (evidence: moderate)

Communities with stronger social ties and mutual trust tend to have fewer deaths and recover faster after disasters.

How the app uses it: Supports the cohesion weight: reward knowing neighbours, local group membership and agreed mutual-help arrangements. Evidence is observational and uses proxies for social capital (correlation, not proven cause), and close-knit groups can also exclude outsiders, so keep the wording modest.

- Aldrich, D. P. (2012). Building Resilience: Social Capital in Post-Disaster Recovery. University of Chicago Press (academic monograph). DOI [10.7208/chicago/9780226012896.001.0001](https://doi.org/10.7208/chicago/9780226012896.001.0001). Not peer-reviewed.
- Aldrich, D. P.; Meyer, M. A. (2015). Social Capital and Community Resilience. American Behavioral Scientist 59(2):254-269 (online first 2014). DOI [10.1177/0002764214550299](https://doi.org/10.1177/0002764214550299).
- Aldrich, D. P.; Sawada, Y. (2015). The physical and social determinants of mortality in the 3.11 tsunami. Social Science & Medicine 124:66-75. DOI [10.1016/j.socscimed.2014.11.025](https://doi.org/10.1016/j.socscimed.2014.11.025).

### isolation-mortality (evidence: moderate)

Social isolation raises the risk of dying in disasters such as heat waves: in Chicago in 1995, living alone and not leaving home daily increased risk, while friends nearby and group activities were protective.

How the app uses it: Add a check-in item ('someone will check on me / I check on someone') with high weight inside cohesion. Flag households with members living alone, bedridden or unable to self-care for a buddy arrangement. Evidence comes from one well-designed case-control study plus a sociological monograph, specific to heat.

- Semenza, J. C.; Rubin, C. H.; Falter, K. H.; Selanikio, J. D.; Flanders, W. D.; Howe, H. L.; Wilhelm, J. L. (1996). Heat-Related Deaths during the July 1995 Heat Wave in Chicago. New England Journal of Medicine 335(2):84-90. DOI [10.1056/NEJM199607113350203](https://doi.org/10.1056/NEJM199607113350203).
- Klinenberg, E. (2002). Heat Wave: A Social Autopsy of Disaster in Chicago. University of Chicago Press (academic monograph). DOI [10.7208/chicago/9780226026718.001.0001](https://doi.org/10.7208/chicago/9780226026718.001.0001). Not peer-reviewed.

### urban-rural-mixed (evidence: mixed)

Neither cities nor rural areas are simply safer: resilience depends on local conditions, with urban resilience relying more on economic resources and rural resilience more on community ties.

How the app uses it: Do not apply a blanket urban or rural bonus or penalty. Ask about concrete local factors instead (distance to help, neighbours known, transport). The indicators are US county-level and not validated for individual households or for Europe.

- Cutter, S. L.; Boruff, B. J.; Shirley, W. L. (2003). Social Vulnerability to Environmental Hazards. Social Science Quarterly 84(2):242-261. DOI [10.1111/1540-6237.8402002](https://doi.org/10.1111/1540-6237.8402002).
- Cutter, S. L.; Burton, C. G.; Emrich, C. T. (2010). Disaster Resilience Indicators for Benchmarking Baseline Conditions. Journal of Homeland Security and Emergency Management 7(1). DOI [10.2202/1547-7355.1732](https://doi.org/10.2202/1547-7355.1732).
- Cutter, S. L.; Ash, K. D.; Emrich, C. T. (2014). The geographies of community disaster resilience. Global Environmental Change 29:65-77. DOI [10.1016/j.gloenvcha.2014.08.005](https://doi.org/10.1016/j.gloenvcha.2014.08.005).
- Cutter, S. L.; Ash, K. D.; Emrich, C. T. (2016). Urban-Rural Differences in Disaster Resilience. Annals of the American Association of Geographers 106(6):1236-1252. DOI [10.1080/24694452.2016.1194740](https://doi.org/10.1080/24694452.2016.1194740).

### crime-after-disasters-mixed (evidence: mixed)

Overall reported crime often stays flat or falls after natural disasters, but some offences, notably domestic violence and burglary of evacuated or damaged homes, can rise in particular events.

How the app uses it: Supports two benign actions: lock up and secure the home when evacuating, and include a domestic-violence helpline and a safe contact in the plan. Results vary by hazard type, place and time window; do not present crime as a general disaster risk.

- Zahran, S.; O'Connor Shelley, T.; Peek, L.; Brody, S. D. (2009). Natural Disasters and Social Order: Modeling Crime Outcomes in Florida. International Journal of Mass Emergencies & Disasters 27(1):26-52. DOI [10.1177/028072700902700102](https://doi.org/10.1177/028072700902700102).
- Leitner, M.; Helbich, M. (2011). The Impact of Hurricanes on Crime: A Spatio-Temporal Analysis in the City of Houston, Texas. Cartography and Geographic Information Science 38(2):213-221. DOI [10.1559/15230406382213](https://doi.org/10.1559/15230406382213).
- Frailing, K.; Zawisza, T.; Harper, D. W. (2020). Whirlwinds and Break-Ins: Evidence Linking a New Orleans Tornado to Residential Burglary. Journal of Crime and Justice 44(1):119-130. DOI [10.1080/0735648x.2020.1782249](https://doi.org/10.1080/0735648x.2020.1782249).
- Delos Santos, C.; Boyle, E.; Jevtić, P.; Gall, M. (2025). Effects of Natural Hazards on Spatio-Temporal Patterns of (Violent) Crime in the United States. American Journal of Criminal Justice 50(4):585-615. DOI [10.1007/s12103-025-09805-y](https://doi.org/10.1007/s12103-025-09805-y).

### self-protection-weak (evidence: weak)

There is no good evidence that arming a household makes it safer in a disaster; during the 2020 pandemic, surges in gun buying were not linked to less violence and may have added to domestic-violence shootings.

How the app uses it: Keep the self-protection factor minor (at most 10% of the social sub-score) and limit it to non-violent basics (locks, lighting, securing the home before evacuating, knowing emergency numbers). The app must not give weapon advice. The only direct study is from the pandemic, not a natural disaster, and its estimates were sensitive to model choice.

- Schleimer, J. P.; McCort, C. D.; Shev, A. B.; Pear, V. A.; Tomsich, E.; De Biasi, A.; Buggs, S.; Laqueur, H. S.; Wintemute, G. J. (2021). Firearm purchasing and firearm violence during the coronavirus pandemic in the United States: a cross-sectional study. Injury Epidemiology 8(1). DOI [10.1186/s40621-021-00339-5](https://doi.org/10.1186/s40621-021-00339-5).
- Frailing, K. (2007). The Myth of a Disaster Myth: Potential Looting Should Be Part of Disaster Plans. Natural Hazards Observer 31(4) (practitioner newsletter, not peer-reviewed). [Link](https://hazards.colorado.edu/uploads/observer/2007/mar07/mar07.pdf). Not peer-reviewed.

### myths-cause-harm (evidence: moderate)

Exaggerated fear of looting and panic can itself cause harm, for example when people stay behind to guard property or when responders shift from rescue to policing.

How the app uses it: Copy rule: always prioritise following evacuation orders over protecting property. Avoid sensational language about crime in all languages.

- Tierney, K.; Bevc, C.; Kuligowski, E. (2006). Metaphors Matter: Disaster Myths, Media Frames, and Their Consequences in Hurricane Katrina. The ANNALS of the American Academy of Political and Social Science 604(1):57-81. DOI [10.1177/0002716205285589](https://doi.org/10.1177/0002716205285589).
- Fischer, H. W. (2008). Response to Disaster: Fact Versus Fiction and Its Perpetuation (3rd ed.). University Press of America (book). DOI [10.5040/9780761892151](https://doi.org/10.5040/9780761892151). Not peer-reviewed.

### preparedness-behaviour (evidence: moderate)

Whether households prepare depends on prior disaster experience, trust in authorities, dependants and demographics, and many people intend to prepare but have not started.

How the app uses it: Design for small first steps and progress rather than shame. Tailor prompts for households with dependants. FEMA survey figures are self-reported, US-only and not peer-reviewed.

- Kohn, S.; Lipkowitz Eaton, J.; Feroz, S.; Bainbridge, A. A.; Hoolachan, J.; Barnett, D. J. (2012). Personal Disaster Preparedness: An Integrative Review of the Literature. Disaster Medicine and Public Health Preparedness 6(3):217-231. DOI [10.1001/dmp.2012.47](https://doi.org/10.1001/dmp.2012.47).
- FEMA (U.S. Federal Emergency Management Agency) (2023). National Household Survey on Disaster Preparedness (annual since 2013; OpenFEMA data set). Government survey (grey literature). [Link](https://www.fema.gov/about/openfema/data-sets/national-household-survey). Not peer-reviewed.

### Caveats shown in the app

- Research consistently finds that after disasters most people help each other; widespread looting is much rarer than news coverage suggests.
- Where looting has happened, it was tied to specific local conditions and mostly targeted shops, not homes.
- Some offences, such as domestic violence and burglary of evacuated homes, can increase after certain disasters: keep a safe contact and a helpline number in your plan, and lock up when you leave.
- Never stay behind to guard property when the authorities order an evacuation.
- This app does not give advice on weapons; there is no good evidence that arming a household improves safety in a disaster.
- This score is a rough planning aid based on population-level research, not a prediction for your street or neighbourhood.

## 5. APIs and map layers

Source: `src/data/apis.json`, verified 2026-11-29. Every endpoint was requested live on that date with a browser-like `Origin` header. Status: direct = works from the browser without a key; proxy = the provider sends no CORS header, so the browser needs your own CORS proxy; key = needs your own free key; failed = unreachable or unusable in the test. Not every tested endpoint is used by the app; see section 8 for those that were dropped.

| Provider and API | Endpoint (base) | Status | CORS | Used by the app | Licence / terms | Attribution | Tested |
|---|---|---|---|---|---|---|---|
| OpenStreetMap standard raster tiles (OSM Foundation) | `https://tile.openstreetmap.org/` | direct | yes | yes | [ODbL 1.0 (data); tiles CC BY-SA 2.0 style](https://operations.osmfoundation.org/policies/tiles/) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Nominatim search (OSM Foundation) | `https://nominatim.openstreetmap.org/search` | direct | yes | yes | [ODbL 1.0](https://operations.osmfoundation.org/policies/nominatim/) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Nominatim reverse (OSM Foundation) | `https://nominatim.openstreetmap.org/reverse` | direct | yes | yes | [ODbL 1.0](https://operations.osmfoundation.org/policies/nominatim/) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Photon geocoder (komoot) | `https://photon.komoot.io/api/` | direct | yes | tested only | [ODbL 1.0 (OSM data)](https://photon.komoot.io/) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright); geocoding by Photon/komoot | 2026-11-29 |
| Open-Meteo geocoding | `https://geocoding-api.open-meteo.com/v1/search` | direct | yes | tested only | [CC BY 4.0 (GeoNames based)](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/; GeoNames | 2026-11-29 |
| Open-Meteo forecast (incl. pressure-level wind) | `https://api.open-meteo.com/v1/forecast` | direct (rate-limited in test) | yes | yes | [CC BY 4.0](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/ | 2026-11-29 |
| Open-Meteo historical forecast API | `https://historical-forecast-api.open-meteo.com/v1/forecast` | direct | yes | tested only | [CC BY 4.0](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/ | 2026-11-29 |
| Open-Meteo ensemble | `https://ensemble-api.open-meteo.com/v1/ensemble` | direct | yes | tested only | [CC BY 4.0](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/ | 2026-11-29 |
| Bright Sky weather (DWD) (Bright Sky (open source) / Deutscher Wetterdienst) | `https://api.brightsky.dev/weather` | direct | yes | tested only | [DWD open data: CC BY 4.0](https://brightsky.dev/docs/) | Quelle: Deutscher Wetterdienst (via Bright Sky), CC BY 4.0 | 2026-11-29 |
| Bright Sky current weather (DWD) (Bright Sky / DWD) | `https://api.brightsky.dev/current_weather` | direct | yes | tested only | [DWD open data: CC BY 4.0](https://brightsky.dev/docs/) | Quelle: Deutscher Wetterdienst (via Bright Sky), CC BY 4.0 | 2026-11-29 |
| Open-Meteo marine | `https://marine-api.open-meteo.com/v1/marine` | direct | yes | tested only | [CC BY 4.0](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/ | 2026-11-29 |
| Open-Meteo air quality (CAMS) (Open-Meteo / Copernicus CAMS) | `https://air-quality-api.open-meteo.com/v1/air-quality` | direct | yes | yes | [CC BY 4.0 (contains Copernicus CAMS data)](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/; Generated using Copernicus Atmosphere Monitoring Service information | 2026-11-29 |
| Open-Meteo elevation (Copernicus DEM 90 m) | `https://api.open-meteo.com/v1/elevation` | direct | yes | yes | [CC BY 4.0 (Copernicus DEM GLO-90)](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/; Copernicus DEM | 2026-11-29 |
| Open-Meteo flood (GloFAS river discharge) (Open-Meteo / Copernicus GloFAS) | `https://flood-api.open-meteo.com/v1/flood` | direct | yes | yes | [CC BY 4.0 (GloFAS, Copernicus EMS)](https://open-meteo.com/en/terms) | Weather data by Open-Meteo.com (CC BY 4.0), link https://open-meteo.com/; Copernicus Emergency Management Service GloFAS | 2026-11-29 |
| NOAA NWS active alerts by point (US National Weather Service) | `https://api.weather.gov/alerts/active` | direct | yes | yes | [US Government work, public domain](https://www.weather.gov/documentation/services-web-api) | Source: NOAA National Weather Service | 2026-11-29 |
| Bright Sky DWD warnings by point (Bright Sky / DWD) | `https://api.brightsky.dev/alerts` | direct | yes | yes | [DWD open data: CC BY 4.0](https://brightsky.dev/docs/) | Quelle: Deutscher Wetterdienst (via Bright Sky), CC BY 4.0 | 2026-11-29 |
| BBK NINA MoWaS civil-protection warnings (Bundesamt fuer Bevoelkerungsschutz und Katastrophenhilfe (BBK)) | `https://warnung.bund.de/api31/` | proxy | no | yes | [No explicit open licence stated; official public warnings (BBK)](https://nina.api.bund.dev/) | Quelle: BBK, Warn-App NINA (warnung.bund.de) | 2026-11-29 |
| MeteoAlarm legacy Atom per country (EUMETNET MeteoAlarm) | `https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-` | proxy | no | yes | [Warnings (c) respective national met services; redistribution per MeteoAlarm terms](https://meteoalarm.org/en/live/page/terms-and-conditions) | Source: MeteoAlarm (EUMETNET) and national meteorological service | 2026-11-29 |
| MeteoAlarm JSON warnings API per country (EUMETNET MeteoAlarm) | `https://feeds.meteoalarm.org/api/v1/warnings/feeds-` | proxy | no | tested only | [per MeteoAlarm terms (national met services)](https://meteoalarm.org/en/live/page/terms-and-conditions) | Source: MeteoAlarm (EUMETNET) | 2026-11-29 |
| NOAA NHC CurrentStorms.json (NOAA National Hurricane Center) | `https://www.nhc.noaa.gov/CurrentStorms.json` | proxy | no | tested only | [US Government work, public domain](https://www.nhc.noaa.gov/aboutrss.shtml) | Source: NOAA National Hurricane Center | 2026-11-29 |
| NOAA NHC tropical weather ArcGIS MapServer (NOAA NWS mapservices) | `https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer/` | direct | yes | yes | [US Government work, public domain](https://www.weather.gov/disclaimer) | Source: NOAA NHC / NWS | 2026-11-29 |
| NOAA PTWC tsunami Atom (PHEB) (NOAA Pacific Tsunami Warning Center) | `https://www.tsunami.gov/events/xml/PHEBAtom.xml` | proxy | no | yes | [US Government work, public domain](https://www.tsunami.gov/?page=product_list) | Source: NOAA/NWS Tsunami Warning Centers (tsunami.gov) | 2026-11-29 |
| NOAA NTWC tsunami Atom (PAAQ) (NOAA National Tsunami Warning Center) | `https://www.tsunami.gov/events/xml/PAAQAtom.xml` | proxy | no | yes | [US Government work, public domain](https://www.tsunami.gov/?page=product_list) | Source: NOAA/NWS Tsunami Warning Centers (tsunami.gov) | 2026-11-29 |
| NOAA PTWC tsunami CAP | `https://www.tsunami.gov/events/xml/PHEBCAP.xml` | proxy | no | tested only | [US Government work, public domain](https://www.tsunami.gov/?page=product_list) | Source: NOAA/NWS Tsunami Warning Centers | 2026-11-29 |
| GDACS event list (MAP, GeoJSON) (GDACS (EC JRC / UN OCHA)) | `https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP` | direct | yes | yes | [Free use; disclaimer: not for decisions without confirmation (no explicit licence)](https://www.gdacs.org/About/termofuse.aspx) | Source: GDACS (Global Disaster Alert and Coordination System) | 2026-11-29 |
| GDACS event search (filtered) | `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH` | direct | yes | tested only | [as GDACS terms](https://www.gdacs.org/About/termofuse.aspx) | Source: GDACS | 2026-11-29 |
| NASA EONET v3 events (NASA Earth Observatory) | `https://eonet.gsfc.nasa.gov/api/v3/events` | direct | yes | yes | [NASA open data (no copyright, credit requested)](https://eonet.gsfc.nasa.gov/docs/v3) | Source: NASA EONET | 2026-11-29 |
| NOAA SWPC planetary K-index (observed, 3-hourly) | `https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json` | direct | yes | yes | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA SWPC Kp forecast | `https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json` | direct | yes | tested only | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA SWPC estimated Kp 1-minute | `https://services.swpc.noaa.gov/json/planetary_k_index_1m.json` | direct | yes | tested only | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA SWPC 3-day forecast (text) | `https://services.swpc.noaa.gov/text/3-day-forecast.txt` | direct | yes | tested only | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA SWPC GOES X-ray flux (1 day) | `https://services.swpc.noaa.gov/json/goes/primary/xrays-1-day.json` | direct | yes | tested only | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA space weather scales (R/S/G) (NOAA SWPC) | `https://services.swpc.noaa.gov/products/noaa-scales.json` | direct | yes | yes | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA OVATION aurora nowcast (NOAA SWPC) | `https://services.swpc.noaa.gov/json/ovation_aurora_latest.json` | direct | yes | yes | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NOAA SWPC alerts/warnings/watches | `https://services.swpc.noaa.gov/products/alerts.json` | direct | yes | yes | [US Government work, public domain](https://www.swpc.noaa.gov/) | Source: NOAA Space Weather Prediction Center | 2026-11-29 |
| NASA DONKI notifications (NASA CCMC via api.nasa.gov) | `https://api.nasa.gov/DONKI/notifications` | key | yes | yes | [NASA open data](https://api.nasa.gov/) | Source: NASA CCMC DONKI | 2026-11-29 |
| NASA DONKI CME (NASA CCMC via api.nasa.gov) | `https://api.nasa.gov/DONKI/CME` | key | yes | tested only | [NASA open data](https://api.nasa.gov/) | Source: NASA CCMC DONKI | 2026-11-29 |
| USGS earthquake summary GeoJSON feeds (USGS Earthquake Hazards Program) | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/` | direct | yes | yes | [US Government work, public domain](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) | Source: U.S. Geological Survey | 2026-11-29 |
| USGS FDSN event query (radius) | `https://earthquake.usgs.gov/fdsnws/event/1/query` | direct | yes | yes | [US Government work, public domain](https://earthquake.usgs.gov/fdsnws/event/1/) | Source: U.S. Geological Survey | 2026-11-29 |
| Smithsonian GVP Holocene volcanoes WMS (Smithsonian Global Volcanism Program) | `https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows` | direct | no | yes | [Smithsonian GVP data, citation required (Global Volcanism Program, Volcanoes of the World v5)](https://volcano.si.edu/) | Global Volcanism Program, Smithsonian Institution – Volcanoes of the World (v. 5) | 2026-11-29 |
| Smithsonian GVP volcanoes WFS (GeoJSON) | `https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows` | proxy | no | yes | [Smithsonian GVP, citation required](https://volcano.si.edu/) | Global Volcanism Program, Smithsonian Institution | 2026-11-29 |
| Smithsonian/USGS Weekly Volcanic Activity Report RSS (Smithsonian GVP) | `https://volcano.si.edu/news/WeeklyVolcanoRSS.xml` | proxy | no | tested only | [Smithsonian GVP, citation required](https://volcano.si.edu/) | Smithsonian/USGS Weekly Volcanic Activity Report | 2026-11-29 |
| USGS HANS elevated volcanoes (USGS Volcano Hazards Program) | `https://volcanoes.usgs.gov/hans-public/api/volcano/getElevatedVolcanoes` | direct | yes | yes | [US Government work, public domain](https://volcanoes.usgs.gov/hans-public/api/) | Source: USGS Volcano Hazards Program | 2026-11-29 |
| EFFIS (Copernicus) fire WMS (European Forest Fire Information System (EC JRC)) | `https://maps.effis.emergency.copernicus.eu/effis` | direct | yes | yes | [EFFIS data: free use with attribution (Copernicus EMS)](https://effis.jrc.ec.europa.eu/about-effis/data-license) | (c) European Union, Copernicus EMS - EFFIS | 2026-11-29 |
| NASA FIRMS active fire area API (NASA LANCE FIRMS) | `https://firms.modaps.eosdis.nasa.gov/api/area/csv/` | key | no | yes | [NASA open data, citation requested](https://firms.modaps.eosdis.nasa.gov/api/map_key/) | NASA FIRMS (LANCE), VIIRS/MODIS active fire data | 2026-11-29 |
| BfS ODL gamma dose rate (Germany) WFS (Bundesamt fuer Strahlenschutz (BfS)) | `https://www.imis.bfs.de/ogc/opendata/ows` | direct | yes | yes | [Datenlizenz Deutschland - Namensnennung 2.0 (dl-de/by-2-0) per BfS opendata service](https://www.imis.bfs.de/geoportal/) | Datenquelle: Bundesamt für Strahlenschutz (BfS), ODL-Messnetz; Datenlizenz Deutschland – Namensnennung – Version 2.0 (dl-de/by-2-0) | 2026-11-29 |
| Safecast measurements API | `https://api.safecast.org/measurements.json` | proxy | no | yes | [CC0 (data)](https://safecast.org/data/) | Data: Safecast (CC0) | 2026-11-29 |
| EURDEP (EC JRC REMon) public map (EC Joint Research Centre) | `https://remap.jrc.ec.europa.eu/Simple.aspx` | failed | no | tested only | [Data copyright of national providers; not reusable without prior written agreement (REMap consent page)](https://remap.jrc.ec.europa.eu/Consent/Simple.aspx) | n/a | 2026-11-29 |
| PEGELONLINE river gauges (Germany federal waterways) (WSV (Wasserstrassen- und Schifffahrtsverwaltung des Bundes)) | `https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations.json` | direct | yes | yes | [DL-DE->Zero-2.0](https://www.pegelonline.wsv.de/webservice/guideRestapi) | Datenquelle: WSV, PEGELONLINE (attribution optional under DL-DE Zero) | 2026-11-29 |
| USGS Water Services instantaneous values (legacy NWIS) | `https://waterservices.usgs.gov/nwis/iv/` | direct | yes | tested only | [US Government work, public domain](https://waterservices.usgs.gov/) | Source: U.S. Geological Survey | 2026-11-29 |
| USGS Water Data OGC API (latest-continuous) | `https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items` | direct | yes | yes | [US Government work, public domain](https://api.waterdata.usgs.gov/docs/) | Source: U.S. Geological Survey | 2026-11-29 |
| UK Environment Agency flood warnings (Environment Agency (England)) | `https://environment.data.gov.uk/flood-monitoring/id/floods` | direct | yes | yes | [Open Government Licence v3](https://environment.data.gov.uk/flood-monitoring/doc/reference) | This uses Environment Agency flood and river level data from the real-time data API (Beta). Contains public sector information licensed under the Open Government Licence v3.0. | 2026-11-29 |
| UK Environment Agency monitoring stations/levels (Environment Agency (England)) | `https://environment.data.gov.uk/flood-monitoring/id/stations` | direct | yes | yes | [Open Government Licence v3](https://environment.data.gov.uk/flood-monitoring/doc/reference) | This uses Environment Agency flood and river level data from the real-time data API (Beta). Contains public sector information licensed under the Open Government Licence v3.0. | 2026-11-29 |
| Hub'Eau hydrometrie real-time observations (France) (OFB / BRGM (Hub'Eau)) | `https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr` | direct | yes | yes | [Licence Ouverte / Etalab 2.0](https://hubeau.eaufrance.fr/page/api-hydrometrie) | Source: Hub'Eau (eaufrance), donnees Vigicrues/SCHAPI | 2026-11-29 |
| Overpass API mirror (VK maps.mail.ru) (VK / Mail.ru (community mirror)) | `https://maps.mail.ru/osm/tools/overpass/api/interpreter` | direct | yes | yes | [ODbL 1.0 (OSM data)](https://wiki.openstreetmap.org/wiki/Overpass_API) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Overpass API mirror (private.coffee) (private.coffee (community)) | `https://overpass.private.coffee/api/interpreter` | direct | yes | yes | [ODbL 1.0](https://wiki.openstreetmap.org/wiki/Overpass_API) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Overpass API main instance (overpass-api.de) (FOSSGIS / overpass-api.de) | `https://overpass-api.de/api/interpreter` | failed | unknown | yes | [ODbL 1.0](https://wiki.openstreetmap.org/wiki/Overpass_API) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Overpass API mirror (kumi.systems) (Kumi Systems) | `https://overpass.kumi.systems/api/interpreter` | failed | unknown | tested only | [ODbL 1.0](https://wiki.openstreetmap.org/wiki/Overpass_API) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Overpass military query (around radius) (OSM via Overpass mirrors) | POST to the selected Overpass mirror | direct | yes | yes | [ODbL 1.0](https://wiki.openstreetmap.org/wiki/Overpass_API) | (c) OpenStreetMap contributors (link https://www.openstreetmap.org/copyright) | 2026-11-29 |
| Wikidata SPARQL military installations by country (Wikimedia Foundation (WDQS)) | `https://query.wikidata.org/sparql` | direct | yes | yes | [CC0 1.0 (Wikidata)](https://www.wikidata.org/wiki/Wikidata:Licensing) | Data from Wikidata (CC0) | 2026-11-29 |
| GBIF occurrence search | `https://api.gbif.org/v1/occurrence/search` | direct | yes | yes | [Per-record CC0 / CC BY / CC BY-NC (field 'license')](https://www.gbif.org/terms) | GBIF.org occurrence data; cite dataset per record | 2026-11-29 |
| iNaturalist API v1 observations | `https://api.inaturalist.org/v1/observations` | direct | yes | yes | [Per-observation licence (license_code); photos separately licensed](https://www.inaturalist.org/pages/api+reference) | Observations from iNaturalist.org; credit observer per licence | 2026-11-29 |
| Open Food Facts product API v2 | `https://world.openfoodfacts.org/api/v2/product/` | direct | yes | yes | [ODbL 1.0 (database); product images CC BY-SA](https://world.openfoodfacts.org/terms-of-use) | Product data from Open Food Facts (ODbL) | 2026-11-29 |

Open Food Facts (last row) is not a map layer: it is used by the barcode lookup and receives only the barcode number, after you allow it.

Your own AI endpoint is not listed in `apis.json`: OpenAI-compatible chat completions (default `https://api.openai.com/v1/chat/completions`) or Anthropic Messages (default `https://api.anthropic.com/v1/messages`). It receives only the previewed payload after you confirm each request.

## 6. News and warning feeds

Source: `src/data/feeds.json`, verified 2026-11-29. The app shows headline, source, time and a link to the original only, never the full article. Official feeds are public authorities and international agencies; media feeds are newsrooms. Media headlines are for private, non-commercial use under each provider's terms.

| Feed | Format | Official or media | Language | Status | Terms (summary) | Tested |
|---|---|---|---|---|---|---|
| [GDACS all alerts RSS](https://www.gdacs.org/xml/rss.xml) | RSS | official | en | proxy | [Free public alert feed; disclaimer: automated, confirm with local authorities.](https://www.gdacs.org/About/termofuse.aspx) | 2026-11-29 |
| [GDACS current events (JSON API)](https://www.gdacs.org/gdacsapi/api/events/geteventlist/events4app) | GeoJSON | official | en | direct | [As GDACS terms (free, disclaimer).](https://www.gdacs.org/About/termofuse.aspx) | 2026-11-29 |
| [NOAA NWS active alerts Atom (by state)](https://api.weather.gov/alerts/active.atom) | Atom | official | en | direct | [US public domain.](https://www.weather.gov/disclaimer) | 2026-11-29 |
| [NOAA SWPC space weather alerts](https://services.swpc.noaa.gov/products/alerts.json) | JSON | official | en | direct | [US public domain.](https://www.swpc.noaa.gov/) | 2026-11-29 |
| [USGS significant earthquakes (week) Atom](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.atom) | Atom | official | en | direct | [US public domain.](https://earthquake.usgs.gov/earthquakes/feed/v1.0/atom.php) | 2026-11-29 |
| [MeteoAlarm warnings Atom (per country)](https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-) | Atom | official | en | proxy | [Warnings of national met services aggregated by EUMETNET; redistribution per MeteoAlarm terms, attribute MeteoAlarm + NMS.](https://meteoalarm.org/en/live/page/terms-and-conditions) | endpoint tested 2026-11-29, see section 5 |
| [UK Met Office weather warnings (UK)](https://www.metoffice.gov.uk/public/data/PWSCache/WarningsRSS/Region/UK) | Atom | official | en | proxy | [Crown copyright; Met Office warnings may be displayed with attribution and link back; no alteration of warning text.](https://www.metoffice.gov.uk/about-us/legal) | 2026-11-29 |
| [DWD warnings via Bright Sky (point)](https://api.brightsky.dev/alerts) | JSON | official | de | direct | [DWD open data CC BY 4.0.](https://brightsky.dev/docs/) | 2026-11-29 |
| [BBK NINA MoWaS warnings (map data)](https://warnung.bund.de/api31/mowas/mapData.json) | JSON | official | de | proxy | [Official BBK warnings, no explicit API licence; community-documented API (bund.dev).](https://nina.api.bund.dev/) | 2026-11-29 |
| [BBK NINA dashboard per region (ARS)](https://warnung.bund.de/api31/dashboard/) | JSON | official | de | proxy | [As NINA.](https://nina.api.bund.dev/) | 2026-11-29 |
| [ReliefWeb latest updates RSS](https://reliefweb.int/updates/rss.xml) | RSS | official | en | proxy | [ReliefWeb content: headlines/links reusable; individual reports copyright of their sources.](https://reliefweb.int/terms-conditions) | 2026-11-29 |
| [ReliefWeb disasters RSS](https://reliefweb.int/disasters/rss.xml) | RSS | official | en | proxy | [As ReliefWeb.](https://reliefweb.int/terms-conditions) | 2026-11-29 |
| [ReliefWeb API v2 reports](https://api.reliefweb.int/v2/reports) | JSON | official | en | failed | [Requires a pre-approved appname (403 'not an approved appname' for unregistered). v1 decommissioned (410).](https://apidoc.reliefweb.int/) | 2026-11-29 |
| [WHO Disease Outbreak News (API)](https://www.who.int/api/news/diseaseoutbreaknews?sf_culture=en&$orderby=PublicationDateAndTime%20desc&$top=20) | JSON | official | en | direct | [WHO content (c) WHO; headlines with link back for non-commercial information use acceptable; no modification.](https://www.who.int/about/policies/publishing/copyright) | 2026-11-29 |
| [WHO news RSS (English)](https://www.who.int/rss-feeds/news-english.xml) | RSS | official | en | direct | [As WHO copyright policy.](https://www.who.int/about/policies/publishing/copyright) | 2026-11-29 |
| [ECDC news/threat reports RSS](https://www.ecdc.europa.eu/en/taxonomy/term/1307/feed) | RSS | official | en | proxy | [(c) ECDC; reuse authorised with source acknowledgement.](https://www.ecdc.europa.eu/en/copyright) | 2026-11-29 |
| [Copernicus EMS rapid mapping activations](https://rapidmapping.emergency.copernicus.eu/backend/dashboard-api/public-activations-info/?limit=5) | JSON | official | en | proxy | [Copernicus EMS products free and open (Copernicus data policy), attribute (c) European Union.](https://emergency.copernicus.eu/) | 2026-11-29 |
| [EU ERCC ECHO Flash / Daily Map](https://erccportal.jrc.ec.europa.eu/API/ERCC/EchoFlash/GetPagedItems?Page=1&PageSize=5) | JSON | official | en | failed | [EC content, reuse with attribution (Commission Decision 2011/833/EU).](https://erccportal.jrc.ec.europa.eu/) | 2026-11-29 |
| [FEMA news releases RSS](https://www.fema.gov/feeds/news.rss) | RSS | official | en | failed | [US public domain.](https://www.fema.gov/about/news-multimedia/rss) | 2026-11-29 |
| [NOAA PTWC tsunami messages Atom](https://www.tsunami.gov/events/xml/PHEBAtom.xml) | Atom | official | en | proxy | [US public domain.](https://www.tsunami.gov/?page=product_list) | 2026-11-29 |
| [tagesschau API news (Inland)](https://www.tagesschau.de/api2u/news/) | JSON | media | de | direct | [Private, non-commercial use only; publication not allowed (except CC-licensed items); max 60 requests/hour (bund.dev docs).](https://www.tagesschau.de/infoservices/rssfeeds) | 2026-11-29 |
| [tagesschau.de RSS (all)](https://www.tagesschau.de/index~rss2.xml) | RSS | media | de | direct | [Private, non-commercial use only; publication not allowed (except CC-licensed items); max 60 requests/hour (bund.dev docs).](https://www.tagesschau.de/infoservices/rssfeeds) | 2026-11-29 |
| [BBC News World RSS](https://feeds.bbci.co.uk/news/world/rss.xml) | RSS | media | en | proxy | [BBC encourages use of its news feeds on websites provided proper format and attribution ('BBC News' or 'bbc.co.uk/news') are used; full BBC Terms of Use apply; headlines ...](https://www.bbc.co.uk/news/10628494) | 2026-11-29 |
| [BBC News UK RSS](https://feeds.bbci.co.uk/news/uk/rss.xml) | RSS | media | en | proxy | [BBC encourages use of its news feeds on websites provided proper format and attribution ('BBC News' or 'bbc.co.uk/news') are used; full BBC Terms of Use apply; headlines ...](https://www.bbc.co.uk/news/10628494) | 2026-11-29 |
| [BBC News Science & Environment RSS](https://feeds.bbci.co.uk/news/science_and_environment/rss.xml) | RSS | media | en | proxy | [BBC encourages use of its news feeds on websites provided proper format and attribution ('BBC News' or 'bbc.co.uk/news') are used; full BBC Terms of Use apply; headlines ...](https://www.bbc.co.uk/news/10628494) | 2026-11-29 |
| [franceinfo - Les titres RSS](https://www.francetvinfo.fr/titres.rss) | RSS | media | fr | direct | [Public RSS feed; no explicit RSS licence found on francetvinfo.fr in this pass - content (c) France Televisions.](https://www.francetvinfo.fr/rss/) | 2026-11-29 |
| [franceinfo - Monde RSS](https://www.francetvinfo.fr/monde.rss) | RSS | media | fr | direct | [Public RSS feed; no explicit RSS licence found on francetvinfo.fr in this pass - content (c) France Televisions.](https://www.francetvinfo.fr/rss/) | 2026-11-29 |
| [Radio France - France Inter RSS](https://www.radiofrance.fr/franceinter/rss) | RSS | media | fr | proxy | [Public RSS listed on radiofrance.fr/rss; content (c) Radio France; no explicit reuse licence found - headline + link only.](https://www.radiofrance.fr/rss) | 2026-11-29 |
| [RTVE Noticias RSS](https://api2.rtve.es/rss/temas_noticias.xml) | RSS | media | es | direct | [Public RSS; RTVE legal notice not retrievable in this pass (404) - content (c) RTVE; headline + link + source only, non-commercial.](https://www.rtve.es/rss/) | 2026-11-29 |
| [NPR News RSS](https://feeds.npr.org/1001/rss.xml) | RSS | media | en | proxy | [NPR Terms of Use: no reproduction/republishing without consent except as provided; personal, noncommercial use; linking permitted if it does not imply endorsement.](https://www.npr.org/about-npr/179876898/terms-of-use) | 2026-11-29 |
| [NPR World RSS](https://feeds.npr.org/1004/rss.xml) | RSS | media | en | proxy | [NPR Terms of Use: no reproduction/republishing without consent except as provided; personal, noncommercial use; linking permitted if it does not imply endorsement.](https://www.npr.org/about-npr/179876898/terms-of-use) | 2026-11-29 |
| [DW English - all (RSS 2.0)](https://rss.dw.com/xml/rss-en-all) | RSS | media | en | direct | [Public DW RSS; content (c) Deutsche Welle (German copyright law); no explicit RSS licence found in this pass - headline + link + source only, non-commercial.](https://www.dw.com/en/conditions-of-participation/a-16372765) | 2026-11-29 |
| [DW Deutsch - alle (RDF)](https://rss.dw.com/rdf/rss-de-all) | RSS | media | de | direct | [Public DW RSS; content (c) Deutsche Welle (German copyright law); no explicit RSS licence found in this pass - headline + link + source only, non-commercial.](https://www.dw.com/en/conditions-of-participation/a-16372765) | 2026-11-29 |
| [DW Espanol - todo (RDF)](https://rss.dw.com/rdf/rss-sp-all) | RSS | media | es | direct | [Public DW RSS; content (c) Deutsche Welle (German copyright law); no explicit RSS licence found in this pass - headline + link + source only, non-commercial.](https://www.dw.com/en/conditions-of-participation/a-16372765) | 2026-11-29 |
| [DW Francais (rss-fr-all)](https://rss.dw.com/rdf/rss-fr-all) | RSS | media | fr | failed | [Public DW RSS; content (c) Deutsche Welle (German copyright law); no explicit RSS licence found in this pass - headline + link + source only, non-commercial.](https://www.dw.com/en/conditions-of-participation/a-16372765) | 2026-11-29 |
| [GDELT DOC 2.0 article list](https://api.gdeltproject.org/api/v2/doc/doc) | JSON | media | en | failed | [GDELT data free for any use incl. commercial; must cite The GDELT Project with link.](https://www.gdeltproject.org/about.html#termsofuse) | 2026-11-29 |

## 7. Military site data and legal notes

### Sources used

| Source | What it provides | Licence | Notes |
|---|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass | Objects tagged `military=base`, `barracks`, `airfield`, `naval_base`, `range`, `training_area`, `landuse=military`, and military aerodromes, within your chosen radius (5, 25, 100 or 250 km; default 25 km) | ODbL 1.0 | Shows name, type and operator where mapped. Historic, abandoned or disused objects, and bunkers and trenches outside military land use, are filtered out. |
| [Wikidata Query Service](https://query.wikidata.org/sparql) (optional) | Encyclopedic entries on military installations for your country | CC0 1.0 | Only the country is sent, not coordinates. May include closed sites; labelled as historic or encyclopedic context. |

Overpass servers (Settings > Layers). The enabled servers are tried one after the other: your preferred server first, then the others in the order below. Each asks for permission before its first request, and maps.mail.ru must also be switched on and confirmed. Query centres are rounded to 0.01 degrees (about 1 km) before they are sent.

| Server | Operator | Default | Test result 2026-11-29 |
|---|---|---|---|
| `https://overpass-api.de/api/interpreter` | FOSSGIS e.V., Germany | on, first | Unreachable from the test environment (connection reset). The "failed" status in section 5 records only that blocked test; the server stays the default first choice, with failover to the other enabled servers |
| `https://overpass.private.coffee/api/interpreter` | private.coffee, community-run | on | Unstable (200, timeout, 504) |
| `https://maps.mail.ru/osm/tools/overpass/api/interpreter` | VK / Mail.ru, Russia | off (opt-in) | Most reliable in tests (3 of 3), but the queried area would be sent to a company in Russia |
| `https://overpass.kumi.systems/api/interpreter` | - | not included | Timed out in all attempts, dropped |

Official open lists: no EU country publishes an open, machine-readable, current coordinate list of military sites. The US DoD MIRTA dataset (public domain) exists but its catalogue page returned 404 on the test date. UK MOD estate data and the German LiegenschaftenBW product are statistics or not openly licensed. PREPPER therefore uses only OpenStreetMap and Wikidata, and never leaked, classified or restricted data.

Limits of OSM military data: many objects have no name; tagging is inconsistent; sensitive sites may be unmapped on purpose; there are no attributes for function or importance, and the app does not infer any. Absence of data does not mean absence of a site, and presence is not a statement about threat. Military sites are not shelters.

### Photographing and publishing military sites

Rules differ by country. PREPPER never encourages visiting, photographing or flying drones near military sites. The country notes shown in the app:

| Country | Rule (summary) | Legal text | Status |
|---|---|---|---|
| Germany | Section 109g StGB: making or passing on images or descriptions of military installations is an offence if it endangers national security or the troops | [gesetze-im-internet.de](https://www.gesetze-im-internet.de/stgb/__109g.html) | verified; check the current wording |
| United States | 18 U.S.C. 795: photographing, sketching or mapping designated vital military installations without the commanding officer's permission is unlawful; section 797 covers publishing | [law.cornell.edu](https://www.law.cornell.edu/uscode/text/18/795) | verified |
| United Kingdom | National Security Act 2023, s. 4: inspecting a prohibited place, including photographing or using a drone, for a purpose prejudicial to the UK is an offence (up to 14 years) | [legislation.gov.uk](https://www.legislation.gov.uk/ukpga/2023/32/section/4) | verified |
| Switzerland | Art. 329 Swiss Criminal Code: entering military restricted areas without authorisation, depicting military installations or publishing such images is an offence | [fedlex.admin.ch](https://www.fedlex.admin.ch/eli/cc/54/757_781_799/de) | verified |
| Poland | Art. 616a Homeland Defence Act: photographing or filming facilities marked with a no-photography sign is prohibited without a permit | [Polish Ombudsman (RPO)](https://bip.brpo.gov.pl/pl/content/rpo-obiekty-strategiczne-zakaz-fotografowania-mon-odpowiedz) | verified |
| France | No general ban from public space found; unauthorised entry into protected defence zones is an offence (Code penal art. 413-7); aerial photography banned over designated zones; on-site signs apply | [legifrance.gouv.fr](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006165357/) | partially verified |
| Spain | Security zones around military installations (Ley 8/1975, RD 689/1978); no explicit photography clause found; on-site signs and rules on classified defence information apply | [boe.es](https://www.boe.es/buscar/act.php?id=BOE-A-1975-5292) | partially verified |

Other countries were not verified. The app shows a generic warning there: photographing or filming military installations is a criminal offence in many countries; follow local signs and never fly drones near them.

## 8. Dropped and unavailable sources

| Source | Reason |
|---|---|
| EURDEP (EC JRC radiological data) | No documented public API; terms forbid reuse without prior written agreement. BfS (Germany) and Safecast are used instead. |
| overpass.kumi.systems | Timed out in every test. |
| NASA DONKI solar flare (FLR) endpoint | Returned 404; GOES X-ray data from NOAA SWPC covers flares. |
| ReliefWeb API v2 | Requires a pre-approved application name; v1 is decommissioned. ReliefWeb RSS is listed instead (needs a proxy). |
| EU ERCC ECHO Flash | API errors (500/404); items are mirrored on ReliefWeb. |
| FEMA news RSS | HTTP 403 for automated requests; NWS and USGS feeds cover US alerts. |
| DW French feed | Feed name not found. |
| GDELT DOC API | Rate-limited (429) and timed out in tests; CORS unverified. |
| US DoD MIRTA catalogue page | 404 on the test date. |
| Copernicus EMS old GeoRSS, Hub'Eau v1, RTVE international feed, ECDC publications RSS | 404 or 403; current endpoints are used where available. |
| Spain, Interior Ministry PDF "El enlace en las emergencias" | Returned 403; its water figure is unverified and not used. Spain therefore has no official litre figure in the dataset. |
| France, info.gouv.fr/risques | Returned 403 to automated clients; the SGDSN guide "Tous responsables" (PDF) is used for the values. |
| BBK old stockpiling URL and BLE stock calculator | 403/404 or not retrieved; BBK gives no kcal figure. |
| National emergency-number portals (911.gov, 112.se, 112.fi, CRTC, triplezero.gov.au) | 403 or unreachable; numbers are taken from the other official sources listed per country. |
| CPSC and NFPA carbon monoxide pages, WHO volcanic fact sheet, EFSA energy reference PDF | 403, 404 or no extractable text; CDC and national guidance are used. |
| The Prepared (theprepared.org) | Redirects to an unrelated site; the guides are no longer online. |
| Prelog 2016, Natural Hazards Review (crime after disasters) | Exists, but its findings could not be read, so it is not cited. |

Tested but not used by the app (working): Photon geocoder, Open-Meteo geocoding, ensemble, marine and historical-forecast APIs, Bright Sky weather and current weather, USGS legacy NWIS water services, MeteoAlarm JSON API (the Atom feed is used instead), GDACS search, NASA DONKI CME (the notifications endpoint is used instead), several NOAA SWPC products (Kp forecast, 1-minute Kp, 3-day forecast, GOES X-ray), Smithsonian weekly volcano RSS, NOAA NHC CurrentStorms.json (the NHC map service is used instead) and the tsunami CAP feed. They are listed in section 5 as "tested only".

## 9. Knowledge articles and image credits

All dates: retrieved/verified 2026-11-29. Article texts are ORIGINAL summaries (MIT, part of the app) written in en/de/fr/es from the facts in the sources below; no prose was copied. Wikipedia (CC BY-SA 4.0) and copyrighted official pages (St John Ambulance, King County, smokeybear.com) were used for facts only, so no share-alike obligation arises for the text.

Licence keys: pd-us = US Government work, public domain (17 USC 105); ogl-3 = UK Open Government Licence v3.0; facts = official guidance used for facts only; cc-by-sa = Wikipedia CC BY-SA 4.0, facts only.

### Articles -> sources

| Article | Category | Sources (publisher: title, URL, licence) |
|---|---|---|
| Boil water to make it safe (`water-boil`) | water | CDC: How to Make Water Safe in an Emergency (https://www.cdc.gov/water-emergency/about/, pd-us)<br>US EPA: Emergency Disinfection of Drinking Water (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water, pd-us) |
| Disinfect water with household bleach (`water-bleach`) | water | CDC: How to Make Water Safe in an Emergency (https://www.cdc.gov/water-emergency/about/, pd-us)<br>US EPA: Emergency Disinfection of Drinking Water (https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water, pd-us) |
| Store drinking water (`water-store`) | water | Ready.gov (FEMA): Water (https://www.ready.gov/water, pd-us)<br>CDC: How to Make Water Safe in an Emergency (https://www.cdc.gov/water-emergency/about/, pd-us) |
| Build and put out a safe outdoor fire (`fire-outdoor`) | fire | Smokey Bear (USDA Forest Service): Campfire Safety (https://smokeybear.com/en/prevention-how-tos/campfire-safety, facts)<br>CDC: Carbon Monoxide Poisoning Basics (https://www.cdc.gov/carbon-monoxide/about/index.html, pd-us) |
| Heat your home safely in an outage (`heat-indoor`) | fire | CDC: Carbon Monoxide Poisoning Basics (https://www.cdc.gov/carbon-monoxide/about/index.html, pd-us)<br>US CPSC: Carbon Monoxide Questions and Answers (https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Carbon-Monoxide-Information-Center/Carbon-Monoxide-Questions-and-Answers, pd-us)<br>Ready.gov (FEMA): Power Outages (https://www.ready.gov/power-outages, pd-us) |
| Stay warm: layers and insulation (`stay-warm`) | shelter | US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us)<br>CDC: Safety Guidelines: During and After a Winter Storm (https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html, pd-us)<br>CDC: Preventing Hypothermia (https://www.cdc.gov/winter-weather/prevention/index.html, pd-us) |
| Improvise a shelter outdoors (`shelter-outdoor`) | shelter | US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us)<br>US National Park Service: Outdoor Emergency Plan (https://www.nps.gov/subjects/healthandsafety/upload/NPS-Outdoor-Emergency-Plan-508c.pdf, pd-us) |
| Recognise and help with hypothermia (`hypothermia`) | shelter | CDC: Preventing Hypothermia (https://www.cdc.gov/winter-weather/prevention/index.html, pd-us) |
| Keep food safe in a power outage (`food-outage`) | food | USDA FSIS: Keep Your Food Safe During Emergencies (https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/emergencies/keep-your-food-safe-during-emergencies, pd-us)<br>Ready.gov (FEMA): Power Outages (https://www.ready.gov/power-outages, pd-us) |
| Cook without power, safely (`cook-no-power`) | food | Ready.gov (FEMA): Build A Kit (https://www.ready.gov/kit, pd-us)<br>CDC: Carbon Monoxide Poisoning Basics (https://www.cdc.gov/carbon-monoxide/about/index.html, pd-us)<br>US Fire Administration (FEMA): Cooking fire safety (https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/cooking/, pd-us) |
| Control severe bleeding (`bleeding`) | firstaid | US Department of Homeland Security: Stop the Bleed (https://www.dhs.gov/stopthebleed, pd-us)<br>St John Ambulance: CPR (https://www.sja.org.uk/first-aid-advice/cpr/, facts) |
| Cool and cover a burn (`burns`) | firstaid | NHS: Burns and scalds (https://www.nhs.uk/conditions/burns-and-scalds/, ogl-3) |
| Recovery position (`recovery-position`) | firstaid | St John Ambulance: Recovery position (https://www.sja.org.uk/first-aid-advice/recovery-position/, facts) |
| CPR: call, push, shock (`cpr`) | firstaid | St John Ambulance: CPR (https://www.sja.org.uk/first-aid-advice/cpr/, facts) |
| Heat exhaustion and heat stroke (`heat-illness`) | firstaid | CDC: Heat-Related Illness (fact sheet) (https://www.cdc.gov/natural-disasters/media/pdfs/2026/09/Heat_Related_Illness-NEWLOGO.pdf, pd-us)<br>CDC NIOSH: Heat-related Illnesses (https://www.cdc.gov/niosh/heat-stress/about/illnesses.html, pd-us) |
| Map and compass basics (`map-compass`) | nav | US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us)<br>NOAA NCEI: Magnetic Declination (https://www.ncei.noaa.gov/products/magnetic-declination, pd-us)<br>Ready.gov (FEMA): Build A Kit (https://www.ready.gov/kit, pd-us) |
| Find direction with the sun (`sun-direction`) | nav | US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us) |
| If you get lost: STOP (`lost`) | nav | USDA Forest Service: If You Get Lost (https://www.fs.usda.gov/visit/know-before-you-go/if-you-get-lost, pd-us)<br>US National Park Service: Outdoor Emergency Plan (https://www.nps.gov/subjects/healthandsafety/upload/NPS-Outdoor-Emergency-Plan-508c.pdf, pd-us) |
| Signal for help (`signal-help`) | nav | US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us)<br>US FAA: Aeronautical Information Manual, chapter 6 section 2 (ground-air visual code) (https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap6_section_2.html, pd-us)<br>Ready.gov (FEMA): Build A Kit (https://www.ready.gov/kit, pd-us)<br>US FCC and FEMA: FCC/FEMA Tips for Communicating During an Emergency (https://www.fcc.gov/fcc-fema-emergency-tips, pd-us) |
| Bowline: a fixed loop (`knot-bowline`) | knots | Wikipedia: Bowline (https://en.wikipedia.org/wiki/Bowline, cc-by-sa) |
| Clove hitch and taut-line hitch (`knot-hitches`) | knots | Wikipedia: Clove hitch (https://en.wikipedia.org/wiki/Clove_hitch, cc-by-sa)<br>Wikipedia: Taut-line hitch (https://en.wikipedia.org/wiki/Taut-line_hitch, cc-by-sa)<br>US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us) |
| Square knot and sheet bend (`knot-bends`) | knots | Wikipedia: Reef knot (https://en.wikipedia.org/wiki/Reef_knot, cc-by-sa)<br>Wikipedia: Sheet bend (https://en.wikipedia.org/wiki/Sheet_bend, cc-by-sa) |
| Knife, axe and saw safety (`tool-safety`) | knots | USDA Forest Service: An Ax to Grind: A Practical Ax Manual (https://www.fs.usda.gov/t-d/pubs/htmlpubs/htm99232823/page04.htm, pd-us)<br>US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us) |
| Make an emergency toilet (`emergency-toilet`) | hygiene | Public Health Seattle and King County: Emergency toilets (https://kingcounty.gov/en/dept/dph/health-safety/safety-injury-prevention/emergency-preparedness/personal-preparedness/emergency-toilets, facts)<br>Ready.gov (FEMA): Build A Kit (https://www.ready.gov/kit, pd-us) |
| Clean hands without running water (`clean-hands`) | hygiene | CDC: Hand Sanitizer Guidelines and Recommendations (https://www.cdc.gov/clean-hands/about/hand-sanitizer.html, pd-us)<br>CDC: How to Make Water Safe in an Emergency (https://www.cdc.gov/water-emergency/about/, pd-us) |
| Battery and power bank care (`battery-care`) | power | US Fire Administration (FEMA): Lithium-ion battery safety (https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/batteries/, pd-us)<br>US Department of the Army: FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 (https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf, pd-us)<br>Ready.gov (FEMA): Power Outages (https://www.ready.gov/power-outages, pd-us) |
| Safe light in a power cut (`safe-lighting`) | power | US Fire Administration (FEMA): Candle fire safety (https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/candle, pd-us)<br>Ready.gov (FEMA): Power Outages (https://www.ready.gov/power-outages, pd-us) |
| Radio, alerts and staying in touch (`radio-broadcasts`) | comms | Ready.gov (FEMA): Build A Kit (https://www.ready.gov/kit, pd-us)<br>Ready.gov (FEMA): Emergency Alerts (https://www.ready.gov/alerts, pd-us)<br>US FCC and FEMA: FCC/FEMA Tips for Communicating During an Emergency (https://www.fcc.gov/fcc-fema-emergency-tips, pd-us) |
| Pack a go-bag (`go-bag`) | planning | Ready.gov (FEMA): Build A Kit (https://www.ready.gov/kit, pd-us) |
| Pets in emergencies (`pets`) | planning | Ready.gov (FEMA): Prepare Your Pets for Disasters (https://www.ready.gov/pets, pd-us) |

### Source list

| id | Publisher | Title | URL | Licence | Retrieved |
|---|---|---|---|---|---|
| cdc-water | CDC | How to Make Water Safe in an Emergency | https://www.cdc.gov/water-emergency/about/ | pd-us | 2026-11-29 |
| epa-water | US EPA | Emergency Disinfection of Drinking Water | https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water | pd-us | 2026-11-29 |
| ready-water | Ready.gov (FEMA) | Water | https://www.ready.gov/water | pd-us | 2026-11-29 |
| ready-kit | Ready.gov (FEMA) | Build A Kit | https://www.ready.gov/kit | pd-us | 2026-11-29 |
| ready-power | Ready.gov (FEMA) | Power Outages | https://www.ready.gov/power-outages | pd-us | 2026-11-29 |
| ready-pets | Ready.gov (FEMA) | Prepare Your Pets for Disasters | https://www.ready.gov/pets | pd-us | 2026-11-29 |
| ready-alerts | Ready.gov (FEMA) | Emergency Alerts | https://www.ready.gov/alerts | pd-us | 2026-11-29 |
| cdc-co | CDC | Carbon Monoxide Poisoning Basics | https://www.cdc.gov/carbon-monoxide/about/index.html | pd-us | 2026-11-29 |
| cpsc-co | US CPSC | Carbon Monoxide Questions and Answers | https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Carbon-Monoxide-Information-Center/Carbon-Monoxide-Questions-and-Answers | pd-us | 2026-11-29 |
| fsis-outage | USDA FSIS | Keep Your Food Safe During Emergencies | https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/emergencies/keep-your-food-safe-during-emergencies | pd-us | 2026-11-29 |
| cdc-winter | CDC | Preventing Hypothermia | https://www.cdc.gov/winter-weather/prevention/index.html | pd-us | 2026-11-29 |
| cdc-winter-storm | CDC | Safety Guidelines: During and After a Winter Storm | https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html | pd-us | 2026-11-29 |
| cdc-heat | CDC | Heat-Related Illness (fact sheet) | https://www.cdc.gov/natural-disasters/media/pdfs/2026/09/Heat_Related_Illness-NEWLOGO.pdf | pd-us | 2026-11-29 |
| niosh-heat | CDC NIOSH | Heat-related Illnesses | https://www.cdc.gov/niosh/heat-stress/about/illnesses.html | pd-us | 2026-11-29 |
| fm2176 | US Department of the Army | FM 21-76 Survival (1992), chapters 5, 15, 18 and 19 | https://www.sjsu.edu/people/michelle.hager/docs/fm_21-76_us_army_survival_manual_2006.pdf | pd-us | 2026-11-29 |
| smokey | Smokey Bear (USDA Forest Service) | Campfire Safety | https://smokeybear.com/en/prevention-how-tos/campfire-safety | facts | 2026-11-29 |
| nhs-burns | NHS | Burns and scalds | https://www.nhs.uk/conditions/burns-and-scalds/ | ogl-3 | 2026-11-29 |
| sja-cpr | St John Ambulance | CPR | https://www.sja.org.uk/first-aid-advice/cpr/ | facts | 2026-11-29 |
| sja-recovery | St John Ambulance | Recovery position | https://www.sja.org.uk/first-aid-advice/recovery-position/ | facts | 2026-11-29 |
| dhs-bleed | US Department of Homeland Security | Stop the Bleed | https://www.dhs.gov/stopthebleed | pd-us | 2026-11-29 |
| usfs-lost | USDA Forest Service | If You Get Lost | https://www.fs.usda.gov/visit/know-before-you-go/if-you-get-lost | pd-us | 2026-11-29 |
| nps-plan | US National Park Service | Outdoor Emergency Plan | https://www.nps.gov/subjects/healthandsafety/upload/NPS-Outdoor-Emergency-Plan-508c.pdf | pd-us | 2026-11-29 |
| faa-aim | US FAA | Aeronautical Information Manual, chapter 6 section 2 (ground-air visual code) | https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap6_section_2.html | pd-us | 2026-11-29 |
| noaa-decl | NOAA NCEI | Magnetic Declination | https://www.ncei.noaa.gov/products/magnetic-declination | pd-us | 2026-11-29 |
| king-toilet | Public Health Seattle and King County | Emergency toilets | https://kingcounty.gov/en/dept/dph/health-safety/safety-injury-prevention/emergency-preparedness/personal-preparedness/emergency-toilets | facts | 2026-11-29 |
| cdc-sanitizer | CDC | Hand Sanitizer Guidelines and Recommendations | https://www.cdc.gov/clean-hands/about/hand-sanitizer.html | pd-us | 2026-11-29 |
| usfa-batteries | US Fire Administration (FEMA) | Lithium-ion battery safety | https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/batteries/ | pd-us | 2026-11-29 |
| usfa-candles | US Fire Administration (FEMA) | Candle fire safety | https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/candle | pd-us | 2026-11-29 |
| usfa-cooking | US Fire Administration (FEMA) | Cooking fire safety | https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/cooking/ | pd-us | 2026-11-29 |
| fcc-tips | US FCC and FEMA | FCC/FEMA Tips for Communicating During an Emergency | https://www.fcc.gov/fcc-fema-emergency-tips | pd-us | 2026-11-29 |
| usfs-ax | USDA Forest Service | An Ax to Grind: A Practical Ax Manual | https://www.fs.usda.gov/t-d/pubs/htmlpubs/htm99232823/page04.htm | pd-us | 2026-11-29 |
| wiki-bowline | Wikipedia | Bowline | https://en.wikipedia.org/wiki/Bowline | cc-by-sa | 2026-11-29 |
| wiki-clove | Wikipedia | Clove hitch | https://en.wikipedia.org/wiki/Clove_hitch | cc-by-sa | 2026-11-29 |
| wiki-taut | Wikipedia | Taut-line hitch | https://en.wikipedia.org/wiki/Taut-line_hitch | cc-by-sa | 2026-11-29 |
| wiki-reef | Wikipedia | Reef knot | https://en.wikipedia.org/wiki/Reef_knot | cc-by-sa | 2026-11-29 |
| wiki-sheet | Wikipedia | Sheet bend | https://en.wikipedia.org/wiki/Sheet_bend | cc-by-sa | 2026-11-29 |

### Images

| Media id | Kind | Used in | Author | Licence | Licence URL | Source page |
|---|---|---|---|---|---|---|
| w-boil | svg (1159 bytes) | water-boil | drawn for the app | MIT (app) | - | - |
| w-bleach | svg (1011 bytes) | water-bleach | drawn for the app | MIT (app) | - | - |
| w-store | svg (884 bytes) | water-store | drawn for the app | MIT (app) | - | - |
| fire-triangle | svg (718 bytes) | fire-outdoor | drawn for the app | MIT (app) | - | - |
| fire-site | svg (995 bytes) | fire-outdoor | drawn for the app | MIT (app) | - | - |
| generator | svg (1063 bytes) | heat-indoor | drawn for the app | MIT (app) | - | - |
| layers | svg (823 bytes) | stay-warm | drawn for the app | MIT (app) | - | - |
| lean-to | svg (765 bytes) | shelter-outdoor | drawn for the app | MIT (app) | - | - |
| warm-core | svg (924 bytes) | hypothermia | drawn for the app | MIT (app) | - | - |
| fridge | svg (805 bytes) | food-outage | drawn for the app | MIT (app) | - | - |
| stove | svg (919 bytes) | cook-no-power | drawn for the app | MIT (app) | - | - |
| pressure | svg (777 bytes) | bleeding | drawn for the app | MIT (app) | - | - |
| cool-burn | svg (803 bytes) | burns | drawn for the app | MIT (app) | - | - |
| recovery | svg (842 bytes) | recovery-position | drawn for the app | MIT (app) | - | - |
| cpr | svg (1080 bytes) | cpr | drawn for the app | MIT (app) | - | - |
| heat | svg (1034 bytes) | heat-illness | drawn for the app | MIT (app) | - | - |
| orient | svg (1055 bytes) | map-compass | drawn for the app | MIT (app) | - | - |
| shadow-stick | svg (1070 bytes) | sun-direction | drawn for the app | MIT (app) | - | - |
| stop | svg (1061 bytes) | lost | drawn for the app | MIT (app) | - | - |
| signals | svg (873 bytes) | signal-help | drawn for the app | MIT (app) | - | - |
| knife | svg (912 bytes) | tool-safety | drawn for the app | MIT (app) | - | - |
| toilet | svg (895 bytes) | emergency-toilet | drawn for the app | MIT (app) | - | - |
| hands | svg (1170 bytes) | clean-hands | drawn for the app | MIT (app) | - | - |
| battery | svg (929 bytes) | battery-care | drawn for the app | MIT (app) | - | - |
| torch | svg (993 bytes) | safe-lighting | drawn for the app | MIT (app) | - | - |
| radio | svg (907 bytes) | radio-broadcasts | drawn for the app | MIT (app) | - | - |
| go-bag | svg (1166 bytes) | go-bag | drawn for the app | MIT (app) | - | - |
| pet | svg (1125 bytes) | pets | drawn for the app | MIT (app) | - | - |
| bowline | webp 480x320 (6708 bytes) | knot-bowline | USCG PTC Developer | CC BY-SA 4.0 | https://creativecommons.org/licenses/by-sa/4.0/ | https://commons.wikimedia.org/wiki/File:Knot-bowline-ABoK_1010-USCG.jpg |
| taut-line | webp 480x320 (7209 bytes) | knot-hitches | USCG PTC Developer | CC BY-SA 4.0 | https://creativecommons.org/licenses/by-sa/4.0/ | https://commons.wikimedia.org/wiki/File:Hitch-taut_line-ABoK_1799-USCG.jpg |
| square-knot | webp 480x116 (9573 bytes) | knot-bends | USCG PTC Developer | CC BY-SA 4.0 | https://creativecommons.org/licenses/by-sa/4.0/ | https://commons.wikimedia.org/wiki/File:Knot-square-ABoK_1204-USCG_(cropped).jpg |
| clove-hitch | webp 480x320 (16749 bytes) | knot-hitches | Pierre (Paris) | CC BY-SA 2.0 | https://creativecommons.org/licenses/by-sa/2.0/ | https://commons.wikimedia.org/wiki/File:N%C5%93ud_de_cabestan_bitte_d%27amarrage.jpg |
| sheet-bend | webp 480x360 (10683 bytes) | knot-bends | Markus Bärlocher | Public domain | - | https://commons.wikimedia.org/wiki/File:Schotstek_rechts.jpg |
| co-alarm | webp 480x320 (7614 bytes) | heat-indoor | FASTILY | CC BY-SA 4.0 | https://creativecommons.org/licenses/by-sa/4.0/ | https://commons.wikimedia.org/wiki/File:Carbon_monoxide_detector_1_2018-03-01.jpg |
| first-aid-kit | webp 480x360 (19320 bytes) | go-bag | ABORISADEADETONA | CC0 | https://creativecommons.org/publicdomain/zero/1.0/ | https://commons.wikimedia.org/wiki/File:First_Aid_Kit_for_Immediate_Emergency_Response_01.jpg |
| crank-radio | webp 480x360 (24267 bytes) | radio-broadcasts | James Case | CC BY 2.0 | https://creativecommons.org/licenses/by/2.0/ | https://commons.wikimedia.org/wiki/File:RadioShack_20-242_(10632896854).jpg |

Photos: licence verified on each Commons file page via the API (extmetadata LicenseShortName/LicenseUrl/Artist) on 2026-11-29, thumbnails (500 px) downloaded from upload.wikimedia.org, resized to 480 px, WebP quality 50-60 with PIL. CC BY-SA images are used unmodified apart from scaling/re-encoding; attribution shown under each image and in the aggregated credits list.

### Notes where sources differ or could not be fetched directly

- Boiling at altitude: CDC says 3 minutes above 6,500 ft (~2,000 m); EPA says 3 minutes above "5,000 feet (1,000 meters)". The article states both and advises 3 minutes when in doubt.
- Bleach dose: current CDC page gives 8 drops/gallon (2 drops/litre) for 5-9% bleach; EPA lists 6 drops/gallon for 8.25%. Both are stated.
- Freezer hold times (48 h full / 24 h half full): fsis.usda.gov returned HTTP 403 to automated fetches; 4 h fridge, 48 h full freezer and 40 F threshold were verified on ready.gov/power-outages; 24 h half-full and refreeze rule verified via extension-service copies of the FSIS text.
- CDC heat illness: the CDC web page could not be fetched (403/empty); signs and actions verified via the CDC fact sheet PDF (cdc.gov/natural-disasters/...Heat_Related_Illness-NEWLOGO.pdf) and county pages quoting CDC. 103 F = 39.4 C.
- NHS first-aid pages for CPR and recovery position now redirect to St John Ambulance (not OGL); facts taken from SJA, text original. NHS burns page (OGL v3.0) used for burns.
- Stop the Bleed (DHS) archived page gives no step list; bleeding article stays with direct pressure and recommends training for tourniquets (no distances given, to avoid unverified numbers).
- FM 21-76 (1992, public domain) cited via a reprint PDF (sjsu.edu); facts used: shadow-tip method, COLD principles, shelter site choice, ground-to-air signal size (1 m x 6 m), whistle 1.6 km, mirror 160 km. ATP 3-50.21 on irp.fas.org was not downloadable (bot challenge).
- Ground-air code meanings (V = require assistance, X = require medical assistance) from the ICAO code reproduced in the FAA AIM (figure is an image; meanings cross-checked with search results quoting the AIM table).
- USFA battery page: charge between 0 and 40 C (32-105 F), stop on odor/colour/heat/shape/leak/noise, recycle. USFA candle page: 12 in (30 cm), flashlights during outages.
