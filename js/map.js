'use strict';
/* Karte: Projektion, Grenzen, Städte, Straßen, Gebietsraster. Reine Daten, kein Spielzustand. */

const DEG = 110, LON0 = -5.6, LAT1 = 55.3, KX = 0.663;
const WORLD_W = Math.round((15.7 - LON0) * KX * DEG);
const WORLD_H = Math.round((LAT1 - 41.9) * DEG);
function P(lon, lat) { return [(lon - LON0) * KX * DEG, (LAT1 - lat) * DEG]; }

/* Grenz- und Küstenabschnitte als [Länge, Breite]. Nachbarn teilen sich dieselben Punkte. */
const SEG = {
  frAtlantic: [[-1.75,43.35],[-1.45,43.6],[-1.25,44.6],[-1.1,45.5],[-1.15,46.1],[-1.8,46.5],[-2.15,47.1],[-2.5,47.3],[-3.3,47.7],[-4.35,47.8],[-4.75,48.35],[-4.6,48.6],[-3.5,48.8],[-2.7,48.55],[-2.0,48.65],[-1.55,48.65],[-1.6,49.2],[-1.9,49.7],[-1.3,49.7],[-1.1,49.35],[-0.2,49.3],[0.1,49.5],[0.25,49.72],[1.2,50.0],[1.6,50.3],[1.6,50.85],[1.9,51.0],[2.55,51.08]],
  frBe: [[2.55,51.08],[3.15,50.78],[3.6,50.5],[4.15,50.25],[4.2,49.95],[4.85,50.15],[4.85,49.8],[5.5,49.5],[5.8,49.55],[6.35,49.46]],
  frDe: [[6.35,49.46],[6.7,49.2],[7.4,49.15],[8.2,48.97],[7.8,48.5],[7.6,48.0],[7.58,47.58]],
  frCh: [[7.58,47.58],[7.0,47.4],[6.1,46.6],[6.1,46.25],[6.8,46.4],[7.0,45.9]],
  frIt: [[7.0,45.9],[7.1,45.4],[6.65,45.1],[7.0,44.7],[6.9,44.35],[7.7,44.1],[7.5,43.78]],
  frMed: [[7.5,43.78],[6.9,43.4],[6.2,43.05],[5.4,43.25],[4.8,43.35],[4.1,43.55],[3.5,43.3],[3.05,42.9],[3.15,42.43]],
  frEs: [[3.15,42.43],[2.0,42.4],[0.7,42.7],[-0.5,42.85],[-1.75,43.35]],
  bxCoast: [[2.55,51.08],[3.35,51.37],[3.5,51.55],[4.0,52.0],[4.55,52.45],[4.75,52.95],[5.4,53.2],[6.2,53.4],[7.0,53.35]],
  deWest: [[7.0,53.35],[7.2,53.2],[7.05,52.65],[6.7,52.55],[7.05,52.25],[6.8,51.95],[5.95,51.83],[6.2,51.5],[6.0,51.1],[6.0,50.75],[6.4,50.33],[6.13,50.13],[6.5,49.8],[6.35,49.46]],
  deNorth: [[7.0,53.35],[7.2,53.7],[8.0,53.72],[8.5,53.55],[8.6,53.9],[9.0,53.9],[8.85,54.3],[8.6,54.9]],
  deDk: [[8.6,54.9],[9.45,54.82]],
  deBaltic: [[9.45,54.82],[10.0,54.5],[10.2,54.4],[11.0,54.4],[10.85,54.0],[11.5,54.0],[12.1,54.2],[12.5,54.45],[13.4,54.65],[13.8,54.1],[14.2,53.92]],
  deEast: [[14.2,53.92],[14.4,53.3],[14.15,52.85],[14.65,52.55],[14.6,52.1],[14.75,51.6],[15.03,51.25],[14.82,50.87],[14.3,51.0],[13.5,50.7],[12.5,50.35],[12.1,50.3],[12.55,49.9],[12.4,49.75],[13.0,49.3],[13.8,48.77],[13.45,48.55],[12.75,48.1],[13.0,47.75],[13.0,47.48],[12.2,47.6],[11.1,47.4],[10.45,47.55],[10.2,47.28],[9.6,47.53]],
  deCh: [[9.6,47.53],[9.0,47.68],[8.6,47.8],[8.4,47.57],[7.58,47.58]],
};
function rev(a) { return a.slice().reverse(); }
function chain() {
  const out = [];
  for (const part of arguments) for (const p of part) {
    const l = out[out.length - 1];
    if (!l || l[0] !== p[0] || l[1] !== p[1]) out.push(p);
  }
  return out;
}
const POLY_LL = {
  FR: chain(SEG.frAtlantic, SEG.frBe, SEG.frDe, SEG.frCh, SEG.frIt, SEG.frMed, SEG.frEs),
  DE: chain(SEG.deNorth, SEG.deDk, SEG.deBaltic, SEG.deEast, SEG.deCh, rev(SEG.frDe), rev(SEG.deWest)),
  BX: chain(SEG.bxCoast, SEG.deWest, rev(SEG.frBe)),
  CH: chain(rev(SEG.deCh), [[9.5,47.05],[10.45,46.9],[10.1,46.25],[9.3,46.5],[9.0,45.85],[8.4,46.4],[7.9,45.95],[7.0,45.9]], rev(SEG.frCh)),
  CONT: chain([[-5.9,43.55],[-3.8,43.45]], SEG.frAtlantic, SEG.bxCoast, SEG.deNorth,
    [[8.2,55.6],[9.8,55.6],[9.6,55.0]], SEG.deBaltic,
    [[14.7,53.95],[16.4,54.3],[16.4,43.5],[15.2,44.3],[14.5,45.3],[13.9,44.85],[13.6,45.6],[12.3,45.4],[12.4,44.3],[13.6,43.6],[14.2,42.4],[14.6,41.5],[11.8,41.5],[11.1,42.4],[10.5,42.95],[10.2,43.9],[8.9,44.4],[8.2,43.95]],
    SEG.frMed, [[3.2,41.5],[-5.9,41.5]]),
  UK: [[-5.7,50.05],[-5.0,50.0],[-4.1,50.35],[-3.4,50.6],[-2.4,50.6],[-1.3,50.75],[0.3,50.75],[1.0,50.95],[1.4,51.15],[1.4,51.4],[0.7,51.5],[1.0,51.8],[1.6,52.1],[1.75,52.6],[1.3,52.95],[0.4,52.95],[0.2,53.4],[0.1,53.6],[-0.1,54.1],[-0.6,54.5],[-1.3,54.9],[-1.5,55.6],[-3.2,55.6],[-3.0,54.95],[-3.4,54.5],[-2.9,54.1],[-3.0,53.4],[-4.4,53.3],[-4.1,52.9],[-4.1,52.3],[-5.2,51.9],[-4.2,51.6],[-3.0,51.5],[-3.1,51.2],[-4.2,51.2],[-5.1,50.4]],
  COR: [[9.4,43.0],[9.55,42.2],[9.2,41.5],[8.6,41.9],[8.6,42.4],[9.0,42.75]],
};
const POLY = {};
for (const k in POLY_LL) POLY[k] = POLY_LL[k].map(p => P(p[0], p[1]));

