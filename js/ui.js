'use strict';
/* Bedienung: Zeiger und Tasten, Befehlskarte, Kopfleiste, Lagebericht, Ton, Spielschleife. */

const $ = id => document.getElementById(id);
const SEC_PER_DAY = 4; // ein Feldzug von 150 bis 300 Tagen dauert so 10 bis 20 Minuten
/* sel: Zahl der marschierenden Einheiten je Waffe, null = alle. Gilt nur für die Stadt node. */
const send = { node: -1, sel: { inf: null, pz: null, art: null }, air: { jg: null, bo: null, pa: null }, push: false, fast: false, night: false, care: false };
let chosenMode = 'ai', chosenDiff = 'hard', chosenSide = 'DE';
let endShown = false, logSeen = -1, savedDay = -1;

function controllable(side) {
  if (!S || S.over || !UI.started) return false;
  if (watching() || !SIDES.includes(side)) return false;
  if (NET.on) return side === NET.role && !(S.phase === 'plan' && S.ready[side]);
  if (S.phase === 'plan') return side === UI.planSide;
  return S.mode === '2p' || side === S.me;
}
let toastT = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2400 + msg.length * 28);
}
function fmt1(v) { return v.toFixed(1).replace('.', ','); }

/* ---------- Ton ---------- */
let AC = null, soundOn = true, lastShot = 0, lastBoom = 0, noiseBuf = null;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.6, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function noise(dur, f0, f1, vol) {
  const t = AC.currentTime, src = AC.createBufferSource(), lp = AC.createBiquadFilter(), g = AC.createGain();
  src.buffer = noiseBuf; lp.type = 'lowpass';
  lp.frequency.setValueAtTime(f0, t); lp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(lp); lp.connect(g); g.connect(AC.destination);
  src.start(t, Math.random() * 0.1, dur);
}
function tone(freq, start, dur, vol, type) {
  const t = AC.currentTime + start, o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.05);
}
window.sfx = function (kind) {
  if (!AC || !soundOn || AC.state !== 'running') return;
  const t = AC.currentTime;
  if (kind === 'shot') { if (t - lastShot < 0.12) return; lastShot = t; noise(0.09, 1800, 500, 0.035); }
  else if (kind === 'boom') { if (t - lastBoom < 0.16) return; lastBoom = t; noise(0.5, 420, 50, 0.16); }
  else if (kind === 'order') { tone(330, 0, 0.09, 0.06, 'square'); tone(440, 0.07, 0.1, 0.05, 'square'); }
  else if (kind === 'capture') { tone(392, 0, 0.22, 0.09); tone(523, 0.16, 0.22, 0.09); tone(659, 0.32, 0.45, 0.1); }
  else if (kind === 'lost') { tone(330, 0, 0.3, 0.09); tone(262, 0.22, 0.3, 0.09); tone(196, 0.44, 0.6, 0.1); }
  else if (kind === 'plane') noise(1.6, 260, 160, 0.09);
  else if (kind === 'war') { for (let i = 0; i < 3; i++) { tone(330, i * 0.55, 0.5, 0.08, 'sawtooth'); tone(440, i * 0.55 + 0.25, 0.4, 0.07, 'sawtooth'); } }
  else if (kind === 'alarm') { tone(587, 0, 0.12, 0.06, 'square'); tone(587, 0.2, 0.12, 0.06, 'square'); }
};

/* ---------- Auswahl und Befehle ---------- */
function resetSend(i) { send.node = i; send.sel = { inf: null, pz: null, art: null }; send.air = { jg: null, bo: null, pa: null }; }
function computeSend(n) {
  const u = uZero();
  for (const t of TYPES) {
    const c = send.node === n.i ? send.sel[t] : null;
    u[t] = c === null || c >= uShow(n.g[t]) ? n.g[t] : c;
  }
  return u;
}
function findArmy(id) { return S.armies.find(a => a.id === id); }
function pick(wx, wy) {
  const k = uiScale();
  let best = null, bd = 1e9;
  for (const n of S.nodes) {
    const d = Math.hypot(n.x - wx, n.y - wy);
    if (d < nodeR(n, k) + 4 * k && d < bd) { bd = d; best = { kind: 'node', i: n.i }; }
  }
  if (best) return best;
  for (const a of S.armies) {
    const mine = !meSide() || a.side === meSide();
    if (!mine && !armySeen(a)) continue;
    const p = armyPos(a), ax = p[0] - p[3] * 5 * k, ay = p[1] + p[2] * 5 * k;
    const d = Math.min(Math.hypot(ax - wx, ay - wy), Math.hypot(ax - wx, ay - 22 * k - wy));
    if (d < 17 * k && d < bd) { bd = d; best = { kind: 'army', id: a.id }; }
  }
  if (best) return best;
  for (const n of S.nodes) {
    const d = Math.hypot(n.x - wx, n.y + 8 * k - wy);
    if (d < nodeR(n, k) + 20 * k && d < bd) { bd = d; best = { kind: 'node', i: n.i }; }
  }
  const w = !best && pickWork(wx, wy, k);
  return w ? { kind: 'work', id: w.id } : best;
}
function commandable(hit) {
  if (!hit) return false;
  if (hit.kind === 'node') { const n = S.nodes[hit.i]; return controllable(n.owner) && uTotal(n.g) > 0.05; }
  const a = hit.kind === 'army' && findArmy(hit.id);
  return !!a && controllable(a.side);
}
function select(hit) {
  UI.sel = hit || null; UI.draw = null; UI.turn = null; if (!hit) UI.air = null;
  if (hit && hit.kind === 'node' && send.node !== hit.i) resetSend(hit.i);
  if (hit && hit.kind === 'army' && send.node !== 'a' + hit.id) resetSend('a' + hit.id);
  refreshPanel();
}
function orderTo(src, target) {
  if (!src) return;
  let ok = false;
  if (src.kind === 'node') {
    const n = S.nodes[src.i];
    if (!controllable(n.owner) || src.i === target) return;
    ok = act(n.owner, 'send', n.i, computeSend(n), target, send.push, send.fast);
  } else {
    const a = findArmy(src.id);
    if (!a || !controllable(a.side)) return;
    ok = act(a.side, 'redirect', a.id, target, armyPart(a));
  }
  if (ok) window.sfx('order'); else if (ERR) toast(ERR);
  refreshPanel(); refreshTop();
}

