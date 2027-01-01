'use strict';
/* Rüstung: Forschung, Bomben, Raketen, Fallschirmjäger, Beschuss, Bauten, Agenten, Finanzen. Ergänzt sim.js. */

/* cost gilt für Stufe 1, jede weitere Stufe kostet entsprechend mehr. Jede Technik hat drei Stufen. */
const TECH = {
  gewehr:  { g: 'Truppen', name: 'Sturmgewehre', txt: 'Soldaten greifen 12 % stärker an', cost: 110 },
  weste:   { g: 'Truppen', name: 'Schutzausrüstung', txt: 'Soldaten halten 12 % mehr aus', cost: 110 },
  kanone:  { g: 'Truppen', name: 'Panzerkanone', txt: 'Panzer schlagen 12 % härter zu', cost: 140 },
  panzer:  { g: 'Truppen', name: 'Panzerstahl', txt: 'Panzer halten 12 % mehr aus', cost: 140 },
  motor:   { g: 'Truppen', name: 'Motoren', txt: 'Panzer fahren 10 % schneller', cost: 100 },
  kaliber: { g: 'Truppen', name: 'Schweres Kaliber', txt: 'Kanonen und Beschuss wirken 15 % stärker', cost: 120 },
  jaeger:  { g: 'Luft', name: 'Jagdflugzeuge', txt: 'Jäger kämpfen 18 % besser', cost: 120 },
  schacht: { g: 'Luft', name: 'Bombenschacht', txt: 'Bomben richten 15 % mehr Schaden an', cost: 130 },
  tank:    { g: 'Luft', name: 'Zusatztanks', txt: 'Flugzeuge reichen 15 % weiter', cost: 90 },
  bord:    { g: 'Luft', name: 'Bordpanzerung', txt: 'Bomber und Transporter verlieren 18 % weniger', cost: 100 },
  radar:   { g: 'Luft', name: 'Radar', txt: 'Jäger fangen 20 % weiter entfernt ab', cost: 110 },
  rakete:  { g: 'Luft', name: 'Raketentechnik', txt: 'Schaltet Fernraketen frei. Weitere Stufen: Reichweite, Treffer, Sprengkraft', cost: 220 },
  lkw:     { g: 'Heimat', name: 'Lastwagen', txt: 'Alle Truppen marschieren 6 % schneller, Kessel halten länger', cost: 110 },
  band:    { g: 'Heimat', name: 'Fließband', txt: 'Ausbildung und Waffenbau laufen 15 % schneller', cost: 130 },
  geld:    { g: 'Heimat', name: 'Kriegswirtschaft', txt: '7 % mehr Einnahmen', cost: 170 },
  beton:   { g: 'Heimat', name: 'Betonbau', txt: 'Festungen schützen 10 % besser und kosten 12 % weniger', cost: 100 },
  spion:   { g: 'Heimat', name: 'Geheimdienst', txt: 'Agenten haben 10 % öfter Erfolg', cost: 80 },
  sanitaet:{ g: 'Heimat', name: 'Feldlazarette', txt: 'Belagerte und kämpfende Truppen verlieren 5 % weniger', cost: 130 },
};
const BOMBS = {
  he:     { name: 'Sprengbombe', txt: 'Allzweckwaffe gegen Truppen.', cost: 6, days: 0.2 },
  frag:   { name: 'Splitterbombe', txt: 'Verheerend gegen marschierende und kämpfende Truppen im Freien.', cost: 12, days: 0.3 },
  fire:   { name: 'Brandbombe', txt: 'Setzt Industrie in Brand: Die Stadt verdient und produziert tagelang wenig.', cost: 14, days: 0.3 },
  bunker: { name: 'Bunkerbrecher', txt: 'Etwa vier Treffer zerstören eine Festungsstufe.', cost: 22, days: 0.5 },
  rail:   { name: 'Gleisbombe', txt: 'Zerstört Bahnhöfe: keine Ausbildung, kein schneller Transport.', cost: 12, days: 0.3 },
  big:    { name: 'Riesenbombe', txt: 'Trifft Truppen, Festung und Industrie zugleich mit gewaltiger Wucht.', cost: 85, days: 1.5 },
  rocket: { name: 'Fernrakete', txt: 'Startet aus jeder eigenen Stadt, auch bei Regen. Kein Jäger fängt sie ab.', cost: 130, days: 2.5, need: 'rakete' },
};
const BUILD = {
  flak:  { name: 'Flak', txt: 'schießt Bomber ab', cost: 60, step: 40, days: 6, max: 3 },
  fab:   { name: 'Fabrik', txt: '+2 Einnahmen am Tag', cost: 150, step: 110, days: 14, max: 3 },
  mines: { name: 'Minengürtel', txt: 'trifft den nächsten Angreifer', cost: 50, step: 30, days: 4, max: 2 },
  depot: { name: 'Depot', txt: 'eigene Nachschubquelle', cost: 260, step: 0, days: 16, max: 1 },
};
const AGENTS = {
  scout: { name: 'Ausspähen', txt: 'Zeigt eine Stadt und ihre Nachbarn 20 Tage lang.', cost: 25, p: 0.9 },
  sab:   { name: 'Fabrik sabotieren', txt: 'Legt Industrie und Ausbildung 10 Tage lahm.', cost: 70, p: 0.65 },
  steal: { name: 'Kasse plündern', txt: 'Stiehlt bis zu 180 aus der gegnerischen Kriegskasse.', cost: 60, p: 0.5 },
  tech:  { name: 'Pläne stehlen', txt: 'Kopiert eine Technik, in der der Gegner voraus ist.', cost: 120, p: 0.45 },
  air:   { name: 'Flugplatz sprengen', txt: 'Zerstört bis zu ein Drittel der Flugzeuge am Boden.', cost: 90, p: 0.5 },
  staff: { name: 'Stab ausschalten', txt: 'Die Truppen der Stadt kämpfen zehn Tage lang 20 % schwächer.', cost: 80, p: 0.55 },
  ammo:  { name: 'Munition sprengen', txt: 'Vernichtet die Hälfte aller gegnerischen Bomben und Raketen.', cost: 110, p: 0.45 },
  rumor: { name: 'Gerüchte streuen', txt: 'Der Gegner nimmt 15 Tage lang 20 % weniger ein.', cost: 90, p: 0.6 },
  mole:  { name: 'Maulwurf einschleusen', txt: 'Zeigt 40 Tage lang Marschbefehle, Kasse und Forschung des Gegners. Kann auffliegen oder dich mit falschen Berichten täuschen.', cost: 130, p: 0.45 },
  riot:  { name: 'Aufstand schüren', txt: 'Die Besatzung verliert ein Viertel. In eroberten Städten klappt es leichter.', cost: 100, p: 0.45 },
};
UNIT.para = { name: 'Fallschirmjäger', short: 'Springer', cost: 50, time: 6, up: 0.12 };
const LOAN = { sum: 500, rate: 6, days: 110, max: 3 };

