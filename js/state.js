'use strict';
/* Der Staat: Rückhalt, Wehrpflicht, Generäle, Diplomatie, Entscheidungen des Präsidenten,
   Agenteneinsätze und Luftlandungen mit ungewissem Ausgang. Ergänzt sim.js und arsenal.js. */

const DRAFT = [
  { name: 'Freiwillige', men: 0.4, sup: 0.05, inc: 1.04, txt: 'Wenig Rekruten, das Volk ist zufrieden.' },
  { name: 'Wehrpflicht', men: 0.75, sup: 0, inc: 1, txt: 'Der übliche Weg im Krieg.' },
  { name: 'Alle Jahrgänge', men: 1.25, sup: -0.12, inc: 0.95, txt: 'Viele Rekruten, aber in den Fabriken fehlen Leute.' },
  { name: 'Totale Mobilmachung', men: 2, sup: -0.3, inc: 0.87, txt: 'Alles für die Front. Das hält kein Volk lange durch.' },
];
const MEN = { inf: 1, pz: 0.6, art: 0.8, jg: 0.4, bo: 0.6, para: 1.2 };
/* Erfundene Generäle. t = Stärke, die der ganzen Armee zugutekommt */
const TRAITS = {
  pz: { name: 'Panzerführer', txt: 'Panzer schlagen 20 % härter zu' },
  mut: { name: 'Draufgänger', txt: 'alle Truppen kämpfen 10 % stärker' },
  wall: { name: 'Festungsmeister', txt: 'Städte verteidigen sich 20 % besser' },
  tempo: { name: 'Marschierer', txt: 'die Armee marschiert 15 % schneller' },
  arzt: { name: 'Vater der Truppe', txt: 'die Armee verliert 12 % weniger Leute' },
};
const GENERALS = {
  DE: [['Falkenried', 'pz'], ['Hartung', 'mut'], ['Vossberg', 'wall'], ['Reinecke', 'tempo'], ['Lindemann', 'arzt'], ['Stahlberg', 'pz'], ['Kestner', 'mut'], ['Brandhorst', 'wall']],
  FR: [['Delacourt', 'pz'], ['Marchand', 'mut'], ['Rousselle', 'wall'], ['Vasseur', 'tempo'], ['Beaumont', 'arzt'], ['Garnier', 'pz'], ['Lefort', 'mut'], ['Chevrel', 'wall']],
};
const GEN_COST = 110, GEN_MAX = 5;
const POWERS = {
  uk: { name: 'Großbritannien', gift: 'Jäger', start: { DE: 35, FR: 60 } },
  us: { name: 'USA', gift: 'Panzer', start: { DE: 40, FR: 55 } },
  it: { name: 'Italien', gift: 'Kanonen', start: { DE: 58, FR: 40 } },
};

/* Gesetze: o = Möglichkeiten. inc Einnahmen, train Ausbildung, mor Kampfkraft, occ Ertrag eroberter Städte, loss Wirkung von Verlusten,
   sup Rückhalt am Tag, dip Ansehen am Tag, spy/riot Chance gegnerischer Agenten. Ausgangslage ist immer „normal“ (Stelle 1). */
const LAWS = {
  tax: { name: 'Steuern', txt: 'Wie viel Geld nimmst du dem Volk ab?', o: [
    { n: 'Niedrig', x: '10 % weniger Geld, das Volk freut sich', inc: 0.9, sup: 0.08 }, { n: 'Normal', x: 'ohne besondere Wirkung' },
    { n: 'Hoch', x: '12 % mehr Geld, das Volk murrt', inc: 1.12, sup: -0.1 }, { n: 'Kriegssteuer', x: '25 % mehr Geld, großer Ärger, Truppen etwas schwächer', inc: 1.25, sup: -0.2, mor: 0.94 }] },
  eco: { name: 'Fabriken', txt: 'Was sollen die Fabriken bauen?', o: [
    { n: 'Autos und Kleidung', x: '8 % mehr Geld, Ausbildung dauert länger', inc: 1.08, train: 0.8 }, { n: 'Von beidem etwas', x: 'ohne besondere Wirkung' },
    { n: 'Nur Waffen', x: 'Ausbildung 25 % schneller, 8 % weniger Geld', inc: 0.92, train: 1.25, sup: -0.05 }] },
  food: { name: 'Essen', txt: 'Wer bekommt zuerst genug zu essen?', o: [
    { n: 'Das Volk', x: 'Rückhalt steigt, Truppen kämpfen 4 % schwächer', sup: 0.08, mor: 0.96 }, { n: 'Alle gleich', x: 'ohne besondere Wirkung' },
    { n: 'Die Soldaten', x: 'Truppen kämpfen 4 % stärker, Rückhalt sinkt', sup: -0.08, mor: 1.04 }] },
  press: { name: 'Zeitungen', txt: 'Was dürfen die Zeitungen schreiben?', o: [
    { n: 'Alles', x: 'Rückhalt steigt, Spione haben es leichter', sup: 0.04, spy: 0.05 }, { n: 'Nichts Geheimes', x: 'ohne besondere Wirkung' },
    { n: 'Nur Erlaubtes', x: 'Verluste schaden dir nur halb so sehr, das Ausland ist empört', loss: 0.5, dip: -0.12 }] },
  occ: { name: 'Eroberte Städte', txt: 'Wie gehst du mit den Menschen dort um?', o: [
    { n: 'Freundlich', x: 'weniger Geld von dort, das Ausland lobt dich', occ: 0.7, dip: 0.06, riot: -0.15 }, { n: 'Normal', x: 'ohne besondere Wirkung' },
    { n: 'Hart', x: 'mehr Geld von dort, mehr Aufstände, schlechter Ruf', occ: 1.5, dip: -0.15, riot: 0.15 }] },
};
function lawOf(side, k) { return LAWS[k].o[S.law[side][k]]; }
function lawMul(side, key) { let v = 1; if (S.law && S.law[side]) for (const k in LAWS) { const x = lawOf(side, k)[key]; if (x !== undefined) v *= x; } return v; }
function lawSum(side, key) { let v = 0; if (S.law && S.law[side]) for (const k in LAWS) v += lawOf(side, k)[key] || 0; return v; }
function setLaw(side, k, i) {
  if (!LAWS[k].o[i] || S.law[side][k] === i) return false;
  if (S.phase !== 'plan' && S.day < (S.lawDay[side][k] || 0)) return fail('Dieses Gesetz ist noch ganz neu. Warte ein paar Tage.');
  S.law[side][k] = i; S.lawDay[side][k] = S.day + 8;
  return true;
}
function setDoc(side, d) {
  if (S.doc[side] === d) return false;
  if (S.phase !== 'plan') {
    if (S.day < S.docDay[side]) return fail('Die Truppe übt noch die letzte Umstellung.');
    if (S.gold[side] < 150) return fail('Dafür reicht das Geld nicht.');
    S.gold[side] -= 150; S.docDay[side] = S.day + 30;
  }
  S.doc[side] = d;
  return true;
}