/* ---------- Luftbefehle ---------- */
const AIR_TXT = { drop: 'Stadt im Kreis als Absprungziel wählen.', rocket: 'Gegnerische Stadt als Raketenziel wählen.', shell: 'Gegnerische Nachbarstadt wählen.', strike: 'Bombenziel wählen: Stadt, Armee oder Gefecht im Kreis.', recon: 'Gebiet zur Aufklärung wählen.', move: 'Eigenen Flugplatz als neues Ziel wählen.' };
function airOrder(kind) {
  const sel = UI.sel;
  if (!sel || sel.kind !== 'node') return;
  UI.air = UI.air && UI.air.kind === kind ? null : { base: sel.i, kind };
  if (UI.air) toast(AIR_TXT[kind]);
  refreshPanel();
}
function airClick(hit, wx, wy) {
  const b = S.nodes[UI.air.base], kind = UI.air.kind, k = uiScale();
  let tgt = null;
  if (kind === 'strike') for (const f of S.fields) { const p = fieldPoint(f); if (Math.hypot(p[0] - wx, p[1] - wy) < 34 * k) tgt = { k: 'field', id: f.id }; }
  if (!tgt && hit) {
    if (hit.kind === 'node') {
      const n = S.nodes[hit.i];
      if (kind === 'strike' && n.owner === b.owner) {
        if (!n.siege) { toast('Das ist eine eigene Stadt.'); return; }
        tgt = { k: 'siege', i: n.i };
      } else tgt = { k: 'node', i: n.i };
    } else if (hit.kind === 'work') {
      const w = S.works.find(q => q.id === hit.id);
      if (w && kind === 'strike' && w.side !== b.owner) tgt = { k: 'work', id: w.id };
    } else {
      const a = findArmy(hit.id);
      if (a && kind === 'strike' && a.side !== b.owner) tgt = { k: 'army', id: a.id };
      else if (a) tgt = { k: 'node', i: a.to };
    }
  }
  if (!tgt) { UI.air = null; refreshPanel(); return; } // Klick ins Leere bricht ab
  const side = b.owner, A = send.node === b.i ? send.air : {};
  const done = kind === 'rocket' || kind === 'shell' ? act(side, kind, b.i, tgt.i)
    : act(side, 'flight', b.i, kind, tgt, { jg: A.jg, bo: A.bo, pa: A.pa, night: send.night, bomb: b.air.load });
  if (done) { UI.air = null; window.sfx('plane'); } else toast(ERR);
  refreshPanel();
}
/* Vorschau des Marschwegs beim Ziehen, mit Einschätzung der Lage am Ziel */
function previewOrder(src, hit, wx, wy, sx, sy) {
  let side, x0, y0, units, path = null, t0 = 0;
  if (src.kind === 'node') {
    const n = S.nodes[src.i];
    side = n.owner; x0 = n.x; y0 = n.y; units = computeSend(n);
    if (hit && hit.kind === 'node' && hit.i !== src.i) { const r = findPath(side, src.i, hit.i); if (r) path = r.path; }
  } else {
    const a = findArmy(src.id);
    if (!a) { UI.order = null; return; }
    const p = armyPos(a);
    side = a.side; x0 = p[0]; y0 = p[1]; units = a.u; t0 = a.t;
    if (hit && hit.kind === 'node') {
      if (hit.i === a.from) path = [a.to, a.from];
      else if (hit.i === a.to) path = [a.from, a.to];
      else { const r = findPath(side, a.to, hit.i); if (r) path = [a.from].concat(r.path); }
    }
  }
  if (!path) { UI.order = { sx: x0, sy: y0, mx: wx, my: wy, path: null }; hideTip(); return; }
  const goal = S.nodes[path[path.length - 1]], fullPath = path.slice(1);
  const push = src.kind === 'node' ? send.push : !!(findArmy(src.id) || {}).push;
  let cut = path.length;
  for (let i = 1; i < path.length; i++) if (S.nodes[path[i]].owner !== side) { cut = i + 1; break; }
  path = path.slice(0, cut);
  const T = S.nodes[path[path.length - 1]], hostile = T.owner !== side;
  UI.order = { sx: x0, sy: y0, path: push ? fullPath : path.slice(1), hostile };
  const days = pathDays(side, units, path, t0);
  let html = '<b>' + (hostile ? 'Angriff auf ' : 'Marsch nach ') + T.name + '</b>' + (S.phase === 'plan' ? 'Verlegung ohne Zeitverlust' : 'etwa ' + Math.max(1, Math.round(days)) + ' Tage');
  if (hostile && S.phase !== 'war') html += '<br><span class="warn">Erst möglich, wenn Krieg herrscht.</span>';
  if (hostile && push && goal !== T) html += '<br><span class="good">Danach Durchbruch bis ' + goal.name + '</span>';
  if (uTotal(units) < 0.05) html += '<br><span class="warn">Keine Truppen gewählt.</span>';
  else if (hostile) {
    const e = EDGES[EDGE_OF[path[path.length - 2]][path[path.length - 1]]];
    if (VIS[T.i]) {
      const dm = defMult(T, units, e.type === 'river' ? 1 : 0);
      const att = uStr(units) + (T.siege && T.siege.side === side ? uStr(T.siege.u) : 0), def = uStr(T.g) * dm;
      const ratio = att / (def + 0.01);
      html += '<br>Stärke ' + Math.round(att) + ' gegen ' + Math.round(uStr(T.g)) + ', Deckung mal ' + fmt1(dm);
      html += ratio > 1.5 ? '<br><span class="good">Gute Aussichten</span>' : ratio > 1 ? '<br>Ausgeglichen, es wird blutig' : '<br><span class="warn">Unterlegen. Mehr Kräfte sammeln.</span>';
    } else html += '<br>Stärke des Gegners unbekannt';
    if (e.type === 'river') html += '<br><span class="warn">Flussübergang: Verteidiger im Vorteil</span>';
    if (e.type === 'forest' || e.type === 'mountain') html += '<br><span class="warn">' + EDGE_NAME[e.type] + ': Panzer geschwächt</span>';
    if (T.owner === 'N' && !S.violated) html += '<br><span class="warn">Neutral! Der Gegner erhält ein Hilfskorps.</span>';
  }
  showTip(html, sx, sy);
}
function hoverTip(hit, sx, sy) {
  if (!hit) { hideTip(); return; }
  if (hit.kind === 'node') {
    const n = S.nodes[hit.i];
    let html = '<b>' + n.name + '</b>';
    if (VIS[n.i]) html += uShow(n.g.inf) + ' Soldaten · ' + uShow(n.g.pz) + ' Panzer · ' + uShow(n.g.art) + ' Kanonen' + (n.air.jg + n.air.bo > 0.05 ? '<br>' + uShow(n.air.jg) + ' Jäger · ' + uShow(n.air.bo) + ' Bomber' : '') + (n.flak ? '<br>Flak ' + ROMAN[n.flak] : '');
    else html += 'Stärke unbekannt';
    if (n.fort) html += '<br>Festung ' + 'III'.slice(0, n.fort);
    if (n.owner !== 'N' && !n.sup) html += '<br><span class="warn">Vom Nachschub abgeschnitten</span>';
    showTip(html, sx, sy);
  } else if (hit.kind === 'work') {
    const w = S.works.find(q => q.id === hit.id);
    if (w) showTip('<b>' + WORKS[w.ty].name + '</b>' + (w.left > 0 ? 'fertig in ' + days(w.left) : WORKS[w.ty].txt), sx, sy);
  } else {
    const a = findArmy(hit.id);
    if (!a) { hideTip(); return; }
    const dest = S.nodes[a.path.length ? a.path[a.path.length - 1] : a.to];
    showTip('<b>' + ADJN[a.side] + ' Armee</b>' + uShow(a.u.inf) + ' Soldaten · ' + uShow(a.u.pz) + ' Panzer · ' + uShow(a.u.art) + ' Kanonen<br>Richtung ' + (controllable(a.side) ? dest.name : S.nodes[a.to].name), sx, sy);
  }
}
function showTip(html, sx, sy) {
  const t = $('tip');
  t.innerHTML = html; t.hidden = false;
  const w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = Math.max(6, Math.min(VW - w - 6, sx + 16)) + 'px';
  t.style.top = Math.max(6, Math.min(VH - h - 6, sy + 18)) + 'px';
}
function hideTip() { $('tip').hidden = true; }