function initArsenal() {
  const both = f => ({ DE: f(), FR: f() });
  S.tech = both(() => ({})); S.lab = both(() => []); S.arms = both(() => []);
  S.bombs = both(() => ({ he: 20, frag: 0, fire: 0, bunker: 0, rail: 0, big: 0, rocket: 0 }));
  S.loans = both(() => []); S.prop = { DE: -1, FR: -1 };
  S.guard = { DE: -1, FR: -1 }; S.mole = { DE: -1, FR: -1 }; S.rumor = { DE: -1, FR: -1 };
  for (const n of S.nodes) {
    n.flak = n.cap ? 1 : 0; n.fab = 0; n.mines = 0; n.para = 0; n.build = null;
    n.burnt = 0; n.rail = 0; n.fortHit = 0; n.shell = 0; n.air.load = 'he';
  }
}
function tl(side, id) { return (S.tech[side] && S.tech[side][id]) || 0; }
function up(side, id, per) { return 1 + per * tl(side, id); }

/* ---------- Forschung ---------- */
function techCost(side, id) { return Math.round(TECH[id].cost * (1 + 0.75 * tl(side, id))); }
function techDays(side, id) { return 9 + 5 * tl(side, id); }
function startTech(side, id) {
  const l = tl(side, id), c = techCost(side, id);
  if (l >= 3) return fail('Schon voll erforscht.');
  if (S.lab[side].some(x => x.id === id)) return fail('Wird gerade erforscht.');
  if (S.gold[side] < c) return fail('Dafür reicht das Geld nicht.');
  if (S.phase === 'plan') {
    if (l >= 1) return fail('In der Vorbereitung ist nur Stufe I möglich.');
    S.gold[side] -= c; S.tech[side][id] = 1; return true;
  }
  if (S.lab[side].length >= 2) return fail('Beide Labore sind belegt.');
  S.gold[side] -= c;
  S.lab[side].push({ id, left: techDays(side, id), total: techDays(side, id) });
  return true;
}

