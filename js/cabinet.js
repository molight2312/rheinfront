'use strict';
/* Rüstungsfenster (Forschung, Waffen, Finanzen), Luft- und Baubefehle der Stadt, Effekte der neuen Waffen. */

const ROMAN = ['0', 'I', 'II', 'III'];
const arms = { open: false, tab: 'pres', wasPaused: false, side: 'DE' };
function armsSide() { return S.phase === 'plan' && UI.planSide ? UI.planSide : meSide() || arms.side; }
function days(v) { const d = Math.max(1, Math.ceil(v)); return d + (d === 1 ? ' Tag' : ' Tage'); }

function openArms(tab) {
  if (!S || !UI.started || S.over || watching()) return;
  if (!arms.open && !NET.on) { arms.wasPaused = S.paused; S.paused = true; }
  arms.open = true; if (tab) arms.tab = tab;
  $('arms').hidden = false;
  refreshArms(); refreshTop();
}
function closeArms() {
  if (!arms.open) return;
  arms.open = false; if (!NET.on) S.paused = arms.wasPaused; $('arms').hidden = true;
  refreshTop(); refreshPanel();
}
function pips(l) { return '<span class="pips">' + [1, 2, 3].map(i => '<i' + (i <= l ? ' class="on"' : '') + '></i>').join('') + '</span>'; }

function refreshArms() {
  const side = armsSide(), plan = S.phase === 'plan', gold = S.gold[side];
  $('arms-title').textContent = 'Büro ' + NAME[side];
  $('arms-gold').textContent = Math.floor(gold);
  show('arms-sides', S.mode === '2p' && !plan);
  document.querySelectorAll('#arms-sides button').forEach(b => b.classList.toggle('on', b.dataset.side === side));
  document.querySelectorAll('#arms-tabs button').forEach(b => b.classList.toggle('on', b.dataset.at === arms.tab));
  let h = officeTab(side);
  if (h) { /* Präsident, Ausland und Geheimdienst liefert office.js */ } else if (arms.tab === 'tech') {
    h += '<p class="note">' + (plan ? 'In der Vorbereitung wirkt Stufe I sofort.' : S.lab[side].length ? 'Labore: ' + S.lab[side].map(x => TECH[x.id].name + ', noch ' + days(x.left)).join(' · ') : 'Beide Labore sind frei. Zwei Projekte laufen gleichzeitig.') + '</p>';
    for (const g of ['Truppen', 'Luft', 'Heimat']) {
      h += '<h3>' + g + '</h3><div class="cards">';
      for (const id in TECH) {
        const t = TECH[id];
        if (t.g !== g) continue;
        const l = tl(side, id), c = techCost(side, id), run = S.lab[side].some(x => x.id === id);
        const off = l >= 3 || run || gold < c || (plan && l >= 1) || (!plan && S.lab[side].length >= 2);
        h += '<div class="card"><div class="ch"><b>' + t.name + '</b>' + pips(l) + '</div><p>' + t.txt + '</p><button data-tech="' + id + '"' + (off ? ' disabled' : '') + '>' +
          (l >= 3 ? 'Voll erforscht' : run ? 'Läuft' : 'Stufe ' + ROMAN[l + 1] + ' · ' + c + (plan ? '' : ' · ' + days(techDays(side, id)))) + '</button></div>';
      }
      h += '</div>';
    }
  } else if (arms.tab === 'bomb') {
    h += '<p class="note">' + (plan ? 'In der Vorbereitung wird sofort geliefert.' : S.arms[side].length ? 'In Arbeit: ' + S.arms[side].map(x => x.n + '× ' + BOMBS[x.ty].name).join(', ') + '. Nächste Lieferung in ' + days(S.arms[side][0].left / up(side, 'band', 0.15)) + '.' : 'Die Waffenfabrik ist frei.') + ' Jeder Bomber trägt eine Bombe pro Einsatz.</p><div class="cards">';
    for (const ty in BOMBS) {
      const b = BOMBS[ty], lock = b.need && !tl(side, b.need);
      h += '<div class="card"><div class="ch"><b>' + b.name + '</b><span class="stock">' + S.bombs[side][ty] + ' Stück</span></div><p>' + b.txt + (lock ? ' <em>Erst ' + TECH[b.need].name + ' erforschen.</em>' : '') + '</p><div class="buy">';
      for (const n of (b.cost > 50 ? [1, 2, 5] : [5, 10, 25])) h += '<button data-bomb="' + ty + '" data-n="' + n + '"' + (lock || gold < b.cost * n || (!plan && S.arms[side].length >= 6) ? ' disabled' : '') + '>' + n + '×<small>' + b.cost * n + '</small></button>';
      h += '</div></div>';
    }
    h += '</div>';
  } else {
    const loans = S.loans[side].length, prop = S.day < S.prop[side];
    h += '<p class="note">Einnahmen nach Unterhalt: ' + (S.net[side] >= 0 ? '+' : '−') + fmt1(Math.abs(S.net[side])) + ' am Tag. Die Steuern änderst du unter Gesetze.</p><div class="cards">' +
      '<div class="card"><div class="ch"><b>Kriegsanleihe</b><span class="stock">' + loans + ' von ' + LOAN.max + '</span></div><p>' + LOAN.sum + ' sofort. Dafür ' + LOAN.rate + ' am Tag zurückzahlen, ' + LOAN.days + ' Tage lang.</p><button data-fin="loan"' + (loans >= LOAN.max ? ' disabled' : '') + '>Anleihe ausgeben</button></div>' +
      '<div class="card"><div class="ch"><b>Propaganda</b><span class="stock">' + (prop ? 'noch ' + days(S.prop[side] - S.day) : 'aus') + '</span></div><p>Zwölf Tage lang kämpfen alle Truppen 10 % stärker.</p><button data-fin="prop"' + (prop || plan || gold < 150 ? ' disabled' : '') + '>Kampagne starten · 150</button></div></div>';
  }
  $('arms-body').innerHTML = h;
}