function initState() {
  const both = f => ({ DE: f('DE'), FR: f('FR') });
  S.men = both(() => 60); S.draft = both(() => 1); S.sup = both(() => 65);
  S.law = both(() => ({ tax: 1, eco: 1, food: 1, press: 1, occ: 1 })); S.lawDay = both(() => ({})); S.docDay = both(() => 0); S.promise = both(() => null); S.genDead = both(() => []); S.terms = '';
  S.genNo = both(() => 0); S.genOn = both(() => []);
  S.dip = both(s => ({ uk: POWERS.uk.start[s], us: POWERS.us.start[s], it: POWERS.it.start[s] }));
  S.dipDay = both(() => 0); S.ban = both(() => -1); S.speech = both(() => 0); S.calm = both(() => 0);
  S.event = both(() => null); S.evNext = both(() => 9 + Math.random() * 6); S.evLast = both(() => []);
  S.agents = both(() => 3); S.ops = both(() => []); S.moleFake = both(() => false); S.lostSeen = both(() => 0); S.offer = null;
}
function isBot(side) { return bots().includes(side); }
/* Meldung nur für diese Seite, zusätzlich als Einblendung */
function notify(side, txt) { logMsg(txt, side, side); EV.push({ k: 'note', side, txt }); }
function addSup(side, v) { S.sup[side] = clamp(S.sup[side] + v, 0, 100); }
function supMod(side) { return S.sup && S.sup[side] !== undefined ? 0.88 + 0.24 * S.sup[side] / 100 : 1; }
function stateIncome(side) { return DRAFT[S.draft[side]].inc * (S.day < S.ban[side] ? 0.85 : 1) * (0.9 + 0.2 * S.sup[side] / 100); }

/* ---------- Armeen und Generäle ---------- */
function genHas(u, t) { return !!(u && u.gen && u.gen.some(g => g.t === t)); }
function freeGenerals(side) { return GENERALS[side].filter(g => !S.genOn[side].includes(g[0]) && !S.genDead[side].includes(g[0])); }
function hireGeneral(side, i, name) {
  const n = S.nodes[i];
  if (n.owner !== side || n.siege) return fail('Hier kann gerade keine Armee entstehen.');
  if (n.g.gen && n.g.gen.length) return fail('Hier führt schon ein General.');
  if (uTotal(n.g) < 5) return fail('Eine Armee braucht mindestens 5 Einheiten in der Stadt.');
  if (S.genOn[side].length >= GEN_MAX) return fail('Mehr als fünf Armeen lassen sich nicht führen.');
  if (S.gold[side] < GEN_COST) return fail('Dafür reicht das Geld nicht.');
  const pool = freeGenerals(side), g = pool.find(x => x[0] === name) || pool[Math.floor(Math.random() * pool.length)];
  if (!g) return fail('Es ist kein General mehr übrig.');
  const no = S.genNo[side]++;
  S.gold[side] -= GEN_COST;
  n.g.gen = [{ n: g[0], t: g[1], a: no + 1 }];
  S.genOn[side].push(g[0]);
  logMsg('General ' + g[0] + ' übernimmt die ' + (no + 1) + '. Armee in ' + n.name + '.', side, side);
  return true;
}
/* Wer nirgends mehr steht, ist mit seiner Armee untergegangen */
function checkGenerals() {
  const alive = { DE: new Set(), FR: new Set() }, add = (side, u) => { if (u && u.gen && alive[side]) for (const g of u.gen) alive[side].add(g.n); };
  for (const n of S.nodes) { add(n.owner, n.g); if (n.siege) add(n.siege.side, n.siege.u); }
  for (const a of S.armies) add(a.side, a.u);
  for (const f of S.fields) for (const s of SIDES) add(s, f.g[s].u);
  for (const s of SIDES) {
    const lost = S.genOn[s].filter(x => !alive[s].has(x));
    if (!lost.length) continue;
    S.genOn[s] = S.genOn[s].filter(x => alive[s].has(x));
    S.genDead[s] = S.genDead[s].concat(lost);
    for (const x of lost) { addSup(s, -3); logMsg('General ' + x + (Math.random() < 0.5 ? ' gerät in Gefangenschaft.' : ' fällt an der Front.'), other(s)); }
  }
}

