'use strict';
/* Simulation: Aufmarsch, Bewegung, Gefechte, Luftwaffe, Nachschub, Wetter, Wirtschaft.
   Der gesamte Spielstand liegt als reines JSON in S. */

const TYPES = ['inf', 'pz', 'art'], AIRT = ['jg', 'bo'];
const UNIT = {
  inf: { name: 'Soldaten', short: 'Soldaten', cost: 25, time: 4, up: 0.08, atk: 1.0, hp: 1.0, speed: 16 },
  pz:  { name: 'Panzer',     short: 'Panzer',  cost: 70, time: 8, up: 0.25, atk: 3.2, hp: 2.8, speed: 26 },
  art: { name: 'Kanonen', short: 'Kanonen', cost: 55, time: 7, up: 0.20, atk: 2.6, hp: 0.7, speed: 12 },
  jg:  { name: 'Jäger',      short: 'Jäger',  cost: 60, time: 6, up: 0.20 },
  bo:  { name: 'Bomber',     short: 'Bomber',  cost: 90, time: 9, up: 0.30 },
};
const DOCS = {
  blitz: { name: 'Schneller Angriff', txt: 'Panzer sind 15 % schneller, stoßen länger zu und überrennen schwache Gegner.' },
  fest:  { name: 'Gute Verteidigung', txt: 'Truppen graben sich doppelt so schnell ein. Festungen sind 40 % billiger und schneller fertig.' },
  luft:  { name: 'Starke Luftwaffe', txt: 'Flugzeuge kosten 25 % weniger, starten schneller wieder und treffen härter.' },
};
const EDGE_SPEED = { road: 1, river: 0.85, forest: 0.7, mountain: 0.55, way: 0.62 };
const EDGE_PZ = { road: 1.3, river: 1, forest: 0.7, mountain: 0.6 };
const EDGE_NAME = { road: 'Straße', river: 'Flussübergang', forest: 'Wald', mountain: 'Gebirge' };
const K_DMG = 0.085, RAIL = 1.8, STATE_VERSION = 6;
const AIR_RANGE = 320, AIR_INTERCEPT = 260, AIR_SPEED = 190, REBASE_RANGE = 750;
const SIDES = ['DE', 'FR'];
const NAME = { DE: 'Deutschland', FR: 'Frankreich', N: 'Neutral' };
const ADJN = { DE: 'Deutsche', FR: 'Französische' };
const AI_DIFF = {
  easy:   { inc: 0.85, ratio: 1.9,  every: 4,   neutralDay: 9999, fortify: false, air: 0.06, rnd: 0.12, war: [40, 70] },
  normal: { inc: 1.0,  ratio: 1.45, every: 2.5, neutralDay: 150,  fortify: true,  air: 0.13, rnd: 0.24, war: [20, 45] },
  hard:   { inc: 1.2,  ratio: 1.2,  every: 1.5, neutralDay: 80,   fortify: true,  air: 0.18, rnd: 0.28, war: [8, 25] },
};
const START_AIR = { fra: [3, 2], koe: [2, 0], rei: [3, 2], met: [2, 0] };
const MONTHS = [['Mai', 31], ['Juni', 30], ['Juli', 31], ['August', 31], ['September', 30], ['Oktober', 31], ['November', 30], ['Dezember', 31], ['Januar', 31], ['Februar', 28], ['März', 31], ['April', 30]];
const WEATHER = { klar: 'Klar', regen: 'Regen', schnee: 'Schnee' };

let S = null;
let ERR = ''; // warum der letzte Befehl abgelehnt wurde
const EV = []; // Ereignisse für Anzeige und Ton, nicht Teil des Spielstands

