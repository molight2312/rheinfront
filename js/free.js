'use strict';
/* Freie Befehle: selbst gezeichnete Marschwege quer durchs Gelände und Bauten an jeder Stelle des eigenen Gebiets. */

/* r = Wirkungskreis in Karteneinheiten, hp = Haltbarkeit */
const WORKS = {
  bunker: { name: 'Bunker', txt: 'beschießt Feinde, die vorbeiziehen, und hilft Truppen in der Nähe', cost: 90, days: 6, r: 48, hp: 4 },
  sperre: { name: 'Straßensperre', txt: 'bremst feindliche Armeen stark ab', cost: 30, days: 2, r: 30, hp: 2 },
  mines: { name: 'Minenfeld', txt: 'explodiert unter der ersten Armee, die darüberläuft', cost: 45, days: 3, r: 20, hp: 1 },
  flak: { name: 'Flakstellung', txt: 'schießt auf Flugzeuge, die in der Nähe angreifen', cost: 70, days: 4, r: 95, hp: 2 },
  radar: { name: 'Radarturm', txt: 'zeigt dir alle Städte im Umkreis', cost: 80, days: 5, r: 170, hp: 1 },
  lager: { name: 'Versorgungslager', txt: 'versorgt Truppen und Städte in der Nähe', cost: 120, days: 6, r: 75, hp: 2 },
};
const WORK_MAX = 20, WAY_MAX = 40;

/* ---------- Gelände ---------- */
function cellAt(x, y) {
  const a = Math.floor(x / CELL), b = Math.floor(y / CELL);
  return a < 0 || b < 0 || a >= GW || b >= GH ? -1 : cellHome[b * GW + a];
}
function ownerAt(x, y) { const h = cellAt(x, y); return h < 0 ? null : S.nodes[h].owner; }