/* ---------- Volk und Rekruten ---------- */
function stateCapture(n, old, side) {
  if (!S.sup) return;
  if (n.home === side) addSup(side, 2); else addSup(side, n.cap ? 10 : 1.5);
  if (old !== 'N') addSup(old, n.home === old ? (n.cap ? -14 : -2.5) : -1);
}
function setDraft(side, l) {
  if (!DRAFT[l]) return false;
  if (l > S.draft[side]) addSup(side, -2 * (l - S.draft[side]));
  S.draft[side] = l;
  return true;
}
function cityCount(side) { return S.nodes.filter(n => n.owner === side).length; }
/* Drei Arten zu reden, jede mit eigenem Risiko */
function giveSpeech(side, kind) {
  if (S.phase === 'plan') return fail('Erst nach der Vorbereitung möglich.');
  if (S.day < S.speech[side]) return fail('Das Volk hat dich gerade erst gehört.');
  S.speech[side] = S.day + 14;
  if (kind === 'ehrlich') {
    if (luck(0.93)) { const v = 2 + Math.round(Math.random() * 2); addSup(side, v); notify(side, 'Du sagst die Wahrheit. Das Volk achtet dich dafür. Rückhalt +' + v + '.'); }
    else { addSup(side, -2); notify(side, 'Deine Offenheit macht vielen Angst. Rückhalt −2.'); }
  } else if (kind === 'versprechen') {
    addSup(side, 9); S.promise[side] = { till: S.day + 25, c: cityCount(side) };
    notify(side, 'Du versprichst einen Sieg in 25 Tagen. Rückhalt +9. Nimm bis dahin eine Stadt ein!');
  } else if (luck(0.72)) { const v = 4 + Math.round(Math.random() * 4); addSup(side, v); notify(side, 'Deine Rede reißt das Volk mit. Rückhalt +' + v + '.'); }
  else { addSup(side, -3); notify(side, 'Deine Rede geht nach hinten los: Pfiffe im Parlament. Rückhalt −3.'); }
  return true;
}function stateDaily() {
  const war = S.phase === 'war';
  if (S.offer && S.day >= S.dipDay[S.offer]) S.offer = null; // Friedensangebote verfallen nach zwölf Tagen
  for (const side of SIDES) {
    const d = DRAFT[S.draft[side]], en = other(side);
    S.men[side] = Math.min(160, S.men[side] + d.men * (0.5 + S.sup[side] / 100));
    let v = d.sup + lawSum(side, 'sup') + (S.sup[side] < 50 ? 0.06 : -0.03);
    if (war) v -= Math.min(0.12, S.day * 0.0004); // Kriegsmüdigkeit
    addSup(side, v - (S.lost[side] - S.lostSeen[side]) * 0.07 * lawMul(side, 'loss'));
    const dp = lawSum(side, 'dip');
    if (dp) for (const p in POWERS) moveDip(side, p, dp);
    const pr = S.promise[side];
    if (pr && S.day >= pr.till) {
      const good = cityCount(side) > pr.c;
      S.promise[side] = null; addSup(side, good ? 4 : -10);
      notify(side, good ? 'Versprechen gehalten! Rückhalt +4.' : 'Du hast dein Versprechen gebrochen. Rückhalt −10.');
    }
    S.lostSeen[side] = S.lost[side];
    /* Maulwürfe fliegen irgendwann auf */
    if (S.mole[side] > S.day && Math.random() < (S.day < S.guard[en] ? 0.04 : 0.012)) {
      S.mole[side] = -1; S.moleFake[side] = false;
      notify(side, 'Dein Maulwurf ist aufgeflogen und wurde verhaftet.');
      logMsg('Die Spionageabwehr von ' + NAME[en] + ' verhaftet einen Maulwurf.', en, en);
    }
    if (S.sup[side] <= 4 && war && !S.over) {
      S.calm[side]++;
      if (S.calm[side] === 1) notify(side, 'Aufruhr! Steigt der Rückhalt nicht in zehn Tagen, stürzt deine Regierung.');
      if (S.calm[side] >= 10) { S.over = { winner: en, day: Math.floor(S.day) + 1, coup: true }; logMsg('Die Regierung von ' + NAME[side] + ' stürzt. Das Land gibt auf.', en); }
    } else S.calm[side] = 0;
    eventDaily(side);
  }
  checkGenerals();
}

