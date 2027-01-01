'use strict';
/* Sichtbare Truppen: Soldaten, Panzer, Geschütze, Flugzeuge, dazu Brände, Krater und Wetter. Wird vor render.js geladen. */

const SKIN = {
  DE: { a: '#d9c07a', b: '#8a7434', c: '#3a3014' },
  FR: { a: '#a9c4f7', b: '#4a6fbd', c: '#182a52' },
  N:  { a: '#c3ccd2', b: '#7b8790', c: '#2c343a' },
};
const TAU = Math.PI * 2;
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

/* Alle Figuren stehen mit den Füßen auf y und blicken nach dir (1 = Osten, -1 = Westen) */
function drawSoldier(x, y, k, side, dir, phase, walking, firing) {
  const s = SKIN[side], h = 9 * k, st = walking ? Math.sin(phase) * 1.9 * k : 1.1 * k;
  cx.lineCap = 'round';
  cx.strokeStyle = s.c; cx.lineWidth = 1.3 * k;
  cx.beginPath();
  cx.moveTo(x, y - h * 0.42); cx.lineTo(x + st, y);
  cx.moveTo(x, y - h * 0.42); cx.lineTo(x - st, y); cx.stroke();
  cx.strokeStyle = s.a; cx.lineWidth = 2.3 * k;
  cx.beginPath(); cx.moveTo(x, y - h * 0.42); cx.lineTo(x + dir * 0.3 * k, y - h * 0.74); cx.stroke();
  cx.fillStyle = s.b;
  cx.beginPath(); cx.arc(x + dir * 0.4 * k, y - h * 0.92, 1.45 * k, 0, TAU); cx.fill();
  cx.strokeStyle = '#0b0f12'; cx.lineWidth = 0.8 * k;
  const gy = y - h * 0.62;
  cx.beginPath();
  if (firing) { cx.moveTo(x - dir * k, gy); cx.lineTo(x + dir * 4.6 * k, gy - 0.3 * k); }
  else { cx.moveTo(x - dir * 1.6 * k, gy + 1.6 * k); cx.lineTo(x + dir * 2 * k, gy - 2.8 * k); }
  cx.stroke();
  if (firing && Math.random() < 0.05) flash(x + dir * 5.4 * k, gy - 0.3 * k, 1.5 * k);
}
function drawTank(x, y, k, side, dir, phase, walking, firing) {
  const s = SKIN[side], w = 15 * k, h = 3.6 * k, bob = walking ? Math.sin(phase * 1.7) * 0.3 * k : 0;
  /* Ketten */
  cx.fillStyle = '#0d1114';
  cx.beginPath(); cx.moveTo(x - w * 0.5, y - h * 0.7); cx.lineTo(x - w * 0.38, y); cx.lineTo(x + w * 0.38, y); cx.lineTo(x + w * 0.5, y - h * 0.7);
  cx.lineTo(x + w * 0.42, y - h); cx.lineTo(x - w * 0.42, y - h); cx.closePath(); cx.fill();
  cx.fillStyle = s.b;
  for (let i = -2; i <= 2; i++) { cx.beginPath(); cx.arc(x + i * w * 0.16, y - h * 0.42, 1.05 * k, 0, TAU); cx.fill(); }
  /* Wanne und Turm */
  const yb = y + bob;
  cx.fillStyle = s.a; cx.strokeStyle = s.c; cx.lineWidth = 0.7 * k;
  cx.beginPath(); cx.moveTo(x - dir * w * 0.46, yb - h); cx.lineTo(x - dir * w * 0.4, yb - h * 1.75); cx.lineTo(x + dir * w * 0.3, yb - h * 1.75); cx.lineTo(x + dir * w * 0.48, yb - h); cx.closePath(); cx.fill(); cx.stroke();
  cx.strokeStyle = s.c; cx.lineWidth = 1.5 * k; cx.lineCap = 'butt';
  cx.beginPath(); cx.moveTo(x + dir * w * 0.12, yb - h * 2.2); cx.lineTo(x + dir * w * 0.72, yb - h * 2.35); cx.stroke();
  cx.fillStyle = s.b; cx.lineWidth = 0.7 * k;
  cx.beginPath(); cx.moveTo(x - dir * w * 0.24, yb - h * 1.75); cx.lineTo(x - dir * w * 0.18, yb - h * 2.6); cx.lineTo(x + dir * w * 0.12, yb - h * 2.6); cx.lineTo(x + dir * w * 0.2, yb - h * 1.75); cx.closePath(); cx.fill(); cx.stroke();
  if (firing && Math.random() < 0.02) flash(x + dir * w * 0.8, yb - h * 2.38, 3.6 * k);
}
function drawGun(x, y, k, side, dir, phase, walking, firing) {
  const s = SKIN[side], up = walking ? 0.12 : 0.55;
  cx.lineCap = 'round'; cx.strokeStyle = s.b; cx.lineWidth = 1.4 * k;
  cx.beginPath(); cx.moveTo(x, y - 2.6 * k); cx.lineTo(x - dir * 6 * k, y - 0.4 * k); cx.stroke();
  cx.strokeStyle = s.a; cx.lineWidth = 1.9 * k;
  const ex = x + dir * Math.cos(up) * 8.5 * k, ey = y - 3.6 * k - Math.sin(up) * 8.5 * k;
  cx.beginPath(); cx.moveTo(x - dir * 1.5 * k, y - 3 * k); cx.lineTo(ex, ey); cx.stroke();
  cx.fillStyle = s.c; cx.strokeStyle = s.a; cx.lineWidth = 0.8 * k;
  cx.beginPath(); cx.arc(x, y - 2.4 * k, 2.4 * k, 0, TAU); cx.fill(); cx.stroke();
  if (firing && Math.random() < 0.025) flash(ex, ey, 4 * k);
}
function flash(x, y, r) {
  cx.fillStyle = 'rgba(255,196,110,.75)'; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill();
  cx.fillStyle = '#fff4d8'; cx.beginPath(); cx.arc(x, y, r * 0.5, 0, TAU); cx.fill();
}
/* Eine Figur steht für etwa drei Einheiten Infanterie oder zwei Panzer oder Geschütze */
function figures(u, maxInf) {
  return { inf: Math.min(maxInf, Math.ceil((u.inf - 0.05) / 3)), pz: Math.min(5, Math.ceil((u.pz - 0.05) / 2)), art: Math.min(4, Math.ceil((u.art - 0.05) / 2)) };
}

