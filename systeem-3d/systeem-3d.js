/* Het 3D-blok "Hoe werkt het": een draaiend beeld van het systeem dat de bezoeker zelf bedient.
 *
 * - de vijf punten zetten camera, wanden en effecten; samen vormen ze een rondleiding die als een film doorloopt:
 *   dicht, openklappen, lucht, door naar de buizen, condens, meetpunten, dichtvouwen en terug naar het begin;
 * - Dicht, Open en Uit elkaar veranderen de weergave;
 * - de schuif Luchtsnelheid laat nevel en licht sneller of langzamer lopen;
 * - slepen draait het beeld.
 *
 * Wat er per punt gebeurt staat in standen.js. De effecten zelf (nevel, licht, meetpunten) staan in
 * effecten.js. De teksten staan in de pagina. Dit bestand regelt alleen het beeld en de bediening.
 */
import * as T from './lib/three-tcs.min.js';

const VERSIE = new URL(import.meta.url).search;      /* ?v=..., gaat mee naar de bestanden die dit blok laadt */
const BASIS = new URL('.', import.meta.url);
const RAD = Math.PI / 180;
const klem = (u, a = 0, b = 1) => Math.max(a, Math.min(b, u));
const sm = (u) => { u = klem(u); return u * u * (3 - 2 * u); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const naar = (nu, doel, dt, tempo) => nu + (doel - nu) * (1 - Math.exp(-dt * tempo));

const GROEPEN = ['besturing', 'compostbed', 'condensaattank', 'dak', 'deuren', 'kopkant_techniek', 'luchtkanaal', 'luchtpomp',
  'percolaattank', 'roostervloer', 'sproeileiding', 'sproeipomp', 'voelers', 'warmteleidingen', 'warmtewisselaar',
  'zijwand_links', 'zijwand_rechts'];

export async function start(wortel) {
  const { INSTELLINGEN, STANDEN, VOLGORDE } = await import('./standen.js' + VERSIE);
  const taal = (document.documentElement.lang || 'nl').slice(0, 2) === 'en' ? 'en' : 'nl';
  const rustig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const podium = wortel.querySelector('.s3d-stage');
  const canvas = wortel.querySelector('.s3d-canvas');
  const labelLaag = wortel.querySelector('.s3d-labels');
  const knoppen = Array.from(wortel.querySelectorAll('[data-punt-knop]'));
  const weergaveKnoppen = Array.from(wortel.querySelectorAll('[data-weergave]'));
  const schuif = wortel.querySelector('.s3d-schuif input');
  const vast = wortel.querySelector('.s3d-vast') || podium;
  const lijst = wortel.querySelector('.s3d-punten');
  /* Smal scherm: de teksten staan onder elkaar en het beeld blijft bovenaan staan. Dezelfde voorwaarde staat in styles.css. */
  const gestapeld = window.matchMedia('(max-width: 1099px) and (min-height: 560px)');

  /* ---------- toestand ---------- */
  let punt = VOLGORDE[0];
  let weergave = null;            /* null = de weergave van het gekozen punt; anders 'dicht', 'open' of 'uit' */
  let tPunt = 0;                  /* seconden sinds het punt of de weergave is gekozen */
  let tRonde = 0;                 /* seconden dat dit punt in de rondleiding staat */
  let stroom = 0;                 /* lopende tijd van nevel en licht; de schuif bepaalt hoe snel die loopt */
  let aangeraakt = false;         /* na de eerste aanraking stopt de rondleiding */
  let streep = false;             /* het streepje van de rondleiding staat aan */
  let sluit = false, tSluit = 0;  /* slot van de rondleiding: het systeem vouwt dicht en de camera draait terug naar het eerste beeld */
  let fx = null, model = null, renderer = null, scene = null, camera = null;
  let dAz = 0, dEl = 0, dAzDoel = 0, dElDoel = 0, sleept = false;
  let omhoog = 0, omhoogDoel = 0, dichterbij = 1;     /* op een smal podium staat de camera dichterbij en het beeld iets hoger */
  const middens = {};             /* midden van elke groep, voor de labels van uit elkaar */
  const labels = [];

  /* ---------- bediening, werkt ook als het 3D-beeld niet kan laden ---------- */
  function toonPunt() {
    knoppen.forEach((k) => {
      const aan = k.getAttribute('data-punt-knop') === punt;
      k.setAttribute('aria-pressed', aan ? 'true' : 'false');
      const kaart = k.closest('.s3d-punt'); if (kaart) kaart.classList.toggle('s3d-punt--aan', aan);
    });
    const actief = weergave || STANDEN[punt].weergave;
    weergaveKnoppen.forEach((k) => k.setAttribute('aria-pressed', k.getAttribute('data-weergave') === actief ? 'true' : 'false'));
    wortel.setAttribute('data-punt', punt);
  }
  function meetBeeld() {
    const w = podium.clientWidth, h = podium.clientHeight;
    if (!w || !h) return;
    const smalBeeld = w < 620;       /* de schuif loopt dan over de hele breedte onderin */
    dichterbij = smalBeeld ? INSTELLINGEN.dichterbijSmal : 1;
    omhoogDoel = smalBeeld ? 0 : h * 0.04;
  }
  /* een punt gekozen terwijl het beeld grotendeels buiten het venster staat: het beeld in het venster halen */
  function toonBeeld() {
    if (gestapeld.matches) return;
    const s = podium.getBoundingClientRect(), kop = document.querySelector('.site-header');
    const boven = kop ? Math.max(0, kop.getBoundingClientRect().bottom) : 0;
    const zichtbaar = Math.min(s.bottom, window.innerHeight) - Math.max(s.top, boven);
    if (s.height && zichtbaar < s.height * 0.6) podium.scrollIntoView({ block: 'nearest', behavior: rustig ? 'auto' : 'smooth' });
  }
  function kies(naam, vanzelf) {
    if (!STANDEN[naam]) return;
    if (!vanzelf) { raakAan(); toonBeeld(); }
    punt = naam; weergave = null; tPunt = 0; tRonde = 0; dAzDoel = 0; dElDoel = 0;
    toonPunt();
  }
  function zetWeergave(w) {
    raakAan();
    weergave = w;
    tPunt = Math.max(tPunt, 4);      /* de effecten van het punt blijven staan, alleen de weergave verandert */
    toonPunt();
  }
  function raakAan() { aangeraakt = true; wortel.classList.add('s3d--aangeraakt'); wortel.style.removeProperty('--s3d-voortgang'); }

  knoppen.forEach((k) => k.addEventListener('click', () => kies(k.getAttribute('data-punt-knop'))));

  /* Smal scherm, als de kaarten niet samen onder het beeld passen: het beeld volgt de kaart die de bezoeker leest.
     Dat is de bovenste kaart die onder het beeld staat. Passen de kaarten wel, dan loopt de rondleiding zoals op een breed scherm. */
  let volgt = false, leesPunt = null, volgWacht = false;
  function volgLezen() {
    volgWacht = false;
    if (!volgt) { leesPunt = null; return; }
    const blok = wortel.getBoundingClientRect(), vh = window.innerHeight;
    if (blok.bottom < 0 || blok.top > vh) return;
    const onder = vast.getBoundingClientRect().bottom;
    const lijn = onder + Math.min(110, Math.max(0, vh - onder) * 0.3);
    let beste = knoppen.length ? knoppen[0].getAttribute('data-punt-knop') : null;
    knoppen.forEach((k) => { if ((k.closest('.s3d-punt') || k).getBoundingClientRect().top <= lijn) beste = k.getAttribute('data-punt-knop'); });
    /* alleen als er een andere kaart bovenaan komt: een kaart die de bezoeker zelf aantikt, blijft tot dan staan */
    if (beste && beste !== leesPunt) { leesPunt = beste; if (beste !== punt) kies(beste, true); }
  }
  const volg = () => { if (!volgWacht) { volgWacht = true; requestAnimationFrame(volgLezen); } };
  function meetVolgen() {
    const kop = document.querySelector('.site-header');
    const vrij = window.innerHeight - (kop ? kop.offsetHeight : 0) - vast.offsetHeight;
    volgt = gestapeld.matches && !!lijst && lijst.offsetHeight > vrij;
    volg();
  }
  window.addEventListener('scroll', volg, { passive: true });
  window.addEventListener('resize', meetVolgen);
  window.addEventListener('load', meetVolgen);
  meetVolgen();
  weergaveKnoppen.forEach((k) => k.addEventListener('click', () => zetWeergave(k.getAttribute('data-weergave'))));
  if (schuif) { schuif.value = INSTELLINGEN.schuifStart; schuif.addEventListener('input', raakAan); }
  const snelheid = () => {
    const s = schuif ? Number(schuif.value) / 100 : INSTELLINGEN.schuifStart / 100;
    return INSTELLINGEN.snelheid.laag + (INSTELLINGEN.snelheid.hoog - INSTELLINGEN.snelheid.laag) * s * s;
  };
  toonPunt();
  wortel.classList.add('s3d--bediening');

  /* ---------- het 3D-beeld ---------- */
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (fout) {
    wortel.classList.add('s3d--geen-3d');
    return api();
  }
  const smal = window.matchMedia('(max-width: 700px)').matches || window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, smal ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = INSTELLINGEN.belichting;

  scene = new T.Scene();
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new T.RoomEnvironment(), 0.04).texture;
  /* licht ongeveer zoals in de film: hoofdlicht links voor, twee invullichten, twee randlichten van achteren */
  [[-21, 13, -3, 1.5], [-6, 7, 17, 0.45], [-6, 7, -17, 0.45], [12, 12, 10, 0.9], [12, 12, -10, 0.9]].forEach((l) => {
    const lamp = new T.DirectionalLight(0xffffff, l[3]); lamp.position.set(l[0], l[1], l[2]); scene.add(lamp);
  });
  camera = new T.PerspectiveCamera(INSTELLINGEN.beeldhoek, 16 / 9, 0.3, 400);

  await import('./effecten.js' + VERSIE);       /* zet window.TCSEffecten */
  const lader = new T.GLTFLoader(); lader.setMeshoptDecoder(T.MeshoptDecoder);
  let gltf, ruis;
  try {
    [gltf, ruis] = await Promise.all([
      lader.loadAsync(new URL(INSTELLINGEN.model + VERSIE, BASIS).href),
      new T.TextureLoader().loadAsync(new URL(INSTELLINGEN.ruis + VERSIE, BASIS).href),
    ]);
  } catch (fout) {
    wortel.classList.add('s3d--geen-3d');
    return api();
  }
  model = gltf.scene; scene.add(model);
  GROEPEN.forEach((naam) => {
    const g = model.getObjectByName(naam);
    if (g) middens[naam] = new T.Box3().setFromObject(g).getCenter(new T.Vector3());
  });
  fx = window.TCSEffecten.maak(T, model, { ruis, binnenvlakken: !smal });

  /* ---------- labels in het beeld ---------- */
  function maakLabel(tekst, extra) {
    const el = document.createElement('div'); el.className = 's3d-label';
    const span = document.createElement('span'); span.textContent = tekst; el.appendChild(span);
    labelLaag.appendChild(el);
    const l = Object.assign({ el, zicht: 0 }, extra); labels.push(l); return l;
  }
  VOLGORDE.forEach((naam) => (STANDEN[naam].labels || []).forEach((l) => maakLabel(l[taal] || l.nl, { punt: naam, breed: !!l.breed, p: new T.Vector3(l.p[0], l.p[1], l.p[2]) })));
  INSTELLINGEN.uitElkaar.labels.forEach((l) => { if (middens[l.groep]) maakLabel(l[taal] || l.nl, { groep: l.groep, breed: !!l.breed }); });

  /* ---------- de stand van dit moment en waar hij heen moet ---------- */
  const nu = { tx: 0, ty: 0, tz: 0, d: 20, az: 0, el: 10, links: 1, dak: 1, rechts: 1, bed: 0,
    oLinks: 0, oDak: 0, oRechts: 0,      /* hoe ver wand en dak van hun plek zijn, 0 tot 1 */
    koel: 0, warm: 0, kanaal: 0, wisselaar: 0, leiding: 0, sproei: 0, uit: 0, meet: 0 };
  const O = INSTELLINGEN.open, R = INSTELLINGEN.rondleiding;
  const vaart = {};               /* snelheid van de camera, voor een beweging die zacht begint en zacht eindigt */
  function demp(k, doel, dt, tijd) {
    const w = 2 / tijd, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const snel = vaart[k] || 0, verschil = nu[k] - doel, t = (snel + w * verschil) * dt;
    vaart[k] = (snel - w * t) * e; nu[k] = doel + (verschil + t) * e;
  }
  const accenten = {};            /* groep -> { nu, kleur } */
  const vorig = {};
  const anders = (sleutel, waarde) => { if (Math.abs((vorig[sleutel] === undefined ? 1e9 : vorig[sleutel]) - waarde) < 1e-4) return false; vorig[sleutel] = waarde; return true; };

  function doelen() {
    const s = STANDEN[punt], e = s.effecten || {}, uit = weergave === 'uit', los = s.open || [], dek = s.dekking || {};
    /* effect: een vast getal, of [sterkte, begin, duur, beginwaarde] */
    const f = (spec) => {
      if (spec === undefined || uit) return 0;
      if (typeof spec === 'number') return spec;
      const van = spec[3] || 0;
      return van + (spec[0] - van) * sm((tPunt - spec[1]) / spec[2]);
    };
    /* dekking van een dicht deel: een vast getal, of [waarde, begin, duur] en dan begint het deel massief */
    const dk = (spec) => (spec === undefined ? 1 : typeof spec === 'number' ? spec : 1 + (spec[0] - 1) * sm((tPunt - spec[1]) / spec[2]));
    const d = { tx: s.camera.t[0], ty: s.camera.t[1], tz: s.camera.t[2], d: s.camera.d * dichterbij, az: s.camera.az, el: s.camera.el,
      links: dk(dek.links), dak: dk(dek.dak), rechts: dk(dek.rechts), bed: s.bed || 0,
      oLinks: los.indexOf('links') >= 0 ? 1 : 0, oDak: los.indexOf('dak') >= 0 ? 1 : 0, oRechts: los.indexOf('rechts') >= 0 ? 1 : 0,
      koel: f(e.koel), warm: f(e.warm), kanaal: f(e.kanaal), wisselaar: f(e.wisselaar), leiding: f(e.leiding), sproei: f(e.sproei),
      uit: 0, meet: e.meetpunten && !uit ? e.meetpunten[0] : 0 };
    if (weergave === 'dicht') { d.links = d.dak = d.rechts = 1; d.bed = 0; d.oLinks = d.oDak = d.oRechts = 0; }
    if (weergave === 'open') { d.oLinks = 1; d.oDak = 1; }
    if (uit) {
      const u = INSTELLINGEN.uitElkaar.camera;
      d.links = d.dak = d.rechts = 1; d.bed = 0; d.uit = 1;
      d.tx = u.t[0]; d.ty = u.t[1]; d.tz = u.t[2]; d.d = u.d * dichterbij; d.el = u.el; d.az = s.camera.az < 0 ? -52 : 52;
    }
    if (sluit) {
      /* slot van de rondleiding: alles uit en dicht; even later draait de camera terug naar het eerste beeld */
      d.links = d.dak = d.rechts = 1; d.bed = 0; d.oLinks = d.oDak = d.oRechts = 0;
      d.koel = d.warm = d.kanaal = d.wisselaar = d.leiding = d.sproei = d.meet = 0;
      if (tSluit > (R.draaiNa || 0)) {
        const c = STANDEN[VOLGORDE[0]].camera;
        d.tx = c.t[0]; d.ty = c.t[1]; d.tz = c.t[2]; d.d = c.d * dichterbij; d.az = c.az; d.el = c.el;
      }
    }
    return d;
  }

  function stap(dt) {
    tPunt += dt; tRonde += dt; stroom += dt * snelheid();
    /* rondleiding: vanzelf naar het volgende punt, tot de bezoeker iets aanraakt; niet als het beeld de tekst volgt */
    const duur = STANDEN[punt].seconden || R.seconden;
    let tour = false;
    if (R.aan && !aangeraakt && !rustig) {
      if (volgt) { tRonde = 0; if (streep) { streep = false; wortel.style.removeProperty('--s3d-voortgang'); } }
      else {
        tour = true; streep = true;
        wortel.style.setProperty('--s3d-voortgang', klem(tRonde / duur).toFixed(3));
        if (tRonde > duur) kies(VOLGORDE[(VOLGORDE.indexOf(punt) + 1) % VOLGORDE.length], true);
      }
    }
    /* het laatste punt eindigt met dichtvouwen en terugdraaien; daarna begint de rondleiding opnieuw */
    const wasSluit = sluit;
    sluit = tour && punt === VOLGORDE[VOLGORDE.length - 1] && tRonde > (STANDEN[punt].seconden || R.seconden) - (R.terug || 0);
    tSluit = sluit ? (wasSluit ? tSluit + dt : 0) : 0;

    const d = doelen(), te = rustig ? 12 : 4.2;
    ['tx', 'ty', 'tz', 'd', 'az', 'el'].forEach((k) => demp(k, d[k], dt, rustig ? 0.2 : INSTELLINGEN.cameraTijd || 0.8));
    ['bed', 'uit'].forEach((k) => { nu[k] = naar(nu[k], d[k], dt, rustig ? 12 : 3.0); });
    ['koel', 'warm', 'kanaal', 'wisselaar', 'leiding', 'sproei', 'meet'].forEach((k) => { nu[k] = naar(nu[k], d[k], dt, te); });
    dAz = naar(dAz, dAzDoel, dt, 7); dEl = naar(dEl, dElDoel, dt, 7); omhoog = naar(omhoog, omhoogDoel, dt, rustig ? 14 : 5);

    /* Open en dicht: het dak gaat omhoog en de wand schuift opzij, na elkaar. Bij het openen het dak eerst,
       bij het sluiten de wand eerst. Elk deel loopt in een vaste tijd en begint en eindigt zacht. */
    const pas = dt / (rustig ? 0.3 : O.seconden);
    const schuifDeel = (k, doel, mag) => { if (mag) nu[k] = doel > nu[k] ? Math.min(doel, nu[k] + pas) : Math.max(doel, nu[k] - pas); };
    const wandenTerug = (d.oLinks || nu.oLinks < 0.6) && (d.oRechts || nu.oRechts < 0.6);
    schuifDeel('oDak', d.oDak, d.oDak > nu.oDak || wandenTerug);
    const dakOpWeg = nu.oDak > 0.3 || !d.oDak;
    schuifDeel('oLinks', d.oLinks, d.oLinks < nu.oLinks || dakOpWeg);
    schuifDeel('oRechts', d.oRechts, d.oRechts < nu.oRechts || dakOpWeg);
    /* Dekking: een deel dat van zijn plek gaat wordt glas zodra het beweegt; een deel dat terugkomt wordt weer
       massief (of het glas van dit punt) als het half terug is. */
    [['links', 'oLinks', O.dekkingWand], ['dak', 'oDak', O.dekkingDak], ['rechts', 'oRechts', O.dekkingWand]].forEach((r) => {
      const k = r[0], o = r[1];
      const doel = d.uit ? 1 : d[o] ? (nu[o] > 0.02 ? r[2] : nu[k]) : (nu[o] < 0.5 ? d[k] : nu[k]);
      nu[k] = naar(nu[k], doel, dt, rustig ? 12 : 2.6);
    });

    /* wanden, dak, bed en de plek van de onderdelen */
    if (anders('links', nu.links)) fx.zetDekking('zijwand_links', nu.links);
    if (anders('dak', nu.dak)) fx.zetDekking('dak', nu.dak);
    if (anders('rechts', nu.rechts)) fx.zetDekking('zijwand_rechts', nu.rechts);
    if (anders('bed', nu.bed)) fx.zetBed(nu.bed);
    const weg = { dak: O.dak * ease(nu.oDak), zijwand_links: O.wand * ease(nu.oLinks), zijwand_rechts: O.wand * ease(nu.oRechts) };
    if (anders('uit', nu.uit) | anders('oDak', nu.oDak) | anders('oLinks', nu.oLinks) | anders('oRechts', nu.oRechts)) GROEPEN.forEach((naam) => {
      const g = model.getObjectByName(naam); if (!g) return;
      fx.zetVerplaatsing(naam, Math.max(ease(klem(nu.uit * 1.3 - (g.userData.uit_elkaar_vertraging || 0))), weg[naam] || 0));
    });

    /* effecten */
    fx.zetTijd(stroom);
    fx.zetNevel(nu.koel, nu.warm);
    fx.zetKanaal(nu.kanaal); fx.zetLeiding(nu.leiding);
    if (anders('wisselaar', nu.wisselaar)) fx.zetWisselaar(nu.wisselaar);
    if (anders('sproei', nu.sproei)) fx.zetSproei(nu.sproei);

    /* meetpunten: gaan een voor een aan en geven daarna om de paar seconden een puls (vierde getal: om de hoeveel seconden) */
    const m = (STANDEN[punt].effecten || {}).meetpunten;
    for (let k = 0; k < fx.meetpunten.length; k++) {
      const tk = m ? tPunt - (m[1] + k * m[2]) : -1, uu = tk / 0.23;
      const aan = uu <= 0 ? 0 : uu >= 1.6 ? 1 : uu < 1 ? 1.4 * sm(uu) : 1.4 - 0.4 * sm((uu - 1) / 0.6);
      fx.zetMeetpunt(k, aan * nu.meet, tk > 0 ? ((tk % (m[3] || 5.5)) / 0.55) : 0);
    }

    /* accenten: onderdelen die bij dit punt oplichten */
    const actief = {};
    (weergave === 'uit' || sluit ? [] : STANDEN[punt].accenten || []).forEach((a) => {
      actief[a.groep] = a.effect[0] * sm((tPunt - a.effect[1]) / a.effect[2]);
      if (!accenten[a.groep]) accenten[a.groep] = { nu: 0, kleur: a.kleur };
      accenten[a.groep].kleur = a.kleur;
    });
    Object.keys(accenten).forEach((groep) => {
      const a = accenten[groep]; a.nu = naar(a.nu, actief[groep] || 0, dt, te);
      const puls = 0.82 + 0.18 * Math.sin(stroom * 2.2);
      if (anders('accent_' + groep, a.nu * puls)) fx.zetAccent(groep, a.nu * puls, a.kleur);
    });
  }

  /* ---------- camera en labels ---------- */
  let breedte = 0, hoogte = 0, omhoogGezet = -1;
  function maat() {
    const w = podium.clientWidth, h = podium.clientHeight;
    if (!w || !h || (w === breedte && h === hoogte)) return;
    breedte = w; hoogte = h; omhoogGezet = -1; meetBeeld(); meetVolgen(); if (!klok) omhoog = omhoogDoel;
    renderer.setSize(w, h, false);
    const aspect = w / h, breed = Math.tan(INSTELLINGEN.beeldhoek / 2 * RAD) * 16 / 9;
    camera.aspect = aspect;
    /* smaller beeld dan 16:9: dezelfde breedte in beeld. Lager en breder (het podium op een laptop): het systeem iets groter. */
    const groter = klem(aspect / (16 / 9), 1, INSTELLINGEN.groterBreed || 1);
    camera.fov = aspect >= 16 / 9 ? 2 * Math.atan(Math.tan(INSTELLINGEN.beeldhoek / 2 * RAD) / groter) / RAD : 2 * Math.atan(breed / aspect) / RAD;
    camera.updateProjectionMatrix();
  }
  const tijdelijk = new T.Vector3();
  function zetCamera(tijd) {
    const zwaai = rustig || sleept ? 0 : 1.6 * Math.sin(tijd * 0.21);
    const az = (nu.az + dAz + zwaai) * RAD, el = klem(nu.el + dEl, 3, 62) * RAD;
    camera.position.set(nu.tx - Math.cos(el) * Math.cos(az) * nu.d, nu.ty + Math.sin(el) * nu.d, nu.tz + Math.cos(el) * Math.sin(az) * nu.d);
    camera.lookAt(nu.tx, nu.ty, nu.tz);
    if (Math.abs(omhoog - omhoogGezet) > 0.25) { omhoogGezet = omhoog; camera.setViewOffset(breedte, hoogte, 0, omhoog, breedte, hoogte); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
  function zetLabels(dt) {
    const uit = weergave === 'uit', zichtbaar = [];
    labels.forEach((l) => {
      let wil = 0;
      if (l.punt) { wil = !uit && !sluit && l.punt === punt && tPunt > (STANDEN[punt].labelsNa || 1.5) ? 1 : 0; tijdelijk.copy(l.p); }
      else {
        const g = model.getObjectByName(l.groep);
        wil = uit && nu.uit > 0.8 ? 1 : 0; tijdelijk.copy(middens[l.groep]).add(g.position);
      }
      if (l.breed && breedte < 620) wil = 0;
      l.zicht = naar(l.zicht, wil, dt, wil ? 5 : 14);
      if (l.zicht < 0.01) { if (l.aan !== false) { l.el.style.opacity = '0'; l.el.style.visibility = 'hidden'; l.aan = false; } return; }
      tijdelijk.project(camera);
      const x = (tijdelijk.x * 0.5 + 0.5) * breedte, y = (-tijdelijk.y * 0.5 + 0.5) * hoogte;
      const binnen = tijdelijk.z < 1 && x > 8 && x < breedte - 8 && y > 30 && y < hoogte - 8;
      l.el.style.visibility = binnen ? 'visible' : 'hidden'; l.aan = true;
      l.el.style.opacity = String(l.zicht);
      l.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      if (binnen) { l.sx = x; l.sy = y; zichtbaar.push(l); }
    });
    /* labels die over elkaar zouden vallen: het bovenste gaat een regel omhoog */
    const geplaatst = [];
    zichtbaar.sort((a, b) => b.sy - a.sy).forEach((l) => {
      const w = l.breedte || (l.breedte = l.el.firstChild.offsetWidth || 120);
      let til = 0;
      for (let n = 0; n < 7; n++) {
        const onder = l.sy - 22 - til, boven = onder - 26;
        if (!geplaatst.some((g) => Math.abs(g.x - l.sx) < (g.w + w) / 2 + 8 && boven < g.onder + 2 && onder > g.boven - 2)) break;
        til += 28;
      }
      geplaatst.push({ x: l.sx, w, onder: l.sy - 22 - til, boven: l.sy - 48 - til });
      if (l.til !== til) { l.til = til; l.el.style.setProperty('--s3d-til', til + 'px'); }
      const opzij = Math.round(klem(l.sx, w / 2 + 8, breedte - w / 2 - 8) - l.sx);
      if (l.opzij !== opzij) { l.opzij = opzij; l.el.style.setProperty('--s3d-opzij', opzij + 'px'); }
    });
  }

  /* ---------- slepen om te draaien ---------- */
  let lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => { sleept = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); raakAan(); wortel.classList.add('s3d--sleept'); });
  canvas.addEventListener('pointermove', (e) => {
    if (!sleept) return;
    dAzDoel = klem(dAzDoel - (e.clientX - lx) * 0.24, -170, 170);
    if (e.pointerType === 'mouse') dElDoel = klem(dElDoel + (e.clientY - ly) * 0.14, -12, 34);
    lx = e.clientX; ly = e.clientY;
  });
  const los = () => { sleept = false; wortel.classList.remove('s3d--sleept'); };
  canvas.addEventListener('pointerup', los); canvas.addEventListener('pointercancel', los);

  /* ---------- de lus: loopt alleen als het blok in beeld is ---------- */
  let loopt = false, inBeeld = false, vorige = 0, klok = 0, stil = false;
  function teken(dt) {
    maat(); stap(dt); klok += dt; zetCamera(klok); zetLabels(dt);
    renderer.render(scene, camera);
  }
  function lus(t) {
    if (!loopt) return;
    requestAnimationFrame(lus);
    const dt = Math.min(0.05, Math.max(0, (t - vorige) / 1000)); vorige = t;
    teken(dt);
  }
  function zetLoop() {
    const moet = inBeeld && !document.hidden && !stil;
    if (moet && !loopt) { loopt = true; vorige = performance.now(); requestAnimationFrame(lus); }
    if (!moet) loopt = false;
  }
  new IntersectionObserver((e) => { inBeeld = e[0].isIntersecting; zetLoop(); }, { threshold: 0.08 }).observe(podium);
  document.addEventListener('visibilitychange', zetLoop);
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (!loopt) { maat(); zetCamera(klok); renderer.render(scene, camera); } }).observe(podium);

  tPunt = 0; maat(); Object.assign(nu, doelen());     /* het eerste beeld: het begin van het eerste punt */
  teken(0);
  wortel.classList.add('s3d--klaar');
  return api();

  /* voor de pagina en voor controles: een punt kiezen, de weergave zetten, de tijd vooruit zetten */
  function api() {
    const a = { kies, zetWeergave, klaar: !!fx, punt: () => punt,
      stil: (aan) => { if (!fx) return; stil = !!aan; zetLoop(); }, beeld: (dt) => { if (fx) teken(dt); },
      spoel: (seconden, zonderBeeld) => { if (!fx) return; for (let i = 0; i < Math.round(seconden / 0.04); i++) stap(0.04); zetCamera(klok); zetLabels(1); if (!zonderBeeld) teken(0); },
      stand: () => (fx ? Object.assign({ stroom, sluit, tPunt: +tPunt.toFixed(2), tRonde: +tRonde.toFixed(2), camera: camera.position.toArray().map((v) => +v.toFixed(3)) }, nu) : null), labels: () => labels.filter((l) => l.zicht > 0.5).length };
    wortel.s3d = a; return a;
  }
}

/* start vanzelf voor elk blok op de pagina */
document.querySelectorAll('[data-systeem-3d]').forEach((wortel) => { if (!wortel.s3d && !wortel.dataset.s3dGestart) { wortel.dataset.s3dGestart = '1'; start(wortel); } });