/* ---------- Zeiger ---------- */
const ptrs = new Map();
let drag = null, pinch = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!UI.started) return;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture weiter */ }
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 2) {
    const v = [...ptrs.values()];
    pinch = { d: Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) || 1, z: cam.z };
    drag = null; UI.order = null; hideTip(); if (UI.draw) { UI.draw.on = false; UI.draw.pts = []; }
    return;
  }
  const w = s2w(e.clientX, e.clientY), hit = pick(w[0], w[1]);
  if (UI.draw) { if (e.button === 2) { UI.draw = null; refreshPanel(); return; } UI.draw.on = true; UI.draw.pts = []; UI.draw.bad = ''; return; }
  if (UI.build) {
    if (e.button === 2) { stopBuild(); return; }
    drag = { kind: 'pan', hit, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false }; return;
  }
  if (UI.air || UI.turn) {
    if (e.button === 2) { UI.air = null; UI.turn = null; refreshPanel(); return; }
    drag = { kind: 'pan', hit, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false }; return;
  }
  if (e.button === 2) { if (hit && hit.kind === 'node') orderTo(UI.sel, hit.i); return; }
  if (commandable(hit)) drag = { kind: 'order', src: hit, sx: e.clientX, sy: e.clientY, moved: false };
  else drag = { kind: 'pan', hit, sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
});
cv.addEventListener('pointermove', e => {
  if (!UI.started) return;
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && ptrs.size === 2) {
    const v = [...ptrs.values()];
    cam.z = pinch.z * Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) / pinch.d;
    clampCam();
    return;
  }
  const w = s2w(e.clientX, e.clientY), hit = pick(w[0], w[1]);
  UI.hover = hit; UI.mouse = w;
  if (UI.draw) { if (UI.draw.on) drawMove(w, e.clientX, e.clientY); cv.className = 'is-order'; return; }
  if (drag) {
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.hypot(dx, dy) > 7) drag.moved = true;
    if (drag.kind === 'pan' && drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; clampCam(); hideTip(); }
    if (drag.kind === 'order' && drag.moved) previewOrder(drag.src, hit, w[0], w[1], e.clientX, e.clientY);
  } else if (e.pointerType === 'mouse') hoverTip(hit, e.clientX, e.clientY);
  cv.className = UI.air || UI.build || UI.turn ? 'is-order' : drag && drag.kind === 'order' && drag.moved ? 'is-order' : hit ? 'is-point' : '';
});
function endPointer(e) {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
  if (UI.draw) { if (UI.draw.on) drawEnd(); return; }
  if (!drag || !UI.started) { drag = null; return; }
  const w = s2w(e.clientX, e.clientY), hit = pick(w[0], w[1]);
  if (UI.build) { if (!drag.moved) buildClick(w); drag = null; return; }
  if (UI.turn) { if (!drag.moved) turnClick(hit); drag = null; return; }
  if (UI.air) { if (!drag.moved) airClick(hit, w[0], w[1]); drag = null; return; }
  if (drag.kind === 'order') {
    if (drag.moved) {
      const same = hit && hit.kind === 'node' && drag.src.kind === 'node' && hit.i === drag.src.i;
      if (hit && hit.kind === 'node' && !same) { if (drag.src.kind === 'node') select(drag.src); orderTo(drag.src, hit.i); }
    } else select(drag.src);
  } else if (!drag.moved) select(hit || pickLine(w[0], w[1], uiScale()));
  drag = null; UI.order = null; hideTip();
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = null; pinch = null; UI.order = null; hideTip(); });
cv.addEventListener('pointerleave', () => { if (!drag) { UI.hover = null; hideTip(); } });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const a = s2w(e.clientX, e.clientY);
  cam.z = clamp(cam.z * Math.exp(-e.deltaY * 0.0015), minZoom(), 4);
  const b = s2w(e.clientX, e.clientY);
  cam.x += a[0] - b[0]; cam.y += a[1] - b[1];
  clampCam();
}, { passive: false });

