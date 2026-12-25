/* =================================================================
   ROI / besparingscalculator — Thermal Compost Systems
   Alles wordt intern omgerekend naar kWh warmtevraag, zodat de
   berekening identiek is ongeacht de gekozen energiedrager.
   Aannames staan als voorbeeldwaarden in het formulier en zijn
   voor de bezoeker aanpasbaar (geen black box).
   ================================================================= */
(function () {
  const form = document.getElementById('roi-form');
  const out = document.getElementById('roi-results');
  if (!form || !out) return;

  // ---- vaste (niet-zichtbare) omreken-aannames ----
  const GAS_KWH_M3 = 9.77;   // calorische waarde aardgas
  const BOILER_EFF = 0.82;   // rendement bestaande ketel op bovenwaarde (EST 2009: combiketels 82,5 %)
  const OWN_KW = 0.6;        // eigen stroomverbruik per module (600 W)

  // Vulling en warmte, uit het rekenvoorbeeld realistische vullingen (11 november 2026):
  // 14,6 t droge stof per vulling van 60 m³, 85 % organische stof, 45 % daarvan
  // afgebroken, 17,5 MJ per kg afgebroken organische stof, 85 % netto nuttig.
  // Eén vulling duurt twee maanden inclusief legen en vullen. De bezoeker kiest hoeveel
  // stookmaanden per jaar hij warmte gebruikt (6 tot 12), en of de module in de overige
  // maanden doorcomposteert zonder dat de warmte benut wordt.
  const HOURS_PER_YEAR = 8760;
  const T_DS_FILL = 14.6;     // ton droge stof per vulling
  const FILL_M3 = 60;         // m³ per vulling
  const F_OS = 0.85;          // aandeel organische stof in de droge stof
  const DEG = 0.45;           // deel van de organische stof dat afbreekt
  const MJ_PER_KG = 17.5;     // warmte per kg afgebroken organische stof
  const NET = 0.85;           // netto nuttig deel van de vrijgekomen warmte
  const FILL_HOURS = HOURS_PER_YEAR / 6;
  const KWH_PER_FILL = T_DS_FILL * 1000 * F_OS * DEG * MJ_PER_KG / 3.6 * NET;
  const MONTHS_PER_FILL = 2;
  // Onder deze warmtevraag raden we een systeem af. Daarboven krijgt de klant minstens
  // één module, ook als die niet al zijn warmte kwijt kan: de reden kan ook biologisch,
  // circulair of PR zijn.
  const MIN_GAS_M3 = 3000;
  // Overig organisch materiaal levert minder warmte per vulling: we rekenen met de
  // gemeten vulling van De Boerinn, 9,7 t droge stof in 55 m³, omgerekend 10,6 t per
  // 60 m³ in plaats van 14,6 t. De verlaging schaalt mee met het aandeel eigen
  // 'overig' in de vulling; aangevoerd materiaal rekent met de normale warmte.
  const T_DS_BOERINN = 9.7 * FILL_M3 / 55;
  // Nathan, 13 dec 2026: de vulling van De Boerinn en de Santini-vulling van HIC (veel tuinaarde,
  // weinig plantresten, 56 % as) zijn niet typisch. Eigen restmateriaal van tuinders is in de
  // praktijk vooral groen: snippers van takken en plantresten. 'Overig' rekent daarom met
  // dezelfde warmte als het rekenvoorbeeld; de verlaging van ongeveer 0,27 vervalt.
  const VERLAGING_OVERIG = 0;   // was 1 - T_DS_BOERINN / T_DS_FILL
  // Tuincentrum en kas: bij advies van meer dan één module hooguit 70 % van de
  // warmtevraag dekken, om efficiëntieredenen in de praktijk; met eigen 'overig' 55 %.
  const DEKKING_MAX_KAS = 0.7;
  const DEKKING_MAX_KAS_OVERIG = 0.55;
  // Veehouder en terreinbeheerder (Nathan, 12 dec 2026): we leveren nooit een systeem dat de
  // hele warmtevraag dekt. Bij meer dan één module hooguit 75 %.
  const DEKKING_MAX_OVERIGE = 0.75;
  // Tuincentrum en kas: Thermal Compost voert hooguit de helft aan van het materiaal
  // dat de modules bij deze warmtevraag nodig hebben. Minder eigen materiaal betekent
  // dan minder modules, maar nooit minder dan één.
  const AANVOER_MAX_KAS = 0.5;
  // Tuincentrum en kas: als de bezoeker zelf geen hoeveelheid invult, is er eigen materiaal
  // genoeg voor twee modules. Boven het verbruik waarbij de rekenhulp twee modules adviseert,
  // komt er 1 m³ eigen reststroom bij per 1.000 m³ aardgas(-equivalent). De rest voert
  // Thermal Compost aan, tot dat meer dan de helft van het materiaal in de modules zou zijn.
  const KAS_M3_PER_1000_GAS = 1;
  // Vermeden CO₂ door minder stoken. Aardgas: 56,2 kg CO₂/GJ x 31,65 MJ/Nm³ = 1,78 kg per m³
  // (RVO, Nederlandse energiedragerlijst januari 2026; CO2emissiefactoren.nl 1,782 kg/Nm³).
  // Stroom: 0,337 kg per kWh (CO2emissiefactoren.nl 2026, stroom onbekend). Bij 'anders'
  // is de brandstof onbekend en tellen we alleen de koolstof in de compost.
  const CO2_GAS_KG_M3 = 1.78;
  const CO2_ELEK_KG_KWH = 0.337;
  // Benutte warmte per module per jaar. Het rekenvoorbeeld van 11 november 2026 geeft 92.300 kWh
  // bij 8 stookmaanden en 138.400 bij 12. Nathan, 12 dec 2026: we zetten niet zo hoog in en
  // rekenen met 78 % daarvan: 72.000 kWh bij 8 stookmaanden, 108.000 bij 12 (afgerond op 100).
  const WARMTE_MARGE = 0.78;
  // Veehouder (Nathan, 13 dec 2026): het voorbeeld rekent met 82.000 kWh bij 8 stookmaanden
  // (123.000 bij 12), 15 euro verwerkingskosten per m³ mest en zonder compostwaarde, zodat de
  // uitkomst vooral van de warmte afhangt.
  const WARMTE_MARGE_VEE = 82000 / 92300;
  const kwhVoor = (maanden) => Math.round(KWH_PER_FILL * (seg() === 'vee' ? WARMTE_MARGE_VEE : WARMTE_MARGE) * maanden / MONTHS_PER_FILL / 100) * 100;

  // CO₂: koolstof die in de compost wordt vastgelegd in plaats van te vervluchtigen.
  // m³ × kg droge stof per m³ × C-gehalte × C niet verdampt × C→CO₂
  // Rekenen met nat gewicht zou de uitkomst ruim drie keer te hoog maken, want het
  // koolstofgehalte geldt voor de droge stof.
  const DS_PER_M3   = T_DS_FILL * 1000 / FILL_M3;   // 243 kg droge stof per m³
  const C_SHARE     = 0.5;   // koolstofgehalte van de droge stof
  const C_RETAINED  = 1 - DEG; // deel koolstof dat niet vervluchtigt: wat niet afbreekt (0,55)
  const C_TO_CO2    = 3.67;  // koolstof → CO₂ (44/12)

  /* ---- taal ----
     De rekenhulp draait op de Nederlandse en de Engelse site vanuit hetzelfde
     bestand. De taal komt uit <html lang>, zodat er geen tweede kopie hoeft te
     bestaan die na de eerste wijziging uit de pas gaat lopen. */
  const LANG = (document.documentElement.lang || 'nl').toLowerCase().startsWith('en') ? 'en' : 'nl';
  const LOC = LANG === 'en' ? 'en-GB' : 'nl-NL';
  const T = {
    nl: {
      gas: 'aardgas', elek: 'elektriciteit', anders: 'warmtekosten',
      warnHeat: 'Vul uw huidige warmtegebruik in voor een berekening.',
      warnModule: (min) => `Bij een warmtevraag onder ${min} raden we een systeem af.`,
      gasEq: (n) => `${n} m³ aardgas per jaar`, kwhEq: (n) => `${n} kWh per jaar`,
      warnNeg: 'Met deze invoer levert het systeem nog geen positieve jaarbesparing. Pas de hoeveelheden of aannames aan, of bespreek uw situatie met ons.',
      jaar: ' jaar', nvt: 'n.v.t.',
      grensPre: 'begrensd door uw ', grensFeed: 'reststroom', grensHeat: 'warmtevraag', grensMat: 'begrensd door beschikbaar materiaal',
      dektHeat: (p) => `dekt ${p}% van uw warmtevraag`,
      dektHeatVol: 'dekt uw volledige warmtevraag',
      dektFeed: (p) => `dekt ${p}% van uw verwerkingskosten`,
      vermeden: 'Vermeden ', vermedenProc: 'Vermeden verwerkingskosten',
      aanvoer: 'Aanvoerkosten feedstock', compost: 'Compostopbrengst',
      stroom: 'Eigen stroomverbruik', onderhoud: 'Onderhoud &amp; beheer',
      besparing: 'Jaarlijkse besparing', terugverdientijd: 'Terugverdientijd',
      investering: 'Totale investering', naJaar: (n) => `Resultaat na ${n} jaar`, systeem: 'Systeem', installatie: 'Installatie',
      modules: 'Aanbevolen modules', co2: 'Vermeden CO₂', tonJr: ' ton/jr',
      eia: 'EIA-voordeel', nettoInv: 'Netto', metEia: 'met EIA', zonder: 'zonder', en: 'en', gasgroei: 'gasprijsstijging',
      noteBasis: 'Indicatie op basis van uw invoer en de getoonde aannames.',
      noteEiaZin: 'De Energie-investeringsaftrek (EIA) is meegerekend.',
      noteSubsidie: 'Subsidie (SDE++/ISDE) is <strong>niet</strong> meegerekend.',
      noteSubsidieKan: 'Subsidie (SDE++/ISDE) is <strong>niet</strong> meegerekend en kan de terugverdientijd verder verkorten.',
      bEia: 'Belastingvoordeel EIA:', bNetto: 'Netto investering:', bEiaUit: 'niet meegerekend',
      bEiaHoe: (a, v) => `${a}% aftrek tegen ${v}% vennootschapsbelasting`,
      cta: 'Plan een gesprek over uw berekening',
      reset: 'Herstel standaardwaarden',
      bSituatie: 'Situatie:', bVerwarmt: 'Verwarmt nu met:', bVerbruik: 'Verbruik:',
      bRest: 'Eigen reststromen:', bHoeveel: 'Hoeveelheid:', bProc: 'Verwerkingskosten:',
      bAangepast: 'Zelf aangepaste aannames:', bStandaard: 'standaard',
      bUitkomst: 'UITKOMST', bGeen: 'geen positieve uitkomst',
      bGasJaar: ' m³ gas per jaar à ', bPerM3: ' per m³',
      bKwhJaar: ' kWh per jaar à ', bPerKwh: ' per kWh', bM3Jaar: ' m³ per jaar',
      bTerugverdien: 'Terugverdientijd:', bBesparing: 'Jaarlijkse besparing:',
      bInvestering: 'Totale investering:', bModules: 'Aanbevolen modules:',
      bDekking: 'Warmtedekking:', bCo2: 'Vermeden CO₂:', bTonJaar: ' ton per jaar',
      kort1: ' systeem', kortN: ' systemen', kortPer: ' per jaar, terugverdientijd ',
    },
    en: {
      gas: 'natural gas', elek: 'electricity', anders: 'heating costs',
      warnHeat: 'Enter your current heat use to see a calculation.',
      warnModule: (min) => `Below a heat demand of ${min} we advise against a system.`,
      gasEq: (n) => `${n} m³ of natural gas per year`, kwhEq: (n) => `${n} kWh per year`,
      warnNeg: 'With this input the system does not yet produce a positive annual saving. Adjust the amounts or the assumptions, or talk your situation through with us.',
      jaar: ' years', nvt: 'n/a',
      grensPre: 'limited by your ', grensFeed: 'residual material', grensHeat: 'heat demand', grensMat: 'limited by available material',
      dektHeat: (p) => `covers ${p}% of your heat demand`,
      dektHeatVol: 'covers your entire heat demand',
      dektFeed: (p) => `covers ${p}% of your processing costs`,
      vermeden: 'Avoided ', vermedenProc: 'Avoided processing costs',
      aanvoer: 'Feedstock supply costs', compost: 'Compost revenue',
      stroom: 'Own electricity use', onderhoud: 'Maintenance &amp; management',
      besparing: 'Annual saving', terugverdientijd: 'Payback period',
      investering: 'Total investment', naJaar: (n) => `Result after ${n} years`, systeem: 'System', installatie: 'Installation',
      modules: 'Recommended modules', co2: 'Avoided CO₂', tonJr: ' tonnes/yr',
      eia: 'EIA benefit', nettoInv: 'Net', metEia: 'with EIA', zonder: 'without', en: 'and', gasgroei: 'gas price rise',
      noteBasis: 'An indication based on your input and the assumptions shown.',
      noteEiaZin: 'The Dutch Energy Investment Allowance (EIA) is included.',
      noteSubsidie: 'Subsidy (SDE++/ISDE) is <strong>not</strong> included.',
      noteSubsidieKan: 'Subsidy (SDE++/ISDE) is <strong>not</strong> included and can shorten the payback period further.',
      bEia: 'EIA tax benefit:', bNetto: 'Net investment:', bEiaUit: 'not included',
      bEiaHoe: (a, v) => `${a}% deduction at ${v}% corporation tax`,
      cta: 'Book a call about your calculation',
      reset: 'Restore default values',
      bSituatie: 'Situation:', bVerwarmt: 'Currently heating with:', bVerbruik: 'Consumption:',
      bRest: 'Own residual streams:', bHoeveel: 'Amount:', bProc: 'Processing costs:',
      bAangepast: 'Assumptions you changed:', bStandaard: 'default',
      bUitkomst: 'RESULT', bGeen: 'no positive result',
      bGasJaar: ' m³ gas per year at ', bPerM3: ' per m³',
      bKwhJaar: ' kWh per year at ', bPerKwh: ' per kWh', bM3Jaar: ' m³ per year',
      bTerugverdien: 'Payback period:', bBesparing: 'Annual saving:',
      bInvestering: 'Total investment:', bModules: 'Recommended modules:',
      bDekking: 'Heat coverage:', bCo2: 'Avoided CO₂:', bTonJaar: ' tonnes per year',
      kort1: ' system', kortN: ' systems', kortPer: ' per year, payback ',
    },
  }[LANG];

  const nl0 = new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 });
  const nl1 = new Intl.NumberFormat(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const euro = (n) => '€ ' + nl0.format(Math.round(n));
  const plus = (n) => '+ ' + euro(n);
  const minus = (n) => '– ' + euro(Math.abs(n));
  const signed = (n) => (n >= 0 ? '+ ' : '– ') + euro(Math.abs(n));

  // Velden met data-duizendtal (het gasverbruik) tonen hele getallen met een scheidingsteken voor de
  // duizendtallen (70.000, in het Engels 70,000). Bij het lezen tellen alleen de cijfers.
  const isDuizendtal = (el) => el && el.hasAttribute('data-duizendtal');
  const cijfers = (t) => String(t).replace(/[^0-9]/g, '');
  const metPunten = (t) => { const c = cijfers(t).replace(/^0+(?=\d)/, ''); return c ? nl0.format(Number(c)) : ''; };
  const num = (id) => {
    const el = document.getElementById(id);
    const v = isDuizendtal(el) ? parseFloat(cijfers(el.value)) : parseFloat(el.value);
    return isFinite(v) && v > 0 ? v : 0;
  };
  // Tijdens het typen: het getal opnieuw opmaken en de cursor achter hetzelfde cijfer houden.
  form.querySelectorAll('input[data-duizendtal]').forEach((el) => {
    el.value = metPunten(el.value); el.defaultValue = el.value;
    el.addEventListener('input', () => {
      const pos = el.selectionStart == null ? el.value.length : el.selectionStart;
      const voor = cijfers(el.value.slice(0, pos)).length;
      const nieuw = metPunten(el.value);
      if (nieuw === el.value) return;
      el.value = nieuw;
      let p = 0, n = 0;
      while (p < nieuw.length && n < voor) { if (/[0-9]/.test(nieuw[p])) n++; p++; }
      try { el.setSelectionRange(p, p); } catch (e) { /* niet elk veld kent een cursor */ }
    });
  });
  const seg = () => (form.querySelector('input[name="seg"]:checked') || {}).value || 'kas';

  // Benutte warmte per module volgt het aantal stookmaanden, tenzij de bezoeker het zelf aanpast.
  const kwhInput = document.getElementById('a-kwh');
  let kwhTouched = false;
  if (kwhInput) kwhInput.addEventListener('input', () => { kwhTouched = true; });
  const stookmaanden = () => Math.min(12, Math.max(6, num('roi-months') || 8));
  // Doorcomposteren buiten het stookseizoen: de module draait dan het hele jaar.
  // Het vinkje zet zichzelf aan als dat financieel beter uitpakt (zie render),
  // tot de bezoeker het zelf aan- of uitzet.
  const summerEl = document.getElementById('roi-summer');
  let summerTouched = false;
  if (summerEl) ['input', 'change'].forEach((ev) => summerEl.addEventListener(ev, () => { summerTouched = true; }));
  const doorcomposteren = () => !!(summerEl && summerEl.checked) || stookmaanden() >= 12;

  // Ook het gasverbruik verschilt sterk per segment: een veehouderij stookt een
  // veelvoud van een tuincentrum. Vult het veld voor, tenzij de bezoeker het zelf aanpast.
  const GAS_PER_SEG = { vee: 65000, terrein: 20000, kas: 70000 };
  const gasInput = document.getElementById('roi-gas-m3');
  let gasTouched = false;
  if (gasInput) gasInput.addEventListener('input', () => { gasTouched = true; });

  // Gasprijs per segment: tuincentra en kassen hebben een lager tarief.
  // Tuincentrum en kas: 0,65 per m³ sinds 13 dec 2026 (Nathan; was 1,35).
  const GAS_PRICE_PER_SEG = { vee: 1.65, terrein: 1.75, kas: 0.65 };
  const priceInput = document.getElementById('roi-gas-price');
  let priceTouched = false;
  if (priceInput) priceInput.addEventListener('input', () => { priceTouched = true; });

  // Verwerkingskosten per soort reststroom: mest 35 per m³, groen- en snoeiafval
  // meestal geen (blijft op het terrein), overig 28 per m³ (Nathan, 13 dec 2026: versoberd;
  // eerder 10 cent per kg, ongeveer 45 per m³).
  // Mest bij de veehouder: 15 per m³ (voorbeeld veehouder, Nathan, 13 dec 2026).
  const PROC_PER_TYPE = { mest: 35, groen: 0, overig: 28 };
  const PROC_MEST_VEE = 15;
  // Compostwaarde per m³ input: bij de veehouder 0 in het voorbeeld, anders 17,50.
  const COMPOST_PER_SEG = { vee: 0, terrein: 17.5, kas: 17.5 };
  const compostInput = document.getElementById('a-compostval');
  let compostTouched = false;
  if (compostInput) compostInput.addEventListener('input', () => { compostTouched = true; });
  const procInput = document.getElementById('roi-proc');
  let procTouched = false;
  if (procInput) procInput.addEventListener('input', () => { procTouched = true; });

  // Een veld dat de rekenhulp zelf invult, krijgt die waarde ook als standaard,
  // zodat het niet telt als iets wat de bezoeker heeft aangepast.
  const vulIn = (el, waarde) => { el.value = String(waarde); el.defaultValue = el.value; };

  // Soort reststroom volgt het segment, tot de bezoeker zelf kiest.
  const TYPE_PER_SEG = { vee: 'mest', terrein: 'groen', kas: 'overig' };
  const typeInput = document.getElementById('roi-type');
  let typeTouched = false;
  // 'input' komt in de browser vóór 'change' en vóór de herberekening van het formulier
  if (typeInput) ['input', 'change'].forEach((ev) => typeInput.addEventListener(ev, () => { typeTouched = true; }));

  // Eigen reststroom per vulling van 60 m³. Mest telt voor de helft: 30 m³ mest,
  // aangevuld met 30 m³ stro, voerresten en dergelijke van het eigen erf (geen kosten).
  // Groen en overig vullen de hele vulling.
  const EIGEN_M3_PER_VULLING = { mest: 30, groen: 60, overig: 60 };
  // Het volume volgt wat de berekende modules nodig hebben, tot de bezoeker zelf invult.
  const volInput = document.getElementById('roi-volume');
  let volTouched = false;
  if (volInput) volInput.addEventListener('input', () => { volTouched = true; });

  // Energie-investeringsaftrek (EIA): een deel van de investering is aftrekbaar van de
  // winst. Het voordeel is die aftrek maal het belastingtarief; we gaan uit van een bv
  // (vennootschapsbelasting). Standaard aan; de bezoeker zet het vinkje uit bij de aannames.
  // Standaard het percentage voor 2027: 45,5 % aftrek (Belastingplan 2027; in 2026 was het 40 %),
  // vanaf een investering van 2.500 euro (RVO). Nathan, 12 december 2026: geen deal wordt nog
  // voor 2027 gesloten. Vpb: 19 % tot en met 200.000 euro belastbaar bedrag, 25,8 % daarboven
  // (Belastingdienst; het Belastingplan 2027 wijzigt deze tarieven niet).
  const EIA_MIN_INVESTERING = 2500;
  const GASGROEI_MAX = 30;   // bovengrens voor het invoerveld gasprijsstijging (% per jaar)
  const eiaEl = document.getElementById('a-eia-on');
  const pct = (id) => Math.min(100, num(id));
  const pctTxt = (n) => new Intl.NumberFormat(LOC, { maximumFractionDigits: 1 }).format(n);

  // ---- toon/verberg velden op basis van keuzes ----
  function sync() {
    const energy = document.getElementById('roi-energy').value;
    document.querySelector('.roi-when-gas').hidden = energy !== 'gas';
    document.querySelector('.roi-when-elek').hidden = energy !== 'elek';
    document.querySelector('.roi-when-anders').hidden = energy !== 'anders';

    // benutte warmte per module volgt de stookmaanden, zolang de bezoeker het veld niet zelf invulde
    const uit = document.getElementById('roi-months-out');
    if (uit) uit.textContent = String(stookmaanden());
    const zomer = document.querySelector('.roi-when-summer');
    if (zomer) zomer.hidden = stookmaanden() >= 12;
    if (gasInput && !gasTouched) vulIn(gasInput, metPunten(GAS_PER_SEG[seg()] || 20000));
    if (priceInput && !priceTouched) vulIn(priceInput, (GAS_PRICE_PER_SEG[seg()] || 1.65).toFixed(2));
    if (compostInput && !compostTouched) vulIn(compostInput, COMPOST_PER_SEG[seg()] ?? 17.5);
    else if (compostInput) compostInput.defaultValue = String(COMPOST_PER_SEG[seg()] ?? 17.5);   // Herstel standaardwaarden kent de waarde van deze situatie
    if (typeInput && !typeTouched) {
      const t = TYPE_PER_SEG[seg()] || 'geen';
      [...typeInput.options].forEach((o) => { o.selected = o.defaultSelected = (o.value === t); });
    }
    const soort = typeInput ? typeInput.value : 'geen';
    if (procInput && !procTouched && soort in PROC_PER_TYPE) vulIn(procInput, seg() === 'vee' && soort === 'mest' ? PROC_MEST_VEE : PROC_PER_TYPE[soort]);

    const type = document.getElementById('roi-type').value;
    const hasFeed = type !== 'geen';
    document.querySelector('.roi-when-has').hidden = !hasFeed;
    // verwerkingskosten gelden voor élk segment met eigen reststroom (ook tuincentrum/kas)
    document.querySelector('.roi-when-proc').hidden = !hasFeed;
    document.querySelectorAll('.roi-when-eia').forEach((el) => { el.hidden = !(eiaEl && eiaEl.checked); });
    document.querySelectorAll('.roi-when-gasgroei').forEach((el) => { el.hidden = energy !== 'gas'; });
  }

  // ---- berekening ----
  function calcKern(zomerKeuze, maxM = Infinity) {
    const energy = document.getElementById('roi-energy').value;
    const type = document.getElementById('roi-type').value;
    const s = seg();
    const hasFeed = type !== 'geen';

    const maanden = stookmaanden();                      // maanden waarin de warmte benut wordt
    const door = zomerKeuze === undefined ? doorcomposteren() : (zomerKeuze || maanden >= 12);
    const draaimaanden = door ? 12 : maanden;            // maanden waarin de module composteert
    const fills = draaimaanden / MONTHS_PER_FILL;        // vullingen per jaar
    const runHours = fills * FILL_HOURS;                 // draaiuren per jaar
    const heatNormaal = kwhVoor(maanden);                // benutte kWh/jaar per module bij een normale vulling
    const modulePrice = num('a-price');
    const installCost = num('a-install');
    const maintenance = num('a-maint');
    const lifetime = num('a-life') || 15;
    const compostVal = num('a-compostval');        // compostwaarde per m³ ingangsmateriaal
    const elecPriceOwn = num('a-elec');
    const aanvoerCost = num('a-aanvoer');

    // 1) huidige warmtevraag → kWh/jaar + prijs per kWh
    let heatDemand = 0, energyLabel = 'warmtekosten', pricePerKwh = 0;
    if (energy === 'gas') {
      heatDemand = num('roi-gas-m3') * GAS_KWH_M3 * BOILER_EFF;
      pricePerKwh = num('roi-gas-price') / (GAS_KWH_M3 * BOILER_EFF);
      energyLabel = T.gas;
    } else if (energy === 'elek') {
      heatDemand = num('roi-elek-kwh');
      pricePerKwh = num('roi-elek-price');
      energyLabel = T.elek;
    } else {
      heatDemand = num('roi-anders-kwh');
      pricePerKwh = num('roi-anders-price');
      energyLabel = T.anders;
    }

    // 2) hoeveel modules? Zoveel als er volledig benut worden binnen de warmtevraag.
    // Is de vraag kleiner dan één module, maar minstens MIN_GAS_M3 aardgas, dan toch één
    // module die een deel van zijn warmte benut. De rest van de warmtevraag dekt de klant
    // met de bestaande installatie. De eigen reststroom begrenst het aantal niet.
    // Bij een tuincentrum of kas met meer dan één module hooguit DEKKING_MAX_KAS.
    const minDemand = MIN_GAS_M3 * GAS_KWH_M3 * BOILER_EFF;
    const m3PerModule = fills * FILL_M3;
    const eigenPerVulling = EIGEN_M3_PER_VULLING[type] || 0;
    let kasDekkingGrens = false;
    const aantalVoor = (heat) => {
      if (!(heatDemand > 0 && heat > 0)) return 0;
      const vol = Math.floor(heatDemand / heat);
      if (vol < 1) return heatDemand >= minDemand ? 1 : 0;
      if (s === 'kas' && vol > 1) {
        const max = type === 'overig' ? DEKKING_MAX_KAS_OVERIG : DEKKING_MAX_KAS;
        const n = Math.max(1, Math.floor(max * heatDemand / heat));
        if (n < vol) kasDekkingGrens = true;
        return n;
      }
      if (vol > 1) return Math.max(1, Math.floor(DEKKING_MAX_OVERIGE * heatDemand / heat));
      return vol;
    };
    // Eigen reststroom als de bezoeker zelf niets invult. Veehouder en terreinbeheerder:
    // wat de modules opnemen. Tuincentrum en kas: één module naar rato van de benutte warmte;
    // vanaf twee modules genoeg voor twee, plus 1 m³ per 1.000 m³ aardgas boven het verbruik
    // waarbij de rekenhulp twee modules gaat adviseren.
    const gasEquivalent = heatDemand / (GAS_KWH_M3 * BOILER_EFF);
    const heatVol = kwhTouched ? num('a-kwh')
      : Math.round(heatNormaal * (1 - (type === 'overig' ? VERLAGING_OVERIG : 0)) / 100) * 100;
    const dekkingKas = type === 'overig' ? DEKKING_MAX_KAS_OVERIG : DEKKING_MAX_KAS;
    const gasTweeModules = 2 * heatVol / (dekkingKas * GAS_KWH_M3 * BOILER_EFF);
    const volumeVoor = (n, heat) => {
      if (type === 'geen') return 0;
      if (volTouched) return num('roi-volume');
      const perModule = fills * eigenPerVulling;
      if (s !== 'kas') return n * perModule;
      if (n <= 1) {
        const gebruikt = n > 0 && heat > 0 ? Math.min(1, heatDemand / (n * heat)) : 1;
        return n * perModule * gebruikt;
      }
      return 2 * perModule + Math.max(0, gasEquivalent - gasTweeModules) * KAS_M3_PER_1000_GAS / 1000;
    };
    // Plafond op de aanvoer bij tuincentrum en kas (niet bij mest: dat vult het eigen terrein aan).
    // Met eigen materiaal: Thermal Compost levert hooguit de helft van wat er in de modules gaat.
    // Zonder eigen materiaal: hooguit de helft van wat de modules bij de warmtevraag nodig hebben.
    const aanvoerPlafond = s === 'kas' && type !== 'mest';
    let materiaalGrens = false;
    const begrens = (n, vol) => {
      if (!aanvoerPlafond || n <= 1) return n;
      const kan = type === 'geen'
        ? Math.max(1, Math.floor(AANVOER_MAX_KAS * n * m3PerModule / m3PerModule))
        : Math.max(1, Math.floor(vol / ((1 - AANVOER_MAX_KAS) * m3PerModule)));
      if (kan < n) { materiaalGrens = true; return kan; }
      return n;
    };
    // Warmte per module hangt bij 'overig' af van het aandeel eigen materiaal, en dat
    // aandeel van het aantal modules. Een paar rondes rekenen zetten dat vast.
    let heatPerModule, modules, nWarmte = 0, aandeel = 0;
    if (kwhTouched) {
      heatPerModule = num('a-kwh');
      kasDekkingGrens = false; materiaalGrens = false;
      nWarmte = aantalVoor(heatPerModule);
      modules = Math.min(begrens(nWarmte, volumeVoor(nWarmte, heatPerModule)), maxM);
    } else {
      const ronde = (a) => {
        const heat = Math.round(heatNormaal * (1 - VERLAGING_OVERIG * a) / 100) * 100;
        kasDekkingGrens = false; materiaalGrens = false;
        const n = aantalVoor(heat);
        const vol = volumeVoor(n, heat);
        const m = Math.min(begrens(n, vol), maxM);
        const volgend = type === 'overig' && m > 0 ? Math.min(1, vol / (m * m3PerModule)) : a;
        return { heat, n, m, volgend, kd: kasDekkingGrens, mg: materiaalGrens };
      };
      aandeel = type === 'overig' ? 1 : 0;
      let uit = ronde(aandeel);
      const gezien = [uit.m];
      for (let i = 0; i < 10 && type === 'overig' && uit.m > 0; i++) {
        if (Math.abs(uit.volgend - aandeel) < 0.001) break;
        aandeel = uit.volgend;
        uit = ronde(aandeel);
        // springt het aantal heen en weer, dan kiezen we voorzichtig het kleinste
        if (gezien.length >= 2 && gezien[gezien.length - 2] === uit.m && gezien[gezien.length - 1] !== uit.m) {
          const kleinste = Math.min(uit.m, gezien[gezien.length - 1]);
          if (uit.m !== kleinste) { aandeel = uit.volgend; uit = ronde(aandeel); }
          break;
        }
        gezien.push(uit.m);
      }
      heatPerModule = uit.heat; modules = uit.m; nWarmte = uit.n;
      kasDekkingGrens = uit.kd; materiaalGrens = uit.mg;
    }
    const eigenNodig = modules * fills * eigenPerVulling;   // eigen reststroom die de modules opnemen
    const volume = volumeVoor(Math.max(nWarmte, modules), heatPerModule);
    // Het aantal volgt altijd uit de warmtevraag; dat tonen we, anders lijkt de
    // rekenhulp stuk als meer reststroom invullen niets verandert.
    const grens = modules < 1 ? null
      : (materiaalGrens ? (type === 'geen' ? 'mat' : T.grensFeed) : (kasDekkingGrens ? T.grensFeed : T.grensHeat));

    const heatCovered = Math.min(modules * heatPerModule, heatDemand);

    // 3) jaarlijkse posten
    const vermedenEnergie = heatCovered * pricePerKwh;

    // Hoeveel materiaal gaat er doorheen? De modules worden altijd helemaal gevuld:
    // eerst met de eigen reststroom, het tekort wordt aangevoerd. Dit getal voedt de
    // verwerkings- en aanvoerkosten, de compost en de CO₂-berekening.
    const capacityM3 = modules * m3PerModule;                // wat de systemen verwerken
    const ownM3 = hasFeed ? Math.min(volume, eigenNodig) : 0;
    // tekort aan eigen reststroom wordt aangevoerd (bij mest alleen het mestdeel,
    // stro en dergelijke komen van het erf; zonder eigen materiaal de hele vulling)
    const aanvoerM3 = hasFeed ? eigenNodig - ownM3 : capacityM3;
    const processedM3 = capacityM3;

    // eigen reststroom → vermeden verwerkingskosten; tekort → aanvoerkosten.
    // Wie mest heeft vult altijd kosteloos aan met materiaal van het eigen terrein,
    // en een veehouder komt altijd kosteloos aan materiaal.
    const verwerkingLine = ownM3 * num('roi-proc');
    const aanvoerLine = (type === 'mest' || s === 'vee') ? 0 : aanvoerM3 * aanvoerCost;

    // compost volgt het materiaal dat er werkelijk doorheen gaat, niet het aantal modules
    const compostValue = processedM3 * compostVal;
    const ownElec = modules * OWN_KW * runHours * elecPriceOwn;
    const onderhoud = modules * maintenance;

    const jaarBesparing = vermedenEnergie + verwerkingLine - aanvoerLine + compostValue - ownElec - onderhoud;
    const investering = modules * (modulePrice + installCost);
    const payback = jaarBesparing > 0 ? investering / jaarBesparing : null;
    const naLevensduur = jaarBesparing * lifetime - investering;
    // EIA: het aantal modules volgt uit de berekening zonder belastingvoordeel, zodat het
    // advies niet verandert met het vinkje. Het voordeel verlaagt daarna de investering.
    const eiaAan = !!(eiaEl && eiaEl.checked) && investering >= EIA_MIN_INVESTERING;
    const eiaPct = pct('a-eia'), vpbPct = pct('a-vpb');
    const eiaVoordeel = eiaAan ? investering * eiaPct / 100 * vpbPct / 100 : 0;
    const nettoInvestering = investering - eiaVoordeel;
    const paybackNetto = jaarBesparing > 0 ? nettoInvestering / jaarBesparing : null;
    const naLevensduurNetto = jaarBesparing * lifetime - nettoInvestering;
    // Het veld is de stijging boven de inflatie. Standaard 6,2 %: 9,7 % per jaar voor consumenten
    // over 2016-2026 (opgave Nathan) min 3,3 % inflatie per jaar (CBS, CPI 2016 = 100,32 en
    // 2025 = 134,56): 1,097 / 1,033 = 1,062. Alle bedragen blijven zo in euro's van nu.
    // Gasprijsstijging (Nathan, 12 dec 2026): alleen de regel vermeden aardgas groeit mee, de
    // andere posten blijven gelijk. Jaar 1 rekent met de gasprijs die de bezoeker invult.
    // Het aantal modules volgt, net als bij de EIA, uit de berekening zonder stijging.
    const gasGroeiPct = energy === 'gas' ? Math.min(GASGROEI_MAX, num('a-gasgroei')) : 0;
    const overigePosten = jaarBesparing - vermedenEnergie;
    const opbrengstJaar = (t) => overigePosten + vermedenEnergie * Math.pow(1 + gasGroeiPct / 100, t - 1);
    let totaalLevensduur = 0;
    for (let t = 1; t <= Math.round(lifetime); t++) totaalLevensduur += opbrengstJaar(t);
    // terugverdientijd: het moment waarop de opgetelde opbrengst de netto investering inhaalt
    let tvt = paybackNetto;
    if (gasGroeiPct > 0) {
      tvt = null;
      for (let t = 1, som = 0; t <= 100; t++) {
        const o = opbrengstJaar(t);
        if (o > 0 && som + o >= nettoInvestering) { tvt = (t - 1) + (nettoInvestering - som) / o; break; }
        som += o;
      }
    }
    const resultaat = totaalLevensduur - nettoInvestering;

    // CO₂ — koolstof die in de compost vastgelegd blijft i.p.v. te vervluchtigen,
    // berekend over het materiaal dat er werkelijk doorheen gaat
    // vastgelegd in de compost: droge stof volgt de vulling (bij eigen 'overig' De Boerinn)
    const aandeelOverig = type === 'overig' && processedM3 > 0 ? Math.min(1, ownM3 / processedM3) : 0;
    const dsPerM3 = DS_PER_M3 * (1 - VERLAGING_OVERIG * aandeelOverig);
    const co2Compost = processedM3 * dsPerM3 * C_SHARE * C_RETAINED * C_TO_CO2;
    // vermeden door minder stoken
    const co2Stoken = energy === 'gas' ? heatCovered / (GAS_KWH_M3 * BOILER_EFF) * CO2_GAS_KG_M3
      : (energy === 'elek' ? heatCovered * CO2_ELEK_KG_KWH : 0);
    const co2Net = co2Compost + co2Stoken;

    const dekking = heatDemand > 0 ? heatCovered / heatDemand : 0;

    return {
      s, type, hasFeed, energy, energyLabel, modules,
      vermedenEnergie, verwerkingLine, aanvoerLine, compostValue, ownElec, onderhoud,
      jaarBesparing, investering, payback, naLevensduur, lifetime, co2Net,
      eiaAan: eiaAan && eiaVoordeel > 0, eiaPct, vpbPct, eiaVoordeel, nettoInvestering, paybackNetto, naLevensduurNetto,
      gasGroeiPct, tvt, totaalLevensduur, resultaat,
      heatDemand, volume, grens, minDemand, heatPerModule, heatCovered, ownM3, aanvoerM3, co2Compost, co2Stoken,
      dekking, perModule: modulePrice + installCost, modulePrice, installCost,
      processedM3, eigenNodig, feedDekking: hasFeed && volume > 0 ? Math.min(1, ownM3 / volume) : 0,
    };
  }

  // Een module komt er alleen bij als de terugverdientijd daardoor hooguit PAYBACK_MARGE
  // jaar langer wordt dan bij één module minder. Zonder die rem kan meer eigen materiaal
  // een extra, grotendeels aangevoerde module opleveren en de terugverdientijd ineens
  // verlengen; met de rem loopt de uitkomst geleidelijk.
  const PAYBACK_MARGE = 0.5;
  function calc(zomerKeuze) {
    const vrij = calcKern(zomerKeuze);
    if (vrij.modules <= 1 || !vrij.payback) return vrij;
    let gekozen = calcKern(zomerKeuze, 1);
    if (!gekozen.payback) return vrij;
    for (let m = 2; m <= vrij.modules; m++) {
      const kandidaat = m === vrij.modules ? vrij : calcKern(zomerKeuze, m);
      if (!kandidaat.payback || kandidaat.payback > gekozen.payback + PAYBACK_MARGE) break;
      gekozen = kandidaat;
    }
    if (gekozen.modules < vrij.modules) gekozen.grens = gekozen.type === 'geen' ? 'mat' : T.grensFeed;
    return gekozen;
  }

  /* De standaardwaarde van een aanname. De warmte per module is de uitzondering:
     die vult het formulier zelf in op basis van het gekozen segment. */
  let kwhStandaard = '';
  const standaardVan = (el) => {
    if (el.id === 'a-kwh') return kwhStandaard;
    if (el.id === 'roi-gas-m3') return GAS_PER_SEG[seg()] ? metPunten(GAS_PER_SEG[seg()]) : el.defaultValue;
    return el.defaultValue;
  };

  /* Terugzetknop: alleen zichtbaar zodra de bezoeker echt iets heeft veranderd,
     zodat hij niet in de weg staat bij wie de aannames laat staan. */
  const resetKnop = document.querySelector('.roi-reset');
  if (resetKnop) {
    resetKnop.textContent = T.reset;
    resetKnop.addEventListener('click', () => {
      form.querySelectorAll('.roi-assumptions input').forEach((el) => {
        if (el.type === 'checkbox') el.checked = el.defaultChecked;
        else el.value = standaardVan(el);
      });
      kwhTouched = false; compostTouched = false;
      render();
      resetKnop.blur();
    });
  }
  const toonReset = () => {
    if (!resetKnop) return;
    const anders = [...form.querySelectorAll('.roi-assumptions input')]
      .some((el) => (el.type === 'checkbox' ? el.checked !== el.defaultChecked : el.value !== standaardVan(el)));
    resetKnop.hidden = !anders;
  };

  // ---- weergave ----
  let uitkomstNu = null;
  function render() {
    sync();
    // Doorcomposteren alleen aanzetten als het over de levensduur meer oplevert.
    // De standaardstand gaat mee, zodat een automatisch vinkje niet telt als
    // iets wat de bezoeker zelf heeft aangepast.
    if (summerEl && !summerTouched && stookmaanden() < 12) {
      // Kies de optie met het beste resultaat over de levensduur, tenzij de terugverdientijd
      // daarvan meer dan PAYBACK_MARGE jaar langer is dan die van de andere optie.
      const zonder = calc(false), met = calc(true);
      let beter;
      if (!met.payback || met.modules < 1) beter = false;
      else if (!zonder.payback || zonder.modules < 1) beter = true;
      else {
        const meer = met.naLevensduur > zonder.naLevensduur ? met : zonder;
        const ander = meer === met ? zonder : met;
        const keuze = meer.payback <= ander.payback + PAYBACK_MARGE ? meer : ander;
        beter = keuze === met;
      }
      summerEl.checked = beter;
      summerEl.defaultChecked = beter;
    }
    const r = calc();
    if (volInput && !volTouched) {
      volInput.value = String(Math.round(r.volume));
      volInput.defaultValue = volInput.value;
    }
    if (kwhInput && !kwhTouched) {
      kwhInput.value = String(r.heatPerModule);
      kwhStandaard = kwhInput.value;
    }
    toonReset();

    const badge = '';

    let warn = '';
    if (r.heatDemand <= 0) {
      warn = `<div class="roi-warn">${T.warnHeat}</div>`;
    } else if (r.modules < 1) {
      const min = r.energy === 'gas'
        ? T.gasEq(nl0.format(MIN_GAS_M3))
        : T.kwhEq(nl0.format(Math.round(r.minDemand / 1000) * 1000));
      warn = `<div class="roi-warn">${T.warnModule(min)}</div>`;
    } else if (r.jaarBesparing <= 0) {
      warn = `<div class="roi-warn">${T.warnNeg}</div>`;
    }

    const eia = r.eiaAan;
    const tvt = r.tvt;
    const paybackTxt = tvt ? nl1.format(tvt) + T.jaar : T.nvt;

    // Bij meer dan één module de verdubbeling van de investering navolgbaar maken,
    // en laten zien welk deel van de warmtevraag er gedekt wordt.
    // investering uitgesplitst in systeem en installatie, per module als het er meer zijn
    const maal = r.modules > 1 ? `${r.modules}x ` : '';
    const kort = (n) => '€' + nl0.format(Math.round(n));
    const perStuk = `<span class="roi-sub">${T.systeem}: ${maal}${kort(r.modulePrice)}</span>`
      + `<span class="roi-sub">${T.installatie}: ${maal}${kort(r.installCost)}</span>`;
    // resultaat als kleine optelsom: totale opbrengst, min investering, netto
    const som = `<dd class="roi-sum">`
      + `<span>${euro(r.totaalLevensduur)}</span>`
      + `<span class="roi-sum-min">${minus(r.investering)}</span>`
      + (eia ? `<span class="roi-sum-min">${T.eia} ${plus(r.eiaVoordeel)}</span>` : '')
      + `<span class="roi-sum-line"></span>`
      + `<span>${signed(r.resultaat)}</span></dd>`;
    // met EIA staat het belastingvoordeel als regel in de optelsom van het resultaat
    // laat zien welke van de twee grenzen het aantal bepaalt
    const grensTxt = r.grens
      ? `<span class="roi-sub">${r.grens === 'mat' ? T.grensMat : T.grensPre + r.grens}</span>` : '';
    // Elke opbrengstregel die tegen een capaciteitsgrens aanloopt legt zichzelf uit.
    // Regels die de volle vraag dekken blijven schoon.
    const dekPct = Math.round(r.dekking * 100);
    // Ook bij volledige dekking iets tonen: dat is de beste uitkomst en die
    // verdient een zin, in plaats van dat er dan juist niets staat.
    const energieSub = r.dekking > 0
      ? `<span class="roi-sub">${dekPct >= 100 ? T.dektHeatVol : T.dektHeat(dekPct)}</span>` : '';
    const restNote = '';

    const lines = [];
    lines.push(`<li><span>${T.vermeden}${r.energyLabel}${energieSub}</span><span>${plus(r.vermedenEnergie)}</span></li>`);
    if (r.hasFeed && r.verwerkingLine > 0) {
      // laten zien welk deel van de reststroom er werkelijk doorheen gaat: de rest
      // voert de klant nog steeds af en blijft dus geld kosten
      const feedPct = Math.round(r.feedDekking * 100);
      const feedSub = feedPct < 100
        ? `<span class="roi-sub">${T.dektFeed(feedPct)}</span>` : '';
      lines.push(`<li><span>${T.vermedenProc}${feedSub}</span><span>${plus(r.verwerkingLine)}</span></li>`);
    }
    if (r.aanvoerLine > 0)
      lines.push(`<li class="neg"><span>${T.aanvoer}</span><span>${minus(r.aanvoerLine)}</span></li>`);
    lines.push(`<li><span>${T.compost}</span><span>${plus(r.compostValue)}</span></li>`);
    lines.push(`<li class="neg"><span>${T.stroom}</span><span>${minus(r.ownElec)}</span></li>`);
    lines.push(`<li class="neg"><span>${T.onderhoud}</span><span>${minus(r.onderhoud)}</span></li>`);
    lines.push(`<li class="total"><span>${T.besparing}</span><span>${euro(r.jaarBesparing)}</span></li>`);

    const uitkomst = `
      <div class="roi-headline">
        <span class="roi-label">${T.terugverdientijd}</span>
        <span class="roi-big">${paybackTxt}</span>
        ${badge}
      </div>
      ${warn}
      <ul class="roi-lines">${lines.join('')}</ul>
      <dl class="roi-sec">
        <div><dt>${T.investering}</dt><dd>${euro(r.investering)}${perStuk}</dd></div>
        <div><dt>${T.naJaar(r.lifetime)}</dt>${som}</div>
        <div><dt>${T.modules}</dt><dd>${r.modules}${grensTxt}</dd></div>
        <div><dt>${T.co2}</dt><dd>${nl1.format(Math.max(0, r.co2Net) / 1000)}${T.tonJr}</dd></div>
      </dl>
      <p class="roi-note">${[T.noteBasis, eia ? T.noteEiaZin : '', eia ? T.noteSubsidie : T.noteSubsidieKan].filter(Boolean).join('<br>')}${restNote}</p>
      <a class="btn btn-primary btn-block" href="#contact">${T.cta}</a>
    `;
    // Alleen vervangen als de uitkomst is veranderd. Een veld verlaten rekent opnieuw: zou de knop dan
    // opnieuw worden gemaakt terwijl de bezoeker erop klikt, dan gebeurt er bij die klik niets.
    if (uitkomst !== uitkomstNu) { out.innerHTML = uitkomst; uitkomstNu = uitkomst; }
  }

  /* -----------------------------------------------------------------
     Wisselen van situatie (Nathan, 13 dec 2026): elke situatie onthoudt wat de
     bezoeker er zelf heeft ingevuld. Een situatie die nog niet gebruikt is,
     opent met haar eigen standaardwaarden.
     ----------------------------------------------------------------- */
  const veldenVanSituatie = () => [...form.querySelectorAll('input, select')].filter((el) => el.name !== 'seg' && el.id);
  const leesVeld = (el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value);
  const zetVeld = (el, v) => { if (el.type === 'checkbox' || el.type === 'radio') el.checked = v; else el.value = v; };
  const beginwaarden = {};
  veldenVanSituatie().forEach((el) => { beginwaarden[el.id] = leesVeld(el); });
  const leesVlaggen = () => ({ kwhTouched, summerTouched, gasTouched, priceTouched, compostTouched, procTouched, typeTouched, volTouched });
  const zetVlaggen = (v) => {
    kwhTouched = !!v.kwhTouched; summerTouched = !!v.summerTouched; gasTouched = !!v.gasTouched; priceTouched = !!v.priceTouched;
    compostTouched = !!v.compostTouched; procTouched = !!v.procTouched; typeTouched = !!v.typeTouched; volTouched = !!v.volTouched;
  };
  const perSituatie = {};
  let huidigeSituatie = seg();
  const wisselSituatie = () => {
    const nieuw = seg();
    if (nieuw === huidigeSituatie) return;
    const waarden = {};
    veldenVanSituatie().forEach((el) => { waarden[el.id] = leesVeld(el); });
    perSituatie[huidigeSituatie] = { waarden, vlaggen: leesVlaggen() };
    const bewaard = perSituatie[nieuw];
    veldenVanSituatie().forEach((el) => {
      const bron = bewaard ? bewaard.waarden : beginwaarden;
      if (el.id in bron) zetVeld(el, bron[el.id]);
    });
    zetVlaggen(bewaard ? bewaard.vlaggen : {});
    huidigeSituatie = nieuw;
  };
  // op het keuzerondje zelf, zodat dit vóór de herberekening van het formulier gebeurt
  form.querySelectorAll('input[name="seg"]').forEach((el) => ['input', 'change'].forEach((ev) => el.addEventListener(ev, wisselSituatie)));

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();

  /* -----------------------------------------------------------------
     Doorgeven aan het contactformulier.
     We houden bij of de bezoeker de rekenhulp echt heeft aangeraakt.
     Zo niet, dan sturen we niets mee: anders lijkt elke aanvraag op de
     voorbeeldsituatie die standaard in de velden staat.
     ----------------------------------------------------------------- */
  // Bewust zonder vlaggetje dat op een gebeurtenis wordt gezet: de volgorde
  // waarin scripts hun luisteraars aanhaken is dan bepalend. We kijken gewoon
  // of er iets afwijkt van de waarden die in de HTML staan.
  const isAangeraakt = () => {
    let anders = false;
    form.querySelectorAll('input, select').forEach((el) => {
      if (anders) return;
      if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked !== el.defaultChecked) anders = true; }
      else if (el.tagName === 'SELECT') {
        let standaard = Array.prototype.findIndex.call(el.options, (o) => o.defaultSelected);
        if (standaard < 0) standaard = 0;
        if (el.selectedIndex !== standaard) anders = true;
      } else if (el.value !== el.defaultValue) anders = true;
    });
    return anders;
  };

  const keuzeTekst = (id) => {
    const el = document.getElementById(id);
    if (!el) return '';
    const opt = el.options ? el.options[el.selectedIndex] : null;
    return opt ? opt.textContent.trim() : el.value;
  };
  const segTekst = () => {
    const gekozen = form.querySelector('input[name="seg"]:checked');
    const lab = gekozen && gekozen.closest('label');
    return lab ? lab.textContent.trim() : '';
  };
  // Aannames die de bezoeker zelf heeft aangepast: dat vertelt waar hij twijfelt.
  const gewijzigdeAannames = () => {
    const uit = [];
    document.querySelectorAll('.roi-assumptions input[type="number"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      if (el.value !== el.defaultValue) {
        const lab = el.closest('label');
        const naam = lab ? lab.childNodes[0].textContent.trim() : el.id;
        uit.push(naam + ': ' + el.value + '  (' + T.bStandaard + ' ' + el.defaultValue + ')');
      }
    });
    return uit;
  };

  /* Elk veld apart, met de standaardwaarde ernaast. Daarmee kan het Apps Script
     per veld een kolom vullen en zien waar de bezoeker van onze aannames afweek.
     Velden die op dat moment verborgen zijn (bijvoorbeeld de gasvelden als iemand
     elektrisch verwarmt) slaan we over, die zeggen niets over deze aanvraag. */
  const labelVan = (el) => {
    if (el.id) {
      const l = form.querySelector('label[for="' + el.id + '"]');
      if (l) return l.textContent.trim();
    }
    const om = el.closest('label');
    if (om && om.textContent.trim()) return om.textContent.trim();
    return el.getAttribute('aria-label') || el.id || el.name || '';
  };

  const verzamelVelden = () => {
    const uit = [];
    // de situatie is een radiogroep en telt als één veld
    const segKnoppen = [...form.querySelectorAll('input[name="seg"]')];
    const gekozen = segKnoppen.find((r) => r.checked);
    const standaardSeg = segKnoppen.find((r) => r.defaultChecked) || segKnoppen[0];
    if (gekozen) {
      uit.push({
        label: T.bSituatie.replace(/:$/, ''),
        waarde: labelVan(gekozen),
        standaard: labelVan(standaardSeg),
        aangepast: gekozen !== standaardSeg,
      });
    }
    form.querySelectorAll('input[type="checkbox"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      uit.push({ label: labelVan(el), waarde: el.checked ? 'ja' : 'nee', standaard: el.defaultChecked ? 'ja' : 'nee', aangepast: el.checked !== el.defaultChecked });
    });
    form.querySelectorAll('select, input[type="number"], input[type="range"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      if (el.tagName === 'SELECT') {
        let i = Array.prototype.findIndex.call(el.options, (o) => o.defaultSelected);
        if (i < 0) i = 0;
        uit.push({
          label: labelVan(el),
          waarde: el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent.trim() : el.value,
          standaard: el.options[i] ? el.options[i].textContent.trim() : '',
          aangepast: el.selectedIndex !== i,
        });
      } else {
        // De warmte per module vult het formulier zelf in op basis van het gekozen
        // segment. Daar is de standaard dus niet de waarde uit de HTML maar die
        // segmentwaarde, anders lijkt het alsof de bezoeker hem heeft aangepast.
        const standaard = standaardVan(el);
        uit.push({
          label: labelVan(el),
          waarde: el.value,
          standaard: standaard,
          aangepast: el.value !== standaard,
        });
      }
    });
    return uit;
  };

  window.tcsBerekening = function () {
    if (!isAangeraakt()) return null;
    const r = calc();
    const energie = keuzeTekst('roi-energy');
    const nl2 = new Intl.NumberFormat(LOC, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const prijs = (id) => '€ ' + nl2.format(num(id));
    const verbruik = r.energy === 'gas'
      ? nl0.format(num('roi-gas-m3')) + T.bGasJaar + prijs('roi-gas-price') + T.bPerM3
      : (r.energy === 'elek'
        ? nl0.format(num('roi-elek-kwh')) + T.bKwhJaar + prijs('roi-elek-price') + T.bPerKwh
        : nl0.format(num('roi-anders-kwh')) + T.bKwhJaar + prijs('roi-anders-price') + T.bPerKwh);

    const ML = LANG === 'en' ? {
      maanden: 'Heating months:', door: 'Composting outside the heating season:', ja: 'yes', nee: 'no',
      zelf: ' (entered by visitor)', geschat: ' (estimated by the calculator)', aannames: 'ASSUMPTIONS',
      aangepast: '  (changed, default ', grens: 'Limited by:', warmte: 'Heat used per module:', kwhJaar: ' kWh per year',
      materiaal: 'Material processed:', eigen: 'own', aanvoer: 'supplied', m3: ' m³ per year',
      posten: 'ANNUAL ITEMS', inv: 'Total investment:', resultaat: (n) => `Result after ${n} years:`,
      totaal: 'total', netto: 'net', co2: 'Avoided CO₂:', co2Stoken: 'from less heating', co2Compost: 'stored in compost',
    } : {
      maanden: 'Stookmaanden:', door: 'Doorcomposteren buiten stookseizoen:', ja: 'ja', nee: 'nee',
      zelf: ' (zelf ingevuld)', geschat: ' (door de rekenhulp ingeschat)', aannames: 'AANNAMES',
      aangepast: '  (aangepast, standaard ', grens: 'Begrensd door:', warmte: 'Benutte warmte per module:', kwhJaar: ' kWh per jaar',
      materiaal: 'Verwerkt materiaal:', eigen: 'eigen', aanvoer: 'aangevoerd', m3: ' m³ per jaar',
      posten: 'POSTEN PER JAAR', inv: 'Totale investering:', resultaat: (n) => `Resultaat na ${n} jaar:`,
      totaal: 'totaal', netto: 'netto', co2: 'Vermeden CO₂:', co2Stoken: 'door minder stoken', co2Compost: 'vastgelegd in compost',
    };
    const zomer = document.getElementById('roi-summer');
    const ton = (kg) => nl1.format(Math.max(0, kg) / 1000);
    const maal = r.modules > 1 ? `${r.modules}x ` : '';
    const grensTekst = r.grens === 'mat' ? (LANG === 'en' ? 'available material' : 'beschikbaar materiaal') : (r.grens || '');

    // Rijen als [label, waarde]; lege rij = witregel, rij met één element = kopje.
    const rijen = [
      [T.bSituatie, segTekst()],
      [T.bVerwarmt, energie],
      [T.bVerbruik, verbruik],
      [ML.maanden, String(stookmaanden())],
      [ML.door, (zomer && zomer.checked) || stookmaanden() >= 12 ? ML.ja : ML.nee],
      [T.bRest, keuzeTekst('roi-type')],
    ];
    if (r.hasFeed) {
      rijen.push([T.bHoeveel, nl0.format(Math.round(r.volume)) + T.bM3Jaar + (volTouched ? ML.zelf : ML.geschat)]);
      rijen.push([T.bProc, prijs('roi-proc') + T.bPerM3]);
    }
    rijen.push([], [ML.aannames]);
    document.querySelectorAll('.roi-assumptions input[type="number"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      const lab = el.closest('label');
      const naam = lab ? lab.childNodes[0].textContent.trim() : el.id;
      const std = standaardVan(el);
      rijen.push(['  ' + naam + ':', el.value + (el.value !== std ? ML.aangepast + std + ')' : '')]);
    });
    rijen.push(
      [], [T.bUitkomst],
      [T.bTerugverdien, r.payback ? nl1.format(r.tvt || r.payback) + T.jaar : T.bGeen],
      [T.bModules, String(r.modules)],
    );
    if (grensTekst) rijen.push([ML.grens, grensTekst]);
    rijen.push(
      [T.bDekking, Math.round(r.dekking * 100) + '%'],
      [ML.warmte, nl0.format(r.heatPerModule) + ML.kwhJaar],
      [ML.materiaal, nl0.format(Math.round(r.processedM3)) + ML.m3 + ` (${ML.eigen} ${nl0.format(Math.round(r.ownM3))}, ${ML.aanvoer} ${nl0.format(Math.round(r.aanvoerM3))})`],
      [], [ML.posten],
      [T.vermeden + r.energyLabel + ':', plus(r.vermedenEnergie)],
    );
    if (r.verwerkingLine > 0) rijen.push([T.vermedenProc + ':', plus(r.verwerkingLine)]);
    if (r.aanvoerLine > 0) rijen.push([T.aanvoer + ':', minus(r.aanvoerLine)]);
    rijen.push(
      [T.compost + ':', plus(r.compostValue)],
      [T.stroom.replace('&amp;', '&') + ':', minus(r.ownElec)],
      [T.onderhoud.replace('&amp;', '&') + ':', minus(r.onderhoud)],
      [T.bBesparing, euro(r.jaarBesparing)],
      [],
      [ML.inv, `${euro(r.investering)} (${T.systeem.toLowerCase()} ${maal}${euro(r.modulePrice)}, ${T.installatie.toLowerCase()} ${maal}${euro(r.installCost)})`],
      [T.bEia, r.eiaAan ? `${euro(r.eiaVoordeel)} (${T.bEiaHoe(pctTxt(r.eiaPct), pctTxt(r.vpbPct))})` : T.bEiaUit],
      ...(r.eiaAan ? [[T.bNetto, euro(r.nettoInvestering)]] : []),
      [ML.resultaat(r.lifetime), `${euro(r.totaalLevensduur)} ${ML.totaal}, ${minus(r.nettoInvestering)}, ${ML.netto} ${signed(r.resultaat)}`],
      [ML.co2, `${ton(r.co2Net)}${T.bTonJaar} (${ML.co2Stoken} ${ton(r.co2Stoken)}, ${ML.co2Compost} ${ton(r.co2Compost)})`],
    );
    // Labels uitlijnen op de langste, zodat de mail in beide talen netjes oogt.
    const breed = Math.max(...rijen.filter((x) => x.length === 2).map((x) => x[0].length)) + 2;
    const regels = rijen.map((x) => (x.length === 2 ? x[0].padEnd(breed) + x[1] : (x[0] || '')));

    const kort = r.payback
      ? r.modules + (r.modules === 1 ? T.kort1 : T.kortN) + ', ' + euro(r.jaarBesparing)
        + T.kortPer + nl1.format(r.tvt || r.payback) + T.jaar
      : null;

    // velden en uitkomst gaan als losse gegevens mee, zodat het Apps Script er
    // kolommen van kan maken in plaats van één tekstblok
    const uitkomst = {
      'Aanbevolen modules': r.modules,
      'Begrensd door': r.grens === 'mat' ? 'beschikbaar materiaal' : (r.grens || ''),
      'Stookmaanden': stookmaanden(),
      'Doorcomposteren': (zomer && zomer.checked) || stookmaanden() >= 12 ? 'ja' : 'nee',
      'Benutte warmte per module (kWh/jaar)': r.heatPerModule,
      'Warmtedekking (%)': Math.round(r.dekking * 100),
      'Verwerkt materiaal (m³/jaar)': Math.round(r.processedM3),
      'Eigen materiaal (m³/jaar)': Math.round(r.ownM3),
      'Aangevoerd materiaal (m³/jaar)': Math.round(r.aanvoerM3),
      'Vermeden energiekosten (€)': Math.round(r.vermedenEnergie),
      'Vermeden verwerkingskosten (€)': Math.round(r.verwerkingLine),
      'Aanvoerkosten (€)': Math.round(r.aanvoerLine),
      'Compostopbrengst (€)': Math.round(r.compostValue),
      'Eigen stroomverbruik (€)': Math.round(r.ownElec),
      'Onderhoud (€)': Math.round(r.onderhoud),
      'Jaarlijkse besparing (€)': Math.round(r.jaarBesparing),
      'Totale investering (€)': Math.round(r.investering),
      'Systeem per module (€)': Math.round(r.modulePrice),
      'Installatie per module (€)': Math.round(r.installCost),
      'Terugverdientijd (jaar)': r.payback ? Number(r.payback.toFixed(1)) : '',
      'Totale opbrengst levensduur (€)': Math.round(r.jaarBesparing * r.lifetime),
      'Netto resultaat levensduur (€)': Math.round(r.naLevensduur),
      'Vermeden CO2 (ton/jaar)': Number((Math.max(0, r.co2Net) / 1000).toFixed(1)),
      'Vermeden CO2 door minder stoken (ton/jaar)': Number((Math.max(0, r.co2Stoken) / 1000).toFixed(1)),
      'CO2 vastgelegd in compost (ton/jaar)': Number((Math.max(0, r.co2Compost) / 1000).toFixed(1)),
      // EIA: nieuwe kolommen achteraan; de kolommen hierboven houden hun betekenis (zonder EIA)
      'EIA meegerekend': r.eiaAan ? 'ja' : 'nee',
      'Belastingvoordeel EIA (€)': Math.round(r.eiaVoordeel),
      'Netto investering (€)': Math.round(r.nettoInvestering),
      'Gasprijsstijging (% per jaar)': r.gasGroeiPct,
      'Terugverdientijd getoond (jaar)': r.tvt ? Number(r.tvt.toFixed(1)) : '',
      'Netto resultaat getoond (€)': Math.round(r.resultaat),
    };

    return { kort, tekst: regels.join('\n'), velden: verzamelVelden(), uitkomst, taal: LANG };
  };
})();