function fail(msg) { ERR = msg; return null; }
function other(s) { return s === 'DE' ? 'FR' : 'DE'; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function uZero() { return { inf: 0, pz: 0, art: 0 }; }
function uTotal(u) { return u.inf + u.pz + u.art; }
function uStr(u) { return u.inf + u.pz * 3 + u.art * 2.2; }
/* xp = Erfahrung 0 bis 1, gen = Generäle, die mitmarschieren */
function uAdd(a, b) {
  const ta = uTotal(a), tb = uTotal(b);
  a.inf += b.inf; a.pz += b.pz; a.art += b.art;
  if (ta + tb > 0) a.xp = ((a.xp || 0) * ta + (b.xp || 0) * tb) / (ta + tb);
  if (b.gen && b.gen.length) a.gen = (a.gen || []).concat(b.gen);
}
function uScale(u, f) { u.inf *= f; u.pz *= f; u.art *= f; }
function uClean(u) {
  for (const t of TYPES) if (u[t] < 0.05) u[t] = 0;
  if (uTotal(u) < 0.3) { u.inf = 0; u.pz = 0; u.art = 0; }
}
function doc(side) { return S.doc[side] || 'blitz'; }
function uSpeed(u, side) {
  let s = 99;
  for (const t of TYPES) if (u[t] > 0.05) s = Math.min(s, UNIT[t].speed * (t === 'pz' ? (doc(side) === 'blitz' ? 1.15 : 1) * up(side, 'motor', 0.1) : 1));
  return (s === 99 ? 16 : s) * up(side, 'lkw', 0.06) * (genHas(u, 'tempo') ? 1.15 : 1);
}
function uShow(v) { return Math.ceil(v - 0.05); }
function power(u, pzMod, mod, side) {
  return (u.inf * UNIT.inf.atk * up(side, 'gewehr', 0.12) + u.pz * UNIT.pz.atk * pzMod * up(side, 'kanone', 0.12) * (genHas(u, 'pz') ? 1.2 : 1) + u.art * UNIT.art.atk * up(side, 'kaliber', 0.15)) * mod * (1 + 0.3 * (u.xp || 0)) * (genHas(u, 'mut') ? 1.1 : 1);
}
/* Infanterie und Panzer stehen vorn und fangen den Großteil des Schadens ab. Ohne sie wird die Artillerie überrannt.
   frontShare: Anteil, der die vordere Linie trifft (Bomben treffen auch die Geschütze dahinter). */
function applyDamage(u, dmg, frontShare, side) {
  dmg *= (1 - 0.05 * tl(side, 'sanitaet')) * (genHas(u, 'arzt') ? 0.88 : 1);
  u.xp = Math.min(1, (u.xp || 0) + dmg * 0.012); // wer Feuer übersteht, lernt dazu
  const fs = frontShare === undefined ? 0.85 : frontShare;
  const front = u.inf * UNIT.inf.hp * up(side, 'weste', 0.12) + u.pz * UNIT.pz.hp * up(side, 'panzer', 0.12), artPool = u.art * UNIT.art.hp;
  let lost = 0;
  if (front > 0) {
    const f = Math.min(1, dmg * (artPool > 0 ? fs : 1) / front);
    lost += (u.inf + u.pz) * f; u.inf *= 1 - f; u.pz *= 1 - f;
  }
  if (artPool > 0) {
    const f = Math.min(1, (front > 0 ? dmg * (1 - fs) : dmg * 1.5) / artPool);
    lost += u.art * f; u.art *= 1 - f;
  }
  uClean(u);
  return lost;
}

/* priv: nur diese Seite liest die Meldung */
function logMsg(txt, cls, priv) {
  S.log.push({ d: Math.floor(S.day) + 1, txt, cls: cls || '', p: priv || '' });
  if (S.log.length > 80) S.log.shift();
  S.logN++;
}
function dateOf(day) {
  let d = (Math.floor(day) + (S && S.opt ? S.opt.off : 0)) % 365;
  for (const m of MONTHS) { if (d < m[1]) return { d: d + 1, m: m[0] }; d -= m[1]; }
  return { d: 1, m: 'Mai' };
}
function isWinter(day) { const m = dateOf(day).m; return m === 'Dezember' || m === 'Januar' || m === 'Februar'; }
function groundMod() { return S.weather === 'regen' ? 0.8 : S.weather === 'schnee' ? 0.7 : 1; }
function canFly() { return S.weather !== 'regen'; }

/* mode: ai = gegen den Computer, watch = Computer gegen Computer, 2p = ein Gerät, net = online */
function bots() { return S.mode === 'ai' ? [other(S.me)] : S.mode === 'watch' ? SIDES : []; }
/* Eigene Regeln: Startgeld, Tage bis zum Sieg, Wetter, Häufigkeit der Entscheidungen, Startmonat, Gegnerstärke und Gegnerplan */
const OPT = { gold: 2200, hold: 15, weather: true, events: 1, off: 0, rich: 1, plan: '' };
function newGame(mode, diff, me, opt) {
  const O = Object.assign({}, OPT, opt);
  me = me || 'DE';
  const nodes = CITY_DEF.map((c, i) => {
    const k = c[4] === 'N' ? 1 : 0.6; // Friedensstärke: den Rest stellt jede Seite im Aufmarsch selbst auf
    const air = START_AIR[c[0]] || [0, 0];
    return {
      i, id: c[0], name: c[1], x: CITY_XY[i][0], y: CITY_XY[i][1],
      owner: c[4], home: c[4], inc: c[5], cap: c[6].includes('C'), depot: c[6].includes('D'),
      fort: c[7], g: { inf: Math.round(c[8][0] * k), pz: Math.round(c[8][1] * k), art: Math.round(c[8][2] * k) },
      air: { jg: air[0], bo: air[1], ready: 0, mode: 'support', escort: true },
      stance: 'normal', auto: '', ent: 0.5, queue: [], fortWork: 0, fortTotal: 12, sup: true, siege: null, cut: 0, supp: 0,
    };
  });
  S = {
    v: STATE_VERSION, mode, diff, day: 0, speed: 1, paused: false, phase: 'plan',
    me, ready: { DE: false, FR: false }, opt: O, works: [], gold: { DE: O.gold, FR: O.gold }, net: { DE: 0, FR: 0 },
    doc: { DE: 'blitz', FR: 'blitz' }, weather: 'klar', wNext: 8 + Math.random() * 8, surprise: null,
    nodes, armies: [], fields: [], flights: [], recon: { DE: {}, FR: {} }, nid: 1, log: [], logN: 0,
    violated: null, capLost: { DE: -1, FR: -1 }, over: null,
    lost: { DE: 0, FR: 0 }, airLost: { DE: 0, FR: 0 }, aiNext: 1, aiWarDay: 0, aiMem: {},
  };
  initArsenal();
  initState();
  computeSupply(false);
  if (mode === 'ai') S.gold[other(me)] = Math.round(O.gold * AI_DIFF[diff].inc * O.rich);
  for (const s of bots()) aiDeploy(s);
  return S;
}

function sideUnits(side) {
  const u = uZero();
  for (const n of S.nodes) {
    if (n.owner === side) uAdd(u, n.g);
    if (n.siege && n.siege.side === side) uAdd(u, n.siege.u);
  }
  for (const a of S.armies) if (a.side === side) uAdd(u, a.u);
  for (const f of S.fields) uAdd(u, f.g[side].u);
  return u;
}
function sideAir(side) {
  const a = { jg: 0, bo: 0 };
  for (const n of S.nodes) if (n.owner === side) { a.jg += n.air.jg; a.bo += n.air.bo; }
  for (const f of S.flights) if (f.side === side) { a.jg += f.jg; a.bo += f.bo; }
  return a;
}
function incMult(side) { return (S.mode === 'ai' && side !== S.me) ? AI_DIFF[S.diff].inc * S.opt.rich : 1; }
function capital(side) { return S.nodes.find(n => n.cap && n.home === side); }
function unitCost(side, ty) { return Math.round(UNIT[ty].cost * ((ty === 'jg' || ty === 'bo') && doc(side) === 'luft' ? 0.75 : 1)); }
function shockDays(side) { return doc(side) === 'blitz' ? 3.5 : 2; }
function surpriseMod(side) { return (S.surprise && S.surprise.side === side && S.day < S.surprise.until ? 1.2 : 1) * moral(side) * supMod(side); }

/* ---------- Sicht ---------- */
function visFor(side) {
  const v = new Array(NCITY).fill(false);
  for (const n of S.nodes) {
    if (n.owner === side) { v[n.i] = true; for (const l of ADJ[n.i]) v[l.n] = true; }
    if (n.siege && n.siege.side === side) v[n.i] = true;
  }
  for (const a of S.armies) if (a.side === side) {
    if (a.way) { const p = armyXY(a), h = cellAt(p[0], p[1]); if (h >= 0) v[h] = true; if (a.t > 0.75) v[a.to] = true; } else { v[a.from] = true; v[a.to] = true; }
  }
  for (const w of S.works) if (w.side === side && w.ty === 'radar' && w.left <= 0) for (const n of S.nodes) if (Math.hypot(n.x - w.x, n.y - w.y) <= WORKS.radar.r) v[n.i] = true;
  for (const f of S.fields) { v[EDGES[f.e].a] = true; v[EDGES[f.e].b] = true; }
  if (S.mole[side] > S.day && !S.moleFake[side]) for (const a of S.armies) if (a.side !== side) { v[a.from] = true; v[a.to] = true; } // Maulwurf meldet Marschbefehle
  const rc = S.recon[side];
  for (const k in rc) if (rc[k] > S.day) v[k] = true;
  return v;
}

/* ---------- Krieg und Frieden ---------- */
function keepPeace() {
  if (S.phase !== 'plan') return;
  S.phase = 'peace';
  const w = AI_DIFF[S.diff].war;
  S.aiWarDay = w[0] + Math.random() * (w[1] - w[0]);
  logMsg('Der Frieden hält. Beide Seiten rüsten weiter.', '');
}
function declareWar(side) {
  if (S.phase === 'war') return;
  S.phase = 'war';
  if (side) {
    S.surprise = { side, until: S.day + 8 };
    logMsg(NAME[side] + ' erklärt den Krieg. Die Überraschung verschafft acht Tage lang einen Vorteil im Gefecht.', side);
  } else logMsg('Der Krieg beginnt.', '');
  EV.push({ k: 'war', side });
}

/* ---------- Nachschub ---------- */
function computeSupply(announce) {
  for (const side of SIDES) {
    const seen = new Array(NCITY).fill(false), q = [];
    for (const n of S.nodes) if (n.owner === side && (n.depot || workNear(side, 'lager', n.x, n.y))) { seen[n.i] = true; q.push(n.i); }
    while (q.length) {
      const i = q.pop();
      for (const l of ADJ[i]) if (!seen[l.n] && S.nodes[l.n].owner === side) { seen[l.n] = true; q.push(l.n); }
    }
    for (const n of S.nodes) if (n.owner === side) {
      const was = n.sup; n.sup = seen[n.i];
      if (was && !n.sup && announce) logMsg(n.name + ' ist eingekesselt und vom Nachschub abgeschnitten.', side);
    }
  }
  for (const n of S.nodes) if (n.owner === 'N') n.sup = true;
}
function nodeSup(i, side) { const n = S.nodes[i]; return n.owner === side && n.sup; }
function armySupplied(a) {
  const p = armyXY(a);
  if (workNear(a.side, 'lager', p[0], p[1])) return true;
  if (a.way) { const h = cellAt(p[0], p[1]); return h >= 0 && nodeSup(h, a.side); } // abseits der Straßen nur im eigenen Gebiet
  return nodeSup(a.from, a.side) || nodeSup(a.to, a.side);
}
function siegeSupplied(n) { return ADJ[n.i].some(l => nodeSup(l.n, n.siege.side)); }

/* ---------- Wege ---------- */
function findPath(side, from, to) {
  for (let pass = 0; pass < 2; pass++) {
    const dist = new Array(NCITY).fill(Infinity), prev = new Array(NCITY).fill(-1), done = new Array(NCITY).fill(false);
    dist[from] = 0;
    for (;;) {
      let u = -1, b = Infinity;
      for (let i = 0; i < NCITY; i++) if (!done[i] && dist[i] < b) { b = dist[i]; u = i; }
      if (u < 0 || u === to) break;
      done[u] = true;
      const hostile = u !== from && S.nodes[u].owner !== side;
      if (hostile && pass === 0) continue; // erster Durchlauf: nur durch eigenes Gebiet
      for (const l of ADJ[u]) {
        const e = EDGES[l.e];
        let c = e.len / EDGE_SPEED[e.type];
        if (S.nodes[u].owner === side && S.nodes[l.n].owner === side) c /= RAIL;
        if (hostile) c += 600;
        if (dist[u] + c < dist[l.n]) { dist[l.n] = dist[u] + c; prev[l.n] = u; }
      }
    }
    if (dist[to] < Infinity) {
      const path = [];
      for (let i = to; i >= 0; i = prev[i]) path.unshift(i);
      return { path, cost: dist[to] };
    }
  }
  return null;
}
/* Marschdauer in Tagen bis zur ersten fremden Stadt, nach heutigem Besitzstand und Wetter */
function pathDays(side, u, path, t0) {
  let days = 0;
  const sp = uSpeed(u, side);
  for (let k = 0; k + 1 < path.length; k++) {
    const e = EDGES[EDGE_OF[path[k]][path[k + 1]]];
    const rail = S.nodes[path[k]].owner === side && S.nodes[path[k + 1]].owner === side;
    const d = e.len / (sp * EDGE_SPEED[e.type] * (rail ? RAIL : groundMod()));
    days += k === 0 ? d * (1 - (t0 || 0)) : d;
    if (S.nodes[path[k + 1]].owner !== side) break;
  }
  return days;
}

/* ---------- Befehle am Boden ---------- */
/* Nimmt die gewählten Truppen aus der Stadt, null = nichts gewählt */
function takeUnits(n, units) {
  const u = uZero();
  for (const t of TYPES) u[t] = Math.max(0, Math.min(n.g[t], units[t] || 0));
  if (uTotal(u) < 0.05) return null;
  const most = uTotal(u) >= uTotal(n.g) * 0.5;
  for (const t of TYPES) n.g[t] -= u[t];
  u.xp = n.g.xp || 0;
  if (most && n.g.gen && n.g.gen.length) { u.gen = n.g.gen; n.g.gen = []; } // der General geht mit der Hauptmacht
  uClean(n.g);
  if (uTotal(n.g) < 0.05) n.ent = 0;
  return u;
}
function sendArmy(side, from, units, target, push, fast) {
  const n = S.nodes[from];
  if (n.owner !== side || from === target) return fail('Kein gültiges Ziel.');
  const r = findPath(side, from, target);
  if (!r || r.path.length < 2) return fail('Kein Weg dorthin.');
  if (S.phase !== 'war' && r.path.some(i => S.nodes[i].owner !== side)) return fail('Noch herrscht Frieden. Erst den Krieg erklären.');
  const u = takeUnits(n, units);
  if (!u) return fail('Keine Truppen gewählt.');
  if (S.phase === 'plan') { uAdd(S.nodes[target].g, u); return { instant: true }; } // Aufmarsch: Verlegung sofort
  const a = { id: S.nid++, side, u, from: r.path[0], to: r.path[1], path: r.path.slice(2), t: 0, rout: false, push: !!push, fast: !!fast, slow: 0, home: from };
  S.armies.push(a);
  return a;
}
function reverseArmy(a) {
  if (a.way) { reverseWay(a); return; }
  const f = a.from; a.from = a.to; a.to = f; a.t = 1 - a.t; a.path = []; a.p0 = undefined;
}
function redirectArmy(a, target) {
  if (a.way && target !== a.to && target !== a.from) return !!rerouteWay(a, [], target);
  if (target === a.to) { a.path = []; return true; }
  if (target === a.from) { reverseArmy(a); return true; }
  const e = EDGES[EDGE_OF[a.from][a.to]];
  const r1 = findPath(a.side, a.to, target), r2 = findPath(a.side, a.from, target);
  const c1 = r1 ? r1.cost + (1 - a.t) * e.len : Infinity, c2 = r2 ? r2.cost + a.t * e.len : Infinity;
  if (c1 === Infinity && c2 === Infinity) return false;
  if (c2 < c1) { reverseArmy(a); a.path = r2.path.slice(1); } else a.path = r1.path.slice(1);
  return true;
}
/* Zurückrufen: Der Weg ist gelöscht, die Armee geht heim. Wer gerade erst losging, steht sofort wieder in der Stadt */
function recallArmy(a) {
  if (a.rout || a.back) return fail('Diese Armee ist schon auf dem Rückweg.');
  const own = i => i !== undefined && S.nodes[i].owner === a.side, home = a.home === undefined ? a.from : a.home;
  const p = armyXY(a), near = nearestOwn(a.side, p[0], p[1]);
  if (own(home) && Math.hypot(p[0] - S.nodes[home].x, p[1] - S.nodes[home].y) < 25) { uAdd(S.nodes[home].g, a.u); S.armies = S.armies.filter(b => b !== a); return true; }
  let ok = false;
  if (a.way && own(a.from)) { reverseWay(a); ok = true; }
  else for (const i of [home, a.from, a.to, near ? near.i : undefined]) if (!ok && own(i)) ok = redirectArmy(a, i);
  if (!ok) return fail('Der Rückweg ist abgeschnitten.');
  a.back = true; a.push = false; a.halt = false;
  return true;
}
/* Weg löschen und an Ort und Stelle warten */
function haltArmy(a) {
  if (a.rout) return fail('Diese Armee ist auf der Flucht.');
  a.halt = true; a.back = false; a.push = false; a.path = [];
  return true;
}
/* Befehl nur für einen Teil der Armee: Der Rest macht weiter wie bisher */
function withPart(a, units, run) {
  if (!units || TYPES.every(t => (units[t] || 0) >= a.u[t] - 0.05)) return run(a);
  const u = takeUnits({ g: a.u, ent: 0 }, units);
  if (!u) return fail('Keine Truppen gewählt.');
  const b = Object.assign({}, a, { id: S.nid++, u, path: a.path.slice() });
  S.armies.push(b);
  if (run(b)) return true;
  uAdd(a.u, b.u); S.armies = S.armies.filter(c => c !== b);
  return false;
}
/* Rückzug aus einer Feldschlacht. Der Gegner zieht weiter */
function retreatField(f, side) {
  spawnFromField(f, side, true); spawnFromField(f, other(side), false);
  S.fields = S.fields.filter(g => g !== f);
  logMsg(ADJN[side] + ' Truppen ziehen sich aus dem Gefecht zurück.', side);
  return true;
}
function canRecruit(n) { return S.phase === 'plan' || (n.sup && !n.siege && n.queue.length < 6); }
function addUnit(n, ty) { if (ty === 'para') n.para += 1; else if (ty === 'jg' || ty === 'bo') n.air[ty] += 1; else { const t = uTotal(n.g); n.g.xp = (n.g.xp || 0) * t / (t + 1); n.g[ty] += 1; } }
function recruit(side, i, ty) {
  const n = S.nodes[i], cost = unitCost(side, ty);
  if (n.owner !== side || !canRecruit(n)) return false;
  if (S.gold[side] < cost) return fail('Dafür reicht das Geld nicht.');
  if (S.men[side] < MEN[ty]) return fail('Es fehlen Rekruten. Verschärfe die Wehrpflicht im Präsidentenbüro.');
  S.gold[side] -= cost; S.men[side] -= MEN[ty];
  if (S.phase === 'plan') { addUnit(n, ty); return true; }
  n.queue.push({ ty, left: UNIT[ty].time, total: UNIT[ty].time });
  return true;
}
function fortCost(n) { return Math.round((70 + 60 * n.fort) * (doc(n.owner) === 'fest' ? 0.6 : 1) * (1 - 0.12 * tl(n.owner, 'beton'))); }
function fortify(side, i) {
  const n = S.nodes[i];
  if (n.owner !== side || n.fort >= 3 || n.fortWork > 0 || n.siege || S.gold[side] < fortCost(n)) return false;
  S.gold[side] -= fortCost(n);
  if (S.phase === 'plan') { n.fort++; return true; }
  n.fortTotal = 12 * (doc(side) === 'fest' ? 0.6 : 1);
  n.fortWork = n.fortTotal;
  return true;
}
function retreatSiege(n) {
  const s = n.siege;
  if (!s) return;
  let target = -1;
  if (S.nodes[s.from].owner === s.side) target = s.from;
  else { const l = ADJ[n.i].find(l => S.nodes[l.n].owner === s.side); if (l) target = l.n; }
  n.siege = null;
  if (target < 0) { logMsg('Die Angreifer vor ' + n.name + ' sind eingeschlossen und ergeben sich.', s.side); return; }
  S.armies.push({ id: S.nid++, side: s.side, u: s.u, from: n.i, to: target, path: [], t: 0.05, rout: true, push: false, slow: 0 });
  EV.push({ k: 'repelled', i: n.i });
}

/* ---------- Gefechtsregeln ---------- */
function defMult(n, att, riverFrac) {
  const artNeg = Math.min(0.7, (att ? att.art : 0) * 0.05); // Artillerie des Angreifers schwächt die Festung
  return (genHas(n.g, 'wall') ? 1.2 : 1) + (n.stance === 'halten' ? 0.15 : 0) + (workNear(n.owner, 'bunker', n.x, n.y) ? 0.2 : 0) + 0.3 * n.fort * up(n.owner, 'beton', 0.1) * (1 - artNeg) + 0.3 * n.ent + 0.35 * (riverFrac || 0) + (n.cap ? 0.15 : 0);
}
function siegeRiverFrac(s) { return s.totalStr > 0 ? s.riverStr / s.totalStr : 0; }

function nearestOwn(side, x, y, skip) {
  let best = null, bd = 1e9;
  for (const m of S.nodes) if (m.owner === side && m.i !== skip) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function capture(n, side, units) {
  const old = n.owner;
  n.owner = side; n.g = units; n.siege = null;
  n.fort = Math.max(0, n.fort - 1); n.ent = 0; n.queue = []; n.fortWork = 0; n.cut = 0; n.supp = 0;
  n.stance = 'normal'; n.auto = ''; n.build = null; n.mines = 0; n.para = 0; n.flak = Math.max(0, n.flak - 1); n.fab = Math.max(0, n.fab - 1); n.fortHit = 0;
  /* Flugplatz überrannt: die Hälfte der Maschinen entkommt zum nächsten eigenen Platz */
  if (n.air.jg + n.air.bo > 0.05 && old !== 'N') {
    const m = nearestOwn(old, n.x, n.y, n.i);
    S.airLost[old] += (n.air.jg + n.air.bo) * (m ? 0.5 : 1);
    if (m) { m.air.jg += n.air.jg * 0.5; m.air.bo += n.air.bo * 0.5; }
    logMsg('Der Flugplatz ' + n.name + ' ist überrannt, Maschinen gehen am Boden verloren.', side);
  }
  n.air = { jg: 0, bo: 0, ready: 0, mode: 'support', escort: true, load: 'he' };
  stateCapture(n, old, side);
  EV.push({ k: 'capture', i: n.i, old, side });
  logMsg(ADJN[side] + ' Truppen nehmen ' + n.name + ' ein.', side);
  if (n.cap) {
    if (n.home === side) { S.capLost[side] = -1; logMsg(n.name + ' ist befreit. Die Kapitulation ist abgewendet.', side); }
    else { S.capLost[n.home] = S.day; logMsg(n.name + ' ist gefallen! ' + NAME[n.home] + ' kapituliert in ' + S.opt.hold + ' Tagen, wenn die Stadt nicht befreit wird.', side); }
  }
  computeSupply(true);
}
/* Durchbruch: nach der Einnahme marschieren 70 % weiter, der Rest sichert die Stadt */
function afterCapture(n, push, path) {
  if (!push || !path || !path.length || uTotal(n.g) < 2) return;
  const next = path[0];
  if (EDGE_OF[n.i][next] === undefined) return;
  const go = uZero();
  for (const t of TYPES) { go[t] = n.g[t] * 0.7; n.g[t] -= go[t]; }
  go.xp = n.g.xp || 0; go.gen = n.g.gen || []; n.g.gen = [];
  S.armies.push({ id: S.nid++, side: n.owner, u: go, from: n.i, to: next, path: path.slice(1), t: 0, rout: false, push: true, slow: 0 });
}
function violate(side, n) {
  if (S.violated) return;
  S.violated = side;
  for (const p in POWERS) moveDip(side, p, p === 'it' ? -10 : -25);
  addSup(side, -4);
  const o = other(side);
  let best = null, bd = 1e9;
  for (const m of S.nodes) if (m.owner === o && m.sup && !m.siege) {
    const d = Math.hypot(m.x - n.x, m.y - n.y);
    if (d < bd) { bd = d; best = m; }
  }
  logMsg(NAME[side] + ' bricht die Neutralität und greift ' + n.name + ' an.', side);
  if (best) {
    best.g.inf += 10; best.g.art += 3; best.air.jg += 2; S.gold[o] += 100;
    logMsg('Die Garantiemächte schicken ' + NAME[o] + ' ein Hilfskorps nach ' + best.name + '.', o);
    EV.push({ k: 'corps', i: best.i });
  }
}

/* ---------- Bewegung ---------- */
function eOf(a) { return a.way ? { len: a.way.len, type: 'way' } : EDGES[EDGE_OF[a.from][a.to]]; }
function edgePos(a) { const e = EDGES[EDGE_OF[a.from][a.to]]; return a.from === e.a ? a.t : 1 - a.t; }
function armyXY(a) { if (a.way) return wayPoint(a.way, a.t); const f = S.nodes[a.from], t = S.nodes[a.to]; return [f.x + (t.x - f.x) * a.t, f.y + (t.y - f.y) * a.t]; }

function arrive(a) {
  if (a.way) endWay(a);
  const n = S.nodes[a.to];
  const e = EDGES[EDGE_OF[a.from][a.to]];
  a.rout = false;
  if (n.owner === a.side) {
    if (n.siege) { uAdd(n.g, a.u); a.dead = true; return; }
    if (a.path.length) { a.from = a.to; a.to = a.path.shift(); a.t = 0; return; }
    uAdd(n.g, a.u); a.dead = true;
    return;
  }
  if (S.phase !== 'war') { const f = a.from; a.from = a.to; a.to = f; a.t = 0; a.path = []; return; }
  if (n.siege) {
    if (n.siege.side === a.side) {
      const s = n.siege, st = uStr(a.u);
      uAdd(s.u, a.u); s.init += st; s.totalStr += st; if (e.type === 'river') s.riverStr += st;
      if (a.push && a.path.length && !s.push) { s.push = true; s.path = a.path; }
      a.dead = true;
    } else { const f = a.from; a.from = a.to; a.to = f; a.t = 0; a.path = []; } // Ziel ist umkämpft: umkehren
    return;
  }
  if (n.owner === 'N') violate(a.side, n);
  if (n.mines > 0 && uTotal(n.g) > 0.05) {
    const lost = applyDamage(a.u, 1.5 + uStr(a.u) * 0.07 * n.mines, 0.95, a.side);
    S.lost[a.side] += lost; n.mines = 0; EV.push({ k: 'mines', i: n.i, n: lost, side: a.side });
    if (uTotal(a.u) < 0.05) { a.dead = true; return; }
  }
  const st = uStr(a.u), dm = defMult(n, a.u, e.type === 'river' ? 1 : 0);
  const overrun = uTotal(n.g) > 0.05 && st >= (doc(a.side) === 'blitz' ? 4 : 5) * uStr(n.g) * dm;
  if (uTotal(n.g) < 0.05 || overrun) {
    if (overrun) {
      if (S.lost[n.owner] !== undefined) S.lost[n.owner] += uTotal(n.g);
      uScale(a.u, 0.95);
      logMsg('Die schwache Besatzung von ' + n.name + ' wird überrannt.', a.side);
      EV.push({ k: 'overrun', i: n.i });
    }
    capture(n, a.side, a.u); a.dead = true;
    afterCapture(n, a.push, a.path);
    return;
  }
  n.siege = {
    side: a.side, u: a.u, init: st, from: a.from, totalStr: st, riverStr: e.type === 'river' ? st : 0,
    pzMod: e.type === 'forest' ? 0.8 : e.type === 'mountain' ? 0.7 : 1, luck: 0, t: 0, accA: 0, accD: 0, last: S.day,
    push: !!a.push && a.path.length > 0, path: a.path, hold: false, supp: 0,
  };
  a.dead = true;
  EV.push({ k: 'assault', i: n.i, side: a.side });
  if (n.owner !== 'N') logMsg(ADJN[a.side] + ' Truppen greifen ' + n.name + ' an.', a.side);
}

function armySpeed(a) {
  const e = eOf(a), f = S.nodes[a.from], t = S.nodes[a.to];
  const rail = !a.way && f.owner === a.side && t.owner === a.side && S.day >= f.rail && S.day >= t.rail;
  let sp = uSpeed(a.u, a.side) * EDGE_SPEED[e.type] * (rail ? RAIL : groundMod());
  if (a.rout) sp *= 1.25;
  if (a.fast) sp *= 1.35;
  if (S.day < a.slow) sp *= 0.6; // nach einem Luftangriff
  if (!armySupplied(a)) sp *= 0.8;
  return sp;
}
function moveArmies(dt) {
  for (const a of S.armies) {
    if (a.dead) continue;
    const e = eOf(a);
    if (a.halt) { a.p0 = undefined; continue; }
    a.p0 = a.way ? undefined : edgePos(a);
    const sp = armySpeed(a);
    if (a.fast) uScale(a.u, 1 - 0.012 * dt); // Eilmarsch: schneller, aber Ausfälle
    a.t += sp * dt / e.len;
    if (a.t >= 1) { arrive(a); a.p0 = undefined; } else if (a.way) wayCheck(a);
  }
  S.armies = S.armies.filter(a => !a.dead);
  checkEncounters();
}

function makeGroup(a) { return { u: a.u, from: a.from, to: a.to, path: a.path, init: uStr(a.u), push: !!a.push, supp: 0, way: a.way || null, t: a.t, home: a.home, halt: !!a.halt }; }
function checkEncounters() {
  const A = S.armies;
  for (const a of A) {
    if (a.dead || a.rout || a.way) continue;
    const ei = EDGE_OF[a.from][a.to], p = edgePos(a), p0 = a.p0 === undefined ? p : a.p0;
    for (const f of S.fields) {
      if (f.e !== ei) continue;
      if ((p0 - f.p) * (p - f.p) <= 0 || Math.abs(p - f.p) * EDGES[ei].len < 9) {
        const g = f.g[a.side]; uAdd(g.u, a.u); g.init += uStr(a.u); a.dead = true; break;
      }
    }
  }
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    if (a.dead || a.rout || a.way) continue;
    const ei = EDGE_OF[a.from][a.to], pa = edgePos(a), pa0 = a.p0 === undefined ? pa : a.p0;
    for (let j = i + 1; j < A.length; j++) {
      const b = A[j];
      if (b.dead || b.rout || b.way || b.side === a.side || EDGE_OF[b.from][b.to] !== ei) continue;
      const pb = edgePos(b), pb0 = b.p0 === undefined ? pb : b.p0;
      if ((pa0 - pb0) * (pa - pb) <= 0 || Math.abs(pa - pb) * EDGES[ei].len < 9) {
        const f = { id: S.nid++, e: ei, p: (pa + pb) / 2, g: {}, luck: 0, t: 0, acc: { DE: 0, FR: 0 }, last: S.day };
        f.g[a.side] = makeGroup(a); f.g[b.side] = makeGroup(b);
        a.dead = true; b.dead = true;
        S.fields.push(f);
        EV.push({ k: 'clash', f: f.id });
        break;
      }
    }
  }
  wayEncounters(A);
  S.armies = A.filter(a => !a.dead);
}
function spawnFromField(f, side, retreat) {
  const g = f.g[side], e = EDGES[f.e];
  if (uTotal(g.u) < 0.05) return;
  if (g.way) {
    const a = { id: S.nid++, side, u: g.u, from: g.from, to: g.to, path: [], t: g.t, rout: false, push: !retreat && g.push, slow: 0, way: g.way, home: g.home, halt: !retreat && !!g.halt };
    if (retreat) { reverseWay(a); a.rout = true; }
    S.armies.push(a);
    return;
  }
  const from = retreat ? g.to : g.from, to = retreat ? g.from : g.to;
  S.armies.push({ id: S.nid++, side, u: g.u, from, to, path: retreat ? [] : g.path, t: from === e.a ? f.p : 1 - f.p, rout: retreat, push: !retreat && g.push, slow: 0, home: g.home, halt: !retreat && !!g.halt });
}
function fieldPoint(f) {
  if (f.xy) return f.xy;
  const e = EDGES[f.e], a = S.nodes[e.a], b = S.nodes[e.b];
  return [a.x + (b.x - a.x) * f.p, a.y + (b.y - a.y) * f.p];
}

function fieldBattles(dt) {
  for (const f of S.fields) {
    const e = EDGES[f.e], A = f.g.DE, B = f.g.FR, pz = EDGE_PZ[e.type] * (S.weather === 'klar' ? 1 : 0.85);
    const fp = fieldPoint(f);
    f.t += dt;
    f.luck = clamp(f.luck + (Math.random() - 0.5) * 0.12 * dt, -0.12, 0.12);
    const supA = nodeSup(A.from, 'DE') || nodeSup(A.to, 'DE'), supB = nodeSup(B.from, 'FR') || nodeSup(B.to, 'FR');
    const pa = power(A.u, pz * (f.t < shockDays('DE') ? 1.4 : 1), (supA ? 1 : 0.65) * (1 + f.luck) * (workNear('DE', 'bunker', fp[0], fp[1]) ? 1.2 : 1) * (S.day < A.supp ? 0.8 : 1) * surpriseMod('DE'), 'DE');
    const pb = power(B.u, pz * (f.t < shockDays('FR') ? 1.4 : 1), (supB ? 1 : 0.65) * (1 - f.luck) * (workNear('FR', 'bunker', fp[0], fp[1]) ? 1.2 : 1) * (S.day < B.supp ? 0.8 : 1) * surpriseMod('FR'), 'FR');
    const la = applyDamage(A.u, pb * K_DMG * dt, undefined, 'DE'), lb = applyDamage(B.u, pa * K_DMG * dt, undefined, 'FR');
    S.lost.DE += la; S.lost.FR += lb; f.acc.DE += la; f.acc.FR += lb;
    if (S.day - f.last >= 1.5) {
      const pt = fieldPoint(f);
      for (const s of SIDES) if (f.acc[s] >= 1) { EV.push({ k: 'loss', x: pt[0] + (s === 'DE' ? -14 : 14), y: pt[1], n: Math.floor(f.acc[s]), side: s }); f.acc[s] -= Math.floor(f.acc[s]); }
      f.last = S.day;
    }
    const sa = uStr(A.u), sb = uStr(B.u);
    if (sa < 0.3 || sb < 0.3) {
      f.done = true;
      if (sa >= 0.3) spawnFromField(f, 'DE', false);
      if (sb >= 0.3) spawnFromField(f, 'FR', false);
    } else if (sa < 0.35 * A.init && pa < pb * 0.7) {
      f.done = true; spawnFromField(f, 'DE', true); spawnFromField(f, 'FR', false);
    } else if (sb < 0.35 * B.init && pb < pa * 0.7) {
      f.done = true; spawnFromField(f, 'FR', true); spawnFromField(f, 'DE', false);
    }
  }
  if (S.fields.some(f => f.done)) S.fields = S.fields.filter(f => !f.done);
}

function siegeAttPos(n) {
  const o = S.nodes[n.siege.from], d = Math.hypot(o.x - n.x, o.y - n.y) || 1;
  return [n.x + (o.x - n.x) / d * 30, n.y + (o.y - n.y) / d * 30];
}
function sieges(dt) {
  for (const n of S.nodes) {
    const s = n.siege;
    if (!s) continue;
    s.t += dt;
    const dm = defMult(n, s.u, siegeRiverFrac(s));
    const supA = siegeSupplied(n) ? 1 : 0.65, supD = (n.owner === 'N' || n.sup) ? 1 : 0.65;
    s.luck = clamp(s.luck + (Math.random() - 0.5) * 0.12 * dt, -0.12, 0.12);
    const shock = s.t < shockDays(s.side) ? 1.4 : 1; // Panzerstoß in den ersten Tagen
    const pa = power(s.u, (n.fort > 0 ? 0.75 : 1) * s.pzMod * shock * (S.weather === 'klar' ? 1 : 0.85),
      supA * (1 + s.luck) * (S.day < s.supp ? 0.8 : 1) * surpriseMod(s.side), s.side);
    const pd = power(n.g, 0.9, supD * (1 - s.luck) * (S.day < n.supp ? 0.8 : 1) * surpriseMod(n.owner), n.owner);
    const ld = applyDamage(n.g, pa * K_DMG * dt / dm, undefined, n.owner), la = applyDamage(s.u, pd * K_DMG * dt, undefined, s.side);
    if (S.lost[s.side] !== undefined) S.lost[s.side] += la;
    if (S.lost[n.owner] !== undefined) S.lost[n.owner] += ld;
    s.accA += la; s.accD += ld;
    if (S.day - s.last >= 1.5) {
      const ap = siegeAttPos(n);
      if (s.accA >= 1) { EV.push({ k: 'loss', x: ap[0], y: ap[1], n: Math.floor(s.accA), side: s.side }); s.accA -= Math.floor(s.accA); }
      if (s.accD >= 1) { EV.push({ k: 'loss', x: n.x, y: n.y - 10, n: Math.floor(s.accD), side: n.owner }); s.accD -= Math.floor(s.accD); }
      s.last = S.day;
    }
    if (uTotal(n.g) < 0.05) {
      if (uTotal(s.u) > 0.05) { capture(n, s.side, s.u); afterCapture(n, s.push, s.path); } else n.siege = null;
      continue;
    }
    if (uTotal(s.u) < 0.05) {
      n.siege = null;
      logMsg('Der Angriff auf ' + n.name + ' ist abgeschlagen.', n.owner === 'N' ? other(s.side) : n.owner);
      EV.push({ k: 'repelled', i: n.i });
      continue;
    }
    /* Haltung „Ausweichen“: Die Besatzung räumt die Stadt, bevor sie vernichtet wird */
    if (n.stance === 'weich' && s.t > 0.6 && pd * dm < pa * 0.55) {
      const l = ADJ[n.i].find(q => S.nodes[q.n].owner === n.owner && !S.nodes[q.n].siege);
      if (l) {
        S.armies.push({ id: S.nid++, side: n.owner, u: n.g, from: n.i, to: l.n, path: [], t: 0.05, rout: true, push: false, slow: 0 });
        logMsg('Die Besatzung räumt ' + n.name + ' und zieht sich zurück.', n.owner);
        capture(n, s.side, s.u); afterCapture(n, s.push, s.path);
        continue;
      }
    }
    if (!s.hold && uStr(s.u) < 0.35 * s.init && pa / dm < pd * 0.8) {
      logMsg('Der Angriff auf ' + n.name + ' ist abgeschlagen, die Reste ziehen sich zurück.', n.owner === 'N' ? other(s.side) : n.owner);
      retreatSiege(n);
    }
  }
}

/* ---------- Luftwaffe ---------- */
function airReady(n) { return S.day >= n.air.ready; }
function refitDays(side) { return doc(side) === 'luft' ? 1.2 : 2.5; }
/* Ziel eines Einsatzes: {k:'node',i} Besatzung, {k:'siege',i} Belagerer, {k:'field',id} Feldschlacht, {k:'army',id} marschierende Armee */
function targetPoint(tgt) {
  if (tgt.k === 'node') { const n = S.nodes[tgt.i]; return [n.x, n.y]; }
  if (tgt.k === 'siege') { const n = S.nodes[tgt.i]; return n.siege ? siegeAttPos(n) : [n.x, n.y]; }
  if (tgt.k === 'field') { const f = S.fields.find(x => x.id === tgt.id); return f ? fieldPoint(f) : null; }
  if (tgt.k === 'work') { const w = S.works.find(q => q.id === tgt.id); return w ? [w.x, w.y] : null; }
  if (tgt.k === 'army') { const a = S.armies.find(x => x.id === tgt.id); return a ? armyXY(a) : null; }
  return null;
}
/* opt: { jg, bo, pa, bomb } legt Stückzahlen und Ladung frei fest, sonst fliegt alles */
function launchFlight(side, base, kind, tgt, escort, opt) {
  opt = opt || {};
  const n = S.nodes[base];
  if (n.owner !== side) return fail('Kein eigener Flugplatz.');
  const p = targetPoint(tgt);
  if (!p) return fail('Das Ziel ist nicht mehr da.');
  const d = Math.hypot(p[0] - n.x, p[1] - n.y);
  if (kind === 'move') {
    if (tgt.k !== 'node' || S.nodes[tgt.i].owner !== side || tgt.i === base) return fail('Verlegen geht nur auf einen eigenen Flugplatz.');
    if (d > REBASE_RANGE) return fail('Zu weit für eine Verlegung.');
    if (n.air.jg + n.air.bo < 0.05) return fail('Hier stehen keine Flugzeuge.');
    if (S.phase === 'plan') { const m = S.nodes[tgt.i]; m.air.jg += n.air.jg; m.air.bo += n.air.bo; n.air.jg = 0; n.air.bo = 0; return { instant: true }; }
  } else {
    if (S.phase !== 'war') return fail('Noch herrscht Frieden.');
    if (d > airRange(side)) return fail('Außer Reichweite.');
  }
  if (!canFly()) return fail('Regen: Die Flugzeuge bleiben am Boden.');
  if (!airReady(n)) return fail('Die Maschinen werden noch gewartet.');
  let jg = 0, bo = 0, pa = 0, load = null;
  const some = (have, want) => want === undefined || want === null || want >= uShow(have) ? have : Math.max(0, want);
  if (kind === 'strike') {
    bo = some(n.air.bo, opt.bo); jg = escort ? some(n.air.jg, opt.jg) : 0;
    if (bo < 0.5) return fail(n.air.bo < 0.5 ? 'Hier stehen keine Bomber.' : 'Wähle mindestens einen Bomber.');
    load = takeLoad(side, opt.bomb || n.air.load || 'he', bo);
  } else if (kind === 'drop') {
    pa = some(n.para, opt.pa); jg = some(n.air.jg, opt.jg);
    if (S.nodes[tgt.i] && tgt.i === base) return fail('Wähle eine andere Stadt.');
    if (pa < 0.5) return fail('Hier stehen keine Fallschirmjäger.');
    if (tgt.k !== 'node') return fail('Fallschirmjäger brauchen eine Stadt als Ziel.');
    n.para -= pa;
  } else if (kind === 'recon') {
    if (n.air.jg >= 0.5) jg = Math.min(1, n.air.jg); else if (n.air.bo >= 0.5) bo = Math.min(1, n.air.bo); else return fail('Hier stehen keine Flugzeuge.');
  } else { jg = n.air.jg; bo = n.air.bo; }
  n.air.jg -= jg; n.air.bo -= bo;
  const f = { id: S.nid++, side, base, kind, tgt, x0: n.x, y0: n.y, tx: p[0], ty: p[1], jg, bo, pa, load, night: !!opt.night, bo0: bo, t: 0, dur: Math.max(0.6, d / AIR_SPEED), hit: false };
  S.flights.push(f);
  return f;
}
function landFlight(f, idx) {
  let n = S.nodes[idx];
  if (n.owner !== f.side) n = nearestOwn(f.side, f.x0, f.y0, -1);
  if (!n) { S.airLost[f.side] += f.jg + f.bo; return; }
  n.air.jg += f.jg; n.air.bo += f.bo;
  n.air.ready = Math.max(n.air.ready, S.day + (f.kind === 'move' ? 1 : refitDays(f.side)));
}
function resolveFlight(f) {
  const en = other(f.side), x = f.tx, y = f.ty;
  /* Abfangjäger aller gegnerischen Plätze in Reichweite steigen auf */
  let I = 0;
  const bases = [];
  if (canFly()) for (const m of S.nodes) if (m.owner === en && m.air.jg > 0.05 && Math.hypot(m.x - x, m.y - y) <= AIR_INTERCEPT * up(en, 'radar', 0.2)) { I += m.air.jg; bases.push(m); }
  if (f.kind === 'recon') {
    if (I > 0 && Math.random() < Math.min(0.6, I * 0.08)) { S.airLost[f.side] += f.jg + f.bo; f.jg = 0; f.bo = 0; EV.push({ k: 'dogfight', x, y }); logMsg('Ein Aufklärer kehrt nicht zurück.', f.side); return; }
    let best = 0, bd = 1e9;
    for (const m of S.nodes) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m.i; } }
    S.recon[f.side][best] = S.day + 12;
    for (const l of ADJ[best]) S.recon[f.side][l.n] = S.day + 12;
    EV.push({ k: 'recon', x, y, side: f.side });
    return;
  }
  const hull = 1 - 0.18 * tl(f.side, 'bord');
  if (f.night) I *= 0.45; // nachts finden die Jäger kaum ein Ziel
  if (I > 0) {
    const q = up(f.side, 'jaeger', 0.18) / up(en, 'jaeger', 0.18);
    const E = f.jg, r1 = 0.7 + Math.random() * 0.6, r2 = 0.7 + Math.random() * 0.6;
    const lossE = Math.min(E, I * 0.22 * r1 / q), lossI = Math.min(I, E * 0.22 * r2 * q + f.bo * 0.04);
    const heavy = Math.max(0, I - E * 1.2 * q) * 0.25 * r1 * hull;
    const lossB = Math.min(f.bo, heavy), lossP = Math.min(f.pa, heavy * 1.3);
    f.jg -= lossE; f.bo -= lossB; f.pa -= lossP;
    for (const m of bases) m.air.jg = Math.max(0, m.air.jg - lossI * (m.air.jg / I));
    S.airLost[f.side] += lossE + lossB; S.airLost[en] += lossI;
    EV.push({ k: 'dogfight', x, y });
  }
  const tn = f.tgt.k === 'node' || f.tgt.k === 'siege' ? S.nodes[f.tgt.i] : null;
  const fk = ((f.tgt.k === 'node' && tn.owner !== f.side ? 0.03 * tn.fort + 0.07 * tn.flak : 0) + 0.06 * Math.min(3, workNear(en, 'flak', x, y))) * (f.night ? 0.6 : 1);
  if (fk > 0) EV.push({ k: 'flak', x, y, n: (tn ? tn.flak : 1) + 1 });
  if (f.kind === 'drop') {
    f.pa *= 1 - Math.min(0.6, fk * (0.5 + Math.random()) * hull);
    if (f.pa >= 0.3) resolveDrop(f); else { f.pa = 0; logMsg('Die Fallschirmjäger werden vor der Landung abgeschossen.', en); }
    return;
  }
  const flak = Math.min(f.bo, f.bo * (0.02 + fk) * (0.5 + Math.random()) * hull);
  f.bo -= flak; S.airLost[f.side] += flak;
  if (f.bo < 0.05) { f.bo = 0; return; }
  if (f.tgt.k === 'node' && tn.owner === f.side) return; // inzwischen in eigener Hand
  if (f.tgt.k === 'node' && tn.owner === 'N') violate(f.side, tn);
  if (f.tgt.k === 'node' && Math.random() > bombChance(f.side, tn, f.night)) {
    EV.push({ k: 'bomb', x: x + 45, y: y + 30, n: f.bo, lost: 0, side: en });
    if (!isBot(f.side)) notify(f.side, 'Die Bomben verfehlen ' + tn.name + ' und fallen aufs freie Feld.');
    return;
  }
  const per = 0.55 * (doc(f.side) === 'luft' ? 1.15 : 1) * up(f.side, 'schacht', 0.15) * (S.weather === 'schnee' ? 0.7 : 1);
  const effect = (node, open) => per * bombEffect(f.load || { he: f.bo0 }, f.bo / f.bo0, node, open);
  let lost = 0, who = en;
  if (f.tgt.k === 'node') {
    who = tn.owner;
    lost = applyDamage(tn.g, effect(tn, false) / (1 + 0.15 * tn.fort), 0.55, who);
    tn.ent = Math.max(0, tn.ent - 0.03 * f.bo); tn.supp = S.day + 2;
  } else if (f.tgt.k === 'siege') {
    if (!tn.siege || tn.siege.side !== en) return;
    lost = applyDamage(tn.siege.u, effect(null, true) * 1.3, 0.55, en); tn.siege.supp = S.day + 2;
  } else if (f.tgt.k === 'field') {
    const fb = S.fields.find(q => q.id === f.tgt.id);
    if (!fb) return;
    lost = applyDamage(fb.g[en].u, effect(null, true) * 1.3, 0.55, en); fb.g[en].supp = S.day + 2;
  } else if (f.tgt.k === 'army') {
    const a = S.armies.find(q => q.id === f.tgt.id);
    if (!a || a.side !== en) return;
    lost = applyDamage(a.u, effect(null, true) * 1.5, 0.55, en); a.slow = S.day + 2;
    if (uTotal(a.u) < 0.05) a.dead = true;
  }
  else if (f.tgt.k === 'work') { const w = S.works.find(q => q.id === f.tgt.id); if (w) { w.hp -= effect(null, false) * 1.2; if (!isBot(f.side)) notify(f.side, WORKS[w.ty].name + (w.hp <= 0 ? ' zerstört.' : ' beschädigt.')); S.works = S.works.filter(q => q.hp > 0); } }
  if (S.lost[who] !== undefined) S.lost[who] += lost;
  const big = f.load && f.load.big;
  EV.push({ k: 'bomb', x, y, n: f.bo + (big ? 6 : 0), lost, side: who, big: !!big });
}
function flights(dt) {
  for (const f of S.flights) {
    if (!f.hit && (f.tgt.k === 'army' || f.tgt.k === 'field' || f.tgt.k === 'siege')) { const p = targetPoint(f.tgt); if (p) { f.tx = p[0]; f.ty = p[1]; } }
    f.t += dt / f.dur;
    if (!f.hit && f.t >= 1) {
      f.hit = true;
      if (f.kind === 'rocket') { resolveRocket(f); f.done = true; }
      else if (f.kind === 'move') { landFlight(f, f.tgt.i); f.done = true; } else resolveFlight(f);
    }
    if (!f.done && f.t >= 2) { landFlight(f, f.base); f.done = true; }
  }
  if (S.flights.some(f => f.done)) S.flights = S.flights.filter(f => !f.done);
  if (S.armies.some(a => a.dead)) S.armies = S.armies.filter(a => !a.dead);
}
/* Plätze im Modus Unterstützung oder Dauerangriff suchen sich täglich selbst ein Ziel */
function autoAir() {
  if (S.phase !== 'war' || !canFly()) return;
  for (const n of S.nodes) {
    if (n.owner === 'N') continue;
    const a = n.air, side = n.owner, en = other(side);
    const range = airRange(side);
    if (a.mode === 'hold' || a.bo < 0.5 || !airReady(n)) continue;
    const vis = visFor(side); // auch der Computer bombardiert nur, was er aufgeklärt hat
    let best = null, bs = 0;
    const consider = (sc, tgt) => { if (sc > bs) { bs = sc; best = tgt; } };
    for (const m of S.nodes) {
      if (Math.hypot(m.x - n.x, m.y - n.y) > range) continue;
      if (m.siege && m.siege.side === side && m.owner !== side) consider(10 + uStr(m.g), { k: 'node', i: m.i });
      else if (m.siege && m.owner === side && m.siege.side === en) consider(12 + uStr(m.siege.u), { k: 'siege', i: m.i });
      else if (a.mode === 'bomb' && m.owner === en && vis[m.i] && uStr(m.g) > 4) consider(uStr(m.g) * 0.3, { k: 'node', i: m.i });
    }
    for (const f of S.fields) {
      const pt = fieldPoint(f);
      if (Math.hypot(pt[0] - n.x, pt[1] - n.y) <= range) consider(11 + uStr(f.g[en].u), { k: 'field', id: f.id });
    }
    if (best) launchFlight(side, n.i, 'strike', best, a.escort);
  }
}