/* ---------- Kopfleiste ---------- */
function setSpeed(v) {
  if (!S) return;
  if (NET.on && !NET.role) { toast('Nur die Spieler bestimmen das Tempo.'); return; }
  act(NET.role || 'DE', 'speed', v);
  refreshTop();
}
function refreshTop() {
  if (!S) return;
  const dt = dateOf(S.day);
  $('t-day').textContent = dt.d + '. ' + dt.m;
  $('t-sub').textContent = 'Tag ' + (Math.floor(S.day) + 1) + ' · ' + WEATHER[S.weather] + (S.phase === 'peace' ? ' · Frieden' : '');
  $('b-war').hidden = S.phase !== 'peace' || S.mode !== 'ai';
  refreshPlan(); refreshArmy(); refreshOffice();
  $('sp-0').classList.toggle('on', S.paused);
  for (const v of [1, 2, 4]) $('sp-' + v).classList.toggle('on', !S.paused && S.speed === v);
  const me = meSide();
  for (const s of SIDES) $('tr-' + s).hidden = !!me && s !== me;
  show('b-arms', !watching()); show('b-army', !watching());
  for (const s of me ? [me] : SIDES) {
    $('gold-' + s).textContent = Math.floor(S.gold[s]);
    const net = $('net-' + s);
    net.textContent = (S.net[s] >= 0 ? '+' : '−') + fmt1(Math.abs(S.net[s])) + ' / Tag';
    net.classList.toggle('neg', S.net[s] < 0);
  }
  const de = uStr(sideUnits('DE')), fr = uStr(sideUnits('FR'));
  const est = !!me && !S.over; // die Stärke des Gegners ist nur geschätzt
  const about = (v, s) => (est && s !== me ? '~' + Math.round(v / 20) * 20 : Math.round(v));
  $('bal-de').textContent = about(de, 'DE'); $('bal-fr').textContent = about(fr, 'FR');
  $('bal-fill').style.width = (de / (de + fr + 0.01) * 100).toFixed(1) + '%';
  const b = $('banner');
  let txt = '';
  for (const s of SIDES) if (S.capLost[s] >= 0 && !S.over) {
    const c = capital(s);
    txt = c.name + ' ist gefallen. ' + NAME[s] + ' kapituliert in ' + Math.max(0, Math.ceil(S.opt.hold - (S.day - S.capLost[s]))) + ' Tagen.';
  }
  b.hidden = !txt; b.textContent = txt;
}

