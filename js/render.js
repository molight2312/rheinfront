'use strict';
/* Zeichnen: Lagekarte, Gebiete und Frontlinie, Städte, Armeen, Gefechtseffekte. */

const COL = { DE: '#e2b33f', FR: '#5a8cf0', N: '#9aa7b1' };
const RGB = { DE: [226, 179, 63], FR: [90, 140, 240], N: [160, 172, 182] };
const INK = '#ece6d6', DARK = '#0a1117', SEA = '#0c1820', LAND = '#17212a', HOME = '#1d2932', FIRE = '#ff7a59';
const FONT_C = '"Barlow Condensed", "Arial Narrow", sans-serif';
function rgba(side, a) { const c = RGB[side]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

const cv = document.getElementById('map');
const cx = cv.getContext('2d');
let VW = 0, VH = 0, DPR = 1;
const cam = { x: WORLD_W / 2, y: WORLD_H / 2, z: 1 };
/* Was die Bedienung gerade zeigt: Auswahl, Zeiger, geplanter Marschweg */
const UI = { sel: null, hover: null, order: null, started: false, viewAll: false, planSide: 'DE', air: null, draw: null, build: null, mouse: null, ping: -1 };
let VIS = new Array(NCITY).fill(true);
const FX = [];

function minZoom() { return Math.min(VW / WORLD_W, VH / WORLD_H) * 0.96; }
function clampCam() {
  cam.z = clamp(cam.z, minZoom(), 4);
  cam.x = clamp(cam.x, 0, WORLD_W); cam.y = clamp(cam.y, 0, WORLD_H);
}
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  VW = cv.clientWidth; VH = cv.clientHeight;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  clampCam();
}
function initialView() {
  const c = P(7.3, 49.7);
  cam.x = c[0]; cam.y = c[1];
  cam.z = Math.max(minZoom(), Math.min(VW / 1150, VH / 700));
  clampCam();
}
function s2w(sx, sy) { return [(sx - VW / 2) / cam.z + cam.x, (sy - VH / 2) / cam.z + cam.y]; }
function uiScale() { return clamp((1 + Math.max(0, cam.z - 1.2) * 0.38) / cam.z, 0.5, 1.7); } // Figuren wachsen beim Heranzoomen mit

/* ---------- Gebiete und Frontlinie ---------- */
const terr = document.createElement('canvas');
terr.width = GW; terr.height = GH;
const tcx = terr.getContext('2d');
const timg = tcx.createImageData(GW, GH);
const cellOwner = new Uint8Array(GW * GH);
const CODE = { DE: 1, FR: 2, N: 3 };
const disp = { owner: new Array(NCITY), from: new Array(NCITY), t: new Float32Array(NCITY) };
let frontPath = null, terrDirty = true;

function syncDisp() {
  for (let i = 0; i < NCITY; i++) { disp.owner[i] = S.nodes[i].owner; disp.from[i] = S.nodes[i].owner; disp.t[i] = 1; }
  terrDirty = true;
}
function renderTerritory() {
  const d = timg.data;
  for (let c = 0; c < GW * GH; c++) {
    const h = cellHome[c];
    if (h < 0) { d[c * 4 + 3] = 0; cellOwner[c] = 0; continue; }
    const o = (disp.t[h] < 1 && cellDist[c] > disp.t[h] * (homeRadius[h] + 10)) ? disp.from[h] : disp.owner[h];
    const rgb = RGB[o];
    d[c * 4] = rgb[0]; d[c * 4 + 1] = rgb[1]; d[c * 4 + 2] = rgb[2]; d[c * 4 + 3] = o === 'N' ? 24 : 78;
    cellOwner[c] = CODE[o];
  }
  tcx.putImageData(timg, 0, 0);
  /* Frontlinie: Marching Squares zwischen deutschen und französischen Zellen */
  const p = new Path2D();
  const seg = (x1, y1, x2, y2) => { p.moveTo(x1, y1); p.lineTo(x2, y2); };
  for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW - 1; x++) {
    const a = cellOwner[y * GW + x], b = cellOwner[y * GW + x + 1], c = cellOwner[(y + 1) * GW + x + 1], dd = cellOwner[(y + 1) * GW + x];
    if (a === b && b === c && c === dd) continue;
    if (a < 1 || a > 2 || b < 1 || b > 2 || c < 1 || c > 2 || dd < 1 || dd > 2) continue;
    const idx = (a === 1 ? 8 : 0) | (b === 1 ? 4 : 0) | (c === 1 ? 2 : 0) | (dd === 1 ? 1 : 0);
    const tx = (x + 1) * CELL, ty = (y + 0.5) * CELL, rx = (x + 1.5) * CELL, ry = (y + 1) * CELL;
    const bx = (x + 1) * CELL, by = (y + 1.5) * CELL, lx = (x + 0.5) * CELL, ly = (y + 1) * CELL;
    switch (idx) {
      case 1: case 14: seg(lx, ly, bx, by); break;
      case 2: case 13: seg(bx, by, rx, ry); break;
      case 3: case 12: seg(lx, ly, rx, ry); break;
      case 4: case 11: seg(tx, ty, rx, ry); break;
      case 6: case 9: seg(tx, ty, bx, by); break;
      case 7: case 8: seg(lx, ly, tx, ty); break;
      case 5: seg(lx, ly, tx, ty); seg(bx, by, rx, ry); break;
      case 10: seg(tx, ty, rx, ry); seg(lx, ly, bx, by); break;
    }
  }
  frontPath = p;
  terrDirty = false;
}