/* ---------- Wirtschaft ---------- */
function trainRate(n) { return (0.6 + 0.2 * n.inc + 0.15 * n.fab) * up(n.owner, 'band', 0.15) * (S.day < n.burnt ? 0.5 : 1) * lawMul(n.owner, 'train'); }
function economy(dt) {
  arsenalTick(dt);
  for (const side of SIDES) {
    let inc = 0;
    for (const n of S.nodes) if (n.owner === side && n.sup) inc += cityIncome(n, side); // besetzte Städte liefern nur die Hälfte
    inc *= incMult(side) * (S.capLost[side] >= 0 ? 0.6 : 1) * up(side, 'geld', 0.07) * lawMul(side, 'inc') * (S.day < S.rumor[side] ? 0.8 : 1) * stateIncome(side);
    const u = sideUnits(side), a = sideAir(side);
    let keep = LOAN.rate * S.loans[side].length;
    for (const n of S.nodes) if (n.owner === side) keep += n.para * UNIT.para.up;
    keep += u.inf * UNIT.inf.up + u.pz * UNIT.pz.up + u.art * UNIT.art.up + a.jg * UNIT.jg.up + a.bo * UNIT.bo.up;
    S.net[side] = inc - keep;
    S.gold[side] = Math.max(-100, S.gold[side] + (inc - keep) * dt);
  }
  for (const n of S.nodes) {
    if (n.owner === 'N') continue;
    if (n.queue.length && n.sup && !n.siege && S.day >= n.rail) {
      const q = n.queue[0];
      q.left -= dt * trainRate(n); // große Städte bilden schneller aus
      if (q.left <= 0) {
        addUnit(n, q.ty);
        n.queue.shift(); EV.push({ k: 'recruit', i: n.i, ty: q.ty });
      }
    }
    if (n.fortWork > 0 && !n.siege) {
      n.fortWork -= dt;
      if (n.fortWork <= 0) { n.fortWork = 0; n.fort = Math.min(3, n.fort + 1); EV.push({ k: 'fort', i: n.i }); }
    }
    if (!n.siege && uTotal(n.g) > 0) n.ent = Math.min(1, n.ent + 0.04 * dt * (doc(n.owner) === 'fest' ? 2 : 1));
  }
}