/* ---------- Befehlskarte ---------- */
function show(id, on) { $(id).hidden = !on; }
function refreshPanel() {
  document.body.classList.toggle('aim', !!(UI.draw || UI.air || UI.turn));
  const p = $('panel'), sel = UI.sel;
  if (!sel || !UI.started || !S) { p.hidden = true; return; }
  show('p-work', sel.kind === 'work'); p.dataset.kind = sel.kind;
  if (sel.kind === 'work') {
    show('p-out', false);
    const w = S.works.find(q => q.id === sel.id);
    if (!w) { UI.sel = null; p.hidden = true; return; }
    p.hidden = false; p.className = w.side.toLowerCase(); $('p-flag').className = 'flag ' + w.side.toLowerCase();
    $('p-title').textContent = WORKS[w.ty].name;
    $('p-tags').innerHTML = '<span>' + (w.left > 0 ? 'im Bau, ' + days(w.left) : 'fertig') + '</span>';
    $('w-info').textContent = 'Wirkung: ' + WORKS[w.ty].txt + '. Der Kreis zeigt, wie weit.';
    show('b-raze', controllable(w.side)); $('b-raze').textContent = 'Abreißen · bringt ' + Math.round(WORKS[w.ty].cost * 0.4);
    return;
  }
  if (sel.kind === 'army') {
    const a = findArmy(sel.id);
    if (!a) { UI.sel = null; p.hidden = true; return; }
    const mine = controllable(a.side);
    const path = [a.from, a.to].concat(a.path), dest = S.nodes[mine ? path[path.length - 1] : a.to];
    p.hidden = false; p.className = a.side.toLowerCase();
    $('p-flag').className = 'flag ' + a.side.toLowerCase();
    $('p-title').textContent = ADJN[a.side] + ' Armee';
    $('p-tags').innerHTML = '<span>' + (a.rout ? 'Auf dem Rückzug' : a.halt ? 'Wartet im Feld' : a.back ? 'Auf dem Rückweg' : 'Im Marsch') + '</span>' + (armySupplied(a) ? '' : '<span class="warn">Ohne Nachschub</span>');
    for (const id of ['p-air', 'p-para', 'p-build', 'p-agent', 'p-tabs', 'p-gen', 'p-goal']) show(id, false);
    p.dataset.own = '0'; show('p-unknown', false); show('p-units', true); show('p-send', mine && !a.rout); show('p-recruit', false); show('p-battle', false); show('p-army', true);
    if (send.node !== 'a' + a.id) resetSend('a' + a.id);
    const su = computeSend({ i: 'a' + a.id, g: a.u });
    $('p-units-h').textContent = mine && !a.rout ? 'Wen meinst du?' : 'Truppen';
    for (const t of TYPES) {
      const c = uShow(a.u[t]), r = $('s-' + t);
      r.hidden = !mine || a.rout; r.disabled = c < 1; r.max = Math.max(1, c); r.value = c < 1 ? 0 : uShow(su[t]);
      $('g-' + t).textContent = r.hidden || c < 1 ? c : uShow(su[t]) + ' / ' + c;
    }
    $('a-info').textContent = a.halt ? 'Die Armee steht im Feld und wartet. Lenk sie um oder ruf sie zurück.' : 'Ziel: ' + dest.name + (mine ? ', Ankunft in etwa ' + Math.max(1, Math.round(a.way ? (1 - a.t) * a.way.len / armySpeed(a) : pathDays(a.side, a.u, path, a.t))) + ' Tagen. ' + genText(a.u) : '.');
    show('b-way2', mine); $('b-way2').classList.toggle('on', !!UI.draw); show('b-reverse', mine && !a.rout && !a.back); show('b-push', mine && !a.back && !a.halt);
    show('b-turn', mine && !a.rout); $('b-turn').classList.toggle('on', !!UI.turn); show('b-halt', mine && !a.rout && !a.halt); show('a-del', mine && !a.rout && !a.back && !a.halt); show('p-out', false);
    $('b-reverse').textContent = 'Zurücklaufen';
    $('b-push').textContent = a.push ? 'Durchbruch: an' : 'Durchbruch: aus'; $('b-push').classList.toggle('on', !!a.push);
    return;
  }
  const n = S.nodes[sel.i], mine = controllable(n.owner), vis = VIS[n.i], cls = n.owner === 'N' ? 'n' : n.owner.toLowerCase();
  p.hidden = false; p.className = cls;
  $('p-flag').className = 'flag ' + cls;
  $('p-title').textContent = n.name;
  let tags = '';
  if (n.cap) tags += '<span class="good">Hauptstadt</span>';
  if (n.depot) tags += '<span class="good">Depot</span>';
  tags += '<span>+' + fmt1(n.owner === 'N' || !vis ? n.inc : cityIncome(n, n.owner)) + ' / Tag</span>';
  if (n.fort) tags += '<span class="good">Festung ' + 'III'.slice(0, n.fort) + '</span>';
  if (vis && n.ent > 0.05 && uTotal(n.g) > 0.05) tags += '<span>Eingegraben ' + Math.round(n.ent * 100) + ' %</span>';
  if (n.owner === 'N') tags += '<span>Neutral</span>';
  else if (!n.sup && vis) tags += '<span class="warn">Abgeschnitten</span>';
  if (n.siege) tags += '<span class="warn">Umkämpft</span>';
  if (vis && S.day < n.burnt) tags += '<span class="warn">Industrie brennt</span>';
  if (vis && S.day < n.rail) tags += '<span class="warn">Bahnhof zerstört</span>';
  if (mine && n.mines) tags += '<span class="good">Vermint</span>';
  $('p-tags').innerHTML = tags;
  show('p-unknown', !vis); show('p-units', vis); show('p-army', false);
  if (mine && send.node !== n.i) resetSend(n.i);
  const hasTroops = uTotal(n.g) > 0.05, u = computeSend(n);
  $('p-units-h').textContent = mine && hasTroops ? 'Wie viele sollen gehen?' : 'Truppen';
  for (const t of TYPES) {
    const c = uShow(n.g[t]), r = $('s-' + t);
    r.hidden = !mine; r.disabled = c < 1;
    if (mine) { r.max = Math.max(1, c); r.value = c < 1 ? 0 : uShow(u[t]); }
    $('g-' + t).textContent = mine && c > 0 ? uShow(u[t]) + ' / ' + c : c;
  }
  const out = mine ? movesHtml(n.owner, n.i) : [];
  show('p-out', out.length > 0); setHtml('out-list', out.join(''));
  show('p-send', mine && hasTroops);
  $('s-push').checked = send.push; $('b-way').classList.toggle('on', !!UI.draw); $('c-stance').value = n.stance; $('c-auto').value = n.auto;
  refreshCity(n, mine, vis); show('p-para', mine); show('p-build', mine);
  $('s-fast').checked = send.fast;
  show('p-recruit', mine);
  if (mine) {
    const ok = canRecruit(n), plan = S.phase === 'plan';
    $('p-rec-h').textContent = plan ? 'Neue Truppen (sofort da)' : 'Neue Truppen';
    for (const t of TYPES.concat(AIRT, 'para')) {
      const c = unitCost(n.owner, t), b = $('r-' + t);
      b.disabled = !ok || S.gold[n.owner] < c;
      b.querySelector('small').textContent = plan ? c : c + ' · ' + Math.max(1, Math.round(UNIT[t].time / trainRate(n))) + ' Tage';
    }
    let q = '';
    if (plan) q = 'Mit gedrückter Umschalttaste nimmst du gleich fünf.';
    else if (!n.sup) q = 'Ohne Nachschub kann hier niemand ausgebildet werden.';
    else if (n.siege) q = 'Die Stadt ist umkämpft. Die Ausbildung ruht.';
    else if (n.queue.length) q = 'In Ausbildung: ' + n.queue.map(x => UNIT[x.ty].short).join(', ') + '. Nächste Einheit in ' + Math.max(1, Math.ceil(n.queue[0].left / trainRate(n))) + ' Tagen.';
    else q = 'Bis zu sechs Aufträge. Mit gedrückter Umschalttaste nimmst du gleich fünf.';
    $('p-queue').textContent = q;
    const f = $('b-fort');
    if (n.fort >= 3) { f.textContent = 'Festung voll ausgebaut'; f.disabled = true; }
    else if (n.fortWork > 0) { f.textContent = 'Ausbau läuft, noch ' + Math.ceil(n.fortWork) + ' Tage'; f.disabled = true; }
    else { f.textContent = 'Festung ausbauen · ' + fortCost(n); f.disabled = !!n.siege || S.gold[n.owner] < fortCost(n); }
  }
  show('p-battle', !!n.siege && (vis || controllable(n.siege.side)));
  if (n.siege) {
    const s = n.siege, dm = defMult(n, s.u, siegeRiverFrac(s)), sa = uStr(s.u), sd = uStr(n.g);
    $('bb-a').style.width = (sa / (sa + sd * dm + 0.01) * 100).toFixed(1) + '%';
    $('bb-a').style.background = s.side === 'DE' ? 'var(--de)' : 'var(--fr)';
    $('bb-info').textContent = 'Angreifer ' + Math.round(sa) + ' gegen Verteidiger ' + Math.round(sd) + ', Deckung mal ' + fmt1(dm) + '.' + (mine ? ' Zum Räumen der Stadt einen Marschbefehl geben.' : '');
    show('b-retreat', controllable(s.side)); show('l-hold', controllable(s.side)); $('s-hold').checked = !!s.hold;
  }
}

