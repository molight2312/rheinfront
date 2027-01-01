'use strict';
/* Hilfen für den Spieler: Zielliste der Stadt, Berater, Wege zeichnen, Bauen auf der Karte, Menü. */

/* Schreibt nur bei Änderungen, damit Klicks auf Knöpfe nicht verloren gehen */
const htmlSeen = {};
function setHtml(id, h) { if (htmlSeen[id] !== h) { htmlSeen[id] = h; $(id).innerHTML = h; } }

/* ---------- Ziele zum Anklicken ---------- */
function outlook(side, n, T, u) {
  const d = 'etwa ' + days(pathDays(side, u, [n.i, T.i]));
  if (T.owner === side) return { cls: '', txt: S.phase === 'plan' ? 'sofort dort' : d };
  if (!VIS[T.i]) return { cls: '', txt: d + ' · Stärke unbekannt', r: 0 };
  const e = EDGES[EDGE_OF[n.i][T.i]], r = (uStr(u) + (T.siege && T.siege.side === side ? uStr(T.siege.u) : 0)) / (uStr(T.g) * defMult(T, u, e.type === 'river' ? 1 : 0) + 0.01);
  return { r, cls: r > 1.5 ? 'good' : r > 1 ? 'mid' : 'bad', txt: d + ' · ' + (r > 2.5 ? 'sehr gute Chance' : r > 1.5 ? 'gute Chance' : r > 1 ? 'knapp' : 'zu stark für dich') };
}
function refreshGoals(n, mine) {
  const war = S.phase === 'war';
  let h = '', head = '';
  if (mine && uTotal(n.g) > 0.05) {
    const u = computeSend(n), side = n.owner, some = uTotal(u) > 0.05;
    const list = ADJ[n.i].map(l => S.nodes[l.n]).filter(T => war || T.owner === side).sort((a, b) => (a.owner === side) - (b.owner === side));
    head = war ? 'Wohin sollen sie?' : 'Truppen verlegen nach';
    for (const T of list) { const o = outlook(side, n, T, u); h += '<button data-goal="' + T.i + '" class="' + o.cls + '"' + (some ? '' : ' disabled') + '><b>' + (T.owner === side ? 'Nach ' : T.owner === 'N' ? 'Neutral: ' : 'Angriff: ') + T.name + '</b><small>' + o.txt + '</small></button>'; }
  } else if (!mine && war) {
    const side = n.owner === 'N' ? meSide() : other(n.owner);
    if (side && controllable(side)) {
      for (const l of ADJ[n.i]) {
        const A = S.nodes[l.n];
        if (A.owner !== side || uTotal(A.g) < 0.5) continue;
        const o = outlook(side, A, n, A.g);
        h += '<button data-from="' + A.i + '" class="' + o.cls + '"><b>Von ' + A.name + '</b><small>alle Truppen · ' + o.txt + '</small></button>';
      }
      head = h ? 'Diese Stadt angreifen' : 'Du hast keine Truppen daneben';
    }
  }
  show('p-goal', !!head);
  $('p-goal-h').textContent = head;
  setHtml('goal-list', h);
}

