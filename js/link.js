'use strict';
/* Online ohne Konto: Zwei Browser verbinden sich direkt (WebRTC). Freie MQTT-Vermittler stellen nur den Kontakt her und sehen
   nur verschlüsselte Nachrichten, denn der Schlüssel steckt im Einladungslink. Der Gastgeber steht in der Mitte, alle Gäste sind
   nur mit ihm verbunden. Bietet dieselben Funktionen wie der Raum auf claude.ai. */

const LINK_HUBS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const LINK_ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };
const LINK_MAX = 12, LINK_MSG = 30000;
const linkErr = t => Object.assign(new Error(t), { text: t });
const linkRnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');

/* ---------- Vermittlung: kleinster nötiger Teil von MQTT 3.1.1 ---------- */
const mqText = s => { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function mqPacket(head, body) { const l = []; let n = body.length; do { const x = n % 128; n >>= 7; l.push(n ? x | 128 : x); } while (n); return new Uint8Array([head, ...l, ...body]); }
function mqRead(b) { // Inhalt einer PUBLISH-Nachricht ohne Empfangsbestätigung
  let i = 1, n = 0, s = 0;
  do { n |= (b[i] & 127) << s; s += 7; } while (b[i++] & 128 && i < 5);
  const t = b[i] << 8 | b[i + 1];
  return b.subarray(i + 2 + t, i + n);
}
async function linkKey(code) {
  const h = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rheinfront/' + t + '/' + code)));
  return { topic: 'rheinfront/' + Array.from((await h('raum')).slice(0, 12), x => x.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', await h('schluessel'), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
async function linkSignal(code, id, hear) {
  const K = await linkKey(code), hubs = new Map(), seen = new Set();
  let dead = false, first = null;
  const take = async raw => {
    try {
      const m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, K.key, raw.slice(12))));
      if (dead || m.dst !== id || seen.has(m.i)) return; // dieselbe Nachricht kommt über beide Vermittler
      seen.add(m.i); hear(m);
    } catch (e) { /* fremde oder beschädigte Nachricht */ }
  };
  const plug = url => {
    if (dead) return;
    let w;
    try { w = new WebSocket(url, 'mqtt'); } catch (e) { return; }
    w.binaryType = 'arraybuffer';
    w.onopen = () => w.send(mqPacket(0x10, [...mqText('MQTT'), 4, 2, 0, 40, ...mqText('rf' + linkRnd())]));
    w.onmessage = e => {
      const b = new Uint8Array(e.data), k = b[0] >> 4;
      if (k === 2) w.send(mqPacket(0x82, [0, 1, ...mqText(K.topic), 0])); else if (k === 9) { hubs.set(url, w); if (first) first(); } else if (k === 3 && b.length < 20000) take(mqRead(b));
    };
    w.onclose = () => { if (hubs.get(url) === w) hubs.delete(url); if (!dead) setTimeout(() => plug(url), 4000); };
  };
  const beat = setInterval(() => { for (const w of hubs.values()) if (w.readyState === 1) w.send(new Uint8Array([0xC0, 0])); }, 20000);
  const api = {
    async send(type, dst, payload) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), txt = new TextEncoder().encode(JSON.stringify({ i: linkRnd(), src: id, dst, type, payload }));
      const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, K.key, txt)), p = mqPacket(0x30, [...mqText(K.topic), ...iv, ...box]);
      for (const w of hubs.values()) if (w.readyState === 1) w.send(p);
    },
    close() { dead = true; clearInterval(beat); for (const w of hubs.values()) w.close(); },
  };
  /* Fertig, wenn beide Vermittler stehen, oder kurz nach dem ersten */
  await new Promise((ok, no) => {
    const late = setTimeout(() => { api.close(); no(linkErr('Die Vermittlung im Internet antwortet nicht. Versuch es gleich noch einmal.')); }, 10000);
    first = () => { clearTimeout(late); if (hubs.size === LINK_HUBS.length) ok(); else setTimeout(ok, 2500); };
    LINK_HUBS.forEach(plug);
  });
  return api;
}
/* Wartet, bis alle Netzwege gesammelt sind, und liefert dann die fertige Beschreibung */
function linkGathered(pc) {
  return new Promise(ok => {
    const done = () => ok({ type: pc.localDescription.type, sdp: pc.localDescription.sdp });
    if (pc.iceGatheringState === 'complete') { done(); return; }
    const t = setTimeout(done, 3000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
  });
}
/* Gemeinsamer Teil: Zuhörer und Teilnehmerliste */
function linkRoom(me) {
  const hs = {}, ps = new Set(), lost = new Set();
  const R = {
    mine: {}, others: new Map(), dead: false,
    list: () => [{ peer: me, sameTab: true, presence: R.mine }].concat([...R.others].map(([peer, presence]) => ({ peer, sameTab: false, presence }))),
    tell() { if (!R.dead) for (const f of [...ps]) f({ peers: R.list() }); },
    fire(t, peer, data) { for (const f of hs[t] || []) f({ peer, sameTab: false, data }); },
    gone() { if (!R.dead) for (const f of [...lost]) f(); },
  };
  R.api = {
    on(t, f) { (hs[t] = hs[t] || new Set()).add(f); return () => hs[t].delete(f); },
    peers: R.list,
    onPeers(f, l) { ps.add(f); if (l) lost.add(l); setTimeout(() => { if (ps.has(f)) f({ peers: R.list() }); }, 0); return () => { ps.delete(f); lost.delete(l); }; },
  };
  return R;
}
const linkRead = d => { if (typeof d !== 'string' || d.length > LINK_MSG) return null; try { const m = JSON.parse(d); return m && typeof m === 'object' ? m : null; } catch (e) { return null; } };

async function linkHost(code) {
  const me = 'gastgeber', R = linkRoom(me), cons = new Map();
  let lastAll = '';
  const post = (c, m) => { if (c.dc && c.dc.readyState === 'open') try { c.dc.send(JSON.stringify(m)); } catch (e) { /* Kanal schließt gerade */ } };
  const share = () => {
    const all = R.list().map(p => { const v = Object.assign({}, p.presence); delete v.q; return [p.peer, v]; }), j = JSON.stringify(all);
    if (j !== lastAll) { lastAll = j; for (const c of cons.values()) post(c, { k: 'all', v: all }); }
    R.tell();
  };
  const drop = c => { c.pc.close(); if (cons.get(c.id) === c) { cons.delete(c.id); R.others.delete(c.id); share(); } };
  const sig = await linkSignal(code, me, async m => {
    if (m.type !== 'OFFER' || R.dead || typeof m.src !== 'string' || !m.payload || !m.payload.sdp) return;
    const old = cons.get(m.src);
    if (!old && cons.size >= LINK_MAX) return;
    if (old) { cons.delete(m.src); old.pc.close(); }
    const pc = new RTCPeerConnection(LINK_ICE), c = { id: m.src, pc, dc: null };
    cons.set(c.id, c);
    const late = setTimeout(() => { if (!c.dc || c.dc.readyState !== 'open') drop(c); }, 30000);
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') drop(c); };
    pc.ondatachannel = e => {
      c.dc = e.channel;
      c.dc.onopen = () => { clearTimeout(late); lastAll = ''; share(); };
      c.dc.onclose = () => drop(c);
      c.dc.onmessage = x => {
        const d = linkRead(x.data);
        if (!d || cons.get(c.id) !== c) return;
        if (d.k === 'bye') { drop(c); return; }
        if (d.k === 'pres' && d.v && typeof d.v === 'object') { delete d.v.host; R.others.set(c.id, d.v); share(); }
      };
    };
    try {
      await pc.setRemoteDescription(m.payload.sdp);
      await pc.setLocalDescription(await pc.createAnswer());
      sig.send('ANSWER', c.id, { sdp: await linkGathered(pc) });
    } catch (e) { drop(c); }
  });
  const bye = () => { for (const c of cons.values()) post(c, { k: 'bye' }); };
  window.addEventListener('pagehide', bye);
  return Object.assign(R.api, {
    emit: async (t, d) => { const m = { k: 'ev', t, d }; for (const c of cons.values()) if (c.dc && c.dc.bufferedAmount < 1e6) post(c, m); },
    presence: async p => { R.mine = Object.assign({}, R.mine, p); share(); },
    leave: async () => { bye(); R.dead = true; window.removeEventListener('pagehide', bye); sig.close(); setTimeout(() => { for (const c of cons.values()) c.pc.close(); cons.clear(); }, 300); },
  });
}

async function linkGuest(code) {
  const me = 'rf-' + linkRnd(), host = 'gastgeber', R = linkRoom(me);
  let pc = null, dc = null, heard = false, tries = 0;
  const post = m => { if (dc && dc.readyState === 'open') try { dc.send(JSON.stringify(m)); } catch (e) { /* Kanal schließt gerade */ } };
  const sig = await linkSignal(code, me, m => {
    if (m.type === 'ANSWER') heard = true;
    if (m.type === 'ANSWER' && m.src === host && m.payload && pc && pc.signalingState === 'have-local-offer') pc.setRemoteDescription(m.payload.sdp).catch(() => {});
  });
  const dial = () => new Promise((ok, no) => {
    const p = new RTCPeerConnection(LINK_ICE), c = p.createDataChannel('spiel');
    let up = false, over = false;
    const end = e => { if (over) return; over = true; clearTimeout(late); clearTimeout(none); p.close(); if (up) again(); else no(e); };
    const late = setTimeout(() => end(linkErr('Keine direkte Verbindung möglich. Versucht es in einem anderen WLAN oder über einen Handy-Hotspot.')), 20000);
    const none = setTimeout(() => { if (!heard) end(linkErr('Diese Partie ist nicht offen. Dein Freund muss sein Fenster offen lassen, sonst lass dir einen neuen Link schicken.')); }, 12000);
    pc = p; dc = c; heard = false;
    p.onconnectionstatechange = () => { if (p.connectionState === 'failed') end(linkErr('Keine direkte Verbindung möglich. Versucht es in einem anderen WLAN oder über einen Handy-Hotspot.')); };
    c.onopen = () => { up = true; tries = 0; clearTimeout(late); post({ k: 'pres', v: R.mine }); ok(); };
    c.onclose = () => end(linkErr('Die Verbindung wurde getrennt.'));
    c.onmessage = x => {
      const d = linkRead(x.data);
      if (!d || R.dead) return;
      if (d.k === 'bye') { over = true; p.close(); R.gone(); } else if (d.k === 'ev') R.fire(d.t, host, d.d);
      else if (d.k === 'all' && Array.isArray(d.v)) { R.others = new Map(d.v.filter(q => Array.isArray(q) && q[0] !== me && q[1]).map(q => [q[0], q[1]])); R.tell(); }
    };
    p.createOffer().then(o => p.setLocalDescription(o)).then(() => linkGathered(p)).then(s => { if (!over) sig.send('OFFER', host, { sdp: s }); }).catch(end);
  });
  /* Kurzer Aussetzer: mit derselben Kennung neu verbinden, dann bleibt der Platz erhalten */
  const again = () => { if (R.dead) return; if (++tries > 3) { R.gone(); return; } setTimeout(() => { if (!R.dead) dial().catch(again); }, 500); };
  try { await dial(); } catch (e) { R.dead = true; sig.close(); throw e; }
  const bye = () => post({ k: 'bye' });
  window.addEventListener('pagehide', bye);
  return Object.assign(R.api, {
    emit: async () => {},
    presence: async p => { R.mine = Object.assign({}, R.mine, p); post({ k: 'pres', v: R.mine }); R.tell(); },
    leave: async () => { bye(); R.dead = true; window.removeEventListener('pagehide', bye); sig.close(); setTimeout(() => pc.close(), 300); },
  });
}
function linkTransport() {
  return { direct: true, peers: () => [], onPeers: () => () => {}, presence: async () => {}, join: (code, host) => (host ? linkHost(code) : linkGuest(code)) };
}

/* ---------- Einladung ---------- */
function linkUrl() { return location.href.split('#')[0] + '#' + NET.code; }
function linkCode(t) { const m = /g-[a-z0-9]{1,12}/.exec(String(t).toLowerCase()); return m ? m[0] : ''; }
async function linkJoin(code) {
  if (!code) { toast('Das ist kein gültiger Link oder Code.'); return; }
  const b = $('net-go'); b.disabled = true; b.textContent = 'Verbinde …';
  await joinGame(code, 'any');
  b.disabled = false; b.textContent = 'Mitspielen';
}
function refreshInvite() {
  const d = !!(NET.T && NET.T.direct);
  show('net-direct', d); show('net-open', !d);
  show('net-invite', d && NET.on && NET.host);
  if (d && NET.on && NET.host) $('net-url').value = linkUrl();
}
function bindLink() {
  $('net-copy').addEventListener('click', async () => {
    $('net-url').select();
    let ok = false;
    try { await navigator.clipboard.writeText($('net-url').value); ok = true; } catch (e) { ok = document.execCommand('copy'); }
    toast(ok ? 'Link kopiert. Schick ihn deinem Freund.' : 'Markiere den Link und kopiere ihn selbst.');
  });
  $('net-join').addEventListener('submit', e => { e.preventDefault(); linkJoin(linkCode($('net-code').value)); });
  const invited = () => { const c = /^#g-/.test(location.hash) ? linkCode(location.hash) : ''; if (c && !NET.on) { $('net-code').value = c; openNet().then(() => toast('Du bist eingeladen. Klicke auf „Mitspielen“.')); } };
  window.addEventListener('hashchange', invited);
  invited();
}