/* ---------- Aufmarsch und Heeresliste ---------- */
function refreshPlan() {
  const on = UI.started && S.phase === 'plan' && $('start').hidden && !!UI.planSide && !watching();
  show('plan', on);
  if (!on) return;
  const side = UI.planSide, two = S.mode === '2p';
  $('plan').className = side.toLowerCase();
  $('pl-title').textContent = 'Vorbereitung ' + NAME[side];
  $('pl-text').textContent = 'Du hast noch ' + Math.floor(S.gold[side]) + ' Geld. Die Zeit steht still.';
  document.querySelectorAll('#pl-doc button').forEach(b => b.classList.toggle('on', b.dataset.doc === S.doc[side]));
  $('pl-doctxt').textContent = DOCS[S.doc[side]].txt;
  $('pl-war').textContent = !two ? 'Krieg erklären' : side === 'DE' ? 'Weiter: Frankreich stellt auf' : 'Krieg beginnen';
  show('pl-peace', S.mode === 'ai');
  $('pl-war').disabled = false;
  if (S.mode === 'net') {
    const rd = S.ready[side], en = other(side);
    $('pl-war').textContent = rd ? 'Warte auf ' + NAME[en] : 'Bereit zum Krieg'; $('pl-war').disabled = rd;
    $('pl-hint').textContent = !NET.seats[en] ? 'Noch führt niemand ' + NAME[en] + '. Lade jemanden ein.' : S.ready[en] ? 'Der Gegner ist bereit und wartet auf dich.' : 'Der Krieg beginnt, sobald beide bereit sind.';
    return;
  }
  $('pl-hint').textContent = two ? 'Geld, das du jetzt nicht ausgibst, bleibt dir im Krieg.'
    : 'Der Überfall gibt dir acht Tage lang 20 % mehr Kampfkraft. Im Frieden rüsten beide weiter, und der Gegner kann jederzeit selbst angreifen.';
}
function refreshArmy() {
  const el = $('army');
  if (el.hidden) return;
  if (!UI.started) { el.hidden = true; return; }
  const side = S.phase === 'plan' && UI.planSide ? UI.planSide : meSide() || 'DE', body = $('ar-body');
  body.textContent = '';
  const row = (name, v, warn, fn) => {
    const tr = document.createElement('tr');
    if (warn) tr.className = 'warn';
    for (const c of [name].concat(v.map(x => { const n = uShow(x); return n > 0 ? n : '·'; }))) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    tr.addEventListener('click', fn); body.appendChild(tr);
  };
  for (const n of S.nodes) if (n.owner === side) row(n.name, [n.g.inf, n.g.pz, n.g.art, n.air.jg, n.air.bo], !n.sup || !!n.siege, () => { cam.x = n.x; cam.y = n.y; clampCam(); select({ kind: 'node', i: n.i }); });
  for (const a of S.armies) if (a.side === side) row('→ ' + S.nodes[a.path.length ? a.path[a.path.length - 1] : a.to].name, [a.u.inf, a.u.pz, a.u.art, 0, 0], !armySupplied(a), () => { const p = armyPos(a); cam.x = p[0]; cam.y = p[1]; clampCam(); select({ kind: 'army', id: a.id }); });
}

/* ---------- Spielstand im Browser sichern ---------- */
const SAVE_KEY = 'rheinfront-save';
function saveGame() { if (S.mode === 'net') return; try { if (S.over) localStorage.removeItem(SAVE_KEY); else localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ohne Speicher weiterspielen */ } }
function loadSave() {
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === STATE_VERSION && d.nodes.length === NCITY ? d : null; } catch (e) { return null; }
}

/* ---------- Lagebericht ---------- */
function refreshLog() {
  if (!S || S.logN === logSeen) return;
  logSeen = S.logN;
  const el = $('log');
  el.textContent = '';
  for (const m of S.log.filter(x => !x.p || !meSide() || x.p === meSide()).slice(-5)) {
    const d = document.createElement('div');
    if (m.cls) d.className = m.cls;
    const b = document.createElement('b');
    b.textContent = 'Tag ' + m.d;
    d.appendChild(b); d.appendChild(document.createTextNode(m.txt));
    el.appendChild(d);
  }
}

/* ---------- Ereignisse aus der Simulation ---------- */
function nearVisible(x, y) {
  let best = 0, bd = 1e9;
  for (const n of S.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n.i; } }
  return VIS[best];
}
function processEvents() {
  const k = uiScale();
  while (EV.length) {
    const ev = EV.shift();
    if (ev.k === 'capture') {
      const n = S.nodes[ev.i];
      disp.from[ev.i] = ev.old; disp.owner[ev.i] = ev.side; disp.t[ev.i] = 0; terrDirty = true;
      burn[ev.i] = 14;
      fxAdd({ k: 'rg', x: n.x, y: n.y, r: 80, col: COL[ev.side], life: 1.4 });
      fxAdd({ k: 'fl', x: n.x, y: n.y - nodeR(n, k), side: ev.side, life: 3.2 });
      window.sfx(!meSide() || ev.side === meSide() ? 'capture' : 'lost');
    } else if (ev.k === 'loss') {
      if (nearVisible(ev.x, ev.y)) fxAdd({ k: 'tx', x: ev.x, y: ev.y - 10 * k, txt: '−' + ev.n, col: COL[ev.side] || COL.N, life: 1.4 });
    } else if (ev.k === 'recruit') {
      const n = S.nodes[ev.i];
      if (controllable(n.owner)) fxAdd({ k: 'tx', x: n.x, y: n.y - 16 * k, txt: '+1 ' + UNIT[ev.ty].short, col: INK, life: 1.3 });
    } else if (ev.k === 'fort') {
      const n = S.nodes[ev.i];
      if (VIS[ev.i]) fxAdd({ k: 'rg', x: n.x, y: n.y, r: 30, col: INK, life: 1 });
    } else if (ev.k === 'repelled') {
      const n = S.nodes[ev.i];
      if (VIS[ev.i]) fxAdd({ k: 'rg', x: n.x, y: n.y, r: 45, col: COL[n.owner], life: 1 });
    } else if (ev.k === 'assault') {
      if (meSide() && ev.side !== meSide() && S.nodes[ev.i].owner === meSide()) window.sfx('alarm');
    } else if (ev.k === 'war') {
      window.sfx('war');
      if (S.mode === 'ai' && ev.side !== S.me) { S.speed = 1; toast(NAME[ev.side] + ' erklärt den Krieg!'); refreshTop(); }
    } else if (ev.k === 'note') {
      if (!meSide() || ev.side === meSide()) toast(String(ev.txt));
    } else if (ev.k === 'bomb') {
      fxBombs(ev.x, ev.y, ev.n, k);
      if (ev.big) { fxExplosion(ev.x, ev.y, 34 * k); fxAdd({ k: 'rg', x: ev.x, y: ev.y, r: 130 * k, col: FIRE, life: 1.5 }); }
      if (ev.lost >= 0.5) fxAdd({ k: 'tx', x: ev.x, y: ev.y - 26 * k, txt: '−' + Math.max(1, Math.round(ev.lost)), col: COL[ev.side] || COL.N, life: 1.8 });
    } else if (ev.k === 'dogfight') {
      if (nearVisible(ev.x, ev.y)) fxAdd({ k: 'df', x: ev.x, y: ev.y, life: 2.4 });
    } else if (ev.k === 'recon') {
      if (!meSide() || ev.side === meSide()) fxAdd({ k: 'rg', x: ev.x, y: ev.y, r: 110, col: INK, life: 1.6 });
    } else if (['tech', 'launch', 'rocket', 'drop', 'shell', 'flak', 'mines', 'burn'].includes(ev.k)) { arsenalFx(ev, k);
    } else if (ev.k === 'corps') {
      const n = S.nodes[ev.i];
      if (VIS[ev.i]) fxAdd({ k: 'rg', x: n.x, y: n.y, r: 60, col: INK, life: 1.6 });
    }
  }
}

