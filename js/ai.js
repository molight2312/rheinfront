'use strict';
/* Gegnerischer Generalstab. Verteidigt belagerte Städte, bildet einen Schwerpunkt, greift nur mit Überzahl an. */

function aiSend(side, n, frac, target) {
  const u = uZero();
  for (const t of TYPES) u[t] = frac >= 0.97 ? n.g[t] : n.g[t] * frac;
  return sendArmy(side, n.i, u, target);
}

/* Aufmarschpläne: Schwerpunkt, Bereitstellungsraum, Flugplätze, Doktrin. Der Stab zieht jedes Spiel einen anderen. */
const AI_PLANS = {
  FR: {
    mitte: { focus: ['saa', 'fra'], stage: ['met', 'str'], air: ['rei', 'met'], doc: 'blitz' },
    sued:  { focus: ['fre', 'stu'], stage: ['str', 'bel'], air: ['str', 'dij'], doc: 'luft' },
    nord:  { focus: ['lue', 'bru', 'koe'], stage: ['lil', 'rei'], air: ['rei', 'lil'], doc: 'blitz' },
    wall:  { focus: [], stage: ['met', 'str', 'bel', 'rei'], air: ['rei', 'dij'], doc: 'fest' },
  },
  DE: {
    mitte: { focus: ['met', 'rei'], stage: ['saa', 'fra'], air: ['fra', 'koe'], doc: 'blitz' },
    sued:  { focus: ['str', 'bel'], stage: ['fre', 'stu'], air: ['stu', 'fra'], doc: 'luft' },
    nord:  { focus: ['lue', 'bru', 'lil'], stage: ['koe', 'dor'], air: ['koe', 'fra'], doc: 'blitz' },
    wall:  { focus: [], stage: ['saa', 'stu', 'fre', 'koe'], air: ['fra', 'stu'], doc: 'fest' },
  },
};
const AI_PICK = { easy: ['wall', 'mitte'], normal: ['mitte', 'mitte', 'sued', 'nord', 'wall'], hard: ['mitte', 'sued', 'nord', 'nord'] };

function aiMemory(side) {
  if (!S.aiMem) S.aiMem = {};
  return S.aiMem[side] || (S.aiMem[side] = { focus: -1, last: 0, plan: 'mitte' });
}
function aiDeploy(side) {
  const mem = aiMemory(side), pool = AI_PICK[S.diff];
  mem.plan = isBot(side) && AI_PLANS[side][S.opt.plan] ? S.opt.plan : pool[Math.floor(Math.random() * pool.length)];
  const plan = AI_PLANS[side][mem.plan], idx = id => CITY_IDX[id];
  S.doc[side] = plan.doc;
  if (mem.plan === 'wall') for (const id of plan.stage) if (S.nodes[idx(id)].fort < 2) fortify(side, idx(id));
  for (let k = 0; k < (S.diff === 'easy' ? 1 : 3); k++) { const t = aiNextTech(side, 1); if (t) startTech(side, t); }
  for (const id of plan.air) { const n = S.nodes[idx(id)]; if (S.diff !== 'easy') startBuild(side, n.i, 'flak'); }
  buyBombs(side, 'he', 10);
  const order = ['inf', 'inf', 'pz', 'inf', 'art', 'jg', 'inf', 'pz', 'inf', 'art', 'bo'];
  const line = S.nodes.filter(n => n.owner === side && ADJ[n.i].some(l => S.nodes[l.n].owner !== side)).map(n => n.i);
  for (let k = 0; k < 200 && S.gold[side] >= 100; k++) {
    const ty = order[k % order.length];
    let i;
    if (ty === 'jg' || ty === 'bo') i = idx(plan.air[k % plan.air.length]);
    else if (Math.random() < 0.68) i = idx(plan.stage[Math.floor(Math.random() * plan.stage.length)]);
    else i = line[Math.floor(Math.random() * line.length)];
    if (!recruit(side, i, ty)) break;
    if (S.diff !== 'easy' && k === 16) { const c = plan.stage.map(id => S.nodes[idx(id)]).sort((a, b) => uStr(b.g) - uStr(a.g))[0]; hireGeneral(side, c.i); }
  }
}