/* ---------- Sichtbarkeit (Nebel des Krieges) ---------- */
function computeVis() {
  const all = UI.viewAll || !S || !meSide() || !!S.over;
  return all ? new Array(NCITY).fill(true) : visFor(meSide());
}

/* ---------- Hilfen ---------- */
function polyPath(p) {
  cx.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length; i++) cx.lineTo(p[i][0], p[i][1]);
  cx.closePath();
}
function rrect(x, y, w, h, r) {
  cx.beginPath();
  cx.moveTo(x + r, y); cx.lineTo(x + w - r, y); cx.quadraticCurveTo(x + w, y, x + w, y + r);
  cx.lineTo(x + w, y + h - r); cx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  cx.lineTo(x + r, y + h); cx.quadraticCurveTo(x, y + h, x, y + h - r);
  cx.lineTo(x, y + r); cx.quadraticCurveTo(x, y, x + r, y); cx.closePath();
}
function label(txt, x, y, size, color, weight, align) {
  cx.font = (weight || 600) + ' ' + size + 'px ' + FONT_C;
  cx.textAlign = align || 'center'; cx.textBaseline = 'middle';
  cx.lineWidth = size * 0.28; cx.strokeStyle = 'rgba(8,14,19,.9)'; cx.lineJoin = 'round';
  cx.strokeText(txt, x, y); cx.fillStyle = color; cx.fillText(txt, x, y);
}
function drawFlag(x, y, w, h, side) {
  if (side === 'DE') {
    cx.fillStyle = '#14161a'; cx.fillRect(x, y, w, h / 3);
    cx.fillStyle = '#d8262c'; cx.fillRect(x, y + h / 3, w, h / 3);
    cx.fillStyle = '#f3c63a'; cx.fillRect(x, y + h * 2 / 3, w, h / 3);
  } else if (side === 'FR') {
    cx.fillStyle = '#1f4fb0'; cx.fillRect(x, y, w / 3, h);
    cx.fillStyle = '#f4f1ea'; cx.fillRect(x + w / 3, y, w / 3, h);
    cx.fillStyle = '#e03a3e'; cx.fillRect(x + w * 2 / 3, y, w / 3, h);
  } else { cx.fillStyle = COL.N; cx.fillRect(x, y, w, h); }
  cx.strokeStyle = DARK; cx.lineWidth = h * 0.08; cx.strokeRect(x, y, w, h);
}
/* Taktisches Zeichen: Kreuz = Infanterie, Oval = Panzer, Punkt = Artillerie */
function drawUnitBox(x, y, side, u, k) {
  const w = 24 * k, h = 15 * k;
  rrect(x - w / 2, y - h / 2, w, h, 2 * k);
  cx.fillStyle = COL[side]; cx.fill();
  cx.lineWidth = 1.4 * k; cx.strokeStyle = DARK; cx.stroke();
  cx.lineWidth = 1.2 * k;
  if (u.inf > 0.05) {
    cx.beginPath(); cx.moveTo(x - w / 2, y - h / 2); cx.lineTo(x + w / 2, y + h / 2);
    cx.moveTo(x + w / 2, y - h / 2); cx.lineTo(x - w / 2, y + h / 2); cx.stroke();
  }
  if (u.pz > 0.05) { cx.beginPath(); cx.ellipse(x, y, w * 0.3, h * 0.27, 0, 0, TAU); cx.stroke(); }
  if (u.art > 0.05) { cx.beginPath(); cx.arc(x, y, 2.3 * k, 0, TAU); cx.fillStyle = DARK; cx.fill(); }
  if (u.gen && u.gen.length) drawStar(x, y - h / 2 - 5 * k, 5 * k);
}
function drawStar(x, y, r) { // hier führt ein General
  cx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; cx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  cx.closePath(); cx.fillStyle = '#ffe08a'; cx.fill(); cx.lineWidth = r * 0.22; cx.strokeStyle = DARK; cx.stroke();
}
function nodeR(n, k) { return (5 + n.inc * 0.9) * k; }
function armyPos(a) {
  if (a.way) return wayPoint(a.way, a.t);
  const f = S.nodes[a.from], t = S.nodes[a.to];
  const dx = t.x - f.x, dy = t.y - f.y, d = Math.hypot(dx, dy) || 1;
  return [f.x + dx * a.t, f.y + dy * a.t, dx / d, dy / d];
}