/* ---------- Entscheidungen auf dem Schreibtisch des Präsidenten ---------- */
const luck = p => Math.random() < p;
function pay(side, g) { S.gold[side] = Math.max(0, S.gold[side] - g); }
function bigCity(side) { return S.nodes.filter(n => n.owner === side && !n.siege).sort((a, b) => b.inc - a.inc)[0]; }
function frontCity(side) { return S.nodes.filter(n => n.owner === side && ADJ[n.i].some(l => S.nodes[l.n].owner === other(side))).sort((a, b) => uStr(b.g) - uStr(a.g))[0]; }
/* o: Antworten [Text, Folge zum Ansehen, Wirkung → Ergebnistext] */
const EVENTS = {
  streik: { t: 'Streik in den Fabriken', x: 'Zehntausende Arbeiter legen die Arbeit nieder. Sie wollen mehr Lohn und kürzere Schichten.', o: [
    ['Löhne erhöhen', 'kostet 120, Rückhalt steigt', s => { pay(s, 120); addSup(s, 5); return 'Die Fabriken laufen wieder.'; }],
    ['Polizei schicken', 'spart Geld, kann eskalieren', s => { if (luck(0.5)) { addSup(s, -3); return 'Der Streik ist gebrochen, die Wut bleibt.'; } addSup(s, -9); const n = bigCity(s); if (n) setBurnt(n, 8); return 'Es gibt Tote. In ' + (n ? n.name : 'der Hauptstadt') + ' brennen Fabriken.'; }],
    ['Selbst hinfahren und reden', 'kostet nichts, Ausgang offen', s => { if (luck(0.55)) { addSup(s, 7); return 'Du überzeugst die Arbeiter. Das ganze Land spricht davon.'; } addSup(s, -5); return 'Du wirst ausgebuht und musst abreisen.'; }]] },
  spion: { t: 'Verdacht im Ministerium', x: 'Die Abwehr hält einen hohen Beamten für einen Spion. Beweise fehlen.', o: [
    ['Verhaften', 'Spione verlieren den Zugang, vielleicht trifft es einen Unschuldigen', s => { S.mole[other(s)] = -1; if (luck(0.6)) return 'Er war tatsächlich ein Spion. Das Leck ist dicht.'; addSup(s, -5); return 'Er war unschuldig. Die Presse tobt.'; }],
    ['Beschatten', 'kann einen Doppelagenten bringen', s => { if (luck(0.45)) { S.mole[s] = Math.max(S.mole[s], S.day) + 25; S.moleFake[s] = false; return 'Er arbeitet jetzt für dich. 25 Tage lang kennst du die Pläne des Gegners.'; } pay(s, 90); return 'Er entkommt und nimmt Geld aus der Kasse mit.'; }],
    ['Nichts tun', 'kein Aufsehen', s => { if (luck(0.4)) { const k = Object.keys(S.bombs[s]); for (const t of k) S.bombs[s][t] = Math.floor(S.bombs[s][t] * 0.7); return 'Ein Munitionslager explodiert. Er war doch ein Spion.'; } return 'Es war nur ein Gerücht.'; }]] },
  hunger: { t: 'Brot wird knapp', x: 'In den Großstädten stehen die Menschen stundenlang an. Die Armee hat volle Lager.', o: [
    ['Armeevorräte verteilen', 'eine Frontstadt wird schwächer, Rückhalt steigt', s => { const n = frontCity(s); if (n) { uScale(n.g, 0.93); n.ent *= 0.6; } addSup(s, 7); return 'Das Volk dankt es dir. Die Truppe murrt.'; }],
    ['Im Ausland einkaufen', 'kostet 160', s => { pay(s, 160); addSup(s, 4); return 'Die Lieferungen kommen rechtzeitig an.'; }],
    ['Durchhalten fordern', 'Rückhalt sinkt', s => { addSup(s, -7); return 'Vor den Bäckereien fliegen Steine.'; }]] },
  general: { t: 'Ein General drängt zum Angriff', x: 'Der Generalstab verspricht einen schnellen Sieg, wenn du ihm freie Hand gibst.', o: [
    ['Freie Hand geben', 'Truppen kämpfen stärker oder laufen in eine Falle', s => { if (luck(0.55)) { S.prop[s] = Math.max(S.prop[s], S.day) + 10; return 'Die Truppe brennt auf den Angriff: zehn Tage mehr Kampfkraft.'; } const n = frontCity(s); if (n) { S.lost[s] += uTotal(n.g) * 0.12; uScale(n.g, 0.88); } return 'Ein übereilter Vorstoß' + (n ? ' bei ' + n.name : '') + ' endet in einem Blutbad.'; }],
    ['Abwarten befehlen', 'sicher, aber die Truppe ist enttäuscht', s => { addSup(s, -1); const n = frontCity(s); if (n) n.ent = 1; return 'Die Front gräbt sich ein.'; }]] },
  fluechtlinge: { t: 'Flüchtlinge an der Grenze', x: 'Tausende Menschen fliehen vor den Kämpfen und bitten um Schutz.', o: [
    ['Aufnehmen', 'kostet 90, neue Rekruten, das Ausland lobt dich', s => { pay(s, 90); S.men[s] += 8; for (const p in POWERS) moveDip(s, p, 5); return 'Viele melden sich freiwillig. Das Ausland lobt dich.'; }],
    ['Grenze schließen', 'spart Geld, das Ausland ist empört', s => { for (const p in POWERS) moveDip(s, p, -7); return 'Die Bilder gehen um die Welt.'; }]] },
  erfinder: { t: 'Eine geheime Erfindung', x: 'Eine junge Forscherin behauptet, sie könne deine Waffen entscheidend verbessern.', o: [
    ['Alles finanzieren', 'kostet 150, halbe Chance auf eine Technikstufe', s => { pay(s, 150); if (luck(0.55)) { const c = Object.keys(TECH).filter(t => tl(s, t) < 3); if (c.length) { const t = c[Math.floor(Math.random() * c.length)]; S.tech[s][t] = tl(s, t) + 1; return 'Durchbruch! ' + TECH[t].name + ' steigt um eine Stufe.'; } } return 'Der Prototyp explodiert. Das Geld ist weg.'; }],
    ['Kleine Versuchsreihe', 'kostet 50, kleine Chance', s => { pay(s, 50); if (luck(0.25)) { S.tech[s].schacht = Math.min(3, tl(s, 'schacht') + 1); return 'Es klappt: bessere Bombenschächte.'; } return 'Die Versuche bleiben ohne Ergebnis.'; }],
    ['Ablehnen', 'keine Folgen', () => 'Sie sucht sich andere Geldgeber.']] },
  presse: { t: 'Die Presse deckt Verluste auf', x: 'Eine Zeitung will morgen die wahren Verlustzahlen drucken.', o: [
    ['Drucken lassen', 'ehrlich, kostet Rückhalt', s => { addSup(s, -4); for (const p in POWERS) moveDip(s, p, 3); return 'Das Land ist erschüttert, aber es glaubt dir.'; }],
    ['Zensieren', 'kann auffliegen', s => { if (luck(0.6)) return 'Niemand erfährt davon.'; addSup(s, -11); return 'Die Zensur fliegt auf. Ein Skandal!'; }]] },
  spende: { t: 'Kriegsspenden', x: 'Im ganzen Land sammeln Menschen Geld und Metall für die Front.', o: [
    ['In Panzer stecken', 'drei Panzer für die Hauptstadt', s => { const c = capital(s); if (c.owner === s) c.g.pz += 3; return 'Drei neue Panzer rollen aus der Fabrik.'; }],
    ['In die Kasse', '+220', s => { S.gold[s] += 220; return 'Die Kasse ist wieder voller.'; }],
    ['An Familien zurückgeben', 'Rückhalt +7', s => { addSup(s, 7); return 'Diese Geste vergisst dir niemand.'; }]] },
  seuche: { t: 'Fieber in den Lagern', x: 'In den Feldlagern breitet sich eine Krankheit aus.', o: [
    ['Lager abriegeln und behandeln', 'kostet 110', s => { pay(s, 110); return 'Die Ärzte bekommen es in den Griff.'; }],
    ['Weitermachen', 'Truppen können ausfallen', s => { if (luck(0.35)) return 'Glück gehabt: Das Fieber klingt ab.'; for (const n of S.nodes) if (n.owner === s) uScale(n.g, 0.95); return 'Fünf von hundert Soldaten fallen aus.'; }]] },
  attentat: { t: 'Schüsse auf deinen Wagen', x: 'Ein Attentäter verfehlt dich knapp. Das Land hält den Atem an.', o: [
    ['Sofort vor das Volk treten', 'Rückhalt steigt, kleines Risiko', s => { if (luck(0.85)) { addSup(s, 9); return 'Die Menge jubelt. Du wirkst unbesiegbar.'; } addSup(s, -4); return 'Eine Panik bricht aus, es gibt Verletzte.'; }],
    ['Den Gegner beschuldigen', 'das Ausland hört zu', s => { for (const p in POWERS) { moveDip(s, p, luck(0.6) ? 6 : -4); } return 'Einige Regierungen glauben dir, andere nicht.'; }],
    ['Abwehr verstärken', '30 Tage Spionageabwehr', s => { S.guard[s] = Math.max(S.guard[s], S.day) + 30; return 'Deine Leute durchleuchten jeden.'; }]] },
  partisanen: { t: 'Widerstand im Hinterland', x: 'Hinter den feindlichen Linien bittet eine Widerstandsgruppe um Waffen.', o: [
    ['Waffen abwerfen', 'kostet 100, kann den Nachschub treffen', s => { pay(s, 100); const c = S.nodes.filter(n => n.owner === other(s)); const n = c[Math.floor(Math.random() * c.length)]; if (n && luck(0.55)) { n.rail = Math.max(n.rail, S.day + 14); uScale(n.g, 0.88); return 'Die Gruppe sprengt Bahnhof und Kaserne in ' + n.name + '.'; } return 'Der Abwurf landet beim Gegner.'; }],
    ['Ablehnen', 'kein Risiko', () => 'Die Gruppe taucht unter.']] },
  minister: { t: 'Der Finanzminister warnt', x: 'Die Ausgaben laufen aus dem Ruder. Er schlägt einen harten Kurs vor.', o: [
    ['Beamte und Reiche zur Kasse bitten', '+260, einige sind wütend', s => { S.gold[s] += 260; addSup(s, luck(0.5) ? 2 : -6); return 'Das Geld fließt. Die Meinungen sind geteilt.'; }],
    ['Bei allen sparen', '+160, Rückhalt −4', s => { S.gold[s] += 160; addSup(s, -4); return 'Weniger Kohle, weniger Brot, mehr Geld.'; }],
    ['Minister entlassen', 'das Volk freut sich', s => { addSup(s, 3); pay(s, 60); return 'Der Neue verspricht Besserung.'; }]] },
};
function eventDaily(side) {
  const e = S.event[side];
  if (e && S.day >= e.till) decide(side, Math.floor(Math.random() * EVENTS[e.id].o.length), true); // zu lange gezögert
  if (!S.opt.events || S.event[side] || S.day < S.evNext[side] || S.over) return;
  S.evNext[side] = S.day + (13 + Math.random() * 10) / S.opt.events;
  const pool = Object.keys(EVENTS).filter(k => !S.evLast[side].includes(k) && (S.phase === 'war' || !['general', 'presse', 'partisanen', 'fluechtlinge'].includes(k)));
  const id = pool[Math.floor(Math.random() * pool.length)];
  S.evLast[side] = S.evLast[side].concat(id).slice(-7);
  S.event[side] = { id, till: S.day + 10 };
  if (isBot(side)) decide(side, Math.floor(Math.random() * EVENTS[id].o.length)); else EV.push({ k: 'event', side });
}
function decide(side, i, late) {
  const e = S.event[side], o = e && EVENTS[e.id].o[i];
  if (!o) return false;
  S.event[side] = null;
  const txt = o[2](side);
  if (!isBot(side)) notify(side, (late ? 'Ohne dich entschieden: ' : '') + txt);
  return true;
}