/* ---------- Bauten auf der Karte ---------- */
function workNear(side, ty, x, y) {
  let c = 0;
  if (S.works) for (const w of S.works) if (w.side === side && w.ty === ty && w.left <= 0 && Math.hypot(w.x - x, w.y - y) <= WORKS[ty].r) c++;
  return c;
}
function workProblem(side, x, y) {
  const o = ownerAt(x, y);
  if (o === null) return 'Dort kann man nicht bauen.';
  if (o !== side) return 'Bauen geht nur in deinem eigenen Gebiet.';
  if (S.works.some(w => Math.hypot(w.x - x, w.y - y) < 14)) return 'Zu nah an einem anderen Bau.';
  if (S.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 14)) return 'Etwas mehr Abstand zur Stadt, bitte.';
  if (S.works.filter(w => w.side === side).length >= WORK_MAX) return 'Mehr als ' + WORK_MAX + ' Bauten gehen nicht.';
  return '';
}
function buildWork(side, ty, x, y) {
  const b = WORKS[ty], p = workProblem(side, x, y);
  if (p) return fail(p);
  if (S.gold[side] < b.cost) return fail('Dafür reicht das Geld nicht.');
  S.gold[side] -= b.cost;
  S.works.push({ id: S.nid++, side, ty, x: Math.round(x), y: Math.round(y), hp: b.hp, left: S.phase === 'plan' ? 0 : b.days });
  return true;
}
function razeWork(side, id) {
  const w = S.works.find(q => q.id === id && q.side === side);
  if (!w) return false;
  S.works = S.works.filter(q => q !== w); S.gold[side] += Math.round(WORKS[w.ty].cost * 0.4);
  return true;
}
function worksTick(dt) {
  if (!S.works.length) return;
  for (const w of S.works) {
    if (w.left > 0) { w.left -= dt; if (w.left <= 0) computeSupply(false); continue; }
    const b = WORKS[w.ty], en = other(w.side);
    for (const a of S.armies) {
      if (a.side === w.side || a.dead || w.hp <= 0) continue;
      const p = armyXY(a), d = Math.hypot(p[0] - w.x, p[1] - w.y);
      if (d > b.r) continue;
      if (w.ty === 'mines') {
        const lost = applyDamage(a.u, 1.5 + uStr(a.u) * 0.08, 0.95, en);
        S.lost[en] += lost; w.hp = 0; a.slow = S.day + 1;
        EV.push({ k: 'bomb', x: w.x, y: w.y, n: 3, lost, side: en });
        if (!isBot(w.side)) notify(w.side, 'Dein Minenfeld trifft den Gegner.');
      } else if (w.ty === 'bunker') { S.lost[en] += applyDamage(a.u, 0.8 * dt, 0.95, en); a.slow = Math.max(a.slow || 0, S.day + 0.2); w.hp -= uStr(a.u) * 0.02 * dt; }
      else if (w.ty === 'sperre') { a.slow = Math.max(a.slow || 0, S.day + 0.8); w.hp -= uStr(a.u) * 0.05 * dt; }
      else if (d < 16) w.hp = 0;
      if (uTotal(a.u) < 0.05) a.dead = true;
    }
  }
  for (const w of S.works) if (w.hp <= 0 && w.ty !== 'mines' && !isBot(w.side)) notify(w.side, WORKS[w.ty].name + ' zerstört.');
  S.works = S.works.filter(w => w.hp > 0);
  S.armies = S.armies.filter(a => !a.dead);
}
/* Verlorenes Gebiet: der Gegner sprengt die Bauten */
function worksDaily() { S.works = S.works.filter(w => ownerAt(w.x, w.y) === w.side); }
function aiWorks(side) {
  if (S.diff === 'easy' || S.gold[side] < 150 || S.works.filter(w => w.side === side).length >= 8 || Math.random() > 0.25) return;
  const c = [];
  for (const e of EDGES) for (const [i, j] of [[e.a, e.b], [e.b, e.a]]) if (S.nodes[i].owner === side && S.nodes[j].owner === other(side)) c.push([S.nodes[i], S.nodes[j]]);
  if (!c.length) return;
  const [a, b] = c[Math.floor(Math.random() * c.length)], t = 0.22 + Math.random() * 0.12;
  buildWork(side, ['bunker', 'mines', 'sperre'][Math.floor(Math.random() * 3)], a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
}

/* ---------- Selbst gezeichnete Wege: Army.way = { p: Punkte, len } ---------- */
function makeWay(p) {
  let len = 0;
  for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return { p, len: Math.max(1, len) };
}
/* Ort und Richtung nach dem Anteil t des Weges, dazu der nächste Punkt */
function wayPoint(w, t) {
  let d = clamp(t, 0, 1) * w.len;
  for (let i = 1; i < w.p.length; i++) {
    const a = w.p[i - 1], b = w.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= l || i === w.p.length - 1) { const q = l > 0 ? Math.min(1, d / l) : 0, m = l || 1; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, (b[0] - a[0]) / m, (b[1] - a[1]) / m, i]; }
    d -= l;
  }
  return [w.p[0][0], w.p[0][1], 1, 0, 1];
}
function thinWay(p) {
  const step = Math.ceil((p.length - 2) / (WAY_MAX - 2)) || 1;
  return p.filter((q, i) => i === 0 || i === p.length - 1 || i % step === 0).slice(0, WAY_MAX - 1).concat([p[p.length - 1]]).map(q => [Math.round(q[0]), Math.round(q[1])]);
}
/* Leerer Text = Weg ist möglich */
function wayProblem(side, p) {
  const w = makeWay(p), n = Math.ceil(w.len / 6);
  for (let i = 0; i <= n; i++) {
    const q = wayPoint(w, i / n), o = ownerAt(q[0], q[1]);
    if (o === null) return 'Der Weg führt durchs Wasser oder durch gesperrtes Land.';
    if (S.phase !== 'war' && o !== side) return 'Noch herrscht Frieden. Bleib in deinem Gebiet.';
  }
  return '';
}
function sendWay(side, from, units, target, pts, push, fast) {
  const n = S.nodes[from], T = S.nodes[target];
  if (n.owner !== side || from === target) return fail('Kein gültiges Ziel.');
  if (S.phase !== 'war' && T.owner !== side) return fail('Noch herrscht Frieden. Erst den Krieg erklären.');
  const p = thinWay([[n.x, n.y]].concat(pts, [[T.x, T.y]])), bad = wayProblem(side, p);
  if (bad) return fail(bad);
  const u = takeUnits(n, units);
  if (!u) return fail('Keine Truppen gewählt.');
  if (S.phase === 'plan') { uAdd(T.g, u); return { instant: true }; }
  const a = { id: S.nid++, side, u, from, to: target, path: [], t: 0, rout: false, push: !!push, fast: !!fast, slow: 0, way: makeWay(p), home: from };
  S.armies.push(a);
  return a;
}
/* Eine marschierende Armee bekommt unterwegs einen neuen Weg */
function rerouteWay(a, pts, target) {
  const T = S.nodes[target], c = armyXY(a);
  if (S.phase !== 'war' && T.owner !== a.side) return fail('Noch herrscht Frieden. Erst den Krieg erklären.');
  const p = thinWay([[c[0], c[1]]].concat(pts, [[T.x, T.y]])), bad = wayProblem(a.side, p);
  if (bad) return fail(bad);
  a.way = makeWay(p); a.to = target; a.t = 0; a.path = []; a.p0 = undefined;
  return true;
}
function reverseWay(a) {
  const q = wayPoint(a.way, a.t), F = S.nodes[a.from], p = [[q[0], q[1]]].concat(a.way.p.slice(0, q[4]).reverse()), l = p[p.length - 1];
  if (Math.hypot(l[0] - F.x, l[1] - F.y) > 1) p.push([F.x, F.y]);
  const f = a.from; a.from = a.to; a.to = f;
  a.way = makeWay(p); a.t = 0; a.path = []; a.p0 = undefined;
}
/* Am Ziel gilt wieder das Straßennetz: Die Armee steht vor der Stadt */
function endWay(a) {
  const l = ADJ[a.to].find(q => S.nodes[q.n].owner === a.side) || ADJ[a.to][0];
  a.from = l.n; a.t = 1; a.way = null;
}
/* Wer zu dicht an einer fremden Stadt vorbeizieht, wird gestellt */
function wayCheck(a) {
  const p = wayPoint(a.way, a.t);
  if (S.phase !== 'war') return;
  const h = cellAt(p[0], p[1]);
  if (h >= 0 && S.nodes[h].owner === 'N') violate(a.side, S.nodes[h]);
  if (a.rout) return;
  for (const n of S.nodes) if (n.i !== a.to && n.owner !== a.side && Math.hypot(n.x - p[0], n.y - p[1]) < 30) {
    a.to = n.i; endWay(a);
    if (!isBot(a.side)) notify(a.side, 'Deine Armee wird bei ' + n.name + ' gestellt.');
    arrive(a);
    return;
  }
}
function wayEncounters(A) {
  for (const a of A) if (a.way && !a.dead && !a.rout) for (const f of S.fields) {
    const p = armyXY(a), q = fieldPoint(f);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 14) { const g = f.g[a.side]; uAdd(g.u, a.u); g.init += uStr(a.u); a.dead = true; break; }
  }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j];
    if (a.dead || b.dead || a.rout || b.rout || a.side === b.side || (!a.way && !b.way)) continue;
    const p = armyXY(a), q = armyXY(b);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 13) continue;
    const c = !a.way ? a : !b.way ? b : null, x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2;
    let e = c ? EDGE_OF[c.from][c.to] : 0;
    if (!c) { let bd = 1e9; EDGES.forEach((k, m) => { const d = Math.hypot((S.nodes[k.a].x + S.nodes[k.b].x) / 2 - x, (S.nodes[k.a].y + S.nodes[k.b].y) / 2 - y); if (d < bd) { bd = d; e = m; } }); }
    const f = { id: S.nid++, e, p: c ? edgePos(c) : 0.5, xy: [x, y], g: {}, luck: 0, t: 0, acc: { DE: 0, FR: 0 }, last: S.day };
    f.g[a.side] = makeGroup(a); f.g[b.side] = makeGroup(b);
    a.dead = true; b.dead = true;
    S.fields.push(f); EV.push({ k: 'clash', f: f.id });
  }
}
