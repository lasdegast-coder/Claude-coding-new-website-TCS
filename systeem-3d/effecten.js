/* TCS HIC-unit: de effecten uit de film, opgebouwd voor three.js.
 *
 * Hoort bij tcs-systeem.glb (map website-3d). Bouwt de hulpvormen (nevelvlakken, gloedhulzen om het luchtkanaal en de
 * aanvoerleiding, de gloed bij de warmtewisselaar, de acht meetpunten) en zet ze op de tijden van opname A en B uit de film.
 * Plaatsen, tijden en kleuren zijn overgenomen uit het filmscript (Blender); zie ook bewegingen.json.
 *
 * Gebruik (gewoon script, geen module; THREE wordt meegegeven, zodat elke versie van three.js kan):
 *
 *   var fx = TCSEffecten.maak(THREE, gltf.scene, { ruis: ruisTextuur });   // ruisTextuur = textuur_ruis.png
 *   // lichter voor een telefoon: { ruis: ruisTextuur, binnenvlakken: false } laat de zes nevelvlakken binnen in het bed weg
 *   fx.opnameA(beeld);        // beeld 1 tot 300 (30 per seconde): zet alles zoals in opname A op dat beeld
 *   fx.opnameB(beeld);        // idem voor opname B (met het sluiten)
 *   fx.rust();                // alles uit, model weer heel
 *
 * Losse knoppen voor een eigen bediening: zetWand, zetBed, zetNevel, zetKanaal, zetLeiding, zetWisselaar, zetMeetpunt,
 * zetVerplaatsing, zetTijd. filmCamera('A' of 'B', beeld) geeft de camerastand van de film terug.
 *
 * Getest met three.js r128 en r188. Gebruikt alleen ShaderMaterial, TubeGeometry, SphereGeometry en BufferGeometry.
 *
 * Toegevoegd voor de website (december 2026), niet uit de film: de sproeinevel onder de acht sproeiers (zetSproei)
 * en een accent op een onderdeel (zetAccent). Die twee staan onderaan, bij het kopje WEBSITE.
 * De kleuren in de shaders zijn lineair; met srgb: true (standaard) rekent de shader ze om voor een sRGB-uitvoer.
 */