/* ---------- Ausland ---------- */
function moveDip(side, p, v) { S.dip[side][p] = clamp(S.dip[side][p] + v, 0, 100); }
function diplomacy(side, p, what) {
  if (!POWERS[p]) return false;
  const P = POWERS[p], v = S.dip[side][p], en = other(side);
  if (S.phase === 'plan') return fail('Erst nach der Vorbereitung möglich.');
  if (S.day < S.dipDay[side]) return fail('Deine Diplomaten sind noch unterwegs.');
  const cost = { talk: 50, arms: 0, ban: 0, corps: 0 }[what], need = { talk: 0, arms: 60, ban: 72, corps: 88 }[what];
  if (cost === undefined) return false;
  if (v < need) return fail(P.name + ' lehnt ab. Verbessere erst das Verhältnis.');
  if (S.gold[side] < cost) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= cost; S.dipDay[side] = S.day + 6;
  const c = capital(side).owner === side ? capital(side) : bigCity(side);
  if (what === 'talk') {
    if (luck(0.7)) { const g = 7 + Math.round(Math.random() * 6); moveDip(side, p, g); moveDip(en, p, -3); notify(side, 'Gute Gespräche: Das Verhältnis zu ' + P.name + ' steigt um ' + g + '.'); }
    else { moveDip(side, p, -5); notify(side, 'Dein Gesandter blamiert sich in ' + P.name + '. Verhältnis −5.'); }
  } else if (!c) return fail('Es gibt keine sichere Stadt für die Lieferung.');
  else if (what === 'arms') {
    moveDip(side, p, -18);
    if (luck(0.2)) { notify(side, 'Der Frachter aus ' + P.name + ' wird versenkt. Die Lieferung ist verloren.'); return true; }
    if (p === 'uk') c.air.jg += 4; else if (p === 'us') c.g.pz += 4; else c.g.art += 4;
    notify(side, P.name + ' liefert vier Einheiten nach ' + c.name + ': ' + P.gift + '.');
  } else if (what === 'ban') {
    moveDip(side, p, -15); S.ban[en] = Math.max(S.ban[en], S.day) + 40;
    logMsg(P.name + ' verhängt Sanktionen gegen ' + NAME[en] + '. 40 Tage lang fehlen dort 15 % der Einnahmen.', side);
  } else {
    moveDip(side, p, -45); c.g.inf += 12; c.g.pz += 4; c.g.art += 2; addSup(side, 6);
    logMsg(P.name + ' schickt ' + NAME[side] + ' ein Expeditionskorps nach ' + c.name + '.', side);
  }
  return true;
}
/* Frieden: Bei Annahme endet der Krieg, die Seite mit mehr Städten gewinnt am Verhandlungstisch */
function warScore(side) { let v = 0; for (const n of S.nodes) if (n.owner === side) v += n.inc + (n.cap ? 8 : 0); return v + uStr(sideUnits(side)) * 0.12; }
function peaceDeal(winner) {
  S.over = { winner, day: Math.floor(S.day) + 1, deal: true };
  logMsg('Der Friedensvertrag ist unterschrieben.', '');
}
/* terms: remis = beide hören auf, sieg = der Gegner soll aufgeben, aufgabe = du gibst selbst auf */
function peaceChance(side, terms) {
  const en = other(side), r = warScore(side) / warScore(en);
  return terms === 'sieg' ? clamp((r - 1.6) * 0.6 + (35 - S.sup[en]) * 0.015, 0, 0.85) : clamp(0.3 + (r - 1) * 0.7 + (50 - S.sup[en]) * 0.01, 0, 0.9);
}
function offerPeace(side, terms) {
  const en = other(side);
  if (S.phase !== 'war') return fail('Es herrscht kein Krieg.');
  if (terms === 'aufgabe') { S.over = { winner: en, day: Math.floor(S.day) + 1, quit: true }; logMsg(NAME[side] + ' gibt auf.', en); return true; }
  if (terms === 'annehmen') { if (S.offer !== en) return fail('Es liegt kein Angebot vor.'); peaceDeal(S.terms === 'sieg' ? en : null); return true; }
  if (S.day < 15) return fail('Dafür ist es noch zu früh. Erst ab Tag 16.');
  if (S.day < S.dipDay[side]) return fail('Deine Diplomaten sind noch unterwegs.');
  S.dipDay[side] = S.day + 12;
  if (!isBot(en)) {
    S.offer = side; S.terms = terms;
    logMsg(NAME[side] + (terms === 'sieg' ? ' verlangt, dass ' + NAME[en] + ' aufgibt.' : ' bietet Frieden an.'), side);
    notify(en, 'Der Gegner hat dir ein Angebot gemacht. Antworte in deinem Büro.');
    return true;
  }
  if (luck(peaceChance(side, terms))) peaceDeal(terms === 'sieg' ? side : null);
  else { addSup(side, -4); notify(side, NAME[en] + ' lehnt ab. Das Angebot wirkt wie Schwäche: Rückhalt −4.'); }
  return true;
}
/* ---------- Agenten: Vorbereitung, Einsatz, ungewisser Ausgang ---------- */
function hireAgent(side) {
  if (S.agents[side] >= 6) return fail('Mehr als sechs Agenten fallen auf.');
  if (S.gold[side] < 60) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= 60; S.agents[side]++;
  return true;
}
function opChance(side, op, n, care) { return clamp(agentChance(side, op, n) + (care ? 0.1 : -0.08), 0.05, 0.92); }
function runAgent(side, op, i, care) {
  const a = AGENTS[op], n = S.nodes[i];
  if (S.phase === 'plan') return fail('Agenten arbeiten erst nach der Vorbereitung.');
  if (n.owner !== other(side)) return fail('Agenten brauchen eine gegnerische Stadt.');
  if (S.agents[side] < 1) return fail('Kein Agent frei. Wirb im Geheimdienst neue an.');
  if (S.gold[side] < a.cost) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= a.cost; S.agents[side]--;
  const t = (care ? 6 : 3) + Math.random() * 2;
  S.ops[side].push({ op, i, left: t, care: !!care });
  return { ok: true, msg: 'Der Agent ist unterwegs nach ' + n.name + '. Ergebnis in etwa ' + Math.round(t) + ' Tagen.' };
}
function opsTick(dt) {
  for (const side of SIDES) {
    if (!S.ops[side].length) continue;
    for (const o of S.ops[side]) o.left -= dt;
    const done = S.ops[side].filter(o => o.left <= 0);
    S.ops[side] = S.ops[side].filter(o => o.left > 0);
    for (const o of done) resolveOp(side, o);
  }
}
function resolveOp(side, o) {
  const n = S.nodes[o.i], en = other(side), name = AGENTS[o.op].name;
  if (n.owner !== en) { S.agents[side]++; notify(side, 'Einsatz abgebrochen: ' + n.name + ' gehört nicht mehr dem Gegner. Der Agent kehrt zurück.'); return; }
  const p = opChance(side, o.op, n, o.care), r = Math.random();
  if (r < p) {
    const great = r < p * 0.18;
    S.agents[side]++;
    notify(side, (great ? 'Voller Erfolg! ' : '') + agentEffect(side, o.op, n, great ? 1.5 : 1));
    return;
  }
  if (r < p + (1 - p) * 0.3) { // halb geglückt
    S.agents[side]++;
    if (o.op === 'mole') { // sieht nach Erfolg aus, liefert aber falsche Berichte
      S.mole[side] = S.day + 30; S.moleFake[side] = true;
      notify(side, 'Ein Maulwurf sitzt im Generalstab von ' + NAME[en] + '. Ob man ihm trauen kann?');
      return;
    }
    if (['scout', 'tech', 'rumor'].includes(o.op)) notify(side, name + ' in ' + n.name + ' bringt nichts: Die Unterlagen waren wertlos.');
    else notify(side, 'Nur ein Teilerfolg. ' + agentEffect(side, o.op, n, 0.45));
    return;
  }
  if (Math.random() > 0.55 + (S.day < S.guard[en] ? 0.25 : 0)) { S.agents[side]++; notify(side, 'Fehlschlag: ' + name + ' in ' + n.name + ' scheitert. Der Agent entkommt knapp.'); return; }
  notify(side, 'Fehlschlag: Dein Agent wird in ' + n.name + ' verhaftet.');
  logMsg(ADJN[side] + ' Agenten werden in ' + n.name + ' enttarnt.', en, en);
  if (luck(0.35)) { addSup(side, -3); for (const q in POWERS) moveDip(side, q, -4); logMsg('Skandal: Die Weltpresse zeigt Bilder des Spions aus ' + NAME[side] + '.', en); }
  if (luck(S.day < S.guard[en] ? 0.5 : 0.15)) {
    S.mole[en] = Math.max(S.mole[en], S.day) + 20; S.moleFake[en] = false;
    notify(en, 'Doppelagent gewonnen: Er meldet 20 Tage lang die Pläne von ' + NAME[side] + '.');
  }
}
/* m = Stärke der Wirkung: 1 normal, 1,5 voller Erfolg, 0,45 Teilerfolg */
function agentEffect(side, op, n, m) {
  const en = other(side);
  if (op === 'scout') { S.recon[side][n.i] = S.day + 20 * m; for (const l of ADJ[n.i]) S.recon[side][l.n] = S.day + 20 * m; return n.name + ' ist ausgespäht.'; }
  if (op === 'sab') { setBurnt(n, 10 * m); n.rail = Math.max(n.rail, S.day + 10 * m); return 'Die Fabriken von ' + n.name + ' stehen still.'; }
  if (op === 'steal') { const g = Math.round(Math.min(Math.max(0, S.gold[en]), (90 + Math.random() * 90) * m)); S.gold[en] -= g; S.gold[side] += g; return 'Agenten erbeuten ' + g + ' aus der Kasse des Gegners.'; }
  if (op === 'tech') {
    const c = Object.keys(TECH).filter(t => tl(en, t) > tl(side, t));
    if (!c.length) { S.gold[side] += 60; return 'Der Gegner ist nirgends voraus. Der Agent verkauft wertlose Pläne für 60.'; }
    const t = c[Math.floor(Math.random() * c.length)];
    S.tech[side][t] = tl(side, t) + 1; return 'Gestohlene Pläne: ' + TECH[t].name + ' steigt um eine Stufe.';
  }
  if (op === 'air') { const q = 0.33 * m, v = (n.air.jg + n.air.bo) * q; n.air.jg *= 1 - q; n.air.bo *= 1 - q; S.airLost[en] += v; EV.push({ k: 'rocket', x: n.x, y: n.y, lost: 0, side: en }); return 'Explosionen auf dem Flugplatz ' + n.name + '.'; }
  if (op === 'riot') { S.lost[en] += uTotal(n.g) * 0.25 * m; uScale(n.g, 1 - 0.25 * m); uClean(n.g); n.ent *= 0.5; addSup(en, -2 * m); return 'Aufstand in ' + n.name + ': Die Besatzung verliert Leute.'; }
  if (op === 'staff') { n.supp = S.day + 10 * m; return 'Der Stab von ' + n.name + ' ist ausgeschaltet.'; }
  if (op === 'ammo') { for (const t in S.bombs[en]) S.bombs[en][t] = Math.floor(S.bombs[en][t] * (1 - 0.5 * m)); EV.push({ k: 'rocket', x: n.x, y: n.y, lost: 0, side: en }); return 'Ein Munitionslager bei ' + n.name + ' fliegt in die Luft.'; }
  if (op === 'rumor') { S.rumor[en] = S.day + 15 * m; addSup(en, -3 * m); return 'Gerüchte lähmen ' + NAME[en] + '.'; }
  S.mole[side] = Math.max(S.mole[side], S.day) + 40 * m; S.moleFake[side] = false;
  return 'Ein Maulwurf sitzt im Generalstab von ' + NAME[en] + '.';
}