/* ---------- Berater: die drei wichtigsten Dinge, jedes mit einem Klick erreichbar ---------- */
function advice(side) {
  const L = [], en = other(side), add = (p, t, go) => L.push({ p, t, go }), own = S.nodes.filter(n => n.owner === side);
  const at = (n, tab) => () => { $('panel').dataset.tab = tab; cam.x = n.x; cam.y = n.y; clampCam(); select({ kind: 'node', i: n.i }); };
  if (S.capLost[side] >= 0) add(100, 'Befreie ' + capital(side).name + '! Sonst verlierst du den Krieg.', at(capital(side), 'heer'));
  if (S.offer === en) add(95, 'Der Gegner hat dir ein Angebot gemacht.', () => openArms('pres'));
  if (S.sup[side] < 25) add(90, 'Das Volk ist wütend. Tu etwas dagegen.', () => openArms('pres'));
  for (const n of own) {
    if (n.siege) add(80 + n.inc, n.name + ' wird angegriffen. Schick Hilfe!', at(n, 'heer'));
    else if (!n.sup) add(70, n.name + ' ist abgeschnitten. Kämpf den Weg frei.', at(n, 'heer'));
  }
  if (S.phase === 'war') {
    let best = null, br = 1.5, weak = null, wr = 1.2;
    for (const n of own) for (const l of ADJ[n.i]) {
      const T = S.nodes[l.n];
      if (T.owner !== en || !VIS[T.i] || n.siege) continue;
      if (!T.siege && uTotal(n.g) > 3) { const r = outlook(side, n, T, n.g).r * (T.cap ? 2 : 1); if (r > br) { br = r; best = [n, T]; } }
      const d = uStr(T.g) / (uStr(n.g) * defMult(n, T.g, 0) + 0.01);
      if (d > wr) { wr = d; weak = n; }
    }
    if (best) add(60, best[1].name + ' ist schwach. Greif von ' + best[0].name + ' an.', at(best[0], 'heer'));
    if (weak) add(50, weak.name + ' ist in Gefahr. Bau dort Truppen auf.', at(weak, 'aus'));
  }
  const front = own.filter(n => n.sup && !n.siege && ADJ[n.i].some(l => S.nodes[l.n].owner !== side)).sort((a, b) => b.inc - a.inc), idle = front.find(n => n.queue.length < 1);
  if (S.men[side] < 4) add(45, 'Dir fehlen Rekruten. Ändere die Wehrpflicht.', () => openArms('law'));
  else if (S.gold[side] > 180 && idle) add(40, 'Du hast Geld übrig. Bilde in ' + idle.name + ' Truppen aus.', at(idle, 'aus'));
  if (S.gold[side] < 0) add(65, 'Die Kasse ist leer. Truppen laufen weg.', () => openArms('fin'));
  if (S.phase !== 'plan' && !S.lab[side].length && S.gold[side] > 130) add(35, 'Dein Labor steht still. Erforsche etwas.', () => openArms('tech'));
  const g = own.filter(n => uTotal(n.g) >= 8 && !(n.g.gen && n.g.gen.length) && !n.siege).sort((a, b) => uStr(b.g) - uStr(a.g))[0];
  if (g && S.genOn[side].length < 2 && S.gold[side] > GEN_COST) add(30, 'Gib der Armee in ' + g.name + ' einen General.', at(g, 'heer'));
  if (S.phase === 'war' && S.day >= S.speech[side] && S.sup[side] < 60) add(28, 'Halte eine Rede an dein Volk.', () => openArms('pres'));
  if (S.phase === 'war' && S.agents[side] > 1 && !S.ops[side].length && S.gold[side] > 150) add(20, 'Deine Spione warten auf einen Auftrag.', () => openArms('spy'));
  if (S.phase === 'peace') add(15, 'Es ist noch Frieden. Rüste auf oder erkläre den Krieg.', () => openArms('tech'));
  return L.sort((a, b) => b.p - a.p).slice(0, 3);
}
let advList = [];
function refreshAdvice() {
  const side = meSide(), on = UI.started && !S.over && S.phase !== 'plan' && !!side && !watching() && $('army').hidden && $('start').hidden && (!tut.on || tut.adv);
  show('advice', on);
  if (!on) return;
  const mv = movesHtml(side);
  show('moves', mv.length > 0); setHtml('moves-h', 'Unterwegs: ' + mv.length); setHtml('moves-list', mv.join(''));
  advList = advice(side);
  setHtml('adv-list', advList.length ? advList.map((a, i) => '<button data-adv="' + i + '">' + a.t + '</button>').join('') : '<p>Alles läuft. Beobachte die Front.</p>');
}

