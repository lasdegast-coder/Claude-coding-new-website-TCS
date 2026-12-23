/* Instellingen van het 3D-blok "Hoe werkt het".
 *
 * Dit bestand bepaalt wat het beeld doet bij elk van de vijf punten. De teksten van de punten staan in de
 * pagina zelf (zoals alle teksten van de site), zodat de Nederlandse en de Engelse pagina elk hun eigen
 * tekst hebben. Hier staat de rest: camera, wanden, effecten en de labels in het beeld.
 *
 * De volgorde van de punten staat onderaan (VOLGORDE). De kaarten in de pagina staan in dezelfde volgorde.
 *
 * Maten in meter, in de assen van het model: x = lengte (techniekkant is min, deuren plus),
 * y = omhoog, z = breedte (links is min, rechts plus, gezien vanaf de techniekkant).
 *
 * camera   t  = punt waar de camera naar kijkt
 *          d  = afstand tot dat punt
 *          az = draaiing om het systeem in graden (min = linkerkant, plus = rechterkant)
 *          el = hoogte van de camera in graden boven de horizon
 * open     welke delen van hun plek gaan: 'dak' (omhoog), 'links' en 'rechts' (de zijwanden, opzij). Leeg = dicht.
 * dekking  alleen voor een deel dat op zijn plek blijft: 1 = massief, 0 = weg; [waarde, begin, duur] begint massief
 * bed      0 = massief, 1 = helemaal doorzichtig
 * effect   een vast getal (staat meteen aan), of [sterkte, begin in seconden na het kiezen, duur van het opkomen,
 *          beginwaarde]. Een vast getal gebruik je voor wat uit het vorige punt doorloopt.
 * seconden hoe lang het punt in de rondleiding staat
 * labelsNa na hoeveel seconden de labels verschijnen
 * labels   tekst per taal en de plek in het model waar het label aan hangt; breed: true = alleen op een breed scherm
 *
 * De rondleiding is geregisseerd als een film die rondloopt:
 *   1. Isolatie   de dichte container; wand en dak worden glas en de warmte binnen wordt zichtbaar
 *   2. Lucht      het dak gaat omhoog en de wand schuift opzij; de lucht zakt door het bed
 *   3. Damp       de camera loopt met de lucht mee naar de buizen in de techniekruimte; daar komt de warmte uit de damp
 *   4. Vocht      van het condenswater bij de warmtewisselaar terug over het bed
 *   5. Regeling   de meetpunten geven een paar keer een puls; dan vouwt het systeem dicht en draait de camera terug
 * Wat in een punt aangaat, blijft in de volgende punten lopen, tot het systeem aan het eind dichtvouwt.
 */

export const INSTELLINGEN = {
  model: 'tcs-systeem.glb',
  ruis: 'ruis.png',
  belichting: 0.62,                      /* helderheid van het beeld */
  beeldhoek: 28,                         /* verticale beeldhoek bij een breed beeld (16:9), zoals in de film */
  dichterbijSmal: 0.84,                  /* op een smal scherm staat de camera dichterbij, anders wordt het systeem te klein */
  groterBreed: 1.18,                     /* op een laag, breed podium (laptop) komt het systeem tot zoveel keer groter in beeld */
  schuifStart: 45,                       /* stand van de schuif Luchtsnelheid bij het openen, 0 tot 100 */
  snelheid: { laag: 0.25, hoog: 2.6 },   /* hoe snel nevel en licht lopen bij de schuif op laag en op hoog */
  cameraTijd: 1.0,                       /* hoe rustig de camera naar een nieuw punt loopt; groter = langzamer */
  /* loopt vanzelf langs de vijf punten tot de bezoeker iets aanraakt. terug = de laatste seconden van het laatste
     punt, waarin het systeem dichtvouwt; draaiNa = zoveel seconden daarna draait de camera terug naar het eerste beeld */
  rondleiding: { aan: true, seconden: 9, terug: 3.6, draaiNa: 0.5 },
  /* Open: hoe ver dak en wand van hun plek gaan (deel van de verplaatsing bij Uit elkaar: dak 1,25 m, wand 1,7 m),
     in hoeveel seconden, en hoe doorzichtig ze dan zijn */
  open: { dak: 0.72, wand: 0.8, seconden: 1.6, dekkingDak: 0.38, dekkingWand: 0.1 },
  uitElkaar: {
    camera: { t: [-1.9, 1.75, 0], d: 28.5, el: 17 },   /* az komt van het gekozen punt */
    labels: [
      { groep: 'dak', nl: 'Dak', en: 'Roof' },
      { groep: 'zijwand_links', nl: 'Zijwand', en: 'Side wall' },
      { groep: 'compostbed', nl: 'Compostbed', en: 'Compost bed' },
      { groep: 'roostervloer', breed: true, nl: 'Roostervloer', en: 'Slatted floor' },
      { groep: 'sproeileiding', breed: true, nl: 'Sproeileiding', en: 'Spray line' },
      { groep: 'warmtewisselaar', nl: 'Warmtewisselaar', en: 'Heat exchanger' },
      { groep: 'luchtkanaal', breed: true, nl: 'Luchtkanaal', en: 'Air duct' },
      { groep: 'luchtpomp', nl: 'Luchtpomp', en: 'Air pump' },
      { groep: 'sproeipomp', nl: 'Sproeipomp', en: 'Spray pump' },
      { groep: 'warmteleidingen', breed: true, nl: 'Aanvoer en retour', en: 'Flow and return' },
    ],
  },
};

const WATER = [0.35, 0.62, 1.0];   /* kleur van het accent bij vocht */