/* ---------- Luftlandung ---------- */
function dropChance(side, n, night) {
  const seen = visFor(side)[n.i];
  return clamp(0.78 - 0.07 * (n.owner === side ? 0 : n.flak) - (S.weather === 'schnee' ? 0.15 : 0) - (night ? 0.12 : 0) - (seen ? 0 : 0.2), 0.15, 0.95);
}
function resolveDrop(f) {
  const n = S.nodes[f.tgt.i], p = dropChance(f.side, n, f.night), r = Math.random(), en = other(f.side);
  let k = 1.4, word = 'Die Landung bei ' + n.name + ' gelingt punktgenau.'; // Elitetruppen zählen mehr
  if (r >= p) {
    if (r < p + (1 - p) * 0.65) { k = 0.8; word = 'Der Wind verstreut die Springer bei ' + n.name + '. Nur ein Teil findet zusammen.'; }
    else { k = 0.25; word = 'Fehlabsprung bei ' + n.name + '! Die meisten Springer landen mitten im Feind.'; }
  }
  EV.push({ k: 'drop', x: n.x + (k < 1 ? 30 : 0), y: n.y + (k < 1 ? 20 : 0), n: f.pa, side: f.side });
  if (!isBot(f.side)) notify(f.side, word);
  if (k < 1) S.lost[f.side] += f.pa * (1 - k);
  const u = { inf: f.pa * k, pz: 0, art: 0, xp: 0.6 };
  f.pa = 0;
  if (u.inf < 0.3) return;
  if (n.owner === f.side) { uAdd(n.g, u); return; }
  if (n.siege) {
    if (n.siege.side === f.side) { uAdd(n.siege.u, u); n.siege.init += uStr(u); n.siege.totalStr += uStr(u); }
    return;
  }
  if (n.owner === 'N') violate(f.side, n);
  logMsg('Fallschirmjäger landen bei ' + n.name + '.', f.side);
  if (uTotal(n.g) < 0.05) { capture(n, f.side, u); return; }
  const l = ADJ[n.i].find(q => S.nodes[q.n].owner === f.side) || ADJ[n.i][0], st = uStr(u);
  if (k > 1) n.ent *= 0.5; // Landung im Rücken der Stellungen
  n.siege = { side: f.side, u, init: st, from: l.n, totalStr: st, riverStr: 0, pzMod: 1, luck: 0, t: 0, accA: 0, accD: 0, last: S.day, push: false, path: [], hold: false, supp: 0 };
  if (!isBot(en)) EV.push({ k: 'assault', i: n.i, side: f.side });
}
/* Trefferaussicht für Bomber auf eine Stadt */
function bombChance(side, n, night) { return clamp((visFor(side)[n.i] ? 0.9 : 0.62) - (night ? 0.18 : 0) - (S.weather === 'schnee' ? 0.1 : 0), 0.2, 0.95); }