/* ---------- Effekte ---------- */
function fxAdd(o) { if (FX.length < 900) { o.max = o.life; FX.push(o); } }
function fxExplosion(x, y, r) {
  if (Math.random() < 0.35) addCrater(x, y, r * 0.55);
  fxAdd({ k: 'ex', x, y, r, life: 0.38 });
  for (let i = 0; i < 4; i++) {
    const a = Math.random() * TAU, v = 18 + Math.random() * 30;
    fxAdd({ k: 'sp', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 0.35 + Math.random() * 0.3 });
  }
  fxAdd({ k: 'sm', x, y, vx: (Math.random() - 0.5) * 6, vy: -7 - Math.random() * 6, r: r * 0.8, life: 1.5 + Math.random() });
}
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function battleFx(ax, ay, bx, by, strength, artA, artB, colA, colB, dt, k) {
  if (REDUCED) dt *= 0.25; // deutlich weniger Blitze und Einschläge
  const it = clamp(Math.sqrt(strength) / 5, 0.4, 2.4), sp = 9 * k;
  let n = it * dt * 16;
  while (n > 0) {
    if (Math.random() < n) {
      const rev = Math.random() < 0.5;
      const x1 = (rev ? bx : ax) + (Math.random() - 0.5) * sp * 2, y1 = (rev ? by : ay) + (Math.random() - 0.5) * sp * 2;
      const x2 = (rev ? ax : bx) + (Math.random() - 0.5) * sp * 2, y2 = (rev ? ay : by) + (Math.random() - 0.5) * sp * 2;
      fxAdd({ k: 'tr', x1, y1, x2, y2, col: rev ? colB : colA, life: 0.11 });
    }
    n--;
  }
  if (Math.random() < it * dt * 3.2) {
    const atB = Math.random() < 0.5;
    fxExplosion((atB ? bx : ax) + (Math.random() - 0.5) * sp * 2.4, (atB ? by : ay) + (Math.random() - 0.5) * sp * 2.4, (3 + Math.random() * 3) * k);
    if (window.sfx) window.sfx('shot');
  }
  const shell = (x1, y1, x2, y2, art) => {
    if (art > 0.05 && Math.random() < Math.min(2.5, 0.35 + art * 0.16) * dt) {
      fxAdd({ k: 'sh', x1: x1 + (Math.random() - 0.5) * sp, y1: y1 + (Math.random() - 0.5) * sp, x2: x2 + (Math.random() - 0.5) * sp * 2.6, y2: y2 + (Math.random() - 0.5) * sp * 2.6, h: 22 * k + Math.random() * 12 * k, r: 7 * k, life: 0.75 });
    }
  };
  shell(ax - (bx - ax) * 0.25, ay - (by - ay) * 0.25, bx, by, artA);
  shell(bx - (ax - bx) * 0.25, by - (ay - by) * 0.25, ax, ay, artB);
}
function updateFx(dt) {
  for (const p of FX) {
    p.life -= dt;
    if (p.k === 'sp' || p.k === 'sm') { p.x += p.vx * dt; p.y += p.vy * dt; }
    if ((p.k === 'sh' || p.k === 'bm') && p.life <= 0) { fxExplosion(p.x2, p.y2, p.r); if (window.sfx) window.sfx('boom'); }
  }
  for (let i = FX.length - 1; i >= 0; i--) if (FX[i].life <= 0) FX.splice(i, 1);
}
function drawFx(k) {
  for (const p of FX) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.k === 'sm') {
      cx.beginPath(); cx.arc(p.x, p.y, p.r * (1.9 - a), 0, TAU);
      cx.fillStyle = 'rgba(150,150,150,' + (a * 0.22).toFixed(3) + ')'; cx.fill();
    }
  }
  cx.globalCompositeOperation = 'lighter';
  for (const p of FX) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.k === 'tr') {
      cx.strokeStyle = p.col; cx.globalAlpha = a * 0.85; cx.lineWidth = 0.9 * k;
      cx.beginPath(); cx.moveTo(p.x1, p.y1); cx.lineTo(p.x2, p.y2); cx.stroke(); cx.globalAlpha = 1;
    } else if (p.k === 'ex') {
      const r = p.r * (1.6 - a * 0.9);
      cx.beginPath(); cx.arc(p.x, p.y, r, 0, TAU); cx.fillStyle = 'rgba(255,150,70,' + (a * 0.7).toFixed(3) + ')'; cx.fill();
      cx.beginPath(); cx.arc(p.x, p.y, r * 0.45, 0, TAU); cx.fillStyle = 'rgba(255,240,200,' + a.toFixed(3) + ')'; cx.fill();
    } else if (p.k === 'sp') {
      cx.fillStyle = 'rgba(255,190,110,' + a.toFixed(3) + ')'; cx.fillRect(p.x - 0.7 * k, p.y - 0.7 * k, 1.4 * k, 1.4 * k);
    } else if (p.k === 'sh') {
      const t = 1 - a, x = p.x1 + (p.x2 - p.x1) * t, y = p.y1 + (p.y2 - p.y1) * t - Math.sin(Math.PI * t) * p.h;
      const t0 = Math.max(0, t - 0.08), x0 = p.x1 + (p.x2 - p.x1) * t0, y0 = p.y1 + (p.y2 - p.y1) * t0 - Math.sin(Math.PI * t0) * p.h;
      cx.strokeStyle = 'rgba(255,210,150,.8)'; cx.lineWidth = 1.3 * k;
      cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x, y); cx.stroke();
    } else if (p.k === 'rg') {
      cx.beginPath(); cx.arc(p.x, p.y, p.r * (1 - a) + 6 * k, 0, TAU);
      cx.strokeStyle = p.col; cx.globalAlpha = a; cx.lineWidth = (1 + 3 * a) * k; cx.stroke(); cx.globalAlpha = 1;
    }
  }
  cx.globalCompositeOperation = 'source-over';
  for (const p of FX) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.k === 'df') drawDogfight(p, a, k);
    else if (p.k === 'pc') drawParachute(p, a, k);
    else if (p.k === 'tx') {
      cx.globalAlpha = Math.min(1, a * 2);
      label(p.txt, p.x, p.y - (1 - a) * 22 * k, 12 * k, p.col, 700);
      cx.globalAlpha = 1;
    } else if (p.k === 'fl') {
      const up = Math.min(1, (1 - a) * 3), h = 26 * k;
      cx.strokeStyle = INK; cx.lineWidth = 1.2 * k; cx.globalAlpha = Math.min(1, a * 4);
      cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x, p.y - h); cx.stroke();
      drawFlag(p.x + 0.6 * k, p.y - h * up, 16 * k, 10 * k, p.side);
      cx.globalAlpha = 1;
    }
  }
}