function weatherTick() {
  if (!S.opt.weather || S.day < S.wNext) return;
  const w = isWinter(S.day), m = dateOf(S.day).m, autumn = m === 'Oktober' || m === 'November' || m === 'März' || m === 'April';
  const bad = Math.random() < (w ? 0.5 : autumn ? 0.42 : 0.24);
  const next = bad ? (w ? 'schnee' : 'regen') : 'klar';
  S.wNext = S.day + (bad ? 3 + Math.random() * 5 : 6 + Math.random() * 10);
  if (next === S.weather) return;
  S.weather = next;
  logMsg(next === 'regen' ? 'Regen setzt ein: Schlamm bremst den Marsch, die Flugzeuge bleiben am Boden.'
    : next === 'schnee' ? 'Es schneit: Marsch und Panzer kommen nur langsam voran.' : 'Das Wetter klart auf.', '');
  EV.push({ k: 'weather' });
}

function daily() {
  weatherTick();
  computeSupply(true);
  for (const n of S.nodes) {
    if (n.owner !== 'N' && !n.sup) {
      n.cut++;
      uScale(n.g, 1 - (n.cut > 5 ? 0.1 : 0.05) * (1 - 0.15 * tl(n.owner, 'lkw'))); uClean(n.g); // ein Kessel bricht nach einigen Tagen zusammen
    } else n.cut = 0;
    if (n.auto && n.owner !== 'N' && !n.queue.length) recruit(n.owner, n.i, n.auto); // Dauerauftrag
    if (n.siege && !siegeSupplied(n)) { uScale(n.siege.u, 0.95); uClean(n.siege.u); }
  }
  for (const a of S.armies) if (!armySupplied(a)) { uScale(a.u, 0.96); uClean(a.u); if (uTotal(a.u) < 0.05) a.dead = true; }
  S.armies = S.armies.filter(a => !a.dead);
  for (const side of SIDES) {
    if (S.gold[side] < 0) { // leere Kasse: Truppen laufen davon
      for (const n of S.nodes) if (n.owner === side) { uScale(n.g, 0.985); uClean(n.g); }
      for (const a of S.armies) if (a.side === side) uScale(a.u, 0.985);
    }
    const lostCap = S.capLost[side] >= 0 && S.day - S.capLost[side] >= S.opt.hold;
    if (!S.over && (lostCap || !S.nodes.some(n => n.owner === side))) {
      S.over = { winner: other(side), day: Math.floor(S.day) + 1 };
      logMsg(NAME[side] + ' kapituliert.', other(side));
    }
  }
  if (S.over) return;
  worksDaily();
  stateDaily();
  if (S.over) return;
  const B = bots();
  if (B.length && S.phase === 'peace' && S.day >= S.aiWarDay) declareWar(B[Math.floor(Math.random() * B.length)]);
  autoAir();
  if (B.length && S.day >= S.aiNext) {
    for (const s of B) aiThink(s);
    S.aiNext = S.day + AI_DIFF[S.diff].every;
  }
}

function simStep(dt) {
  if (!S || S.over || S.phase === 'plan') return;
  const d0 = Math.floor(S.day);
  S.day += dt;
  economy(dt);
  moveArmies(dt);
  worksTick(dt);
  if (S.phase === 'war') { fieldBattles(dt); sieges(dt); }
  flights(dt);
  if (Math.floor(S.day) > d0) daily();
}