/* ---------- Regierung des Computers ---------- */
function aiState(side) {
  const want = S.men[side] < 6 ? 3 : S.men[side] < 16 ? 2 : S.men[side] > 45 || S.sup[side] < 25 ? 0 : 1;
  if (S.sup[side] < 18) setDraft(side, 0); else if (want !== S.draft[side] && Math.random() < 0.25) setDraft(side, want);
  if (Math.random() < 0.2) setLaw(side, 'tax', S.sup[side] < 35 ? 0 : S.sup[side] > 72 ? 2 : 1);
  aiWorks(side);
  if (S.phase !== 'plan' && S.day >= S.speech[side] && S.sup[side] < 60) giveSpeech(side);
  if (S.diff !== 'easy' && S.genOn[side].length < 3 && S.gold[side] > GEN_COST + 60) {
    const c = S.nodes.filter(n => n.owner === side && !n.siege && !(n.g.gen && n.g.gen.length) && uTotal(n.g) >= 9).sort((a, b) => uStr(b.g) - uStr(a.g))[0];
    if (c && Math.random() < 0.3) hireGeneral(side, c.i);
  }
  if (S.agents[side] < 2 && S.gold[side] > 200) hireAgent(side);
  if (S.diff !== 'easy' && S.phase !== 'plan' && S.day >= S.dipDay[side] && Math.random() < 0.12) {
    const p = Object.keys(POWERS).sort((a, b) => S.dip[side][b] - S.dip[side][a])[0], v = S.dip[side][p];
    if (v >= 88) diplomacy(side, p, 'corps'); else if (v >= 72 && S.day > S.ban[other(side)]) diplomacy(side, p, 'ban'); else if (S.gold[side] > 160) diplomacy(side, p, 'talk');
  }
}
