'use strict';
/* Befehle und Online-Partien. Der Gastgeber rechnet, Mitspieler schicken Befehle, Zuschauer sehen alles.
   Verbindung: Raum des Artefakts. Auf localhost ersatzweise zwischen Fenstern desselben Browsers. */

/* ---------- Alle Spielerbefehle an einer Stelle, jeder prüft Besitz und Werte ---------- */
const isNode = i => Number.isInteger(i) && i >= 0 && i < NCITY;
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const ownArmy = (side, id) => S.armies.find(a => a.id === id && a.side === side);
const amount = v => (v === null || v === undefined ? null : Math.max(0, Number(v) || 0));
const part = u => (u && typeof u === 'object' ? { inf: amount(u.inf), pz: amount(u.pz), art: amount(u.art) } : null);
const goodPoints = p => (Array.isArray(p) && p.length <= WAY_MAX && p.every(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])) ? p.map(q => [q[0], q[1]]) : null);
const CMDS = {
  send(side, i, u, target, push, fast) {
    if (!isNode(i) || !isNode(target) || !u) return false;
    return !!sendArmy(side, i, { inf: amount(u.inf), pz: amount(u.pz), art: amount(u.art) }, target, !!push, !!fast);
  },
  redirect(side, id, target, u) {
    const a = ownArmy(side, id);
    if (!a || !isNode(target)) return false;
    const r = findPath(side, a.to, target);
    if (S.phase !== 'war' && r && r.path.some(i => S.nodes[i].owner !== side)) return !!fail('Noch herrscht Frieden. Erst den Krieg erklären.');
    return !!withPart(a, part(u), b => { if (!redirectArmy(b, target)) return fail('Kein Weg dorthin.'); b.back = b.halt = false; return true; });
  },
  recall(side, id, u) { const a = ownArmy(side, id); return !!a && !!withPart(a, part(u), recallArmy); },
  halt(side, id, u) { const a = ownArmy(side, id); return !!a && !!withPart(a, part(u), haltArmy); },
  fieldBack(side, id) { const f = S.fields.find(q => q.id === id); return !!f && !!f.g[side] && retreatField(f, side); },
  push(side, id, on) { const a = ownArmy(side, id); if (a) a.push = !!on; return !!a; },
  retreat(side, i) { const n = isNode(i) && S.nodes[i]; if (!n || !n.siege || n.siege.side !== side) return false; retreatSiege(n); return true; },
  hold(side, i, on) { const n = isNode(i) && S.nodes[i]; if (!n || !n.siege || n.siege.side !== side) return false; n.siege.hold = !!on; return true; },
  recruit(side, i, ty, c) {
    if (!isNode(i) || !has(UNIT, ty)) return false;
    let ok = false;
    for (let k = 0; k < clamp(Math.floor(c) || 1, 1, 5); k++) ok = recruit(side, i, ty) || ok;
    return ok;
  },
  fort(side, i) { return isNode(i) && fortify(side, i); },
  build(side, i, ty) { return isNode(i) && has(BUILD, ty) && !!startBuild(side, i, ty); },
  air(side, i, key, v) {
    const n = isNode(i) && S.nodes[i];
    if (!n || n.owner !== side) return false;
    if (key === 'mode' && ['support', 'bomb', 'hold'].includes(v)) n.air.mode = v;
    else if (key === 'load' && has(BOMBS, v) && v !== 'rocket') n.air.load = v;
    else if (key === 'escort') n.air.escort = !!v;
    else return false;
    return true;
  },
  flight(side, i, kind, tgt, opt) {
    if (!isNode(i) || !['strike', 'recon', 'move', 'drop'].includes(kind) || !tgt) return false;
    const node = tgt.k === 'node' || tgt.k === 'siege';
    if (node ? !isNode(tgt.i) : !['field', 'army', 'work'].includes(tgt.k)) return false;
    const o = opt || {};
    return !!launchFlight(side, i, kind, node ? { k: tgt.k, i: tgt.i } : { k: tgt.k, id: tgt.id }, true,
      { jg: amount(o.jg), bo: amount(o.bo), pa: amount(o.pa), night: !!o.night, bomb: has(BOMBS, o.bomb) && o.bomb !== 'rocket' ? o.bomb : 'he' });
  },
  rocket(side, i, t) { return isNode(i) && isNode(t) && !!launchRocket(side, i, t); },
  shell(side, i, t) { return isNode(i) && isNode(t) && !!shellCity(side, i, t); },
  tech(side, id) { return has(TECH, id) && !!startTech(side, id); },
  bombs(side, ty, n) { return has(BOMBS, ty) && [1, 2, 5, 10, 25].includes(n) && !!buyBombs(side, ty, n); },
  loan(side) { return !!takeLoan(side); },
  prop(side) { return !!propaganda(side); },
  guard(side) { return !!counterSpy(side); },
  law(side, k, i) { if (!has(LAWS, k) || !Number.isInteger(i)) return false; const r = !!setLaw(side, k, i); economy(0); return r; },
  way(side, i, u, target, pts, push, fast) {
    const p = goodPoints(pts);
    if (!isNode(i) || !isNode(target) || !u || !p) return false;
    return !!sendWay(side, i, { inf: amount(u.inf), pz: amount(u.pz), art: amount(u.art) }, target, p, !!push, !!fast);
  },
  reroute(side, id, target, pts, u) { const a = ownArmy(side, id), p = goodPoints(pts); return !!a && !!p && isNode(target) && !!withPart(a, part(u), b => { if (!rerouteWay(b, p, target)) return false; b.back = b.halt = false; return true; }); },
  work(side, ty, x, y) { return has(WORKS, ty) && Number.isFinite(x) && Number.isFinite(y) && !!buildWork(side, ty, x, y); },
  raze(side, id) { return !!razeWork(side, id); },
  city(side, i, key, v) {
    const n = isNode(i) && S.nodes[i];
    if (!n || n.owner !== side) return false;
    if (key === 'stance' && ['normal', 'halten', 'weich'].includes(v)) n.stance = v;
    else if (key === 'auto' && (v === '' || has(UNIT, v))) n.auto = v;
    else return false;
    return true;
  },
  deploy(side) { if (S.phase !== 'plan') return false; const d = S.doc[side]; aiDeploy(side); S.doc[side] = d; return true; },  doc(side, d) { return has(DOCS, d) && !!setDoc(side, d); },
  agent(side, op, i, care) { return has(AGENTS, op) && isNode(i) ? runAgent(side, op, i, !!care) : false; },
  hire(side) { return !!hireAgent(side); },
  general(side, i, name) { return isNode(i) && !!hireGeneral(side, i, name); },
  draft(side, l) { return Number.isInteger(l) && !!setDraft(side, l); },
  speech(side, kind) { return !!giveSpeech(side, kind); },
  decide(side, i) { return Number.isInteger(i) && decide(side, i); },
  diplo(side, p, what) { return has(POWERS, p) && ['talk', 'arms', 'ban', 'corps'].includes(what) && !!diplomacy(side, p, what); },
  offer(side, terms) { return ['remis', 'sieg', 'aufgabe', 'annehmen'].includes(terms) && !!offerPeace(side, terms); },
  peace() { if (S.mode !== 'ai') return false; keepPeace(); return true; },
  war(side) { if (S.mode === 'net') return false; declareWar(side); return true; },
  ready(side) {
    if (S.mode !== 'net' || S.phase !== 'plan') return false;
    S.ready[side] = true;
    logMsg(NAME[side] + ' ist bereit.', side);
    if (S.ready.DE && S.ready.FR && !isClient()) declareWar(null);
    return true;
  },
  speed(side, v) {
    if (v === 0) S.paused = !S.paused; else if ([1, 2, 4].includes(v)) { S.speed = v; S.paused = false; } else return false;
    return true;
  },
};
function runCmd(side, name, args) {
  if (!has(CMDS, name) || S.over) return false;
  if (S.mode === 'net' && S.phase === 'plan' && S.ready[side] && name !== 'speed') return !!fail('Du hast dich schon bereit gemeldet.');
  return CMDS[name](side, ...args);
}
/* Einziger Weg, auf dem die Oberfläche Befehle gibt */
function act(side, name, ...args) {
  ERR = '';
  if (!isClient()) return runCmd(side, name, args);
  if (side !== NET.role) return false;
  let r = true;
  if (name === 'agent') r = { ok: true, msg: 'Der Agent ist unterwegs.' }; // Ergebnis würfelt der Gastgeber
  else if (['speech', 'decide', 'diplo', 'offer', 'deploy'].includes(name)) { if (name === 'decide') S.event[side] = null; }
  else { r = runCmd(side, name, args); EV.length = 0; }
  if (r) { NET.q.push([++NET.n, name].concat(args)); NET.sentAt = Date.now(); pushQueue(); }
  return r;
}