/* ---------- Start, Ende, Regeln ---------- */
function openStart(canResume) {
  $('start').hidden = false;
  $('b-resume').hidden = !canResume;
  $('b-start').textContent = canResume ? 'Neues Spiel' : 'Spiel starten';
  $('b-load').hidden = canResume || !loadSave();
  if (arms.open) closeArms();
  if (S && UI.started && !NET.on) S.paused = true;
}
function startGame(net, opt) {
  if (net !== true) { netLeave(); if (chosenMode === 'net') chosenMode = 'ai'; }
  audioInit();
  if (AC && AC.state === 'suspended') AC.resume();
  newGame(chosenMode, chosenDiff, chosenSide, opt || readOptions());
  FX.length = 0; EV.length = 0; CRATERS.length = 0; burn.fill(0); UI.sel = null; UI.order = null; UI.air = null; UI.draw = null; stopBuild(); if (tut.on) tutEnd(); UI.planSide = NET.on ? NET.role : chosenMode === 'ai' ? S.me : 'DE'; UI.started = true; send.push = false; resetSend(-1); endShown = false; logSeen = -1;
  syncDisp(); initialView();
  $('start').hidden = true; $('end').hidden = true;
  logMsg('Beide Seiten bereiten sich vor.', '');
  if (chosenMode === 'watch') { keepPeace(); toast('Du schaust zwei Computern zu.'); }
  refreshTop(); refreshPanel();
}
function showEnd() {
  endShown = true;
  const w = S.over.winner, me = meSide(), won = !!w && (!me || w === me);
  $('end-title').textContent = !w ? 'Frieden' : !me ? NAME[w] + ' siegt' : won ? 'Sieg' : 'Niederlage';
  $('end-text').textContent = (!w ? 'Am Tag ' + S.over.day + ' endet der Krieg ohne Sieger.' : S.over.quit ? NAME[other(w)] + ' gibt am Tag ' + S.over.day + ' auf.' : S.over.deal ? 'Friedensschluss am Tag ' + S.over.day + ': ' + NAME[w] + ' diktiert die Bedingungen.' : S.over.coup ? 'Am Tag ' + S.over.day + ' stürzt die Regierung von ' + NAME[other(w)] + '.' : NAME[other(w)] + ' kapituliert am Tag ' + S.over.day + '.') + ' ' + (!me || !w ? '' : won ? 'Deine Armeen haben den Krieg entschieden.' : NAME[w] + ' hat den Krieg gewonnen.');
  $('end-stats').textContent = 'Verluste: Deutschland ' + Math.round(S.lost.DE) + ' Einheiten und ' + Math.round(S.airLost.DE) + ' Flugzeuge, Frankreich ' + Math.round(S.lost.FR) + ' Einheiten und ' + Math.round(S.airLost.FR) + ' Flugzeuge.';
  saveGame();
  $('end').hidden = false;
  window.sfx(won ? 'capture' : 'lost');
}