function aiAir(side, threat) {
  const D = AI_DIFF[S.diff];
  for (const n of S.nodes) {
    if (n.owner !== side) continue;
    n.air.mode = S.diff === 'easy' ? 'support' : 'bomb';
    /* bedrohte Flugplätze rechtzeitig räumen */
    if (n.air.jg + n.air.bo >= 0.5 && threat(n.i) > uStr(n.g) * defMult(n, null, 0) * 1.3) {
      let best = null, bd = 1e9;
      for (const m of S.nodes) if (m.owner === side && m.i !== n.i && m.sup && threat(m.i) < uStr(m.g)) {
        const d = Math.hypot(m.x - n.x, m.y - n.y);
        if (d < bd) { bd = d; best = m; }
      }
      if (best) launchFlight(side, n.i, 'move', { k: 'node', i: best.i });
    }
  }
  const air = sideAir(side);
  for (const n of S.nodes) if (n.owner === side) for (const q of n.queue) if (air[q.ty] !== undefined) air[q.ty]++;
  if (air.jg + air.bo >= uTotal(sideUnits(side)) * D.air) return;
  const ty = air.jg <= air.bo * 1.5 ? 'jg' : 'bo';
  if (S.gold[side] < unitCost(side, ty)) return;
  let best = null, bs = -1e9;
  for (const n of S.nodes) {
    if (n.owner !== side || !n.sup || n.siege || n.queue.length > 2 || threat(n.i) > uStr(n.g)) continue;
    const f = nearestOwn(other(side), n.x, n.y, -1);
    const sc = n.inc * 8 - (f ? Math.abs(Math.hypot(f.x - n.x, f.y - n.y) - 170) * 0.3 : 0);
    if (sc > bs) { bs = sc; best = n; }
  }
  if (best) recruit(side, best.i, ty);
}