/* ---------- Karte ---------- */
function drawBase(k) {
  cx.lineJoin = 'round'; cx.lineCap = 'round';
  /* Gradnetz */
  cx.strokeStyle = 'rgba(160,190,210,.06)'; cx.lineWidth = 1 * k;
  cx.font = '500 ' + 9 * k + 'px ' + FONT_C; cx.fillStyle = 'rgba(160,190,210,.3)'; cx.textBaseline = 'middle';
  for (let lon = -4; lon <= 14; lon += 2) {
    const x = P(lon, 0)[0];
    cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, WORLD_H); cx.stroke();
    cx.textAlign = 'left'; cx.fillText(Math.abs(lon) + '° ' + (lon < 0 ? 'W' : 'O'), x + 3 * k, P(0, 54.75)[1]);
  }
  for (let lat = 42; lat <= 54; lat += 2) {
    const y = P(0, lat)[1];
    cx.beginPath(); cx.moveTo(0, y); cx.lineTo(WORLD_W, y); cx.stroke();
    cx.textAlign = 'left'; cx.fillText(lat + '° N', P(-5.3, 0)[0], y - 6 * k);
  }
  /* Land */
  cx.fillStyle = LAND;
  cx.beginPath(); polyPath(POLY.CONT); polyPath(POLY.UK); polyPath(POLY.COR); cx.fill();
  cx.strokeStyle = 'rgba(150,185,210,.28)'; cx.lineWidth = 1.1 * k; cx.stroke();
  cx.fillStyle = HOME;
  cx.beginPath(); polyPath(POLY.FR); polyPath(POLY.DE); polyPath(POLY.BX); cx.fill();
  /* Gebietsfarben */
  cx.save();
  cx.beginPath(); polyPath(POLY.FR); polyPath(POLY.DE); polyPath(POLY.BX); cx.clip();
  cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
  cx.drawImage(terr, 0, 0, GW * CELL, GH * CELL);
  cx.restore();
  /* Schweiz: unpassierbar */
  cx.fillStyle = '#121a21'; cx.beginPath(); polyPath(POLY.CH); cx.fill();
  /* Staatsgrenzen */
  cx.strokeStyle = 'rgba(236,230,214,.2)'; cx.lineWidth = 1 * k; cx.setLineDash([5 * k, 4 * k]);
  cx.beginPath(); polyPath(POLY.FR); polyPath(POLY.DE); polyPath(POLY.BX); polyPath(POLY.CH); cx.stroke();
  cx.setLineDash([]);
  /* Flüsse */
  cx.strokeStyle = 'rgba(86,150,205,.5)'; cx.lineWidth = 1.5 * k;
  for (const r of RIVER_XY) {
    cx.beginPath(); cx.moveTo(r[0][0], r[0][1]);
    for (let i = 1; i < r.length - 1; i++) cx.quadraticCurveTo(r[i][0], r[i][1], (r[i][0] + r[i + 1][0]) / 2, (r[i][1] + r[i + 1][1]) / 2);
    cx.lineTo(r[r.length - 1][0], r[r.length - 1][1]); cx.stroke();
  }
  /* Gebirge */
  cx.strokeStyle = 'rgba(236,230,214,.16)'; cx.lineWidth = 1 * k;
  cx.beginPath();
  for (const m of PEAKS) { cx.moveTo(m[0] - m[2], m[1] + m[2] * 0.5); cx.lineTo(m[0], m[1] - m[2] * 0.6); cx.lineTo(m[0] + m[2], m[1] + m[2] * 0.5); }
  cx.stroke();
  /* Beschriftung */
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (const l of SEA_LABELS) {
    const p = P(l[1], l[2]);
    cx.font = 'italic 500 ' + l[3] + 'px ' + FONT_C; cx.fillStyle = 'rgba(120,170,205,.4)';
    try { cx.letterSpacing = (l[3] * 0.45) + 'px'; } catch (e) { /* ältere Browser */ }
    cx.fillText(l[0], p[0], p[1]);
  }
  for (const l of LAND_LABELS) {
    const p = P(l[1], l[2]);
    cx.font = '700 ' + l[3] + 'px ' + FONT_C; cx.fillStyle = 'rgba(236,230,214,' + (l[3] > 20 ? 0.07 : 0.16) + ')';
    try { cx.letterSpacing = (l[3] * 0.5) + 'px'; } catch (e) { /* ältere Browser */ }
    cx.fillText(l[0], p[0], p[1]);
  }
  try { cx.letterSpacing = '0px'; } catch (e) { /* ältere Browser */ }
}