/* ---------- Bomben ---------- */
function buyBombs(side, ty, n) {
  const b = BOMBS[ty];
  if (b.need && !tl(side, b.need)) return fail('Erst ' + TECH[b.need].name + ' erforschen.');
  if (S.gold[side] < b.cost * n) return fail('Dafür reicht das Geld nicht.');
  if (S.phase !== 'plan' && S.arms[side].length >= 6) return fail('Die Waffenfabrik ist ausgelastet.');
  S.gold[side] -= b.cost * n;
  if (S.phase === 'plan') S.bombs[side][ty] += n;
  else S.arms[side].push({ ty, n, left: b.days * n, total: b.days * n });
  return true;
}
/* Nimmt die Ladung aus dem Lager. Fehlende Bomben werden durch schwache Behelfsbomben ersetzt. */
function takeLoad(side, ty, bo) {
  const st = S.bombs[side], load = {}, want = Math.ceil(bo - 0.05);
  const a = Math.min(want, st[ty] || 0);
  if (a > 0) { load[ty] = a; st[ty] -= a; }
  const h = Math.min(want - a, st.he);
  if (h > 0) { load.he = (load.he || 0) + h; st.he -= h; }
  if (want - a - h > 0) load.none = want - a - h;
  return load;
}
function fortDamage(n, v) {
  n.fortHit += v;
  while (n.fortHit >= 1) {
    n.fortHit -= 1;
    if (n.fort > 0) { n.fort--; logMsg('Eine Festungsstufe von ' + n.name + ' liegt in Trümmern.', other(n.owner)); }
  }
  if (n.fort <= 0) n.fortHit = 0;
}
function setBurnt(n, days) {
  n.burnt = Math.min(S.day + 25, Math.max(S.day, n.burnt) + days);
  EV.push({ k: 'burn', i: n.i });
}
/* Wirkung aller geladenen Bomben. share = Anteil der Bomber, die durchkommen. Liefert den Truppenschaden. */
function bombEffect(load, share, node, open) {
  const troop = { none: 0.6, he: 1, frag: open ? 1.9 : 1.1, fire: 0.35, bunker: 0.4, rail: 0.2, big: 4 };
  let d = 0;
  for (const ty in load) {
    const c = load[ty] * share;
    d += c * troop[ty];
    if (!node) continue;
    if (ty === 'bunker') fortDamage(node, c * 0.25);
    if (ty === 'big') { fortDamage(node, c * 0.6); setBurnt(node, c * 3); }
    if (ty === 'fire') setBurnt(node, c * 1.6);
    if (ty === 'rail') node.rail = Math.min(S.day + 14, Math.max(S.day, node.rail) + c * 1.8);
  }
  return d;
}