$('choose').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  chosenMode = b.dataset.mode; chosenDiff = b.dataset.diff;
  $('choose').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
});
$('side').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { chosenSide = b.dataset.side; $('side').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); } });
$('b-start').addEventListener('click', () => startGame());
$('b-resume').addEventListener('click', () => { $('start').hidden = true; refreshTop(); });
$('b-load').addEventListener('click', () => { const d = loadSave(); if (d) { audioInit(); if (AC && AC.state === 'suspended') AC.resume(); netLeave(); adopt(d); } });
$('pl-doc').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { act(UI.planSide, 'doc', b.dataset.doc); refreshTop(); refreshPanel(); } });
$('pl-war').addEventListener('click', () => {
  UI.sel = null; UI.air = null;
  if (S.mode === 'net') act(UI.planSide, 'ready');
  else if (S.mode === '2p' && UI.planSide === 'DE') UI.planSide = 'FR'; else act(S.mode === '2p' ? null : S.me, 'war');
  refreshTop(); refreshPanel();
});
$('pl-peace').addEventListener('click', () => { act(S.me, 'peace'); refreshTop(); refreshPanel(); });
$('b-war').addEventListener('click', () => { act(S.me, 'war'); refreshTop(); refreshPanel(); });
$('b-army').addEventListener('click', () => { $('army').hidden = !$('army').hidden; refreshArmy(); });
$('ar-close').addEventListener('click', () => { $('army').hidden = true; });
$('air-mode').addEventListener('click', e => { const b = e.target.closest('button'); if (b && UI.sel) { act(S.nodes[UI.sel.i].owner, 'air', UI.sel.i, 'mode', b.dataset.am); refreshPanel(); } });
$('s-escort').addEventListener('change', e => { if (UI.sel) act(S.nodes[UI.sel.i].owner, 'air', UI.sel.i, 'escort', e.target.checked); });
$('s-fast').addEventListener('change', e => { send.fast = e.target.checked; });
$('s-push').addEventListener('change', e => { send.push = e.target.checked; });
$('s-hold').addEventListener('change', e => { const n = UI.sel && UI.sel.kind === 'node' ? S.nodes[UI.sel.i] : null; if (n && n.siege) act(n.siege.side, 'hold', n.i, e.target.checked); });
$('b-push').addEventListener('click', () => { const a = UI.sel && UI.sel.kind === 'army' ? findArmy(UI.sel.id) : null; if (a && controllable(a.side)) { act(a.side, 'push', a.id, !a.push); refreshPanel(); } });
$('b-again').addEventListener('click', () => { $('end').hidden = true; if (NET.on) netExit(); else openStart(false); });
$('b-view').addEventListener('click', () => { $('end').hidden = true; });
$('b-new').addEventListener('click', () => openStart(UI.started && !S.over));
$('b-sound').addEventListener('click', () => {
  soundOn = !soundOn;
  $('b-sound').textContent = soundOn ? 'Ton an' : 'Ton aus';
  if (soundOn) { audioInit(); if (AC && AC.state === 'suspended') AC.resume(); }
});
$('sp-0').addEventListener('click', () => setSpeed(0));
for (const v of [1, 2, 4]) $('sp-' + v).addEventListener('click', () => setSpeed(v));
$('p-close').addEventListener('click', () => select(null));
document.querySelectorAll('.frac button').forEach(b => b.addEventListener('click', () => {
  const q = UI.sel && UI.sel.kind === 'army' && findArmy(UI.sel.id), n = UI.sel && UI.sel.kind === 'node' ? S.nodes[UI.sel.i] : q ? { g: q.u } : null, f = parseFloat(b.dataset.f);
  if (!n) return;
  for (const t of TYPES) send.sel[t] = f >= 1 ? null : Math.round(uShow(n.g[t]) * f);
  refreshPanel();
}));
for (const t of TYPES) {
  $('s-' + t).addEventListener('input', e => { const v = +e.target.value; send.sel[t] = v >= +e.target.max ? null : v; refreshPanel(); });
}
for (const t of TYPES.concat(AIRT, 'para')) {
  $('r-' + t).addEventListener('click', e => {
    const sel = UI.sel;
    if (!sel || sel.kind !== 'node') return;
    const n = S.nodes[sel.i];
    if (!controllable(n.owner)) return;
    if (!act(n.owner, 'recruit', n.i, t, e.shiftKey ? 5 : 1) && ERR) toast(ERR);
    refreshPanel(); refreshTop();
  });
}
$('b-fort').addEventListener('click', () => {
  const sel = UI.sel;
  if (sel && sel.kind === 'node' && controllable(S.nodes[sel.i].owner)) { act(S.nodes[sel.i].owner, 'fort', sel.i); refreshPanel(); refreshTop(); }
});
$('b-retreat').addEventListener('click', () => {
  const sel = UI.sel;
  if (sel && sel.kind === 'node') { const n = S.nodes[sel.i]; if (n.siege && controllable(n.siege.side)) { act(n.siege.side, 'retreat', n.i); refreshPanel(); } }
});
$('b-reverse').addEventListener('click', () => {
  const a = UI.sel && UI.sel.kind === 'army' ? findArmy(UI.sel.id) : null;
  if (a && controllable(a.side)) callBack(a.side, 'army', a.id, armyPart(a));
});
window.addEventListener('keydown', e => {
  if (!UI.started || !$('start').hidden || (e.target.tagName === 'INPUT' && e.code !== 'Escape')) return;
  if (!$('help').hidden) { if (e.key === 'Escape') $('help').hidden = true; return; }
  if (!$('net').hidden) { if (e.key === 'Escape') $('net').hidden = true; return; }
  if (arms.open) { if (e.key === 'Escape') closeArms(); return; }
  if (e.key === 'r' || e.key === 'R') { openArms(); return; }
  if (e.code === 'Space') { e.preventDefault(); if (e.target.blur) e.target.blur(); if (S.phase !== 'plan') setSpeed(0); }
  else if (e.key === '1') setSpeed(1);
  else if (e.key === '2') setSpeed(2);
  else if (e.key === '3' || e.key === '4') setSpeed(4);
  else if (e.key === 'Delete') { if (UI.sel && UI.sel.kind === 'army') $('b-reverse').click(); }
  else if (e.key === 'Escape') { if (UI.draw || UI.turn) { UI.draw = null; UI.turn = null; refreshPanel(); } else if (UI.build) stopBuild(); else if (UI.air) { UI.air = null; refreshPanel(); } else select(null); }
});
window.addEventListener('resize', resize);
/* Beim Schließen oder Neuladen den letzten Stand sichern, auf dem Handy auch beim Wechsel der App */
function saveLast() { if (UI.started && S && !S.over && !tut.on) saveGame(); }
window.addEventListener('pagehide', saveLast);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveLast(); });
/* Fenster beginnen immer unter der Kopfleiste, auch wenn sie umbricht */
function topHeight() { document.documentElement.style.setProperty('--top', $('top').offsetHeight + 'px'); }
topHeight();
if (window.ResizeObserver) new ResizeObserver(topHeight).observe($('top'));

/* ---------- Spielschleife ---------- */
let lastT = performance.now(), uiT = 0;
function frame(now) {
  const dt = Math.min(0.06, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  if (S && UI.started && isClient()) netDrift(dt);
  else if (S && UI.started && !S.paused && !S.over) {
    let days = dt * S.speed / SEC_PER_DAY;
    while (days > 1e-6) { const d = Math.min(0.1, days); simStep(d); days -= d; }
  }
  if (S) {
    collectEvents();
    processEvents();
    drawFrame(now, dt);
    uiT += dt;
    if (uiT > 0.2) { uiT = 0; refreshTop(); refreshPanel(); refreshLog(); if (UI.started && !S.over && Math.floor(S.day / 3) !== savedDay) { savedDay = Math.floor(S.day / 3); saveGame(); } }
    if (S.over && !endShown && UI.started) showEnd();
  }
  requestAnimationFrame(frame);
}

/* Der Spielstand übersteht eine neue Version der Seite */
function adopt(data) {
  S = data; S.paused = true; UI.started = true; UI.sel = null; UI.air = null; endShown = !!S.over; logSeen = -1;
  chosenMode = S.mode; chosenDiff = S.diff; chosenSide = S.me; UI.planSide = S.mode === 'ai' ? S.me : 'DE';
  $('start').hidden = true;
  syncDisp(); initialView(); refreshTop(); refreshPanel();
}
function boot(data) {
  resize();
  if (data && data.v === STATE_VERSION && Array.isArray(data.nodes) && data.nodes.length === NCITY) adopt(data);
  else { newGame('ai', 'hard'); syncDisp(); initialView(); refreshTop(); $('b-load').hidden = !loadSave(); }
  requestAnimationFrame(frame);
}
bindCabinet();
bindNet();
bindOffice();
bindGuide();
bindTutorial();
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => (UI.started && S && !NET.on ? S : {}));
if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
bindLink();