function aiThink(side) {
  const en = other(side), ns = S.nodes, D = AI_DIFF[S.diff];
  const own = ns.filter(n => n.owner === side);
  if (!own.length) return;

  const incoming = new Array(NCITY).fill(0), friendly = new Array(NCITY).fill(0);
  for (const a of S.armies) {
    if (a.side === en) incoming[a.to] += uStr(a.u);
    else friendly[a.path.length ? a.path[a.path.length - 1] : a.to] += uStr(a.u);
  }
  const threat = i => {
    let t = incoming[i];
    for (const l of ADJ[i]) if (ns[l.n].owner === en) t += uStr(ns[l.n].g) * 0.55;
    if (ns[i].siege) t += uStr(ns[i].siege.u);
    return t;
  };
  const isFront = n => ADJ[n.i].some(l => ns[l.n].owner === en);
  const front = own.filter(isFront);
  const mem = aiMemory(side), staff = AI_PLANS[side][mem.plan], war = S.phase === 'war';
  if (!war) mem.last = S.day;
  const allowNeutral = war && (!!S.violated || S.day > D.neutralDay || front.length === 0 || mem.plan === 'nord');

  /* 1. Belagerte Städte entsetzen oder räumen */
  for (const n of own) {
    if (!n.siege) continue;
    const dm = defMult(n, n.siege.u, siegeRiverFrac(n.siege));
    const def = uStr(n.g) * dm, att = uStr(n.siege.u);
    if (def + friendly[n.i] * dm >= att * 1.3) continue;
    const helpers = ADJ[n.i].map(l => ns[l.n]).filter(m => m.owner === side && !m.siege && uStr(m.g) > 2);
    const help = helpers.reduce((s, m) => s + uStr(m.g) * 0.7, 0);
    if (def + help * dm > att * 0.8 || n.cap) {
      for (const m of helpers) aiSend(side, m, m.cap ? 0.4 : 0.7, n.i);
    } else if (def < att * 0.45 && helpers.length) {
      helpers.sort((a, b) => uStr(b.g) - uStr(a.g));
      aiSend(side, n, 1, helpers[0].i);
    }
  }

  /* 2. Bestes Angriffsziel suchen */
  const targets = new Set();
  if (war) for (const n of own) for (const l of ADJ[n.i]) {
    const m = ns[l.n];
    if (m.owner === en || (m.owner === 'N' && allowNeutral)) targets.add(m.i);
  }
  /* Je länger die Front ruht, desto eher wagt der Stab einen Angriff mit knapperer Überzahl */
  const needRatio = Math.max(1.1, D.ratio - Math.max(0, S.day - mem.last - 30) * 0.004);
  let best = null, focus = null, focusScore = -1;
  for (const ti of targets) {
    const T = ns[ti];
    let att = 0;
    const plan = [];
    for (const l of ADJ[ti]) {
      const s = ns[l.n];
      if (s.owner !== side || s.siege) continue;
      const st = uStr(s.g);
      if (st < 3) continue;
      const otherThreat = threat(s.i) - (T.owner === en ? uStr(T.g) * 0.55 : 0);
      const keep = Math.min(st, otherThreat * 0.6 / defMult(s, null, 0) + (s.cap ? 8 : 2));
      const f = (st - keep) / st;
      if (f < 0.25) continue;
      const e = EDGES[l.e];
      att += st * f * (e.type === 'river' ? 0.8 : e.type === 'road' ? 1 : 0.9);
      plan.push([s, Math.min(f, 0.92)]);
    }
    const dm = defMult(T, null, 0);
    let sieging = 0;
    if (T.siege && T.siege.side === side) {
      sieging = uStr(T.siege.u);
      if (sieging > uStr(T.g) * dm * 1.4) continue; // läuft bereits gut
    }
    const def = (uStr(T.g) + incoming[ti] * 0.5) * dm + 1;
    const ratio = (att + sieging) / def;
    const value = (T.inc + (T.cap ? 12 : 0) + (T.depot ? 3 : 0) + (T.owner === 'N' ? -2 : 0) + 1) * (staff.focus.includes(T.id) ? 1.8 : 1);
    const pot = value * Math.min(ratio, 2) * (ti === mem.focus ? 1.35 : 1); // beim gewählten Schwerpunkt bleiben
    if (pot > focusScore) { focusScore = pot; focus = T; }
    if (ratio >= needRatio && att >= 5) {
      const sc = value * Math.min(ratio, 3);
      if (!best || sc > best.sc) best = { T, plan, sc, ratio };
    }
  }
  if (best) {
    /* Bei klarer Überlegenheit stößt der Angriff nach der Einnahme gleich weiter vor */
    let next = -1, nv = 0;
    if (S.diff !== 'easy' && best.ratio > 1.9) for (const l of ADJ[best.T.i]) {
      const m = ns[l.n];
      if (m.owner !== en) continue;
      const v = (m.inc + (m.cap ? 12 : 0) + (m.depot ? 3 : 0) + 1) / (uStr(m.g) + 6);
      if (v > nv) { nv = v; next = m.i; }
    }
    for (const p of best.plan) {
      const a = aiSend(side, p[0], p[1], best.T.i);
      if (a && next >= 0 && a.to === best.T.i) { a.path = [next]; a.push = true; }
    }
    focus = best.T; mem.last = S.day;
  }
  mem.focus = focus ? focus.i : -1;

  /* 3. Reserven aus dem Hinterland an die Front, Überschuss zum Schwerpunkt */
  const stage = focus ? ADJ[focus.i].map(l => ns[l.n]).filter(m => m.owner === side && !m.siege)
    : war ? [] : staff.stage.map(id => ns[CITY_IDX[id]]).filter(m => m.owner === side);
  aiState(side);
  aiArsenal(side);
  aiAir(side, threat);
  const need = {};
  for (const f of front) need[f.i] = threat(f.i) * 1.15 + (stage.includes(f) ? 6 : 0) + (f.cap ? 8 : 0) - uStr(f.g) - friendly[f.i];
  for (const n of own) {
    if (n.siege) continue;
    const st = uStr(n.g);
    if (!isFront(n)) {
      const keep = n.cap ? 6 : 0;
      if (st - keep < 2 || !front.length) continue;
      let dest = null, bs = -1e9;
      for (const f of front) {
        const sc = need[f.i] - Math.hypot(f.x - n.x, f.y - n.y) * 0.012;
        if (sc > bs) { bs = sc; dest = f; }
      }
      if (dest && aiSend(side, n, (st - keep) / st, dest.i)) need[dest.i] -= st - keep;
    } else if (stage.length && !stage.includes(n)) {
      /* Hinter Schanzen genügt eine schwächere Besatzung: der Rest geht zum Schwerpunkt */
      const surplus = st - threat(n.i) * 0.85 / defMult(n, null, 0) - 3;
      if (surplus > 5) {
        stage.sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y));
        aiSend(side, n, surplus / st * 0.85, stage[0].i);
      }
    }
  }

  /* 4. Ausheben */
  const all = sideUnits(side), tot = Math.max(1, uTotal(all));
  const want = { inf: 0.58, pz: 0.24, art: 0.18 }, planned = { inf: 0, pz: 0, art: 0 };
  const capNode = capital(side);
  for (let guard = 0; guard < 14 && S.gold[side] - mem.fund >= UNIT.inf.cost; guard++) {
    const cand = own.filter(n => n.owner === side && n.sup && !n.siege && n.queue.length < 3);
    if (!cand.length) break;
    let node = null, bs = -1e9;
    for (const n of cand) {
      /* nahe der Front ausheben, damit Verstärkung nicht wochenlang marschiert */
      let far = 0;
      if (front.length && !isFront(n)) { far = 1e9; for (const f of front) far = Math.min(far, Math.hypot(f.x - n.x, f.y - n.y)); }
      let sc = (isFront(n) ? Math.min(need[n.i] || 0, 12) : -3) + n.inc * 0.8 - n.queue.length * 3 + (stage.includes(n) ? 4 : 0) - far * 0.02;
      if (n === capNode && threat(n.i) > uStr(n.g)) sc += 20;
      if (sc > bs) { bs = sc; node = n; }
    }
    let ty = 'inf', worst = 0;
    for (const t of TYPES) {
      const deficit = want[t] - (all[t] + planned[t]) / (tot + guard);
      if (deficit > worst) { worst = deficit; ty = t; }
    }
    if (S.gold[side] - mem.fund < UNIT[ty].cost) ty = 'inf';
    if (!recruit(side, node.i, ty)) break;
    planned[ty]++;
  }

  /* 5. Festungen an der bedrohten Front */
  if (D.fortify && S.gold[side] > 220) {
    let node = null, bt = 8;
    for (const f of front) {
      const t = threat(f.i);
      if (f.fort < 2 && f.fortWork <= 0 && !f.siege && t > bt) { bt = t; node = f; }
    }
    if (node) fortify(side, node.i);
  }
}