/* ---------- Fernraketen ---------- */
function airRange(side) { return AIR_RANGE * up(side, 'tank', 0.15); }
function rocketRange(side) { return 300 + 110 * tl(side, 'rakete'); }
function launchRocket(side, base, target) {
  const n = S.nodes[base], m = S.nodes[target];
  if (S.phase !== 'war') return fail('Noch herrscht Frieden.');
  if (S.bombs[side].rocket < 1) return fail('Keine Fernrakete auf Lager.');
  if (n.owner !== side || m.owner === side) return fail('Das ist eine eigene Stadt.');
  const d = Math.hypot(m.x - n.x, m.y - n.y);
  if (d > rocketRange(side)) return fail('Außer Reichweite der Rakete.');
  S.bombs[side].rocket--;
  const f = { id: S.nid++, side, base, kind: 'rocket', tgt: { k: 'node', i: target }, x0: n.x, y0: n.y, tx: m.x, ty: m.y, jg: 0, bo: 0, pa: 0, t: 0, dur: Math.max(0.5, d / 330), hit: false };
  S.flights.push(f);
  EV.push({ k: 'launch', x: n.x, y: n.y });
  return f;
}
function resolveRocket(f) {
  const n = S.nodes[f.tgt.i], l = tl(f.side, 'rakete');
  if (n.owner === f.side) return;
  if (n.owner === 'N') violate(f.side, n);
  const hit = Math.random() < 0.7 + 0.08 * l, who = n.owner;
  let lost = 0;
  if (hit) {
    lost = applyDamage(n.g, (4 + 2 * l) / (1 + 0.12 * n.fort), 0.6, who);
    fortDamage(n, 0.35); setBurnt(n, 5); n.supp = S.day + 2;
    if (S.lost[who] !== undefined) S.lost[who] += lost;
    logMsg('Eine Fernrakete schlägt in ' + n.name + ' ein.', f.side);
  } else logMsg('Eine Fernrakete verfehlt ' + n.name + '.', f.side);
  EV.push({ k: 'rocket', x: n.x + (hit ? 0 : 38), y: n.y + (hit ? 0 : 24), lost, side: who });
}

/* ---------- Artilleriebeschuss auf die Nachbarstadt ---------- */
function shellCity(side, from, target) {
  const n = S.nodes[from], m = S.nodes[target], c = Math.ceil(n.g.art) * 4;
  if (S.phase !== 'war') return fail('Noch herrscht Frieden.');
  if (n.owner !== side || m.owner === side) return fail('Das ist eine eigene Stadt.');
  if (n.g.art < 0.5) return fail('Hier steht keine Kanone.');
  if (EDGE_OF[from][target] === undefined) return fail('Beschuss reicht nur bis zur Nachbarstadt.');
  if (S.day < n.shell) return fail('Die Geschütze laden nach.');
  if (S.gold[side] < c) return fail('Kein Geld für Granaten.');
  if (m.owner === 'N') violate(side, m);
  S.gold[side] -= c; n.shell = S.day + 3;
  const who = m.owner;
  const lost = applyDamage(m.g, n.g.art * 0.28 * up(side, 'kaliber', 0.15) / (1 + 0.15 * m.fort), 0.75, who);
  m.ent = Math.max(0, m.ent - 0.04 * n.g.art); fortDamage(m, n.g.art * 0.03);
  if (S.lost[who] !== undefined) S.lost[who] += lost;
  EV.push({ k: 'shell', x0: n.x, y0: n.y, x: m.x, y: m.y, n: n.g.art, lost, side: who });
  return true;
}

/* ---------- Bauten ---------- */
function buildLevel(n, ty) { return ty === 'depot' ? (n.depot ? 1 : 0) : n[ty]; }
function buildCost(n, ty) { return BUILD[ty].cost + BUILD[ty].step * buildLevel(n, ty); }
function addBuilding(n, ty) { if (ty === 'depot') { n.depot = true; computeSupply(false); } else n[ty]++; }
function startBuild(side, i, ty) {
  const n = S.nodes[i], b = BUILD[ty], c = buildCost(n, ty);
  if (n.owner !== side || n.siege) return fail('Hier kann gerade nicht gebaut werden.');
  if (buildLevel(n, ty) >= b.max) return fail('Voll ausgebaut.');
  if (n.build) return fail('Hier wird schon gebaut.');
  if (S.gold[side] < c) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= c;
  if (S.phase === 'plan') addBuilding(n, ty); else n.build = { ty, left: b.days, total: b.days };
  return true;
}