(function (global) {
  'use strict';

  /* Maten van het model in meter (zelfde getallen als de opbouw van het model) */
  var X0 = -6.095, X1 = 6.095, XB = X0 + 0.46, XC0 = XB + 0.08, XC1 = X1 - 0.10, YB = 0.27;
  var XS = XC0 + 7.73, XE = XC1 - 0.15, XM = X0 + 0.28, XP = X0 - 2.0;
  var WARM = [1.0, 0.86, 0.40], WIT = [1.0, 1.0, 0.96];

  /* Meetpunten: afstand vanaf het begin van de binnenruimte en hoogte boven de vloer; volgorde van aangaan */
  var PUNTEN = [[2, 1.2], [2, 0.8], [2, 0.4], [6, 1.2], [6, 0.8], [6, 0.4], [10, 0.8], [10, 0.4]];

  /* Verplaatsing per groep voor uit elkaar (ook in userData van de groepen in de .glb) */
  var VERPLAATSING = { zijwand_links: [0, 0, -1.7], zijwand_rechts: [0, 0, 1.7], dak: [0, 1.25, 0] };
  var TERUG = { zijwand_links: [6, 66], dak: [30, 96], zijwand_rechts: [58, 124] };   /* opname B: begin en eind na beeld 150 */

  function klem(u) { return Math.max(0, Math.min(1, u)); }
  function sm(u) { u = klem(u); return u * u * (3 - 2 * u); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function g(x) { var s = String(x); return s.indexOf('.') < 0 && s.indexOf('e') < 0 ? s + '.0' : s; }   /* getal als GLSL-float */

  var SRGB = 'vec3 naarUit(vec3 c, float aan){ c = clamp(c, 0.0, 1.0); return aan > 0.5 ? pow(c, vec3(1.0 / 2.2)) : c; }';

  /* Nevel: koele waas boven het bed die erin zakt, warme slierten omlaag langs het snijvlak, warm onder de open vloer */
  var NEVEL_VS = 'varying vec3 vP;\nvoid main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var NEVEL_FS = [
    'uniform sampler2D uRuis; uniform float uT; uniform float uKoel; uniform float uWarm; uniform float uVlak; uniform float uDek; uniform float uZaad; uniform float uSrgb;',
    'varying vec3 vP;', SRGB,
    'float ruis(vec2 p, float z){ return clamp((texture2D(uRuis, p / 8.0 + vec2(z * 0.37, z * 0.61)).r - 0.5) * 1.35 + 0.5, 0.0, 1.0); }',   /* 1.35: de textuur is vlakker dan de ruis in de film */
    'void main(){',
    '  float X = vP.x; float Y = vP.y;',
    '  float top = ' + g(YB + 1.5) + ' - smoothstep(' + g(XS - 0.4) + ', ' + g(XS + 0.4) + ', X) * 0.4;',
    '  float h = Y - top;',
    '  float gh = pow(max(h, 0.0) + 0.22, 1.7);',
    '  float wA = smoothstep(0.44, 0.66, ruis(vec2(X * 0.9 - uT * 0.10, gh * 0.75 + uT * 0.55), uZaad));',
    '  float aA = wA * (1.0 - smoothstep(0.05, 1.15, h)) * smoothstep(0.0, 0.05, h) * uKoel * 0.72;',
    '  float u = clamp((top - Y) / (top - ' + g(YB) + '), 0.0, 1.0);',
    '  float golf = (ruis(vec2(X * 1.1, Y * 1.7 + uT * 0.30), uZaad + 7.0) - 0.5) * 0.05;   /* laat de slierten licht slingeren */',
    '  float wB = smoothstep(0.50, 0.80, ruis(vec2((X + golf) * 7.0, Y * 1.1 + uT * 0.60), uZaad + 3.0));',
    '  wB *= mix(0.55, 1.0, smoothstep(0.30, 0.62, ruis(vec2(X * 19.0, Y * 2.6 + uT * 0.90), uZaad + 9.0)));   /* rafelt de slierten */',
    '  float inbed = smoothstep(' + g(YB - 0.005) + ', ' + g(YB + 0.02) + ', Y) * (1.0 - smoothstep(-0.04, 0.0, h));',
    '  float aB = wB * (pow(u, 1.3) * 0.72 + 0.06) * inbed * uWarm * uVlak;',
    '  float wC = smoothstep(0.40, 0.64, ruis(vec2(X * 1.6 + uT * 1.4, Y * 10.0), uZaad + 5.0));',
    '  float onder = smoothstep(0.160, 0.176, Y) * (1.0 - smoothstep(' + g(YB - 0.03) + ', ' + g(YB + 0.005) + ', Y));',
    '  float aC = wC * 0.9 * onder * uWarm * uVlak;',
    '  float xenv = smoothstep(' + g(XC0 + 0.02) + ', ' + g(XC0 + 0.5) + ', X) * (1.0 - smoothstep(' + g(XE - 0.6) + ', ' + g(XE - 0.02) + ', X));',
    '  float al = min((aA + aB + aC) * uDek * xenv, 1.0);',
    '  float onderBed = 1.0 - smoothstep(-0.02, 0.02, h);',
    '  vec3 koel = mix(vec3(0.56, 0.74, 0.92), vec3(0.94, 0.97, 1.0), wA * 0.55);',
    '  vec3 warm = mix(vec3(0.85, 0.52, 0.11), vec3(0.96, 0.76, 0.33), max(wB, wC));',   /* film: (1.0, 0.80, 0.30) tot (1.0, 0.92, 0.60) maal 1.25, hier op het oog gelijk gezet aan het filmbeeld */
    '  vec3 col = mix(koel * 0.9, warm, onderBed);',
    '  gl_FragColor = vec4(naarUit(col, uSrgb), al);',
    '}'].join('\n');

  /* Gloedhuls: licht dat langs een leiding oploopt, met rustige pulsen. vS = afstand langs de leiding in meter */
  var HULS_VS = 'uniform float uLen; varying float vS;\nvoid main(){ vS = uv.x * uLen; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var HULS_FS = [
    'uniform float uFront; uniform float uTt; uniform float uRand; uniform float uWl; uniform float uMod; uniform float uK; uniform float uAmax; uniform vec3 uKleur; uniform float uSrgb;',
    'varying float vS;', SRGB,
    'void main(){',
    '  float env = 1.0 - smoothstep(uFront - uRand, uFront, vS);',
    '  float ph = sin((vS - uTt) * 6.2831853 / uWl) * uMod + (1.0 - uMod);',
    '  gl_FragColor = vec4(naarUit(uKleur * ph * uK, uSrgb), env * uAmax * ph);',
    '}'].join('\n');

  /* Gloeibol: midden vol, rand doorzichtig */
  var BOL_VS = 'varying vec3 vN; varying vec3 vV;\nvoid main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  var BOL_FS = [
    'uniform vec3 uKleur; uniform float uGloed; uniform float uK; uniform float uZacht; uniform float uDek; uniform float uSrgb;',
    'varying vec3 vN; varying vec3 vV;', SRGB,
    'void main(){',
    '  float f = abs(dot(normalize(vN), normalize(vV)));',
    '  float a = pow(f, uZacht) * min(uGloed * 1.6, 1.0) * uDek;',
    '  gl_FragColor = vec4(naarUit(uKleur * uGloed * uK, uSrgb), a);',
    '}'].join('\n');

  /* WEBSITE: sproeinevel. De kegel staat met de punt omhoog; uv.y = 1 bij de punt. Strepen uit de ruis lopen omlaag. */
  var SPROEI_VS = 'varying vec2 vU;\nvoid main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var SPROEI_FS = [
    'uniform sampler2D uRuis; uniform float uT; uniform float uS; uniform float uZaad; uniform float uSrgb;',
    'varying vec2 vU;', SRGB,
    'void main(){',
    '  float n = texture2D(uRuis, vec2(vU.x * 2.0 + uZaad, vU.y * 0.55 + uT * 0.45 + uZaad)).r;',
    '  float streep = smoothstep(0.40, 0.72, n);',
    '  float val = smoothstep(0.0, 0.30, vU.y) * (1.0 - smoothstep(0.86, 1.0, vU.y));',
    '  gl_FragColor = vec4(naarUit(vec3(0.80, 0.90, 1.0), uSrgb), uS * (0.04 + 0.36 * streep) * val);',
    '}'].join('\n');

  function Effecten(THREE, model, opties) {
    opties = opties || {};
    if (!opties.ruis) throw new Error('TCSEffecten: geef de ruistextuur mee (opties.ruis = textuur_ruis.png)');
    var T = THREE, zelf = this;
    this.THREE = T; this.model = model; this.srgb = opties.srgb === false ? 0 : 1;
    opties.ruis.wrapS = opties.ruis.wrapT = T.RepeatWrapping; opties.ruis.needsUpdate = true;
    this.groep = new T.Group(); this.groep.name = 'effecten'; model.add(this.groep);
    this._eigen = {}; this._tijd = { value: 0 }; this._koel = { value: 0 }; this._warm = { value: 0 };

    function shader(vs, fs, uniforms) {
      return new T.ShaderMaterial({ uniforms: uniforms, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: T.DoubleSide });
    }
    function voegToe(mesh, naam) { mesh.name = naam; mesh.renderOrder = 5; mesh.frustumCulled = false; zelf.groep.add(mesh); return mesh; }

    /* ---- nevelvlakken: een op elk snijvlak (links en rechts) en zes binnen in het bed */
    this.nevelvlakken = [];
    function vlak(z, y0, y1, isSnijvlak, dek, zaad, naam) {
      var geo = new T.BufferGeometry(), a = XC0 + 0.02, b = XE;
      geo.setAttribute('position', new T.Float32BufferAttribute([a, y0, z, b, y0, z, b, y1, z, a, y1, z], 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      var mat = shader(NEVEL_VS, NEVEL_FS, { uRuis: { value: opties.ruis }, uT: zelf._tijd, uKoel: zelf._koel, uWarm: zelf._warm,
        uVlak: { value: isSnijvlak ? 1 : 0 }, uDek: { value: dek }, uZaad: { value: zaad }, uSrgb: { value: zelf.srgb } });
      var m = voegToe(new T.Mesh(geo, mat), naam); m.visible = false; zelf.nevelvlakken.push(m); return m;
    }
    vlak(-1.134, 0.16, 3.15, true, 1.0, 0.11, 'nevel_snijvlak_links');
    vlak(1.134, 0.16, 3.15, true, 1.0, 0.23, 'nevel_snijvlak_rechts');
    if (opties.binnenvlakken !== false) [-0.80, -0.42, -0.04, 0.34, 0.72, 1.05].forEach(function (z, k) { vlak(z, 1.30, 3.15, false, 0.62, 0.48 + 0.37 * k, 'nevel_binnen_' + (k + 1)); });

    /* ---- gloedhulzen om het luchtkanaal en de aanvoerleiding */
    function pad(punten, bocht) {
      var P = punten.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), cp = new T.CurvePath(), vorige = P[0];
      for (var i = 1; i < P.length; i++) {
        var cur = P[i];
        if (i < P.length - 1) {
          var a = cur.clone().add(vorige.clone().sub(cur).setLength(bocht)), b = cur.clone().add(P[i + 1].clone().sub(cur).setLength(bocht));
          cp.add(new T.LineCurve3(vorige, a)); cp.add(new T.QuadraticBezierCurve3(a, cur, b)); vorige = b;
        } else cp.add(new T.LineCurve3(vorige, cur));
      }
      return cp;
    }
    function huls(naam, punten, bocht, straal, amax, k, wl, mod) {
      var cp = pad(punten, bocht), len = cp.getLength();
      var mat = shader(HULS_VS, HULS_FS, { uLen: { value: len }, uFront: { value: -1 }, uTt: { value: 0 }, uRand: { value: 0.6 }, uWl: { value: wl }, uMod: { value: mod },
        uK: { value: k }, uAmax: { value: amax }, uKleur: { value: new T.Vector3(WARM[0], WARM[1], WARM[2]) }, uSrgb: { value: zelf.srgb } });
      var m = voegToe(new T.Mesh(new T.TubeGeometry(cp, Math.ceil(len / 0.04), straal, 16, false), mat), naam);
      m.userData.lengte = len; m.visible = false; return m;
    }
    this.kanaal = huls('gloed_luchtkanaal', [[XM, 0.30, 0.62], [XM, 2.18, 0.62], [XM, 2.18, 0.27]], 0.17, 0.101, 0.85, 1.4, 0.7, 0.42);   /* film: 0.6; hier sterker, anders valt het weg tegen het rvs */
    this.leiding = huls('gloed_aanvoerleiding', [[XM + 0.10, 2.443, -0.20], [XM + 0.10, 2.585, -0.20], [XM + 0.10, 2.585, -1.0], [XM + 0.10, 0.52, -1.0], [XP, 0.52, -1.0]], 0.07, 0.0405, 1.0, 1.5, 1.1, 0.18);

    /* ---- gloeibollen: warmtewisselaar en meetpunten */
    var bolGeo = new T.SphereGeometry(1, 24, 14);
    function bol(naam, kleur, k, zacht, dek) {
      var mat = shader(BOL_VS, BOL_FS, { uKleur: { value: new T.Vector3(kleur[0], kleur[1], kleur[2]) }, uGloed: { value: 0 }, uK: { value: k }, uZacht: { value: zacht }, uDek: { value: dek === undefined ? 1 : dek }, uSrgb: { value: zelf.srgb } });
      mat.side = T.FrontSide; var m = voegToe(new T.Mesh(bolGeo, mat), naam); m.visible = false; return m;
    }
    this.wisselaarGloed = bol('gloed_warmtewisselaar', WARM, 0.45, 2.4, 0.5);   /* in de film dekkend; hier half, zodat de wisselaar zichtbaar blijft */
    this.wisselaarGloed.position.set(XM - 0.05, 2.18, -0.12); this.wisselaarGloed.scale.set(0.62, 0.72, 0.55);
    /* ---- WEBSITE: sproeinevel, een open kegel onder elke sproeier (hart op hart 1.40 m, de eerste op 0.90 m) */
    this.sproeikegels = [];
    for (var si = 0; si < 8; si++) {
      var kmat = shader(SPROEI_VS, SPROEI_FS, { uRuis: { value: opties.ruis }, uT: zelf._tijd, uS: { value: 0 }, uZaad: { value: 0.13 + 0.29 * si }, uSrgb: { value: zelf.srgb } });
      var kegel = voegToe(new T.Mesh(new T.ConeGeometry(0.58, 0.86, 28, 1, true), kmat), 'sproeinevel_' + (si + 1));
      kegel.position.set(XC0 + 0.90 + 1.40 * si, 2.615 - 0.43, 0.50); kegel.visible = false; this.sproeikegels.push(kegel);
    }

    this.meetpunten = PUNTEN.map(function (p, i) {
      var pos = new T.Vector3(XC0 + p[0], YB + p[1], 0), n = 'meetpunt_' + p[0] + 'm_' + Math.round(p[1] * 100) + 'cm';
      var kern = bol(n, WIT, 14.0, 0.6), halo = bol(n + '_gloed', WIT, 0.55, 2.2), puls = bol(n + '_puls', WIT, 0.9, 1.2);
      kern.position.copy(pos); kern.scale.setScalar(0.045); halo.position.copy(pos); halo.scale.setScalar(0.16); puls.position.copy(pos);
      return { kern: kern, halo: halo, puls: puls, positie: pos };
    });
  }

  var P = Effecten.prototype;

  /* Eigen kopie van de materialen van een groep, zodat doorzichtig maken geen andere onderdelen raakt */
  P._materialen = function (naam) {
    if (this._eigen[naam]) return this._eigen[naam];
    var groep = this.model.getObjectByName(naam), lijst = [];
    if (!groep) throw new Error('TCSEffecten: groep niet gevonden in het model: ' + naam);
    groep.traverse(function (o) {
      if (!o.isMesh) return;
      if (Array.isArray(o.material)) { o.material = o.material.map(function (m) { var c = m.clone(); lijst.push(c); return c; }); }
      else { o.material = o.material.clone(); lijst.push(o.material); }
    });
    return (this._eigen[naam] = { groep: groep, mats: lijst });
  };

  /* dekking 1 = dicht en massief, 0 = weg */
  P.zetDekking = function (naam, dekking) {
    var e = this._materialen(naam), door = dekking < 0.999;
    e.mats.forEach(function (m) { if (m.transparent !== door) { m.transparent = door; m.needsUpdate = true; } m.depthWrite = !door; m.opacity = dekking; });
    e.groep.visible = dekking > 0.002;
  };
  /* u van 0 (dicht) naar 1 (weg): eerst glasachtig, dan helemaal doorzichtig, zoals in de film */
  P.zetWand = function (naam, u) {
    var glas = sm(u), weg = sm((u - 0.3) / 0.7);
    this.zetDekking(naam, (1 - 0.82 * glas) * (1 - weg));
  };
  /* p maal de verplaatsing van de groep (uit elkaar); 0 = op zijn plek */
  P.zetVerplaatsing = function (naam, p) {
    var e = this._materialen(naam), v = e.groep.userData.uit_elkaar_verplaatsing_m || VERPLAATSING[naam] || [0, 0, 0];
    e.groep.position.set(v[0] * p, v[1] * p, v[2] * p);
  };
  /* deel 0 tot 1: hoe doorzichtig het compostbed is (in de film 0.45) */
  P.zetBed = function (deel) { this.zetDekking('compostbed', 1 - deel); };
  /* koel = waas boven het bed, warm = slierten in het bed en onder de vloer; beide 0 tot 1 */
  P.zetNevel = function (koel, warm) {
    this._koel.value = koel; this._warm.value = warm; var aan = koel > 0.001 || warm > 0.001;
    this.nevelvlakken.forEach(function (m) { m.visible = aan; });
  };
  function zetFront(huls, front, tt) { huls.material.uniforms.uFront.value = front; huls.material.uniforms.uTt.value = tt; huls.visible = front > -0.05; }
  /* deel 0 tot 1: hoe ver het licht door het luchtkanaal is (vloer naar warmtewisselaar) */
  P.zetKanaal = function (deel, tt) { zetFront(this.kanaal, -0.1 + (this.kanaal.userData.lengte + 0.8) * deel, tt === undefined ? this._tijd.value * 0.8 : tt); };
  /* deel 0 tot 1: hoe ver het licht door de aanvoerleiding is (warmtewisselaar naar de dop buiten) */
  P.zetLeiding = function (deel, tt) { zetFront(this.leiding, -0.1 + (this.leiding.userData.lengte + 0.9) * deel, tt === undefined ? this._tijd.value * 1.5 : tt); };
  /* sterkte 0 tot 1: de warmtewisselaar licht op, met een zachte gloed eromheen */
  P.zetWisselaar = function (sterkte) {
    var e = this._materialen('warmtewisselaar');
    e.mats.forEach(function (m) { if (m.emissive) { m.emissive.setRGB(WARM[0], WARM[1], WARM[2]); m.emissiveIntensity = 0.55 * sterkte; } });
    this.wisselaarGloed.material.uniforms.uGloed.value = sterkte; this.wisselaarGloed.visible = sterkte > 0.001;
  };
  /* i = 0 tot 7; sterkte 0 tot 1.4; puls 0 tot 1 (verloop van de korte puls bij het aangaan; weglaten = geen puls) */
  P.zetMeetpunt = function (i, sterkte, puls) {
    var m = this.meetpunten[i], aan = sterkte > 0.001;
    m.kern.material.uniforms.uGloed.value = sterkte; m.halo.material.uniforms.uGloed.value = sterkte; m.kern.visible = m.halo.visible = aan;
    var w = puls === undefined ? 1 : puls, pg = (w <= 0 || w >= 1) ? 0 : 0.9 * Math.pow(1 - w, 1.5);
    m.puls.material.uniforms.uGloed.value = pg; m.puls.visible = pg > 0.001; m.puls.scale.setScalar(0.05 + 0.5 * sm(w));
  };
  /* tijd in seconden: laat de nevel en de pulsen lopen (roep dit elk beeld aan als de effecten vrij lopen) */
  P.zetTijd = function (t) { this._tijd.value = t; };

  /* WEBSITE: sterkte 0 tot 1, de nevel onder de acht sproeiers */
  P.zetSproei = function (sterkte) {
    this.sproeikegels.forEach(function (k) { k.material.uniforms.uS.value = sterkte; k.visible = sterkte > 0.002; });
  };
  /* WEBSITE: laat een groep oplichten om hem aan te wijzen. sterkte 0 tot 1, kleur als [r, g, b] lineair */
  P.zetAccent = function (naam, sterkte, kleur) {
    var e = this._materialen(naam), c = kleur || WARM;
    e.mats.forEach(function (m) { if (m.emissive) { m.emissive.setRGB(c[0], c[1], c[2]); m.emissiveIntensity = sterkte; } });
  };

  /* alles uit en het model weer heel */
  P.rust = function () {
    var zelf = this;
    Object.keys(this._eigen).forEach(function (n) { zelf.zetDekking(n, 1); zelf._eigen[n].groep.position.set(0, 0, 0); });
    this.zetNevel(0, 0); zetFront(this.kanaal, -1, 0); zetFront(this.leiding, -1, 0);
    if (this._eigen.warmtewisselaar) this.zetWisselaar(0); else { this.wisselaarGloed.visible = false; }
    for (var i = 0; i < this.meetpunten.length; i++) this.zetMeetpunt(i, 0);
    this.zetSproei(0);
  };

  /* Opname A op een beeld (1 tot 300, 30 per seconde) */
  P.opnameA = function (f) {
    this.rust(); this.zetTijd(f / 30);
    var u = (f - 31) / 64; this.zetWand('zijwand_links', u); this.zetWand('dak', u);
    this.zetNevel(f >= 66 ? sm((f - 70) / 50) : 0, f >= 66 ? sm((f - 92) / 58) : 0);
    this.zetKanaal(sm((f - 150) / 55), 0.8 * f / 30);
    this.zetWisselaar(sm((f - 190) / 50));
    this.zetLeiding(klem((f - 218) / 58), 1.5 * f / 30);
  };

  /* Opname B op een beeld (1 tot 300): meetpunten, daarna komen de wanden en het dak terug */
  P.opnameB = function (f) {
    this.rust(); this.zetTijd(f / 30);
    var zelf = this, tau = f - 150;
    if (f <= 150) { this.zetDekking('zijwand_links', 0); this.zetDekking('dak', 0); this.zetWand('zijwand_rechts', (f - 1) / 45); }
    else Object.keys(TERUG).forEach(function (n) {
      var a = TERUG[n][0], b = TERUG[n][1];
      if (tau < a) { zelf.zetDekking(n, 0); zelf.zetVerplaatsing(n, 0); return; }
      zelf.zetVerplaatsing(n, 1 - ease(klem((tau - a) / (b - a))));
      var weg = 1 - sm((tau - a) / 16), glas = 1 - sm((tau - a - 4) / 26);
      zelf.zetDekking(n, (1 - 0.82 * glas) * (1 - weg));
    });
    this.zetBed(0.45 * sm((f - 15) / 55));
    for (var k = 0; k < this.meetpunten.length; k++) {
      var f0 = 86 + k * 6, uu = (f - f0) / 7;
      var v = uu <= 0 ? 0 : (uu >= 1.6 ? 1 : (uu < 1 ? 1.4 * sm(uu) : 1.4 - 0.4 * sm((uu - 1) / 0.6)));
      this.zetMeetpunt(k, v, (f - f0) / 16);
    }
  };

  /* Camerastand van de film: positie en doel in modelcoordinaten, verticale beeldhoek en verschuiving van het beeldvenster.
     De verschuiving is een deel van de beeldhoogte (de filmcamera past op hoogte): bij 1920 x 1080 is 0.0625 gelijk aan 67.5 px. */
  function stand(c) {
    var az = c.az * Math.PI / 180, el = c.el * Math.PI / 180;
    return { positie: [c.t[0] - Math.cos(el) * Math.cos(az) * c.d, c.t[1] + Math.sin(el) * c.d, c.t[2] + Math.cos(el) * Math.sin(az) * c.d],
      doel: c.t.slice(), fovVerticaal: 28, verschuiving: c.sx / 1920 };   /* verschuiving = shift_x van Blender, als deel van de beeldhoogte */
  }
  function meng(a, b, u) {
    return { t: [0, 1, 2].map(function (k) { return a.t[k] + (b.t[k] - a.t[k]) * u; }), d: a.d + (b.d - a.d) * u, az: a.az + (b.az - a.az) * u, el: a.el + (b.el - a.el) * u, sx: a.sx + (b.sx - a.sx) * u };
  }
  var A0 = { t: [-0.9, 1.30, 0], d: 18.2, az: -58, el: 11, sx: 120 }, A1 = { t: [-2.2, 1.35, 0], d: 15.8, az: -44, el: 12, sx: 120 };
  var D1 = { t: [-0.5, 0.95, 0], d: 24.0, az: 56, el: 24, sx: 0 }, D2 = { t: [-0.5, 0.95, 0], d: 23.4, az: 57.5, el: 24, sx: 0 };
  var E1 = { t: [-4.7, 1.20, 0], d: 9.2, az: 23, el: 7.5, sx: 0 };
  P.filmCamera = function (opname, f) {
    if (opname === 'A') {
      var s = Math.max(0, (f - 30) / 270), a = 0.12, u = (s < a ? s * s / (2 * a) : s - a / 2) / (1 - a / 2);
      return stand(meng(A0, A1, u));
    }
    if (f <= 120) return stand(meng(A1, D1, sm((f - 1) / 119)));
    if (f <= 150) return stand(meng(D1, D2, (f - 120) / 30));
    var Tn = 150, q = (f - 150) / Tn, h00 = 2 * q * q * q - 3 * q * q + 1, h10 = q * q * q - 2 * q * q + q, h01 = -2 * q * q * q + 3 * q * q;
    function hm(p0, p1, pm) { return h00 * p0 + h10 * Tn * ((p0 - pm) / 30) + h01 * p1; }
    return stand({ t: [0, 1, 2].map(function (k) { return hm(D2.t[k], E1.t[k], D1.t[k]); }), d: hm(D2.d, E1.d, D1.d), az: hm(D2.az, E1.az, D1.az), el: hm(D2.el, E1.el, D1.el), sx: hm(D2.sx, E1.sx, D1.sx) });
  };
  /* Zet een THREE.PerspectiveCamera op een filmstand; breedte en hoogte van het beeld in pixels */
  P.zetFilmCamera = function (camera, opname, f, breedte, hoogte) {
    var c = this.filmCamera(opname, f);
    camera.fov = c.fovVerticaal; camera.position.set(c.positie[0], c.positie[1], c.positie[2]); camera.up.set(0, 1, 0); camera.lookAt(c.doel[0], c.doel[1], c.doel[2]);
    if (c.verschuiving) camera.setViewOffset(breedte, hoogte, c.verschuiving * hoogte, 0, breedte, hoogte); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); return c;
  };

  P.verwijder = function () {
    this.rust(); this.model.remove(this.groep);
    this.groep.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  };

  global.TCSEffecten = { maak: function (THREE, model, opties) { return new Effecten(THREE, model, opties); }, meetpunten: PUNTEN };
})(typeof window !== 'undefined' ? window : this);