function drawFront(now, k) {
  if (!frontPath) return;
  cx.lineCap = 'round';
  cx.strokeStyle = 'rgba(255,90,70,.22)'; cx.lineWidth = 9 * k; cx.stroke(frontPath);
  cx.strokeStyle = 'rgba(255,214,196,.9)'; cx.lineWidth = 1.8 * k;
  cx.setLineDash([7 * k, 5 * k]); cx.lineDashOffset = -now / 90 * k;
  cx.stroke(frontPath); cx.setLineDash([]);
}

function drawRoads(k) {
  for (const e of EDGES) {
    const a = S.nodes[e.a], b = S.nodes[e.b];
    const same = a.owner === b.owner && a.owner !== 'N';
    cx.strokeStyle = same ? rgba(a.owner, 0.4) : 'rgba(236,230,214,.24)';
    cx.lineWidth = (same ? 1.7 : 1.3) * k;
    cx.setLineDash(e.type === 'forest' ? [2 * k, 4 * k] : e.type === 'mountain' ? [7 * k, 4 * k] : []);
    cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke();
    if (e.type === 'river') {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = (b.x - a.x) / e.len, dy = (b.y - a.y) / e.len;
      cx.setLineDash([]); cx.strokeStyle = '#7dbcf0'; cx.lineWidth = 1.6 * k;
      for (const s of [-3, 3]) {
        cx.beginPath(); cx.moveTo(mx + dx * s * k - dy * 5 * k, my + dy * s * k + dx * 5 * k);
        cx.lineTo(mx + dx * s * k + dy * 5 * k, my + dy * s * k - dx * 5 * k); cx.stroke();
      }
    }
  }
  cx.setLineDash([]);
}