/* ---------- Zustand der Verbindung ---------- */
const NET = { on: false, host: false, role: null, room: null, lobby: null, T: null, code: '', hostPeer: '', seats: { DE: null, FR: null }, names: {},
  q: [], n: 0, sentAt: 0, acks: {}, out: [], seq: 0, lastJson: '', idle: 0, parts: null, applied: 0, lastState: 0, gone: {}, offs: [], chat: [], said: {}, sayN: 0, name: '', want: null, first: true, warned: false };
function isClient() { return NET.on && !NET.host; }
/* Seite des Betrachters. null = sieht alles (zu zweit an einem Gerät oder Zuschauer) */
function meSide() { return NET.on ? NET.role : S && S.mode === 'ai' ? S.me : null; }
function watching() { return NET.on ? !NET.role : !!S && S.mode === 'watch'; }

/* ---------- Übertragung ---------- */
function localTransport() {
  const me = Math.random().toString(36).slice(2, 12);
  const open = name => {
    const ch = new BroadcastChannel('rheinfront-' + name), peers = new Map(), hs = {}, ps = new Set();
    let mine = {}, dead = false;
    const list = () => [{ peer: me, sameTab: true, presence: mine }].concat([...peers.values()]);
    const tell = () => { if (!dead) for (const f of ps) f({ peers: list() }); };
    const cast = m => { if (!dead) ch.postMessage(Object.assign({ p: me }, m)); };
    ch.onmessage = e => {
      const m = e.data;
      if (m.k === 'ev') { for (const f of hs[m.t] || []) f({ peer: m.p, sameTab: false, data: m.d }); return; }
      if (m.k === 'bye') peers.delete(m.p); else peers.set(m.p, { peer: m.p, sameTab: false, presence: m.v, at: Date.now() });
      if (m.k === 'hi') cast({ k: 'pres', v: mine });
      tell();
    };
    const beat = setInterval(() => { cast({ k: 'pres', v: mine }); let c = false; for (const [k, v] of peers) if (Date.now() - v.at > 90000) { peers.delete(k); c = true; } if (c) tell(); }, 3000);
    const bye = () => cast({ k: 'bye' });
    window.addEventListener('pagehide', bye);
    cast({ k: 'hi', v: mine });
    return {
      emit: async (t, d) => cast({ k: 'ev', t, d }),
      on(t, f) { (hs[t] = hs[t] || new Set()).add(f); return () => hs[t].delete(f); },
      presence: async p => { mine = Object.assign({}, mine, p); cast({ k: 'pres', v: mine }); tell(); },
      peers: list,
      onPeers(f) { ps.add(f); setTimeout(() => f({ peers: list() }), 0); return () => ps.delete(f); },
      leave: async () => { bye(); dead = true; clearInterval(beat); window.removeEventListener('pagehide', bye); ch.close(); },
    };
  };
  const lobby = open('lobby');
  return Object.assign({}, lobby, { join: async n => open(n), local: true });
}
let transportWait = null;
function getTransport() {
  if (NET.T) return Promise.resolve(NET.T);
  if (!transportWait) transportWait = (async () => {
    let r = null;
    const c = window.claude;
    if (c && typeof c.use === 'function') { try { r = await c.use('room'); } catch (e) { r = null; } }
    if (!r && !c && window.RTCPeerConnection && (location.protocol === 'https:' || /[?&]direkt/.test(location.search))) r = linkTransport();
    if (!r && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.BroadcastChannel) r = localTransport();
    NET.T = r; transportWait = null;
    return r;
  })();
  return transportWait;
}
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
async function pack(txt) {
  const b = await pipe(new TextEncoder().encode(txt), new CompressionStream('deflate-raw'));
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return btoa(s);
}
async function unpack(b64) {
  const s = atob(b64), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new TextDecoder().decode(await pipe(b, new DecompressionStream('deflate-raw')));
}
const cleanText = (t, n) => String(t === undefined || t === null ? '' : t).replace(/[<>&"'`\u0000-\u001f]/g, '').slice(0, n);

/* ---------- Partie eröffnen, beitreten, verlassen ---------- */
function resetNet() {
  Object.assign(NET, { on: true, hostPeer: '', seats: { DE: null, FR: null }, names: {}, q: [], n: 0, sentAt: 0, acks: {}, out: [], seq: 0, lastJson: '', idle: 0, parts: null, applied: 0, lastState: Date.now(), gone: {}, chat: [], said: {}, first: true, warned: false });
}
function selfPeer(r) { const p = r.peers().find(x => x.sameTab); return p ? p.peer : ''; }
async function hostGame(side) {
  const T = await getTransport();
  if (!T) return netFail();
  if (NET.on) netLeave();
  const code = 'g-' + linkRnd();
  let R;
  try { R = await T.join(code, true); } catch (e) { return netFail(e); }
  resetNet();
  Object.assign(NET, { host: true, role: side, room: R, code });
  chosenMode = 'net'; startGame(true);
  NET.offs = [R.onPeers(hostPeers, netLost)];
  R.presence({ host: true, name: NET.name });
  if (T.direct) toast('Partie eröffnet. Schick jetzt den Link weg.'); else { $('net').hidden = true; toast('Partie eröffnet. Mitspieler finden sie unter „Online“.'); }
  announce(); refreshNet();
}
async function joinGame(code, want) {
  const T = await getTransport();
  if (!T) return netFail();
  if (NET.on) netLeave();
  let R;
  try { R = await T.join(code); } catch (e) { return netFail(e); }
  resetNet();
  Object.assign(NET, { host: false, role: null, room: R, code, want });
  audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  NET.offs = [R.on('st', onChunk, netLost), R.onPeers(clientPeers, netLost)];
  R.presence({ name: NET.name, want, q: [] });
  toast('Verbinde mit der Partie …'); refreshNet();
}
function netLeave() {
  if (!NET.on) return;
  for (const f of NET.offs) f();
  const R = NET.room;
  NET.offs = []; NET.on = false; NET.room = null;
  if (NET.host && NET.T) NET.T.presence({ game: null });
  NET.host = false; NET.role = null;
  if (R) R.leave();
}
function netExit(msg) {
  netLeave();
  UI.started = false; UI.sel = null; UI.air = null;
  if (arms.open) closeArms();
  newGame('ai', 'hard'); syncDisp(); chosenMode = 'ai';
  document.querySelectorAll('#choose [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === 'ai' && b.dataset.diff === chosenDiff));
  $('net').hidden = true; $('end').hidden = true; openStart(false); refreshTop(); refreshPanel();
  if (msg) toast(msg);
}
function netFail(e) {
  toast(e && e.text ? e.text : e && e.code === 'not_permitted' ? 'Du darfst hier keine Partie öffnen.' : 'Keine Online-Verbindung. Öffne das Spiel über den Artefakt-Link und melde dich an.');
}
function netLost() { if (NET.on) netExit('Die Verbindung wurde getrennt.'); }

/* ---------- Gastgeber ---------- */
function announce() {
  if (!NET.host || !NET.T) return;
  const g = { c: NET.code, h: NET.name, d: !!NET.seats.DE, f: !!NET.seats.FR, t: Math.floor(S.day) + 1, w: Math.max(0, NET.room.peers().length - 1) };
  const j = JSON.stringify(g);
  if (j !== NET.lastAnn) { NET.lastAnn = j; NET.T.presence({ game: g }); }
}
function hostPeers() {
  if (!NET.on || !NET.host) return;
  const ps = NET.room.peers(), self = selfPeer(NET.room), here = new Set(ps.map(p => p.peer));
  if (NET.role && self) NET.seats[NET.role] = self;
  for (const p of ps) {
    NET.names[p.peer] = cleanText(p.presence.name, 20) || 'Spieler';
    hearChat(p);
    if (p.sameTab) continue;
    const seated = SIDES.some(s => NET.seats[s] === p.peer), w = p.presence.want === 'any' ? !seated && SIDES.find(s => !NET.seats[s]) : p.presence.want; // any = nimmt den freien Platz
    if ((w === 'DE' || w === 'FR') && !NET.seats[w] && NET.seats[other(w)] !== p.peer) {
      NET.seats[w] = p.peer; delete NET.gone[w];
      logMsg(NET.names[p.peer] + ' übernimmt ' + NAME[w] + '.', w);
      toast(NET.names[p.peer] + ' übernimmt ' + NAME[w] + '.');
    }
    const side = SIDES.find(s => NET.seats[s] === p.peer), q = p.presence.q;
    if (!Array.isArray(q)) continue;
    for (const c of q.slice(0, 20)) {
      if (!Array.isArray(c) || !Number.isInteger(c[0]) || c[0] <= (NET.acks[p.peer] || 0)) continue;
      NET.acks[p.peer] = c[0];
      if (side) try { runCmd(side, c[1], c.slice(2)); } catch (e) { /* fehlerhafter Befehl wird verworfen */ }
    }
  }
  for (const s of SIDES) if (NET.seats[s]) { if (here.has(NET.seats[s])) delete NET.gone[s]; else if (!NET.gone[s]) NET.gone[s] = Date.now(); }
  announce(); refreshNet();
}
function checkSeats() {
  for (const s of SIDES) if (NET.gone[s] && Date.now() - NET.gone[s] > 8000) {
    const nm = NET.names[NET.seats[s]] || 'Ein Spieler';
    NET.seats[s] = null; delete NET.gone[s];
    if (S.phase === 'war') S.paused = true;
    logMsg(nm + ' hat die Partie verlassen. Der Platz ' + NAME[s] + ' ist frei.', s);
    toast(nm + ' ist weg. Das Spiel hält an.');
    hostPeers();
  }
}
function collectEvents() {
  if (!NET.host) return;
  for (const e of EV) if (e.k !== 'capture' && NET.out.length < 60) NET.out.push(e);
}
let sending = false;
async function sendState() {
  if (sending || !NET.on || !NET.host) return;
  const round = (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);
  const slim = Object.assign({}, S, { log: S.log.slice(-8), aiMem: {} });
  const body = JSON.stringify({ s: slim, ev: NET.out, a: NET.acks, seats: NET.seats, names: NET.names }, round);
  if (body === NET.lastJson && ++NET.idle % 3) return; // Stillstand: seltener senden
  NET.lastJson = body; NET.out = []; sending = true;
  try {
    const z = await pack(body), n = Math.ceil(z.length / 3600), i = ++NET.seq;
    for (let k = 0; k < n && NET.on; k++) await NET.room.emit('st', { i, k, n, d: z.slice(k * 3600, (k + 1) * 3600) });
  } catch (e) {
    if (e && e.code === 'not_permitted' && !NET.warned) { NET.warned = true; netExit('Nur wer am Artefakt mitwirken darf, kann eine Partie öffnen. Beitreten geht trotzdem.'); }
  }
  sending = false;
}
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(2, (now - lastTick) / 1000);
  lastTick = now;
  if (!NET.on || !S) return;
  if (NET.host) {
    /* Liegt das Fenster im Hintergrund, rechnet der Gastgeber hier weiter */
    if (now - lastT > 400 && !S.paused && !S.over) {
      let d = dt * S.speed / SEC_PER_DAY;
      while (d > 1e-6) { const x = Math.min(0.1, d); simStep(x); d -= x; }
      collectEvents(); EV.length = 0; syncDisp();
    }
    checkSeats(); sendState(); announce();
  } else if (Date.now() - NET.lastState > 12000) netExit('Der Gastgeber ist nicht mehr erreichbar.');
}, 700);

/* ---------- Mitspieler und Zuschauer ---------- */
function pushQueue() { if (NET.room) NET.room.presence({ q: NET.q.slice(0, 10) }); }
function clientPeers() {
  if (!NET.on || NET.host) return;
  const ps = NET.room.peers();
  if (!NET.hostPeer) { const h = ps.find(p => !p.sameTab && p.presence.host === true); if (h) NET.hostPeer = h.peer; }
  for (const p of ps) hearChat(p);
  refreshNet();
}
async function onChunk(m) {
  if (!NET.on || NET.host || m.sameTab || !NET.hostPeer || m.peer !== NET.hostPeer) return;
  const d = m.data;
  if (!d || !Number.isInteger(d.i) || !Number.isInteger(d.n) || d.n < 1 || d.n > 40 || typeof d.d !== 'string' || d.i <= NET.applied) return;
  if (!NET.parts || NET.parts.i < d.i) NET.parts = { i: d.i, n: d.n, c: 0, a: [] };
  const P = NET.parts;
  if (P.i !== d.i || d.k < 0 || d.k >= P.n || P.a[d.k] !== undefined) return;
  P.a[d.k] = d.d;
  if (++P.c < P.n) return;
  try {
    const txt = await unpack(P.a.join(''));
    if (P.i <= NET.applied || !NET.on || NET.host) return;
    NET.applied = P.i;
    applyState(JSON.parse(txt, (k, v) => (typeof v === 'string' ? cleanText(v, 200) : v)));
  } catch (e) { /* beschädigtes Paket: das nächste kommt gleich */ }
}
function applyState(p) {
  const s = p.s;
  if (!s || s.v !== STATE_VERSION || !Array.isArray(s.nodes) || s.nodes.length !== NCITY || !Array.isArray(s.armies)) return;
  NET.lastState = Date.now();
  const self = selfPeer(NET.room), ack = (p.a && p.a[self]) || 0;
  NET.seats = p.seats; NET.names = p.names || {};
  const role = SIDES.find(x => p.seats[x] === self) || null;
  const left = NET.q.length;
  NET.q = NET.q.filter(c => c[0] > ack);
  if (NET.q.length !== left) pushQueue();
  if (NET.q.length && Date.now() - NET.sentAt < 3000 && !NET.first) return; // eigener Befehl noch unterwegs
  s.nodes.forEach((n, i) => { n.name = CITY_DEF[i][1]; n.id = CITY_DEF[i][0]; if (!SIDES.includes(n.owner)) n.owner = 'N'; });
  const old = NET.first ? null : S.nodes.map(n => n.owner);
  S = s;
  if (NET.first) {
    NET.first = false;
    FX.length = 0; EV.length = 0; CRATERS.length = 0; burn.fill(0);
    UI.sel = null; UI.order = null; UI.air = null; UI.started = true; endShown = false; logSeen = -1; send.push = false; resetSend(-1);
    $('start').hidden = true; $('end').hidden = true; $('net').hidden = true;
    syncDisp(); initialView();
    toast(role ? 'Du führst ' + NAME[role] + '.' : 'Du schaust zu.');
  } else {
    S.nodes.forEach((n, i) => { if (n.owner !== old[i]) EV.push({ k: 'capture', i, old: old[i], side: n.owner }); });
    if (Array.isArray(p.ev)) for (const e of p.ev.slice(0, 60)) if (e && typeof e.k === 'string' && e.k !== 'capture') EV.push(e);
  }
  if (NET.role !== role) { NET.role = role; UI.planSide = role; logSeen = -1; }
  UI.planSide = role;
  refreshTop(); refreshPanel(); refreshNet();
}
/* Zwischen zwei Lagemeldungen laufen Armeen und Flugzeuge weiter */
function netDrift(dt) {
  if (S.paused || S.over || S.phase === 'plan' || Date.now() - NET.lastState > 3000) return;
  const d = dt * S.speed / SEC_PER_DAY;
  S.day += d;
  for (const a of S.armies) a.t = Math.max(a.t, Math.min(0.995, a.t + armySpeed(a) * d / eOf(a).len));
  for (const f of S.flights) f.t = Math.max(f.t, Math.min(f.hit ? 1.99 : 0.99, f.t + d / f.dur));
}

/* ---------- Nachrichten und Fenster ---------- */
function hearChat(p) {
  const m = p.presence.say;
  if (!m || !Number.isInteger(m.n) || NET.said[p.peer] === m.n) return;
  NET.said[p.peer] = m.n;
  const t = cleanText(m.t, 120), who = cleanText(p.presence.name, 20) || 'Spieler';
  if (!t) return;
  NET.chat.push(who + ': ' + t); if (NET.chat.length > 30) NET.chat.shift();
  if (!p.sameTab) toast(who + ': ' + t);
}
function refreshNet() {
  $('b-net').classList.toggle('on', NET.on);
  $('b-net').textContent = !NET.on ? 'Online' : NET.role ? 'Online: ' + NAME[NET.role] : 'Zuschauer';
  if ($('net').hidden) return;
  show('net-lobby', !NET.on); show('net-game', NET.on); refreshInvite();
  const el = (tag, txt) => { const e = document.createElement(tag); if (txt !== undefined) e.textContent = txt; return e; };
  const btn = (txt, fn, off) => { const b = el('button', txt); b.disabled = !!off; b.addEventListener('click', fn); return b; };
  if (!NET.on) {
    const box = $('net-list'), T = NET.T;
    box.textContent = '';
    if (!T) { box.appendChild(el('p', NET.tried ? 'Keine Online-Verbindung. Öffne das Spiel über den Artefakt-Link und melde dich an.' : 'Verbinde …')); }
    const games = !T ? [] : T.peers().filter(p => !p.sameTab && p.presence.game && /^g-[a-z0-9]{1,12}$/.test(p.presence.game.c)).map(p => p.presence.game);
    if (T && !games.length) box.appendChild(el('p', 'Gerade ist keine Partie offen. Eröffne eine.'));
    for (const g of games.slice(0, 30)) {
      const r = el('div'); r.className = 'game';
      const t = el('div'); t.appendChild(el('b', 'Partie von ' + (cleanText(g.h, 20) || 'Spieler')));
      t.appendChild(el('span', 'Tag ' + (Number(g.t) || 1) + ' · ' + (g.d && g.f ? 'beide Länder besetzt' : 'ein Platz ist frei')));
      r.appendChild(t);
      const a = el('div'); a.className = 'group';
      a.appendChild(btn('Deutschland', () => joinGame(g.c, 'DE'), g.d)); a.appendChild(btn('Frankreich', () => joinGame(g.c, 'FR'), g.f)); a.appendChild(btn('Zuschauen', () => joinGame(g.c, null)));
      r.appendChild(a); box.appendChild(r);
    }
    for (const id of ['net-de', 'net-fr', 'net-w']) $(id).disabled = !T;
    $('net-hint').textContent = T && T.direct ? 'Eröffne eine Partie, dann bekommst du einen Link für deinen Freund. Eure Browser verbinden sich direkt, dabei sind eure IP-Adressen füreinander sichtbar.' : T && T.local ? 'Auf localhost verbinden sich nur Fenster in diesem Browser. Mit anderen Geräten spielst du über den Artefakt-Link.' : 'Mitspieler öffnen denselben Artefakt-Link, melden sich an und sehen deine Partie hier.';
    return;
  }
  const w = $('net-who'), ps = NET.room.peers();
  w.textContent = '';
  for (const s of SIDES) {
    const r = el('div'); r.className = 'game';
    const t = el('div'); t.appendChild(el('b', NAME[s])); t.appendChild(el('span', NET.seats[s] ? NET.names[NET.seats[s]] || 'Spieler' : 'Platz frei')); r.appendChild(t);
    if (!NET.seats[s] && !NET.role) r.appendChild(btn('Übernehmen', () => {
      if (NET.host) { NET.role = s; UI.planSide = s; hostPeers(); logSeen = -1; refreshTop(); refreshPanel(); } else { NET.want = s; NET.room.presence({ want: s }); }
    }));
    w.appendChild(r);
  }
  const zu = ps.filter(p => p.peer !== NET.seats.DE && p.peer !== NET.seats.FR).map(p => cleanText(p.presence.name, 20) || 'Spieler');
  w.appendChild(el('p', zu.length ? 'Zuschauer: ' + zu.join(', ') : 'Noch keine Zuschauer.'));
  $('net-chat').textContent = NET.chat.length ? NET.chat.slice(-8).join('\n') : 'Noch keine Nachrichten.';
}
async function openNet() {
  $('net').hidden = false; refreshNet();
  const T = await getTransport();
  NET.tried = true;
  if (T && !NET.lobbyOn) { NET.lobbyOn = true; T.onPeers(() => { if (!NET.on) refreshNet(); }); }
  refreshNet();
}
function bindNet() {
  try { NET.name = cleanText(localStorage.getItem('rheinfront-name'), 20); } catch (e) { /* ohne Speicher */ }
  $('net-name').value = NET.name;
  NET.name = NET.name || 'Spieler ' + (10 + Math.floor(Math.random() * 90));
  if (!$('net-name').value) $('net-name').value = NET.name;
  $('net-name').addEventListener('input', e => { NET.name = cleanText(e.target.value, 20) || 'Spieler'; try { localStorage.setItem('rheinfront-name', NET.name); } catch (err) { /* ohne Speicher */ } });
  $('b-net').addEventListener('click', openNet);
  $('b-online').addEventListener('click', openNet);
  $('net-close').addEventListener('click', () => { $('net').hidden = true; });
  $('net').addEventListener('click', e => { if (e.target === $('net')) $('net').hidden = true; });
  $('net-de').addEventListener('click', () => hostGame('DE'));
  $('net-fr').addEventListener('click', () => hostGame('FR'));
  $('net-w').addEventListener('click', () => hostGame(null));
  $('net-leave').addEventListener('click', () => netExit('Du hast die Partie verlassen.'));
  $('net-say').addEventListener('submit', e => {
    e.preventDefault();
    const t = cleanText($('net-text').value, 120);
    if (!t || !NET.room) return;
    $('net-text').value = '';
    NET.room.presence({ say: { n: Date.now(), t } });
  });
}