/* ---------- Stadt: Luft, Raketen, Bauten, Agenten ---------- */
function refreshCity(n, mine, vis) {
  const side = n.owner, plan = S.phase === 'plan', war = S.phase === 'war', A = send.air;
  $('panel').dataset.own = mine ? '1' : '0';
  document.querySelectorAll('#p-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === $('panel').dataset.tab));
  show('p-tabs', mine);
  const jg = uShow(n.air.jg), bo = uShow(n.air.bo), pa = uShow(n.para), hasAir = jg + bo > 0;
  show('p-air', (mine || hasAir) && vis && side !== 'N');
  const wait = Math.ceil(n.air.ready - S.day), ready = airReady(n) && canFly();
  $('p-airinfo').textContent = !hasAir ? 'Hier sind keine Flugzeuge. Bilde unter Ausbilden welche aus.' : jg + ' Jäger · ' + bo + ' Bomber' + (!mine ? '' : !canFly() ? ' · Startverbot (Regen)' : wait > 0 ? ' · startklar in ' + days(wait) : ' · startklar');
  show('air-ctl', mine && hasAir); refreshGeneral(n, mine); refreshGoals(n, mine);
  $('b-para3').textContent = '2 Springer ausbilden · ' + unitCost(mine ? side : 'DE', 'para') * 2; $('s-night').checked = !!send.night;
  const slider = (id, have, key) => {
    const c = uShow(have), r = $('a-' + id), v = A[key] === null ? c : Math.min(c, A[key]);
    r.max = Math.max(1, c); r.disabled = c < 1; r.value = v; $('av-' + id).textContent = v + ' / ' + c;
  };
  if (mine) {
    slider('jg', n.air.jg, 'jg'); slider('bo', n.air.bo, 'bo'); slider('pa', n.para, 'pa');
    document.querySelectorAll('#air-load button').forEach(b => { b.classList.toggle('on', b.dataset.load === n.air.load); b.querySelector('small').textContent = S.bombs[side][b.dataset.load]; });
    document.querySelectorAll('#panel [data-ak]').forEach(b => {
      const k = b.dataset.ak;
      b.disabled = k === 'rocket' ? !war || S.bombs[side].rocket < 1
        : k === 'shell' ? !war || n.g.art < 0.5 || S.day < n.shell
        : k === 'drop' ? !war || !ready || pa < 1
        : k === 'move' ? !ready || !hasAir : !ready || !war || (k === 'strike' ? bo < 1 : !hasAir);
      b.classList.toggle('on', !!UI.air && UI.air.kind === k && UI.air.base === n.i);
    });
    $('b-shell').textContent = S.day < n.shell ? 'Geschütze laden, ' + days(n.shell - S.day) : 'Nachbarstadt beschießen · ' + Math.ceil(n.g.art) * 4;
    $('b-rocket').textContent = 'Fernrakete starten · ' + S.bombs[side].rocket + ' auf Lager';
    document.querySelectorAll('#air-mode button').forEach(b => b.classList.toggle('on', b.dataset.am === n.air.mode));
    $('s-escort').checked = n.air.escort; $('air-txt').textContent = BOMBS[n.air.load].name + ': ' + BOMBS[n.air.load].txt;
    document.querySelectorAll('#p-build [data-build]').forEach(b => {
      const ty = b.dataset.build, l = buildLevel(n, ty), full = l >= BUILD[ty].max, now = n.build && n.build.ty === ty;
      b.disabled = full || !!n.build || !!n.siege || S.gold[side] < buildCost(n, ty);
      b.innerHTML = BUILD[ty].name + (BUILD[ty].max > 1 && l ? ' ' + ROMAN[l] : '') + '<small>' + (now ? 'im Bau, ' + days(n.build.left) : full ? 'fertig' : buildCost(n, ty) + (plan ? '' : ' · ' + days(BUILD[ty].days))) + '</small><small>' + BUILD[ty].txt + '</small>';
    });
  }
  const me = other(side), spy = side !== 'N' && !mine && controllable(me);
  show('p-agent', spy && !plan);
  if (spy) {
    const w = S.agents[me] < 1;
    $('ag-info').textContent = (w ? 'Kein Agent frei. Wirb im Geheimdienst neue an.' : S.agents[me] + ' Agenten frei.') + (S.ops[me].length ? ' Unterwegs: ' + S.ops[me].map(o => AGENTS[o.op].name + ' in ' + S.nodes[o.i].name).join(', ') + '.' : '') + ' Einsätze können scheitern.';
    $('s-care').checked = !!send.care;
    document.querySelectorAll('#p-agent [data-op]').forEach(b => {
      const op = b.dataset.op;
      b.disabled = w || S.gold[me] < AGENTS[op].cost; b.title = AGENTS[op].txt;
      b.innerHTML = AGENTS[op].name + '<small>' + AGENTS[op].cost + ' · ' + Math.round(opChance(me, op, n, send.care) * 100) + ' %</small>';
    });
  }
}

function bindCabinet() {
  const refresh = ok => { if (ok) window.sfx('order'); else toast(ERR); refreshTop(); refreshPanel(); if (arms.open) refreshArms(); };
  $('panel').dataset.tab = 'heer';
  $('b-arms').addEventListener('click', () => openArms('tech'));
  $('pl-arms').addEventListener('click', () => openArms('tech'));
  $('arms-close').addEventListener('click', closeArms);
  $('arms').addEventListener('click', e => { if (e.target === $('arms')) closeArms(); });
  $('arms-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { arms.tab = b.dataset.at; refreshArms(); $('arms-body').scrollTop = 0; } });
  $('arms-sides').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { arms.side = b.dataset.side; refreshArms(); } });
  $('arms-body').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const side = armsSide(), d = b.dataset;
    if (d.off) { ERR = ''; const ok = officeClick(side, d.off); refresh(ok); if (S.over) closeArms(); }
    else if (d.tech) refresh(act(side, 'tech', d.tech));
    else if (d.bomb) refresh(act(side, 'bombs', d.bomb, +d.n));
    else if (d.fin === 'loan') refresh(act(side, 'loan'));
    else if (d.fin === 'prop') refresh(act(side, 'prop'));
    else if (d.fin === 'guard') refresh(act(side, 'guard'));
  });
  $('p-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { $('panel').dataset.tab = b.dataset.tab; refreshPanel(); } });
  $('panel').addEventListener('click', e => {
    const b = e.target.closest('button'), sel = UI.sel;
    if (!b || b.disabled || !sel || sel.kind !== 'node') return;
    const n = S.nodes[sel.i], d = b.dataset;
    if (d.ak) { UI.draw = null; airOrder(d.ak); }
    else if (d.load) { act(n.owner, 'air', n.i, 'load', d.load); refreshPanel(); }
    else if (d.build) refresh(act(n.owner, 'build', n.i, d.build));
    else if (d.op) { const r = act(other(n.owner), 'agent', d.op, n.i, !!send.care); refresh(!!r); if (r) toast(r.msg); }
  });
  for (const k of ['jg', 'bo', 'pa']) $('a-' + k).addEventListener('input', e => { const v = +e.target.value; send.air[k] = v >= +e.target.max ? null : v; refreshPanel(); });
}