/* ---------- Agenten ---------- */
function agentChance(side, op, n) {
  return clamp(AGENTS[op].p + 0.1 * tl(side, 'spion') - 0.05 * tl(other(side), 'spion') - (S.day < S.guard[other(side)] ? 0.25 : 0) + (op === 'riot' && n && n.home === side ? 0.3 : 0) + lawSum(other(side), 'spy') + (op === 'riot' ? lawSum(other(side), 'riot') : 0), 0.05, 0.95);
}
function counterSpy(side) {
  if (S.phase === 'plan') return fail('Erst nach der Vorbereitung möglich.');
  if (S.day < S.guard[side]) return fail('Die Abwehr ist schon im Einsatz.');
  if (S.gold[side] < 90) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= 90; S.guard[side] = S.day + 30;
  if (S.day < S.mole[other(side)] && Math.random() < 0.6) { S.mole[other(side)] = -1; logMsg('Die Abwehr enttarnt einen Maulwurf im eigenen Stab.', side); }
  return true;
}

/* ---------- Finanzen ---------- */
function takeLoan(side) {
  if (S.loans[side].length >= LOAN.max) return fail('Mehr Anleihen kauft niemand.');
  S.loans[side].push(S.day + LOAN.days); S.gold[side] += LOAN.sum;
  return true;
}
function propaganda(side) {
  if (S.phase === 'plan') return fail('Erst nach der Vorbereitung möglich.');
  if (S.day < S.prop[side]) return fail('Die Kampagne läuft noch.');
  if (S.gold[side] < 150) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= 150; S.prop[side] = S.day + 12;
  logMsg('Propagandawelle: ' + ADJN[side] + ' Truppen kämpfen zwölf Tage lang mit mehr Einsatz.', side);
  return true;
}
function moral(side) { return (S.day < S.prop[side] ? 1.1 : 1) * lawMul(side, 'mor'); }

function cityIncome(n, side) {
  return (n.inc * (n.home === side ? 1 : 0.5 * lawMul(side, 'occ')) + 2 * n.fab) * (S.day < n.burnt ? 0.4 : 1);
}
function arsenalTick(dt) {
  opsTick(dt);
  for (const side of SIDES) {
    const v = dt * up(side, 'band', 0.15);
    for (const x of S.lab[side]) x.left -= dt;
    for (const x of S.lab[side]) if (x.left <= 0) { S.tech[side][x.id] = tl(side, x.id) + 1; EV.push({ k: 'tech', side, id: x.id }); }
    S.lab[side] = S.lab[side].filter(x => x.left > 0);
    if (S.arms[side].length) {
      const q = S.arms[side][0]; q.left -= v;
      if (q.left <= 0) { S.bombs[side][q.ty] += q.n; S.arms[side].shift(); }
    }
    S.loans[side] = S.loans[side].filter(d => d > S.day);
  }
  for (const n of S.nodes) if (n.build && !n.siege) {
    n.build.left -= dt;
    if (n.build.left <= 0) { const ty = n.build.ty; n.build = null; addBuilding(n, ty); EV.push({ k: 'fort', i: n.i }); }
  }
}