function drawNode(n, now, k) {
  const x = n.x, y = n.y, r = nodeR(n, k), vis = VIS[n.i];
  if (n.fort > 0) { /* Sternschanze */
    cx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + Math.PI / 8, rr = r + (i % 2 ? 4.5 : 9) * k;
      if (i) cx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else cx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    cx.closePath();
    cx.fillStyle = 'rgba(8,14,19,.55)'; cx.fill();
    cx.strokeStyle = 'rgba(236,230,214,' + (0.4 + 0.2 * n.fort) + ')'; cx.lineWidth = (0.5 + 0.6 * n.fort) * k; cx.stroke();
  }
  if (n.fortWork > 0) {
    cx.strokeStyle = INK; cx.lineWidth = 1.5 * k; cx.setLineDash([2 * k, 3 * k]);
    cx.beginPath(); cx.arc(x, y, r + 12 * k, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - n.fortWork / 12)); cx.stroke(); cx.setLineDash([]);
  }
  cx.beginPath(); cx.arc(x, y, r, 0, TAU);
  cx.fillStyle = COL[n.owner]; cx.fill();
  cx.lineWidth = 1.6 * k; cx.strokeStyle = DARK; cx.stroke();
  if (n.depot) { cx.fillStyle = DARK; cx.fillRect(x - r * 0.36, y - r * 0.36, r * 0.72, r * 0.72); }
  if (n.cap) {
    cx.strokeStyle = INK; cx.lineWidth = 1.2 * k;
    cx.beginPath(); cx.moveTo(x + r * 0.2, y - r * 0.6); cx.lineTo(x + r * 0.2, y - r - 13 * k); cx.stroke();
    drawFlag(x + r * 0.2 + 0.6 * k, y - r - 13 * k, 13 * k, 8 * k, n.owner);
  }
  if (n.queue.length && vis) {
    const q = n.queue[0];
    cx.strokeStyle = INK; cx.lineWidth = 1.6 * k;
    cx.beginPath(); cx.arc(x, y, r + 3 * k, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - q.left / q.total)); cx.stroke();
  }
  label(n.name, x, y - r - (n.cap ? 22 : 9) * k, (n.cap ? 13 : 11.5) * k, n.owner === 'N' ? '#b8c2ca' : INK, n.cap ? 700 : 600);
  /* Stärkemarke */
  const w = 30 * k, h = 13 * k, cy0 = y + r + 4 * k;
  rrect(x - w / 2, cy0, w, h, 2.5 * k);
  cx.fillStyle = 'rgba(8,14,19,.88)'; cx.fill();
  cx.strokeStyle = COL[n.owner]; cx.lineWidth = 1 * k; cx.stroke();
  cx.font = '700 ' + 10.5 * k + 'px ' + FONT_C; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (!vis) { cx.fillStyle = '#8b98a4'; cx.fillText('?', x, cy0 + h / 2); }
  else {
    const tot = uTotal(n.g);
    cx.fillStyle = tot > 0.05 ? INK : '#6b7782';
    cx.fillText(String(uShow(tot)), x, cy0 + h * 0.44);
    if (tot > 0.05) {
      let bx = x - w / 2 + 2 * k;
      const bw = w - 4 * k, cols = { inf: INK, pz: COL[n.owner], art: FIRE };
      for (const t of TYPES) {
        const seg = bw * n.g[t] / tot;
        cx.fillStyle = cols[t]; cx.fillRect(bx, cy0 + h - 2.6 * k, seg, 1.6 * k); bx += seg;
      }
    }
  }
  if (vis) {
    if (!n.siege && uTotal(n.g) > 0.05) drawGarrison(x, cy0 + h + 14 * k, n.owner, n.g, k, n.x < P(7, 0)[0] ? 1 : -1);
    drawWorks(n, r, k);
    if (n.g.gen && n.g.gen.length) drawStar(n.x + r + 6 * k, n.y - r, 6 * k);
    if (n.owner !== 'N') drawAirfield(n, x - w / 2, cy0 + h / 2, k);
  }
  if (n.owner !== 'N' && !n.sup && vis) { /* abgeschnitten */
    const tx = x + w / 2 + 8 * k, ty = cy0 + h / 2, s = 6 * k;
    cx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 200);
    cx.beginPath(); cx.moveTo(tx, ty - s); cx.lineTo(tx + s, ty + s * 0.8); cx.lineTo(tx - s, ty + s * 0.8); cx.closePath();
    cx.fillStyle = '#ef5350'; cx.fill();
    cx.fillStyle = DARK; cx.fillRect(tx - 0.7 * k, ty - s * 0.4, 1.4 * k, s * 0.7); cx.fillRect(tx - 0.7 * k, ty + s * 0.42, 1.4 * k, 1.4 * k);
    cx.globalAlpha = 1;
  }
}