/* ---------- Befehlsreichweite und Effekte ---------- */
function orderRange(b, kind) { return kind === 'move' ? REBASE_RANGE : kind === 'rocket' ? rocketRange(b.owner) : airRange(b.owner); }
function orderTarget(b, n, kind) {
  if (n.i === b.i) return false;
  const own = n.owner === b.owner;
  if (kind === 'shell') return !own && EDGE_OF[b.i][n.i] !== undefined;
  if (Math.hypot(n.x - b.x, n.y - b.y) > orderRange(b, kind)) return false;
  return kind === 'move' ? own : kind === 'strike' ? !own || !!n.siege : kind === 'drop' ? true : !own;
}
function arsenalFx(ev, k) {
  const seen = nearVisible(ev.x || 0, ev.y || 0);
  if (ev.k === 'tech') { if (controllable(ev.side)) { toast(TECH[ev.id].name + ' Stufe ' + ROMAN[tl(ev.side, ev.id)] + ' ist erforscht.'); window.sfx('capture'); } }
  else if (ev.k === 'launch') { for (let i = 0; i < 14; i++) fxAdd({ k: 'sm', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 14, r: 5 * k, life: 1.6 }); window.sfx('plane'); }
  else if (ev.k === 'rocket') {
    for (let i = 0; i < 9; i++) fxAdd({ k: 'bm', x2: ev.x + (Math.random() - 0.5) * 34 * k, y2: ev.y + (Math.random() - 0.5) * 24 * k, r: (9 + Math.random() * 8) * k, life: 0.05 + i * 0.05 });
    fxAdd({ k: 'rg', x: ev.x, y: ev.y, r: 95 * k, col: FIRE, life: 1.1 });
    if (ev.lost >= 0.5) fxAdd({ k: 'tx', x: ev.x, y: ev.y - 26 * k, txt: '−' + Math.round(ev.lost), col: COL[ev.side] || COL.N, life: 1.8 });
  } else if (ev.k === 'drop') {
    for (let i = 0; i < Math.min(16, 4 + ev.n * 2); i++) fxAdd({ k: 'pc', x: ev.x + (Math.random() - 0.5) * 70 * k, y: ev.y + (Math.random() - 0.5) * 34 * k, side: ev.side, ph: Math.random() * 6, life: 2 + Math.random() * 1.4 });
  } else if (ev.k === 'shell') {
    for (let i = 0; i < Math.min(16, 5 + ev.n * 2); i++) fxAdd({ k: 'sh', x1: ev.x0, y1: ev.y0, x2: ev.x + (Math.random() - 0.5) * 32 * k, y2: ev.y + (Math.random() - 0.5) * 22 * k, h: (45 + Math.random() * 25) * k, r: 7 * k, life: 0.7 + i * 0.1 });
    if (ev.lost >= 0.5) fxAdd({ k: 'tx', x: ev.x, y: ev.y - 26 * k, txt: '−' + Math.max(1, Math.round(ev.lost)), col: COL[ev.side] || COL.N, life: 2.2 });
  } else if (ev.k === 'flak') { if (seen) for (let i = 0; i < ev.n * 4; i++) fxAdd({ k: 'sm', x: ev.x + (Math.random() - 0.5) * 60 * k, y: ev.y - 20 * k + (Math.random() - 0.5) * 36 * k, vx: 0, vy: 0, r: 3 * k, life: 0.7 + Math.random() * 0.7 }); }
  else if (ev.k === 'mines') {
    const n = S.nodes[ev.i];
    for (let i = 0; i < 6; i++) fxAdd({ k: 'bm', x2: n.x + (Math.random() - 0.5) * 50 * k, y2: n.y + (Math.random() - 0.5) * 40 * k, r: 7 * k, life: 0.05 + i * 0.12 });
    toast('Minenfeld vor ' + n.name + ': ' + Math.max(1, Math.round(ev.n)) + ' Einheiten fallen aus.');
  } else if (ev.k === 'burn') burn[ev.i] = Math.max(burn[ev.i], 5);
}
function drawParachute(p, a, k) {
  const x = p.x + Math.sin(p.ph + a * 7) * 4 * k, y = p.y - a * 46 * k;
  cx.globalAlpha = Math.min(1, a * 5);
  cx.strokeStyle = 'rgba(236,230,214,.7)'; cx.lineWidth = 0.6 * k;
  cx.beginPath(); cx.moveTo(x - 6 * k, y - 12 * k); cx.lineTo(x, y - 5 * k); cx.lineTo(x + 6 * k, y - 12 * k); cx.stroke();
  cx.fillStyle = INK; cx.beginPath(); cx.arc(x, y - 12 * k, 6 * k, Math.PI, 0); cx.closePath(); cx.fill();
  drawSoldier(x, y + 2 * k, k * 0.8, p.side, 1, 0, false, false);
  cx.globalAlpha = 1;
}
function drawRocket(f, k) {
  const t = clamp(f.t, 0, 1), l = Math.hypot(f.tx - f.x0, f.ty - f.y0), at = u => [f.x0 + (f.tx - f.x0) * u, f.y0 + (f.ty - f.y0) * u - Math.sin(Math.PI * u) * l * 0.32];
  cx.lineCap = 'round';
  for (let i = 12; i > 0; i--) {
    const u = t - i * 0.02;
    if (u < 0) continue;
    const a = at(u), b = at(u + 0.02);
    cx.strokeStyle = 'rgba(255,' + (210 - i * 9) + ',150,' + (0.7 - i * 0.052) + ')'; cx.lineWidth = (4.5 - i * 0.22) * k;
    cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke();
  }
  const p = at(t), q = at(t + 0.01), g = Math.atan2(q[1] - p[1], q[0] - p[0]);
  cx.save(); cx.translate(p[0], p[1]); cx.rotate(g); cx.scale(k, k);
  cx.fillStyle = SKIN[f.side].a; cx.strokeStyle = SKIN[f.side].c; cx.lineWidth = 0.8;
  cx.beginPath(); cx.moveTo(11, 0); cx.lineTo(5, 2.6); cx.lineTo(-6, 2.6); cx.lineTo(-9, 5.5); cx.lineTo(-9, -5.5); cx.lineTo(-6, -2.6); cx.lineTo(5, -2.6); cx.closePath(); cx.fill(); cx.stroke();
  cx.restore();
}
/* Kleine Zeichen neben der Stadt: Fabrikschlote rechts, Flakrohre links */
function drawWorks(n, r, k) {
  if (n.fab > 0) {
    const x = n.x + r + 9 * k, y = n.y + 4 * k;
    cx.fillStyle = COL[n.owner]; cx.strokeStyle = DARK; cx.lineWidth = 0.8 * k;
    cx.beginPath(); cx.rect(x, y - 5 * k, 11 * k, 5 * k); cx.fill(); cx.stroke();
    for (let i = 0; i < n.fab; i++) { cx.beginPath(); cx.rect(x + (1 + i * 3.4) * k, y - 11 * k, 2 * k, 6 * k); cx.fill(); cx.stroke(); }
  }
  cx.lineCap = 'round';
  for (let i = 0; i < n.flak; i++) {
    const x = n.x - r - (9 + i * 6) * k, y = n.y + 3 * k;
    for (const w of [[3.4, DARK], [1.7, COL[n.owner]]]) {
      cx.strokeStyle = w[1]; cx.lineWidth = w[0] * k;
      cx.beginPath(); cx.moveTo(x - 2 * k, y); cx.lineTo(x + 2 * k, y); cx.moveTo(x, y); cx.lineTo(x - 3 * k, y - 8 * k); cx.stroke();
    }
  }
}