function inPoly(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/* Städte: Kürzel, Name, Länge, Breite, Besitzer, Einkommen, Merkmale (C Hauptstadt, D Depot), Festung, [Inf, Pz, Art] */
const CITY_DEF = [
  ['ber','Berlin',13.40,52.52,'DE',6,'CD',2,[8,2,2]],
  ['ham','Hamburg',9.99,53.55,'DE',4,'D',0,[4,0,0]],
  ['han','Hannover',9.73,52.37,'DE',2,'',0,[4,1,0]],
  ['lei','Leipzig',12.37,51.34,'DE',3,'',0,[3,0,0]],
  ['kas','Kassel',9.50,51.31,'DE',1,'',0,[4,2,0]],
  ['dor','Dortmund',7.47,51.51,'DE',4,'D',0,[6,2,1]],
  ['koe','Köln',6.96,50.94,'DE',4,'',1,[10,3,2]],
  ['fra','Frankfurt',8.68,50.11,'DE',4,'',1,[8,4,2]],
  ['saa','Saarbrücken',7.05,49.32,'DE',2,'',2,[12,3,3]],
  ['stu','Stuttgart',9.18,48.78,'DE',3,'',1,[8,3,2]],
  ['fre','Freiburg',7.95,47.98,'DE',1,'',1,[7,1,1]],
  ['nue','Nürnberg',11.08,49.45,'DE',2,'',0,[3,1,0]],
  ['mue','München',11.58,48.14,'DE',4,'D',0,[5,1,0]],
  ['par','Paris',2.35,48.86,'FR',7,'CD',2,[10,3,3]],
  ['lil','Lille',3.06,50.63,'FR',4,'',0,[9,2,2]],
  ['rei','Reims',4.03,49.26,'FR',2,'',0,[8,3,2]],
  ['met','Metz',6.10,49.05,'FR',2,'',2,[12,2,3]],
  ['str','Straßburg',7.72,48.58,'FR',2,'',1,[10,2,2]],
  ['bel','Belfort',6.86,47.64,'FR',1,'',1,[7,1,1]],
  ['dij','Dijon',5.04,47.32,'FR',2,'',0,[5,2,1]],
  ['lyo','Lyon',4.84,45.76,'FR',5,'D',0,[5,2,0]],
  ['mar','Marseille',5.37,43.35,'FR',4,'D',0,[4,0,0]],
  ['tou','Toulouse',1.44,43.60,'FR',3,'',0,[3,0,0]],
  ['bor','Bordeaux',-0.58,44.84,'FR',3,'D',0,[4,1,0]],
  ['nan','Nantes',-1.55,47.22,'FR',2,'',0,[3,0,0]],
  ['orl','Orléans',1.91,47.90,'FR',2,'',0,[4,2,0]],
  ['rou','Rouen',1.10,49.44,'FR',2,'',0,[4,1,0]],
  ['bru','Brüssel',4.35,50.85,'N',4,'',0,[8,0,1]],
  ['lue','Lüttich',5.57,50.63,'N',2,'',2,[6,0,2]],
  ['lux','Luxemburg',6.10,49.70,'N',2,'',1,[3,0,0]],
  ['ams','Amsterdam',4.90,52.37,'N',4,'',1,[7,0,1]],
];

/* Straßen: von, nach, Gelände (road = Standard, river = Flussübergang, forest, mountain) */
const EDGE_DEF = [
  ['ber','ham'],['ber','han'],['ber','lei'],['ham','han'],['han','dor'],['han','kas'],['lei','kas'],['lei','nue'],
  ['dor','koe'],['dor','kas'],['koe','fra'],['kas','fra'],['fra','nue'],['fra','stu'],['fra','saa'],['nue','mue'],['nue','stu'],
  ['stu','mue'],['stu','fre','forest'],['stu','saa'],['koe','saa','forest'],
  ['saa','met'],['saa','str'],['stu','str','river'],['fre','str','river'],['fre','bel','river'],
  ['koe','lue'],['koe','lux','forest'],['saa','lux'],['dor','ams'],['ams','bru','river'],['lue','bru'],['lue','lux','forest'],
  ['bru','lil'],['lue','rei','forest'],['lux','met'],['lux','rei','forest'],
  ['par','lil'],['par','rei'],['par','rou'],['par','orl'],['par','dij'],['lil','rei'],['lil','rou'],['rei','met'],['rei','dij'],
  ['met','str'],['met','dij'],['str','bel'],['bel','dij'],['bel','lyo','mountain'],['dij','lyo'],['dij','orl'],['lyo','mar'],['lyo','orl','mountain'],
  ['mar','tou'],['tou','bor'],['bor','nan'],['bor','orl'],['nan','orl'],['nan','rou'],['lyo','tou','mountain'],
];

const NCITY = CITY_DEF.length;
const CITY_IDX = {};
CITY_DEF.forEach((c, i) => { CITY_IDX[c[0]] = i; });
const CITY_XY = CITY_DEF.map(c => P(c[2], c[3]));
const EDGES = EDGE_DEF.map(d => {
  const a = CITY_IDX[d[0]], b = CITY_IDX[d[1]];
  return { a, b, type: d[2] || 'road', len: Math.hypot(CITY_XY[a][0] - CITY_XY[b][0], CITY_XY[a][1] - CITY_XY[b][1]) };
});
const ADJ = CITY_DEF.map(() => []);
const EDGE_OF = CITY_DEF.map(() => ({}));
EDGES.forEach((e, i) => {
  ADJ[e.a].push({ n: e.b, e: i }); ADJ[e.b].push({ n: e.a, e: i });
  EDGE_OF[e.a][e.b] = i; EDGE_OF[e.b][e.a] = i;
});

/* Kartenschmuck */
const RIVERS = [
  [[9.0,47.68],[8.4,47.6],[7.58,47.58],[7.6,48.0],[7.8,48.5],[8.2,48.97],[8.45,49.5],[8.25,50.0],[7.6,50.35],[6.96,50.94],[6.75,51.25],[6.2,51.85],[5.0,51.9],[4.1,51.95]],
  [[4.7,47.8],[4.0,48.3],[3.0,48.45],[2.35,48.86],[1.6,49.1],[1.1,49.44],[0.1,49.5]],
  [[4.0,45.0],[3.5,46.2],[3.0,47.0],[1.91,47.9],[0.7,47.4],[-0.5,47.4],[-1.55,47.22],[-2.15,47.25]],
  [[6.1,46.25],[5.8,45.8],[4.84,45.76],[4.8,44.6],[4.7,43.9],[4.75,43.4]],
  [[5.3,47.3],[4.95,46.6],[4.84,45.76]],
  [[1.44,43.6],[0.6,44.2],[-0.58,44.84],[-1.05,45.55]],
  [[14.2,50.9],[13.74,51.05],[12.6,51.85],[11.63,52.13],[11.7,53.0],[10.6,53.35],[9.99,53.55],[8.75,53.9]],
  [[8.5,47.95],[10.0,48.4],[11.4,48.75],[12.1,49.02],[13.45,48.57],[14.3,48.3],[16.4,48.2]],
  [[6.2,48.2],[6.18,48.7],[6.15,49.1],[6.35,49.46],[7.1,49.95],[7.6,50.35]],
  [[11.0,49.95],[9.9,49.8],[8.68,50.1],[8.25,50.0]],
];
const RIVER_XY = RIVERS.map(r => r.map(p => P(p[0], p[1])));

function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
/* Gebirge: Länge, Breite, Halbachsen in Grad, Anzahl Zeichen */
const RANGES = [
  [6.9,44.9,0.45,0.9,14],[7.7,46.2,1.0,0.4,14],[9.6,46.7,1.3,0.4,16],[11.8,47.05,1.3,0.28,12],[13.7,47.2,1.0,0.3,8],
  [10.4,45.95,1.2,0.3,8],[12.4,46.5,0.9,0.3,8],[0.5,42.62,2.3,0.18,18],[2.9,45.0,0.8,0.75,12],
  [7.05,48.05,0.14,0.4,5],[8.2,48.3,0.14,0.45,5],[6.25,46.8,0.3,0.3,4],
];
const PEAKS = (function () {
  const r = mulberry(7), out = [];
  for (const g of RANGES) for (let i = 0; i < g[4]; i++) {
    const a = r() * 6.283, d = Math.sqrt(r());
    const p = P(g[0] + Math.cos(a) * d * g[2], g[1] + Math.sin(a) * d * g[3]);
    out.push([p[0], p[1], 4 + r() * 4]);
  }
  return out.sort((a, b) => a[1] - b[1]);
})();
const SEA_LABELS = [
  ['ATLANTIK', -3.9, 45.6, 15], ['NORDSEE', 4.3, 54.3, 15], ['OSTSEE', 12.2, 54.95, 11],
  ['ÄRMELKANAL', -1.2, 50.15, 10], ['MITTELMEER', 5.6, 42.45, 13],
];
const LAND_LABELS = [
  ['FRANKREICH', 2.3, 46.4, 30], ['DEUTSCHLAND', 10.4, 50.75, 30], ['SCHWEIZ', 8.3, 46.85, 10],
  ['NIEDERLANDE', 5.6, 52.6, 9], ['BELGIEN', 4.6, 50.4, 9], ['ENGLAND', -1.0, 52.3, 13],
  ['ITALIEN', 10.6, 44.9, 13], ['SPANIEN', -3.0, 42.6, 13], ['ÖSTERREICH', 13.9, 47.75, 10],
];

/* Gebietsraster: jede Zelle gehört zur nächsten Stadt des eigenen Landes. Wechselt die Stadt den Besitzer, wechselt ihr Gebiet mit. */
const CELL = 7, GW = Math.ceil(WORLD_W / CELL), GH = Math.ceil(WORLD_H / CELL);
const cellHome = new Int16Array(GW * GH).fill(-1);
const cellDist = new Float32Array(GW * GH);
const homeRadius = new Float32Array(NCITY);
(function buildGrid() {
  const lists = { DE: [], FR: [], BX: [] };
  CITY_DEF.forEach((c, i) => lists[c[4] === 'N' ? 'BX' : c[4]].push(i));
  const box = {};
  for (const k of ['FR', 'DE', 'BX']) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of POLY[k]) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    box[k] = [x0, y0, x1, y1];
  }
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const x = (gx + 0.5) * CELL, y = (gy + 0.5) * CELL;
    let k = null;
    for (const c of ['FR', 'DE', 'BX']) {
      const b = box[c];
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inPoly(POLY[c], x, y)) { k = c; break; }
    }
    if (!k) continue;
    let best = -1, bd = 1e9;
    for (const i of lists[k]) {
      const d = Math.hypot(CITY_XY[i][0] - x, CITY_XY[i][1] - y);
      if (d < bd) { bd = d; best = i; }
    }
    const c = gy * GW + gx;
    cellHome[c] = best; cellDist[c] = bd;
    if (bd > homeRadius[best]) homeRadius[best] = bd;
  }
})();