function drawSiege(n, now, dt, k, live) {
  const s = n.siege, o = S.nodes[s.from];
  const d = Math.hypot(o.x - n.x, o.y - n.y) || 1, r = nodeR(n, k);
  const ax = n.x + (o.x - n.x) / d * (r + 26 * k), ay = n.y + (o.y - n.y) / d * (r + 26 * k);
  const sa = uStr(s.u), sd = uStr(n.g) * defMult(n, s.u, siegeRiverFrac(s));
  const share = sa / (sa + sd + 0.001), pr = r + 13 * k + Math.sin(now / 160) * 1.2 * k;
  cx.lineWidth = 3 * k;
  cx.strokeStyle = COL[s.side]; cx.beginPath(); cx.arc(n.x, n.y, pr, -Math.PI / 2, -Math.PI / 2 + TAU * share); cx.stroke();
  cx.strokeStyle = COL[n.owner]; cx.beginPath(); cx.arc(n.x, n.y, pr, -Math.PI / 2 + TAU * share, -Math.PI / 2 + TAU); cx.stroke();
  const ux = (ax - n.x) / Math.hypot(ax - n.x, ay - n.y), uy = (ay - n.y) / Math.hypot(ax - n.x, ay - n.y);
  drawLine(n.x + ux * (r + 7 * k), n.y + uy * (r + 7 * k), ax, ay, n.owner, n.g, k, now, live);
  drawLine(ax + ux * 6 * k, ay + uy * 6 * k, n.x, n.y, s.side, s.u, k, now, live);
  const bx = ax + ux * 60 * k, by = ay + uy * 52 * k;
  drawUnitBox(bx, by, s.side, s.u, k);
  label(String(uShow(uTotal(s.u))), bx, by + 14 * k, 10.5 * k, INK, 700);
  if (live) battleFx(ax, ay, n.x, n.y, sa + uStr(n.g), s.u.art, n.g.art, COL[s.side], COL[n.owner], dt, k);
}

function drawField(f, now, dt, k, live) {
  const pt = fieldPoint(f);
  const pos = {};
  for (const side of SIDES) {
    const o = S.nodes[f.g[side].from], d = Math.hypot(o.x - pt[0], o.y - pt[1]) || 1;
    pos[side] = [pt[0] + (o.x - pt[0]) / d * 15 * k, pt[1] + (o.y - pt[1]) / d * 15 * k];
  }
  cx.beginPath(); cx.arc(pt[0], pt[1], (9 + Math.sin(now / 130) * 2) * k, 0, TAU);
  cx.fillStyle = 'rgba(255,110,80,.22)'; cx.fill();
  for (const side of SIDES) {
    const q = pos[side], vx = (q[0] - pt[0]) / (15 * k), vy = (q[1] - pt[1]) / (15 * k);
    drawLine(q[0], q[1], pt[0], pt[1], side, f.g[side].u, k, now, live);
    const bx = q[0] + vx * 58 * k, by = q[1] + vy * 48 * k;
    drawUnitBox(bx, by, side, f.g[side].u, k);
    label(String(uShow(uTotal(f.g[side].u))), bx, by + 14 * k, 10.5 * k, INK, 700);
  }
  if (live) battleFx(pos.DE[0], pos.DE[1], pos.FR[0], pos.FR[1], uStr(f.g.DE.u) + uStr(f.g.FR.u), f.g.DE.u.art, f.g.FR.u.art, COL.DE, COL.FR, dt, k);
}

function armySeen(a) { if (!a.way) return VIS[a.from] || VIS[a.to]; const p = armyPos(a), h = cellAt(p[0], p[1]); return h >= 0 && VIS[h]; }
function drawArmy(a, now, k, own) {
  const p = armyPos(a);
  const ox = -p[3] * 5 * k, oy = p[2] * 5 * k; // leicht neben der Straße
  const x = p[0] + ox, y = p[1] + oy;
  if (own && !a.back && !a.halt) { /* Marschweg, gelöschte Wege sind nicht mehr zu sehen */
    cx.strokeStyle = rgba(a.side, 0.75); cx.lineWidth = 1.6 * k;
    cx.setLineDash([5 * k, 5 * k]); cx.lineDashOffset = -now / 60 * k;
    cx.beginPath(); cx.moveTo(x, y);
    if (a.way) for (const q of a.way.p.slice(p[4])) cx.lineTo(q[0], q[1]);
    let last = S.nodes[a.to]; cx.lineTo(last.x, last.y);
    for (const i of a.path) { last = S.nodes[i]; cx.lineTo(last.x, last.y); }
    cx.stroke(); cx.setLineDash([]);
  }
  const e = eOf(a);
  drawColumn(x, y, p[2], p[3], a.side, a.u, k, S.paused ? 0 : now, a.t * e.len, a.id);
  /* Zeichen mit Stärke schwebt über der Spitze */
  drawUnitBox(x, y - 22 * k, a.side, a.u, k * 0.85);
  label(String(uShow(uTotal(a.u))), x + 20 * k, y - 22 * k, 11 * k, INK, 700);
  if (a.push) { /* Durchbruch: Doppelpfeil */
    cx.strokeStyle = FIRE; cx.lineWidth = 1.8 * k; cx.beginPath();
    for (const o of [-17, -21]) { cx.moveTo(x + (o - 3) * k, y - 26 * k); cx.lineTo(x + o * k, y - 22 * k); cx.lineTo(x + (o - 3) * k, y - 18 * k); }
    cx.stroke();
  }
  if (a.rout || a.back || a.halt) label(a.rout ? 'Rückzug' : a.halt ? 'Wartet hier' : 'Geht zurück', x, y - 35 * k, 9 * k, '#ef9a9a', 600);
}