export const STANDEN = {

  /* 1. Isolatie: de dichte container. Na een paar tellen worden wand en dak glas en is de warmte binnen te zien. */
  isolatie: {
    weergave: 'dicht',
    seconden: 7.5,
    camera: { t: [-0.9, 1.3, 0], d: 18.2, az: -58, el: 11 },
    open: [],
    dekking: { links: [0.2, 1.6, 1.4], dak: [0.2, 1.6, 1.4] },
    effecten: { koel: [0.55, 1.8, 1.6], warm: [1, 1.8, 1.8] },
    labelsNa: 2.8,
    labels: [
      { nl: 'Geïsoleerde wanden en dak', en: 'Insulated walls and roof', p: [2.6, 2.86, -0.6] },
      { nl: 'De warmte blijft binnen', en: 'The heat stays inside', p: [-1.6, 1.0, -1.18] },
    ],
  },

  /* 2. Lucht: het dak gaat omhoog en de wand schuift opzij; koele lucht zakt van boven door het bed, warm komt het eronder uit */
  lucht: {
    weergave: 'open',
    seconden: 9,
    camera: { t: [-1.3, 1.45, 0], d: 17.8, az: -52, el: 12 },
    open: ['dak', 'links'],
    effecten: { koel: [1, 1.8, 1.8, 0.55], warm: 1 },
    labelsNa: 2.8,
    labels: [
      { nl: 'Lucht komt boven het bed binnen', en: 'Air enters above the bed', p: [2.4, 2.35, -1.13] },
      { nl: 'Door het hele bed omlaag', en: 'Down through the whole bed', p: [-1.2, 1.05, -1.14] },
      { nl: 'Open roostervloer', en: 'Slatted floor', p: [4.6, 0.24, -1.14] },
    ],
  },

  /* 3. Damp: de lucht loopt door. De camera gaat mee naar de techniekruimte; het licht loopt door het luchtkanaal
     naar de warmtewisselaar en door de aanvoer naar buiten. */
  damp: {
    weergave: 'open',
    seconden: 9.5,
    camera: { t: [-4.4, 1.3, 0], d: 10.2, az: -33, el: 10 },
    open: ['dak', 'links'],
    effecten: { koel: 0.7, warm: 1, kanaal: [1, 1.5, 1.9], wisselaar: [1, 2.9, 1.7], leiding: [1, 3.9, 2.1] },
    labelsNa: 2.2,
    labels: [
      { nl: 'Luchtkanaal: warme, vochtige lucht', en: 'Air duct: warm, moist air', p: [-5.82, 1.2, 0.62] },
      { nl: 'Warmtewisselaar: de damp condenseert', en: 'Heat exchanger: the vapour condenses', p: [-5.87, 2.42, -0.12] },
      { nl: 'Aanvoer naar uw verwarming', en: 'Flow to your heating', p: [-7.4, 0.56, -1.0] },
    ],
  },

  /* 4. Vocht: het condenswater van de warmtewisselaar gaat terug over het bed. De onderdelen lichten op in de
     volgorde van die weg: tank, pomp, sproeileiding, en dan de nevel boven het bed. */
  vocht: {
    weergave: 'open',
    seconden: 9.5,
    camera: { t: [-1.2, 1.7, 0], d: 18.4, az: -47, el: 19 },
    open: ['dak', 'links'],
    effecten: { koel: 0.45, warm: 0.8, kanaal: 1, wisselaar: 0.6, leiding: 1, sproei: [1, 3.0, 1.4] },
    accenten: [
      { groep: 'condensaattank', kleur: WATER, effect: [0.32, 0.9, 1.0] },
      { groep: 'sproeipomp', kleur: WATER, effect: [0.45, 1.6, 1.0] },
      { groep: 'sproeileiding', kleur: WATER, effect: [0.55, 2.3, 1.2] },
    ],
    labelsNa: 1.8,
    labels: [
      { nl: 'Condenswater uit de warmtewisselaar', en: 'Condensate from the heat exchanger', p: [-5.82, 1.62, -0.5] },
      { nl: 'Sproeipomp', en: 'Spray pump', p: [-5.79, 0.55, -0.13] },
      { nl: 'Sproeiers boven het bed', en: 'Sprayers above the bed', p: [1.55, 2.72, 0.5] },
    ],
  },

  /* 5. Regeling: de camera draait naar de andere kant, ook de rechterwand schuift opzij. De meetpunten in het bed
     gaan een voor een aan en geven een paar keer een puls; de schakelkast licht op. In de rondleiding vouwt het
     systeem daarna dicht en draait de camera terug naar het eerste beeld. */
  regeling: {
    weergave: 'open',
    seconden: 13,
    camera: { t: [-0.4, 0.95, 0], d: 21.5, az: 57.5, el: 24 },
    open: ['dak', 'links', 'rechts'],
    bed: 0.45,
    effecten: { koel: 0.3, warm: 0.5, kanaal: 1, wisselaar: 0.5, leiding: 1, meetpunten: [1, 1.9, 0.2, 2.6] },   /* derde getal: seconden tussen twee meetpunten; vierde: om de hoeveel seconden een puls */
    accenten: [
      { groep: 'besturing', kleur: [1.0, 0.86, 0.4], effect: [0.22, 3.6, 1.4] },
    ],
    labelsNa: 2.2,
    labels: [
      { nl: 'Meetpunten door het hele bed', en: 'Measuring points throughout the bed', p: [0.445, 1.6, 0] },
      { nl: 'Schakelkast', en: 'Control cabinet', p: [-5.85, 1.75, -0.1] },
    ],
  },
};

export const VOLGORDE = ['isolatie', 'lucht', 'damp', 'vocht', 'regeling'];