/* ---------- Weg selbst zeichnen ---------- */
function startDraw() {
  const s = UI.sel;
  if (!s) return;
  if (UI.draw) { UI.draw = null; refreshPanel(); return; }
  UI.air = null; stopBuild(); UI.draw = { src: s, pts: [], on: false };
  toast('Zeichne den Weg mit gedrückter Maustaste oder dem Finger. Lass an der Zielstadt los.');
  refreshPanel();
}
function drawStart() {
  const s = UI.draw.src, a = s.kind === 'army' ? findArmy(s.id) : null, n = s.kind === 'node' ? S.nodes[s.i] : null;
  if (s.kind === 'army' && !a) return null;
  return n ? [n.x, n.y] : armyXY(a).slice(0, 2);
}
function drawSide() { const s = UI.draw.src, a = s.kind === 'army' ? findArmy(s.id) : null; return s.kind === 'army' ? (a ? a.side : null) : S.nodes[s.i].owner; }
function drawGoal() {
  const p = UI.draw.pts[UI.draw.pts.length - 1];
  let best = null, bd = 42;
  if (p) for (const n of S.nodes) { const d = Math.hypot(n.x - p[0], n.y - p[1]); if (d < bd && !(UI.draw.src.kind === 'node' && UI.draw.src.i === n.i)) { bd = d; best = n; } }
  return best;
}
function drawMove(w, sx, sy) {
  const D = UI.draw, l = D.pts[D.pts.length - 1];
  if (!l || Math.hypot(w[0] - l[0], w[1] - l[1]) > 9) D.pts.push([w[0], w[1]]);
  const st = drawStart(), side = drawSide(), T = drawGoal();
  if (!st || !side) { UI.draw = null; return; }
  D.bad = wayProblem(side, [st].concat(D.pts));
  const len = makeWay([st].concat(D.pts)).len, a = D.src.kind === 'army' ? findArmy(D.src.id) : null, u = a ? a.u : computeSend(S.nodes[D.src.i]);
  showTip('<b>' + (T ? 'Ziel: ' + T.name : 'Eigener Weg') + '</b>' + (D.bad ? '<span class="warn">' + D.bad + '</span>' : S.phase === 'plan' ? 'sofort dort' : 'etwa ' + days(len / (uSpeed(u, side) * EDGE_SPEED.way * groundMod()))) + (T ? '' : '<br>An einer Stadt loslassen'), sx, sy);
}
function drawEnd() {
  const D = UI.draw, T = drawGoal(), side = drawSide(), pts = D.pts.length > 1 ? thinWay(D.pts).slice(0, WAY_MAX - 3) : D.pts;
  hideTip(); D.on = false;
  if (!T || !side) { D.pts = []; toast('Der Weg muss an einer Stadt enden.'); return; }
  while (pts.length && Math.hypot(pts[pts.length - 1][0] - T.x, pts[pts.length - 1][1] - T.y) < 30) pts.pop();
  const old = new Set(S.armies.map(a => a.id));
  const ok = D.src.kind === 'army' ? act(side, 'reroute', D.src.id, T.i, pts, armyPart(findArmy(D.src.id))) : act(side, 'way', D.src.i, computeSend(S.nodes[D.src.i]), T.i, pts, send.push, send.fast);
  if (ok) {
    UI.draw = null; window.sfx('order');
    const a = D.src.kind === 'node' && S.armies.find(q => q.side === side && q.way && !old.has(q.id));
    if (a) select({ kind: 'army', id: a.id }); // wer gleich neu zeichnet, lenkt diese Armee um und schickt keine zweite
  } else { D.pts = []; toast(ERR); }
  refreshPanel(); refreshTop();
}
function paintDraw(now, k) {
  const D = UI.draw;
  if (!D) return;
  const st = drawStart();
  if (!st) { UI.draw = null; return; }
  cx.strokeStyle = D.bad ? '#ff7a59' : '#ffe08a'; cx.lineWidth = 3 * k; cx.setLineDash([9 * k, 6 * k]); cx.lineDashOffset = -now / 40 * k;
  cx.beginPath(); cx.arc(st[0], st[1], 24 * k, 0, TAU); cx.stroke();
  if (D.pts.length) { cx.beginPath(); cx.moveTo(st[0], st[1]); for (const p of D.pts) cx.lineTo(p[0], p[1]); cx.stroke(); const T = drawGoal(); if (T) { cx.beginPath(); cx.arc(T.x, T.y, 22 * k, 0, TAU); cx.stroke(); } }
  cx.setLineDash([]);
}