/* Marschkolonne: Panzer voran, Infanterie in zwei Reihen, Geschütze am Schluss. behind = bereits zurückgelegte Strecke */
function drawColumn(x, y, dx, dy, side, u, k, now, behind, seed) {
  const f = figures(u, 14), dir = dx >= 0 ? 1 : -1, items = [];
  let d = 0;
  for (let i = 0; i < f.pz; i++) { items.push([d, 0, 't']); d += 23; }
  for (let i = 0; i < f.inf; i++) { items.push([d, i % 2 ? 3.6 : -3.6, 's']); d += i % 2 ? 8 : 2; }
  if (f.inf) d += 6;
  for (let i = 0; i < f.art; i++) { items.push([d, 0, 'g']); d += 21; }
  const pts = [];
  for (const it of items) {
    if (it[0] * k > behind + 4 * k) continue; // der Rest ist noch in der Stadt
    pts.push([x - dx * it[0] * k - dy * it[1] * k, y - dy * it[0] * k + dx * it[1] * k * 0.8 + 3 * k, it[2], it[0]]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  for (const p of pts) (p[2] === 't' ? drawTank : p[2] === 'g' ? drawGun : drawSoldier)(p[0], p[1], k * 1.3, side, dir, now / 95 + p[3] + seed, true, false);
}
/* Gefechtslinie quer zur Angriffsrichtung: Infanterie vorn, Panzer dahinter, Artillerie hinten */
function drawLine(x, y, tx, ty, side, u, k, now, firing) {
  const f = figures(u, 9), l = Math.hypot(tx - x, ty - y) || 1, dx = (tx - x) / l, dy = (ty - y) / l, dir = dx >= 0 ? 1 : -1, pts = [];
  const row = (n, back, gap, kind) => {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * gap, j = Math.sin(now / 420 + i * 2.1) * (firing ? 1.2 : 0.2);
      pts.push([x - dx * (back - j) * k - dy * o * k, y - dy * (back - j) * k + dx * o * k + 4 * k, kind, i]);
    }
  };
  row(f.inf, 0, 7, 's'); row(f.pz, 14, 19, 't'); row(f.art, 30, 17, 'g');
  pts.sort((a, b) => a[1] - b[1]);
  for (const p of pts) (p[2] === 't' ? drawTank : p[2] === 'g' ? drawGun : drawSoldier)(p[0], p[1], k * 1.3, side, dir, now / 200 + p[3], false, firing);
}
/* Besatzung unter der Stärkemarke */
function drawGarrison(x, y, side, u, k, face) {
  const f = figures(u, 5), items = [];
  for (let i = 0; i < Math.min(2, f.pz); i++) items.push(['t', 16]);
  for (let i = 0; i < f.inf; i++) items.push(['s', 5.5]);
  for (let i = 0; i < Math.min(1, f.art); i++) items.push(['g', 14]);
  let w = 0;
  for (const it of items) w += it[1];
  const sc = Math.min(1.3, 78 / Math.max(1, w));
  let px = x - w * sc * k / 2;
  for (const it of items) {
    const c = px + it[1] * sc * k / 2;
    (it[0] === 't' ? drawTank : it[0] === 'g' ? drawGun : drawSoldier)(c, y, k * sc, side, face, 0, false, false);
    px += it[1] * sc * k;
  }
}

/* ---------- Flugzeuge ---------- */
function drawPlane(x, y, ang, k, side, kind, shadow) {
  const s = SKIN[side], b = kind === 'bo', z = k * (b ? 1.25 : 0.9);
  cx.save(); cx.translate(x, y); cx.rotate(ang); cx.scale(z, z);
  cx.beginPath();
  cx.moveTo(8, 0); cx.lineTo(5.5, 1.3); cx.lineTo(2.6, 1.5);
  if (b) { cx.lineTo(0.6, 11); cx.lineTo(-1.8, 11); } else { cx.lineTo(1.4, 8); cx.lineTo(-1.2, 8); }
  cx.lineTo(-1.4, 1.4); cx.lineTo(-6, 0.8); cx.lineTo(-7, 3.6); cx.lineTo(-8.4, 3.6); cx.lineTo(-8, 0);
  cx.lineTo(-8.4, -3.6); cx.lineTo(-7, -3.6); cx.lineTo(-6, -0.8); cx.lineTo(-1.4, -1.4);
  if (b) { cx.lineTo(-1.8, -11); cx.lineTo(0.6, -11); } else { cx.lineTo(-1.2, -8); cx.lineTo(1.4, -8); }
  cx.lineTo(2.6, -1.5); cx.lineTo(5.5, -1.3); cx.closePath();
  if (shadow) { cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fill(); cx.restore(); return; }
  cx.fillStyle = s.a; cx.fill(); cx.strokeStyle = s.c; cx.lineWidth = 0.8; cx.stroke();
  if (b) { cx.fillStyle = s.c; cx.fillRect(0.6, 4, 3.2, 1.6); cx.fillRect(0.6, -5.6, 3.2, 1.6); }
  cx.fillStyle = s.b; cx.beginPath(); cx.arc(3.4, 0, 1.1, 0, TAU); cx.fill();
  cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 0.6; // Propellerkreis
  if (b) { cx.beginPath(); cx.moveTo(4.4, 2.4); cx.lineTo(4.4, 7); cx.moveTo(4.4, -2.4); cx.lineTo(4.4, -7); cx.stroke(); }
  else { cx.beginPath(); cx.moveTo(8.3, -2.4); cx.lineTo(8.3, 2.4); cx.stroke(); }
  cx.restore();
}
function flightPos(f, t) {
  const home = S.nodes[f.base], out = t <= 1, u = clamp(out ? t : 2 - t, 0, 1);
  const bx = out ? f.x0 : home.x, by = out ? f.y0 : home.y;
  const dx = f.tx - bx, dy = f.ty - by, l = Math.hypot(dx, dy) || 1, side = (out ? 1 : -1) * Math.sin(Math.PI * u) * Math.min(26, l * 0.14);
  return [bx + dx * u - dy / l * side, by + dy * u + dx / l * side];
}
function drawFlight(f, k) {
  if (f.kind === 'rocket') { drawRocket(f, k); return; }
  const p = flightPos(f, f.t), q = flightPos(f, f.t + 0.02), ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const ca = Math.cos(ang), sa = Math.sin(ang), list = [];
  const nb = Math.min(5, Math.ceil(f.bo - 0.05) + (f.kind === 'drop' ? Math.max(1, Math.ceil((f.pa || 0) / 3)) : 0)), nj = Math.min(5, Math.ceil(f.jg - 0.05));
  for (let i = 0; i < nb; i++) { const r = Math.ceil(i / 2), s = i % 2 ? 1 : -1; list.push([-r * 14, s * r * 15, 'bo']); }
  for (let i = 0; i < nj; i++) { const r = Math.floor(i / 2) + 1, s = i % 2 ? 1 : -1; list.push(nb ? [14 - r * 9, s * (14 + r * 14), 'jg'] : [-Math.ceil(i / 2) * 11, s * Math.ceil(i / 2) * 11, 'jg']); }
  const at = o => [p[0] + (o[0] * ca - o[1] * sa) * k, p[1] + (o[0] * sa + o[1] * ca) * k];
  for (const o of list) { const a = at(o); drawPlane(a[0] + 9 * k, a[1] + 15 * k, ang, k, f.side, o[2], true); }
  for (const o of list) { const a = at(o); drawPlane(a[0], a[1], ang, k, f.side, o[2], false); }
}
/* Flugplatz: Maschine und Bestand links neben der Stärkemarke. Blass = in Wartung */
function drawAirfield(n, x, y, k) {
  const tot = Math.ceil(n.air.jg - 0.05) + Math.ceil(n.air.bo - 0.05);
  if (tot < 1) return;
  cx.globalAlpha = airReady(n) ? 1 : 0.5;
  drawPlane(x - 8 * k, y, -Math.PI / 2, k * 0.72, n.owner, n.air.bo > 0.5 ? 'bo' : 'jg', false);
  label(String(tot), x - 22 * k, y, 10.5 * k, INK, 700);
  cx.globalAlpha = 1;
}

/* ---------- Krater und Brände ---------- */
const CRATERS = [], burn = new Float32Array(NCITY);
function addCrater(x, y, r) { CRATERS.push([x, y, r]); if (CRATERS.length > 260) CRATERS.shift(); }
function drawCraters() {
  for (const c of CRATERS) {
    cx.fillStyle = 'rgba(6,9,11,.34)'; cx.beginPath(); cx.ellipse(c[0], c[1], c[2], c[2] * 0.7, 0, 0, TAU); cx.fill();
  }
}
function burnCities(dt, k) {
  for (const n of S.nodes) {
    if (S.day < n.burnt) burn[n.i] = Math.max(burn[n.i], 1);
    if (n.siege) burn[n.i] = Math.max(burn[n.i], 6);
    if (burn[n.i] <= 0) continue;
    burn[n.i] -= dt;
    if (Math.random() < dt * 5) fxAdd({ k: 'sm', x: n.x + (Math.random() - 0.5) * 12 * k, y: n.y - 2 * k, vx: 5 + Math.random() * 4, vy: -12 - Math.random() * 7, r: (3 + Math.random() * 3) * k, life: 2.2 });
    if (Math.random() < dt * 7) fxAdd({ k: 'ex', x: n.x + (Math.random() - 0.5) * 12 * k, y: n.y + (Math.random() - 0.5) * 6 * k, r: 1.8 * k, life: 0.3 });
  }
}
function fxBombs(x, y, n, k) {
  const c = Math.min(16, 5 + Math.round(n * 2.5));
  for (let i = 0; i < c; i++) fxAdd({ k: 'bm', x2: x + (Math.random() - 0.5) * 48 * k, y2: y + (Math.random() - 0.5) * 32 * k, r: (6 + Math.random() * 5) * k, life: 0.15 + i * 0.09 });
}
function drawDogfight(p, a, k) {
  const t = (1 - a) * 9;
  for (let i = 0; i < 4; i++) {
    const ang = t * (i % 2 ? 1 : -1) + i * 1.57, r = (15 + 5 * Math.sin(t + i)) * k;
    const x = p.x + Math.cos(ang) * r, y = p.y - 18 * k + Math.sin(ang) * r * 0.7;
    drawPlane(x, y, ang + (i % 2 ? 1.57 : -1.57), k * 0.85, i % 2 ? 'DE' : 'FR', 'jg', false);
    if (Math.random() < 0.3) { cx.strokeStyle = '#ffe2a8'; cx.lineWidth = 0.8 * k; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(p.x + (Math.random() - 0.5) * 20 * k, p.y - 18 * k); cx.stroke(); }
  }
}

/* ---------- Wetter, in Bildschirmkoordinaten ---------- */
let wMix = 0, wKind = 'klar';
function drawWeather(now, dt) {
  const bad = S.weather !== 'klar';
  if (bad) wKind = S.weather;
  wMix = clamp(wMix + (bad ? dt : -dt) * 0.6, 0, 1);
  if (wMix <= 0.01) return;
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.fillStyle = wKind === 'regen' ? 'rgba(10,20,30,' + 0.3 * wMix + ')' : 'rgba(205,220,235,' + 0.12 * wMix + ')';
  cx.fillRect(0, 0, VW, VH);
  if (REDUCED) return;
  if (wKind === 'regen') {
    cx.strokeStyle = 'rgba(170,200,225,' + 0.28 * wMix + ')'; cx.lineWidth = 1; cx.beginPath();
    for (let i = 0; i < 170; i++) {
      const y = (hash(i) * VH + now * (0.75 + hash(i + 9) * 0.4)) % (VH + 40) - 20, x = (hash(i + 500) * (VW + 200) - y * 0.18 + VW) % (VW + 60) - 30;
      cx.moveTo(x, y); cx.lineTo(x - 3, y + 15);
    }
    cx.stroke();
  } else {
    cx.fillStyle = 'rgba(240,246,252,' + 0.65 * wMix + ')';
    for (let i = 0; i < 150; i++) {
      const y = (hash(i) * VH + now * (0.03 + hash(i + 9) * 0.04)) % (VH + 10), x = hash(i + 500) * VW + Math.sin(now / 900 + i) * 14;
      cx.fillRect(x, y, 1.4 + hash(i + 3) * 1.4, 1.4 + hash(i + 3) * 1.4);
    }
  }
}

/* Reichweite und mögliche Ziele, solange ein Luftbefehl offen ist */
function drawAirOverlay(now, k) {
  if (!UI.air) return;
  const b = S.nodes[UI.air.base], kind = UI.air.kind;
  if (kind !== 'shell') {
    cx.fillStyle = 'rgba(236,230,214,.05)'; cx.beginPath(); cx.arc(b.x, b.y, orderRange(b, kind), 0, TAU); cx.fill();
    cx.strokeStyle = 'rgba(236,230,214,.6)'; cx.lineWidth = 1.5 * k; cx.setLineDash([8 * k, 6 * k]); cx.lineDashOffset = -now / 60 * k; cx.stroke();
  }
  for (const n of S.nodes) {
    if (!orderTarget(b, n, kind)) continue;
    cx.strokeStyle = kind === 'recon' || kind === 'move' ? INK : FIRE; cx.lineWidth = 1.6 * k; cx.setLineDash([4 * k, 4 * k]);
    cx.beginPath(); cx.arc(n.x, n.y, nodeR(n, k) + 17 * k, 0, TAU); cx.stroke();
  }
  cx.setLineDash([]);
}