function drawOrder(now, k) {
  const o = UI.order;
  if (!o) return;
  const col = o.hostile ? '#ff8a65' : INK;
  cx.strokeStyle = col; cx.lineWidth = 2.6 * k; cx.setLineDash([8 * k, 6 * k]); cx.lineDashOffset = -now / 40 * k;
  cx.beginPath(); cx.moveTo(o.sx, o.sy);
  let lx = o.sx, ly = o.sy, ex = o.mx, ey = o.my;
  if (o.path) {
    for (const i of o.path) { const n = S.nodes[i]; cx.lineTo(n.x, n.y); }
    const n = S.nodes[o.path[o.path.length - 1]];
    const pn = o.path.length > 1 ? S.nodes[o.path[o.path.length - 2]] : { x: o.sx, y: o.sy };
    lx = pn.x; ly = pn.y; ex = n.x; ey = n.y;
  } else { cx.globalAlpha = 0.5; cx.lineTo(o.mx, o.my); }
  cx.stroke(); cx.setLineDash([]);
  const a = Math.atan2(ey - ly, ex - lx), s = 11 * k, back = o.path ? 14 * k : 0;
  const tx = ex - Math.cos(a) * back, ty = ey - Math.sin(a) * back;
  cx.beginPath(); cx.moveTo(tx, ty);
  cx.lineTo(tx - Math.cos(a - 0.45) * s, ty - Math.sin(a - 0.45) * s);
  cx.lineTo(tx - Math.cos(a + 0.45) * s, ty - Math.sin(a + 0.45) * s);
  cx.closePath(); cx.fillStyle = col; cx.fill();
  cx.globalAlpha = 1;
}

function drawFrame(now, dt) {
  if (!S) return;
  const live = UI.started && !S.paused && !S.over;
  /* Gebietswechsel läuft als Welle von der eroberten Stadt nach außen */
  for (let i = 0; i < NCITY; i++) if (disp.t[i] < 1) { disp.t[i] = Math.min(1, disp.t[i] + dt / 1.7); terrDirty = true; }
  if (terrDirty) renderTerritory();
  VIS = computeVis();
  const k = uiScale();

  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.fillStyle = SEA; cx.fillRect(0, 0, VW, VH);
  cx.translate(VW / 2, VH / 2); cx.scale(cam.z, cam.z); cx.translate(-cam.x, -cam.y);

  drawBase(k);
  drawCraters();
  if (live) burnCities(dt, k);
  drawFront(now, k);
  drawRoads(k);

  /* Auswahl und Zeiger */
  const ring = (n, col, dash) => {
    cx.strokeStyle = col; cx.lineWidth = 1.8 * k; cx.setLineDash(dash ? [5 * k, 4 * k] : []); cx.lineDashOffset = -now / 70 * k;
    cx.beginPath(); cx.arc(n.x, n.y, nodeR(n, k) + 17 * k, 0, TAU); cx.stroke(); cx.setLineDash([]);
  };
  if (UI.hover && UI.hover.kind === 'node') ring(S.nodes[UI.hover.i], 'rgba(236,230,214,.45)', false);
  if (UI.sel && UI.sel.kind === 'node') ring(S.nodes[UI.sel.i], INK, true);

  paintWorks(now, k);
  for (const n of S.nodes) drawNode(n, now, k);
  for (const n of S.nodes) if (n.siege && (VIS[n.i] || n.siege.side === meSide())) drawSiege(n, now, dt, k, live);
  for (const f of S.fields) drawField(f, now, dt, k, live);
  for (const a of S.armies) {
    const mine = !meSide() || a.side === meSide();
    if (!mine && !armySeen(a)) continue;
    drawArmy(a, now, k, mine);
    if (UI.sel && UI.sel.kind === 'army' && UI.sel.id === a.id) {
      const p = armyPos(a);
      cx.strokeStyle = INK; cx.lineWidth = 1.6 * k; cx.setLineDash([4 * k, 3 * k]);
      cx.beginPath(); cx.arc(p[0] - p[3] * 5 * k, p[1] + p[2] * 5 * k, 18 * k, 0, TAU); cx.stroke(); cx.setLineDash([]);
    }
  }
  if (live || FX.length) updateFx(live ? dt : dt * 0.5);
  drawFx(k);
  for (const f of S.flights) {
    const p = flightPos(f, f.t);
    if (!meSide() || f.side === meSide() || nearVisible(p[0], p[1])) drawFlight(f, k);
  }
  drawAirOverlay(now, k);
  drawPing(now, k);
  drawOrder(now, k);
  paintDraw(now, k);
  drawWeather(now, dt);
}