/* ---------- Truppen unterwegs: alle auf einen Blick, jede mit Rückruf ---------- */
function movesHtml(side, city) {
  const row = (kind, id, txt, sub, btn) => '<div class="mv"><button data-mv="' + kind + '" data-id="' + id + '"><b>' + txt + '</b><small>' + sub + '</small></button>' + (btn ? '<button data-back="' + kind + '" data-id="' + id + '" data-side="' + side + '">' + btn + '</button>' : '') + '</div>';
  const men = u => { const c = uShow(uTotal(u)); return c + (c === 1 ? ' Einheit' : ' Einheiten'); }, L = [];
  for (const a of S.armies) if (a.side === side && (city === undefined || (a.home === undefined ? a.from : a.home) === city)) {
    const home = a.rout || a.back, hb = (k, x) => '<button data-back="' + k + '" data-id="' + a.id + '" data-side="' + side + '">' + x + '</button>', t = S.nodes[a.path.length ? a.path[a.path.length - 1] : a.to].name;
    L.push(row('army', a.id, a.halt ? 'Wartet im Feld' : (home ? 'Zurück nach ' : 'Nach ') + t, men(a.u), '').replace('</div>', (a.rout || a.halt ? '' : hb('halt', 'Halt')) + (home ? '' : hb('army', 'Zurück')) + '</div>'));
  }
  for (const f of S.fields) if (f.g[side] && (city === undefined || f.g[side].from === city)) L.push(row('field', f.id, 'Kampf bei ' + S.nodes[f.g[side].to].name, men(f.g[side].u), 'Rückzug'));
  for (const n of S.nodes) if (n.siege && n.siege.side === side && (city === undefined || n.siege.from === city)) L.push(row('siege', n.i, 'Angriff auf ' + n.name, men(n.siege.u), 'Rückzug'));
  return L;
}
/* Was die Regler im Armeefenster gerade auswählen. null = alle */
function armyPart(a) { return a && UI.sel && UI.sel.kind === 'army' && UI.sel.id === a.id ? computeSend({ i: 'a' + a.id, g: a.u }) : null; }
/* Umlenken: Knopf drücken, dann die neue Zielstadt anklicken */
function startTurn() {
  const s = UI.sel;
  UI.draw = null; UI.turn = UI.turn || !s || s.kind !== 'army' ? null : s.id;
  if (UI.turn) toast('Klicke jetzt auf die Stadt, zu der sie gehen sollen.');
  refreshPanel();
}
function turnClick(hit) {
  const id = UI.turn;
  UI.turn = null;
  if (hit && hit.kind === 'node' && findArmy(id)) orderTo({ kind: 'army', id }, hit.i); else toast('Umlenken abgebrochen.');
  refreshPanel();
}
function callBack(side, kind, id, part) {
  const ok = kind === 'army' ? act(side, 'recall', id, part || null) : kind === 'halt' ? act(side, 'halt', id, part || null) : act(side, kind === 'field' ? 'fieldBack' : 'retreat', id);
  if (ok) { window.sfx('order'); if (kind === 'army') toast('Die Truppen laufen zurück.'); if (kind === 'halt') toast('Die Truppen bleiben hier und warten auf dich.'); } else if (ERR) toast(ERR);
  refreshPanel(); refreshTop(); refreshAdvice();
}
function movesClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const id = +b.dataset.id;
  if (b.dataset.back) { callBack(b.dataset.side, b.dataset.back, id); return; }
  const a = findArmy(id), f = S.fields.find(q => q.id === id), k = b.dataset.mv, p = k === 'army' ? a && armyXY(a) : k === 'field' ? f && fieldPoint(f) : [S.nodes[id].x, S.nodes[id].y];
  if (!p) return;
  cam.x = p[0]; cam.y = p[1]; clampCam();
  if (k !== 'field') select(k === 'army' ? { kind: 'army', id } : { kind: 'node', i: id });
}
/* Klick auf eine Weglinie wählt die Armee dazu */
function pickLine(wx, wy, k) {
  let best = null, bd = 8 * k;
  for (const a of S.armies) {
    if (!controllable(a.side) || a.back || a.halt) continue;
    const p = armyXY(a), L = [[p[0], p[1]]].concat(a.way ? a.way.p.slice(p[4]) : [], [a.to].concat(a.path).map(i => [S.nodes[i].x, S.nodes[i].y]));
    for (let i = 1; i < L.length; i++) {
      const u = L[i - 1], v = L[i], dx = v[0] - u[0], dy = v[1] - u[1], t = clamp(((wx - u[0]) * dx + (wy - u[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(u[0] + dx * t - wx, u[1] + dy * t - wy);
      if (d < bd) { bd = d; best = { kind: 'army', id: a.id }; }
    }
  }
  return best;
}

/* ---------- Bauen an jeder Stelle ---------- */
function buildSide() { return S.phase === 'plan' && UI.planSide ? UI.planSide : meSide() || (S.mode === '2p' ? arms.side : null); }
function startBuildMap(ty) {
  if (!UI.started || watching()) return;
  UI.air = null; UI.draw = null; UI.sel = null; UI.build = { ty: ty || 'bunker' };
  if (arms.open) closeArms();
  $('works').hidden = false; document.body.classList.add('building'); refreshWorks(); refreshPanel();
}
function stopBuild() { if (UI.build) { UI.build = null; $('works').hidden = true; document.body.classList.remove('building'); } }
function refreshWorks() {
  if (!UI.build) return;
  const side = buildSide();
  if (!side || S.over || !UI.started) { stopBuild(); return; }
  setHtml('works-list', Object.keys(WORKS).map(t => '<button data-work="' + t + '" class="' + (UI.build.ty === t ? 'on' : '') + '"' + (S.gold[side] < WORKS[t].cost ? ' disabled' : '') + '>' + WORKS[t].name + '<small>' + WORKS[t].cost + ' Geld</small></button>').join(''));
  const b = WORKS[UI.build.ty];
  $('works-txt').textContent = b.name + ': ' + b.txt + '. Klicke auf eine Stelle in deinem Gebiet.';
}
function buildClick(w) {
  const side = buildSide();
  if (act(side, 'work', UI.build.ty, w[0], w[1])) window.sfx('order'); else toast(ERR);
  refreshWorks(); refreshTop();
}
function workSeen(w) { return !meSide() || w.side === meSide() || VIS[cellAt(w.x, w.y)]; }
function pickWork(wx, wy, k) { let b = null, bd = 13 * k; for (const w of S.works) { const d = Math.hypot(w.x - wx, w.y - wy); if (d < bd && workSeen(w)) { bd = d; b = w; } } return b; }
function paintWorks(now, k) {
  for (const w of S.works) {
    if (!workSeen(w)) continue;
    const x = w.x, y = w.y, s = 7 * k;
    cx.globalAlpha = w.left > 0 ? 0.5 : 1;
    cx.fillStyle = COL[w.side]; cx.strokeStyle = DARK; cx.lineWidth = 1.3 * k;
    cx.beginPath();
    if (w.ty === 'bunker') { cx.arc(x, y + s * 0.4, s, Math.PI, 0); cx.closePath(); cx.fill(); cx.stroke(); cx.fillStyle = DARK; cx.fillRect(x - s * 0.55, y - s * 0.12, s * 1.1, s * 0.24); }
    else if (w.ty === 'sperre') { cx.lineWidth = 2.4 * k; cx.strokeStyle = COL[w.side]; for (const o of [-1, 0, 1]) { cx.moveTo(x + (o * 6 - 3) * k, y - 4 * k); cx.lineTo(x + (o * 6 + 3) * k, y + 4 * k); cx.moveTo(x + (o * 6 + 3) * k, y - 4 * k); cx.lineTo(x + (o * 6 - 3) * k, y + 4 * k); } cx.stroke(); }
    else if (w.ty === 'mines') { for (const p of [[-6, 2], [0, -3], [6, 3], [0, 5]]) { cx.moveTo(x + (p[0] + 2.2) * k, y + p[1] * k); cx.arc(x + p[0] * k, y + p[1] * k, 2.2 * k, 0, TAU); } cx.fill(); cx.stroke(); }
    else if (w.ty === 'flak') { cx.arc(x, y + s * 0.5, s * 0.55, 0, TAU); cx.fill(); cx.stroke(); cx.lineWidth = 2 * k; cx.strokeStyle = COL[w.side]; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + s, y - s); cx.moveTo(x - s * 0.35, y); cx.lineTo(x + s * 0.65, y - s); cx.stroke(); }
    else if (w.ty === 'radar') { cx.moveTo(x - s * 0.6, y + s); cx.lineTo(x, y - s * 0.3); cx.lineTo(x + s * 0.6, y + s); cx.closePath(); cx.fill(); cx.stroke(); const a = REDUCED ? 0 : now / 700; cx.strokeStyle = INK; cx.beginPath(); cx.arc(x, y - s * 0.5, s * 0.8, a, a + 2); cx.stroke(); }
    else { cx.rect(x - s, y - s * 0.3, s * 2, s * 1.1); cx.fill(); cx.stroke(); cx.beginPath(); cx.moveTo(x - s * 1.2, y - s * 0.3); cx.lineTo(x, y - s); cx.lineTo(x + s * 1.2, y - s * 0.3); cx.closePath(); cx.fill(); cx.stroke(); }
    cx.globalAlpha = 1;
    if (w.left > 0) { cx.strokeStyle = INK; cx.lineWidth = 1.5 * k; cx.beginPath(); cx.arc(x, y, 12 * k, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - w.left / WORKS[w.ty].days)); cx.stroke(); }
    if (UI.sel && UI.sel.kind === 'work' && UI.sel.id === w.id) { cx.strokeStyle = 'rgba(236,230,214,.7)'; cx.lineWidth = 1.4 * k; cx.setLineDash([5 * k, 4 * k]); cx.beginPath(); cx.arc(x, y, WORKS[w.ty].r, 0, TAU); cx.stroke(); cx.setLineDash([]); }
  }
  if (UI.build && UI.mouse) {
    const side = buildSide(), bad = !side || workProblem(side, UI.mouse[0], UI.mouse[1]);
    cx.fillStyle = bad ? 'rgba(255,110,80,.16)' : 'rgba(150,230,150,.16)'; cx.strokeStyle = bad ? '#ff7a59' : '#b9e4bb'; cx.lineWidth = 1.6 * k;
    cx.beginPath(); cx.arc(UI.mouse[0], UI.mouse[1], WORKS[UI.build.ty].r, 0, TAU); cx.fill(); cx.stroke();
  }
}

/* ---------- Eigene Regeln ---------- */
function readOptions() {
  const o = {}, v = id => $(id).value;
  o.gold = +v('o-gold'); o.hold = +v('o-hold'); o.weather = v('o-weather') === '1'; o.events = +v('o-events'); o.off = +v('o-off'); o.rich = +v('o-rich'); o.plan = v('o-plan');
  return o;
}

function bindGuide() {
  $('goal-list').addEventListener('click', e => {
    const b = e.target.closest('button'), s = UI.sel;
    if (!b || b.disabled || !s || s.kind !== 'node') return;
    if (b.dataset.goal !== undefined) orderTo(s, +b.dataset.goal);
    else { const A = S.nodes[+b.dataset.from]; if (act(A.owner, 'send', A.i, { inf: A.g.inf, pz: A.g.pz, art: A.g.art }, s.i, false, false)) window.sfx('order'); else toast(ERR); refreshPanel(); }
  });
  $('adv-list').addEventListener('click', e => { const b = e.target.closest('button'), a = b && advList[+b.dataset.adv]; if (a) a.go(); });
  $('moves-list').addEventListener('click', movesClick); $('out-list').addEventListener('click', movesClick);
  if (window.innerWidth < 760) $('moves').open = false;
  $('adv-hide').addEventListener('click', () => { const c = $('advice').classList.toggle('shut'); $('adv-hide').textContent = c ? 'Zeigen' : 'Verbergen'; });
  $('b-way').addEventListener('click', startDraw); $('b-way2').addEventListener('click', startDraw);
  $('b-turn').addEventListener('click', startTurn);
  $('b-halt').addEventListener('click', () => { const a = UI.sel && UI.sel.kind === 'army' && findArmy(UI.sel.id); if (a && controllable(a.side)) callBack(a.side, 'halt', a.id, armyPart(a)); });
  $('b-map').addEventListener('click', () => (UI.build ? stopBuild() : startBuildMap()));
  $('b-map2').addEventListener('click', () => startBuildMap());
  $('works-done').addEventListener('click', stopBuild);
  $('works-list').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) { UI.build.ty = b.dataset.work; refreshWorks(); } });
  $('b-raze').addEventListener('click', () => { const w = UI.sel && S.works.find(q => q.id === UI.sel.id); if (w) { act(w.side, 'raze', w.id); select(null); } });
  $('b-menu').addEventListener('click', e => { e.stopPropagation(); $('menu').hidden = !$('menu').hidden; });
  document.addEventListener('click', () => { $('menu').hidden = true; });
  $('c-stance').addEventListener('change', e => { const n = S.nodes[UI.sel.i]; act(n.owner, 'city', n.i, 'stance', e.target.value); });
  $('c-auto').addEventListener('change', e => { const n = S.nodes[UI.sel.i]; act(n.owner, 'city', n.i, 'auto', e.target.value); });
  $('pl-auto').addEventListener('click', () => { act(UI.planSide, 'deploy'); toast('Dein Generalstab hat die Truppen aufgestellt. Du kannst alles noch ändern.'); refreshTop(); refreshPanel(); });
}