/* ---------- Rüstung der KI ---------- */
const AI_TECH = {
  mitte: ['kanone', 'gewehr', 'geld', 'panzer', 'schacht', 'kaliber', 'motor', 'band', 'rakete', 'weste', 'lkw'],
  sued:  ['schacht', 'jaeger', 'geld', 'gewehr', 'tank', 'rakete', 'bord', 'radar', 'kanone', 'weste'],
  nord:  ['motor', 'kanone', 'geld', 'panzer', 'gewehr', 'lkw', 'schacht', 'kaliber', 'rakete', 'weste'],
  wall:  ['beton', 'weste', 'kaliber', 'geld', 'jaeger', 'radar', 'gewehr', 'rakete', 'sanitaet'],
};
function aiNextTech(side, max) {
  let best = null, bs = 1e9;
  AI_TECH[aiMemory(side).plan].forEach((id, k) => {
    const l = tl(side, id), sc = k + l * 6;
    if (l < max && sc < bs && !S.lab[side].some(x => x.id === id)) { bs = sc; best = id; }
  });
  return best;
}
/* Der Stab legt einen Teil der Einnahmen für Rüstung zurück (mem.fund) und gibt nur diesen Topf hier aus */
function aiArsenal(side) {
  const mem = aiMemory(side), D = AI_DIFF[S.diff], en = other(side), vis = visFor(side);
  mem.fund = Math.min(500, (mem.fund || 0) + Math.max(0, S.net[side]) * D.every * D.rnd);
  const spend = (cost, fn) => { if (mem.fund < cost || S.gold[side] < cost) return false; if (!fn()) return false; mem.fund -= cost; return true; };
  const t = aiNextTech(side, 3);
  if (t && S.lab[side].length < 1) spend(techCost(side, t), () => startTech(side, t));
  const bo = sideAir(side).bo, st = S.bombs[side], q = S.arms[side].length;
  if (q < 2 && bo > 0.5 && st.he < bo * 2) spend(60, () => buyBombs(side, 'he', 10));
  if (S.diff !== 'easy' && q < 2 && bo > 1 && st.bunker < 4 && st.he > bo) spend(88, () => buyBombs(side, 'bunker', 4));
  if (tl(side, 'rakete') && st.rocket < 2 && q < 3) spend(130, () => buyBombs(side, 'rocket', 1));
  const own = S.nodes.filter(n => n.owner === side);
  for (const n of own) {
    n.air.load = st.bunker > 1 ? 'bunker' : 'he';
    if (n.air.bo + n.air.jg > 2 && n.flak < 2 && !n.build && Math.random() < 0.15) spend(buildCost(n, 'flak'), () => startBuild(side, n.i, 'flak'));
  }
  if (S.phase !== 'war') return;
  /* Beschuss vor allem auf den Schwerpunkt */
  for (const n of own) if (n.g.art >= 2 && S.day >= n.shell && !n.siege) {
    const c = ADJ[n.i].map(l => S.nodes[l.n]).filter(m => m.owner === en && uStr(m.g) > 3);
    if (c.length) { c.sort((a, b) => (b.i === mem.focus) - (a.i === mem.focus) || uStr(b.g) - uStr(a.g)); spend(Math.ceil(n.g.art) * 4, () => shellCity(side, n.i, c[0].i)); }
  }
  if (st.rocket > 0) {
    let best = null, bs = 0;
    for (const n of own) for (const m of S.nodes) if (m.owner === en && vis[m.i] && Math.hypot(m.x - n.x, m.y - n.y) <= rocketRange(side)) {
      const sc = uStr(m.g) + m.inc * 2 + (m.i === mem.focus ? 15 : 0);
      if (sc > bs) { bs = sc; best = [n.i, m.i]; }
    }
    if (best) launchRocket(side, best[0], best[1]);
  }
  if (S.diff !== 'easy' && S.agents[side] > 0 && S.ops[side].length < 1 && Math.random() < 0.12) {
    const c = S.nodes.filter(n => n.owner === en), ops = ['sab', 'steal', 'riot', 'air', 'staff', 'ammo', 'rumor', 'mole'], op = ops[Math.floor(Math.random() * ops.length)];
    const pool = op === 'air' ? c.filter(n => n.air.jg + n.air.bo > 1) : c;
    if (pool.length) spend(AGENTS[op].cost, () => runAgent(side, op, pool[Math.floor(Math.random() * pool.length)].i));
  }
  if (S.diff !== 'easy' && S.day >= S.guard[side] && Math.random() < 0.03) spend(90, () => counterSpy(side));
}
