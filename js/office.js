'use strict';
/* Büro des Präsidenten: Volk, Gesetze, Ausland, Geheimdienst, Entscheidungskarte, Generäle. */

const pct = v => Math.round(v * 100) + ' %';
function card(title, right, txt, btn) { return '<div class="card"><div class="ch"><b>' + title + '</b><span class="stock">' + right + '</span></div><p>' + txt + '</p>' + (btn || '') + '</div>'; }
function offBtn(cmd, label, off, on) { return '<button data-off="' + cmd + '"' + (off ? ' disabled' : '') + (on ? ' class="on"' : '') + '>' + label + '</button>'; }

function officeTab(side) {
  const plan = S.phase === 'plan', en = other(side), gold = S.gold[side];
  if (arms.tab === 'pres') {
    const s = S.sup[side], wait = S.speech[side] - S.day, dw = S.dipDay[side] - S.day;
    const far = S.phase !== 'war' || dw > 0 || S.day < 15, speak = plan || wait > 0, pr = S.promise[side];
    return '<div class="meter"><span>Rückhalt im Volk</span><div><i style="width:' + s.toFixed(0) + '%"></i></div><b>' + s.toFixed(0) + ' %</b></div>' +
      '<p class="note">Siege heben den Rückhalt, Verluste senken ihn. Bei fast null wirst du nach zehn Tagen gestürzt. Gerade: Kampfkraft ' + pct(supMod(side)) + ', Einnahmen ' + pct(stateIncome(side)) + '.</p>' +
      (pr ? '<p class="note"><b>Dein Versprechen:</b> Nimm noch eine Stadt ein, dir bleiben ' + days(pr.till - S.day) + '.</p>' : '') +
      '<h3>Rede an das Volk' + (wait > 0 && !plan ? ' (wieder in ' + days(wait) + ')' : '') + '</h3><div class="cards">' +
      card('Mutig', '+4 bis +8', 'Du versprühst Hoffnung. Jede vierte Rede geht schief.', offBtn('speech:mut', 'Halten', speak)) +
      card('Ehrlich', '+2 bis +4', 'Du sagst die Wahrheit. Das klappt fast immer.', offBtn('speech:ehrlich', 'Halten', speak)) +
      card('Mit Versprechen', '+9 sofort', 'Du versprichst einen Sieg in 25 Tagen. Schaffst du es nicht, verlierst du 10.', offBtn('speech:versprechen', 'Halten', speak || !!pr)) + '</div>' +
      '<h3>Frieden</h3>' + (S.offer === en ? '<p class="note"><b>' + (S.terms === 'sieg' ? NAME[en] + ' verlangt, dass du aufgibst.' : NAME[en] + ' bietet ein Unentschieden an.') + '</b> ' + offBtn('offer:annehmen', 'Annehmen', false) + '</p>' : '') +
      (S.phase === 'war' && S.day < 15 ? '<p class="note">Verhandeln geht ab Tag 16.</p>' : dw > 0 ? '<p class="note">Deine Diplomaten sind in ' + days(dw) + ' zurück.</p>' : '') + '<div class="cards">' +
      card('Unentschieden', '', 'Beide hören auf zu kämpfen. Eine Absage kostet 4 Rückhalt.', offBtn('offer:remis', 'Anbieten', far)) +
      card('Der Gegner soll aufgeben', '', 'Klappt nur, wenn du viel stärker bist.', offBtn('offer:sieg', 'Fordern', far)) +
      card('Selbst aufgeben', '', 'Der Krieg ist sofort vorbei und du verlierst.', offBtn('offer:aufgabe', arms.sure ? 'Wirklich aufgeben?' : 'Aufgeben', S.phase !== 'war')) + '</div>' +
      '<h3>Deine Generäle: ' + S.genOn[side].length + ' von ' + GEN_MAX + '</h3><p class="note">' + (S.genOn[side].length ? S.genOn[side].join(', ') + '. Ein Stern auf der Karte zeigt, wo sie sind.' : 'Noch keiner. Klicke eine Stadt mit mindestens fünf Einheiten an und setze dort einen General ein.') + '</p>';
  }
  if (arms.tab === 'law') {
    let h = '<h3>Wehrpflicht</h3><p class="note">Wer muss zur Armee? Du hast ' + Math.floor(S.men[side]) + ' Rekruten.</p><div class="cards">';
    DRAFT.forEach((d, l) => { h += card(d.name, '+' + fmt1(d.men * (0.5 + S.sup[side] / 100)) + ' am Tag', d.txt, offBtn('draft:' + l, S.draft[side] === l ? 'Gilt gerade' : 'Beschließen', S.draft[side] === l, S.draft[side] === l)); });
    h += '</div>';
    for (const k in LAWS) {
      const w = (S.lawDay[side][k] || 0) - S.day, lock = !plan && w > 0;
      h += '<h3>' + LAWS[k].name + '</h3><p class="note">' + LAWS[k].txt + (lock ? ' Wieder änderbar in ' + days(w) + '.' : '') + '</p><div class="cards">';
      LAWS[k].o.forEach((o, i) => { const on = S.law[side][k] === i; h += card(o.n, '', o.x, offBtn('law:' + k + ':' + i, on ? 'Gilt gerade' : 'Beschließen', on || lock, on)); });
      h += '</div>';
    }
    h += '<h3>Kampfweise</h3><p class="note">Eine Umstellung im Krieg kostet 150 Geld und geht alle 30 Tage.</p><div class="cards">';
    for (const k in DOCS) { const on = S.doc[side] === k; h += card(DOCS[k].name, '', DOCS[k].txt, offBtn('doc:' + k, on ? 'Gilt gerade' : 'Umstellen', on || (!plan && (gold < 150 || S.day < S.docDay[side])), on)); }
    return h + '</div>';
  }  if (arms.tab === 'dip') {
    const w = S.dipDay[side] - S.day;
    let h = '<p class="note">' + (plan ? 'Botschafter reisen erst nach der Vorbereitung.' : w > 0 ? 'Deine Diplomaten sind noch ' + days(w) + ' unterwegs.' : 'Deine Diplomaten sind bereit.') + ' Wer neutrale Länder überfällt, verliert überall Ansehen.</p><div class="cards wide">';
    for (const p in POWERS) {
      const v = S.dip[side][p], off = plan || w > 0;
      h += card(POWERS[p].name, Math.round(v) + ' von 100', 'Verhältnis zum Gegner: ' + Math.round(S.dip[en][p]) + '.',
        offBtn('dip:' + p + ':talk', 'Gesandten schicken · 50', off || gold < 50) + offBtn('dip:' + p + ':arms', 'Vier ' + POWERS[p].gift + ' erbitten · ab 60', off || v < 60) +
        offBtn('dip:' + p + ':ban', 'Sanktionen fordern · ab 72', off || v < 72) + offBtn('dip:' + p + ':corps', 'Truppen erbitten · ab 88', off || v < 88));
    }
    return h + '</div>';
  }
  if (arms.tab === 'spy') {
    const g = S.day < S.guard[side], m = S.day < S.mole[side], q = m && S.moleFake[side] ? 0.4 + hash(Math.floor(S.day / 8)) * 1.6 : 1, near = v => Math.round(v * q);
    let h = '<p class="note">' + S.agents[side] + ' Agenten frei. ' + (S.ops[side].length ? 'Unterwegs: ' + S.ops[side].map(o => AGENTS[o.op].name + ' in ' + S.nodes[o.i].name + ', noch ' + days(o.left)).join(' · ') + '.' : 'Zum Losschicken eine gegnerische Stadt anklicken.') +
      '</p><div class="cards">' + card('Agent anwerben', S.agents[side] + ' von 6', 'Verhaftete Agenten sind weg. Halte immer Ersatz bereit.', offBtn('hire', 'Anwerben · 60', S.agents[side] >= 6 || gold < 60)) +
      card('Spionageabwehr', g ? 'noch ' + days(S.guard[side] - S.day) : 'aus', '30 Tage lang scheitern gegnerische Agenten 25 % öfter. Sie sucht auch nach Maulwürfen und Doppelagenten.', '<button data-fin="guard"' + (g || plan || gold < 90 ? ' disabled' : '') + '>Einsetzen · 90</button>') +
      card('Lage beim Gegner', m ? 'Maulwurf meldet' : 'unbekannt', m ? 'Kasse etwa ' + near(S.gold[en]) + ', Rückhalt etwa ' + Math.min(100, near(S.sup[en])) + ' %. ' + near(sideAir(en).jg) + ' Jäger, ' + near(sideAir(en).bo) + ' Bomber, ' + near(S.bombs[en].rocket) + ' Raketen. Berichte können gefälscht sein.' : 'Ein Maulwurf berichtet über Kasse, Rückhalt und Luftwaffe.') +
      '</div><h3>Mögliche Einsätze</h3><p class="note">Es gibt vollen Erfolg, Teilerfolg, Fehlschlag und Verhaftung. Eine Verhaftung kann zum Skandal werden oder deinen Agenten umdrehen. Auch ein Maulwurf kann auffliegen oder falsche Berichte liefern.</p><div class="cards">';
    for (const op in AGENTS) h += card(AGENTS[op].name, AGENTS[op].cost, AGENTS[op].txt + ' Aussicht ' + pct(opChance(side, op, null, false)) + ', gründlich vorbereitet ' + pct(opChance(side, op, null, true)) + '.');
    return h + '</div>';
  }
  return '';
}
function officeClick(side, cmd) {
  const c = cmd.split(':');
  if (c[1] === 'aufgabe' && !arms.sure) { arms.sure = true; setTimeout(() => { arms.sure = false; if (arms.open) refreshArms(); }, 4000); return true; }
  if (c[0] === 'draft') return act(side, 'draft', +c[1]);
  if (c[0] === 'law') return act(side, 'law', c[1], +c[2]);
  if (c[1]) { if (c[0] !== 'dip') return act(side, c[0], c[1]); }
  if (c[0] === 'dip') return act(side, 'diplo', c[1], c[2]);
  return act(side, c[0]);
}

/* ---------- Generäle in der Befehlskarte ---------- */
function expText(u) { const x = u.xp || 0; return x < 0.12 ? 'frisch' : x < 0.35 ? 'erprobt' : x < 0.65 ? 'kampferfahren' : 'Elite'; }
function genText(u) {
  return (u.gen && u.gen.length ? u.gen.map(g => 'General ' + cleanText(g.n, 20) + ', ' + (TRAITS[g.t] ? TRAITS[g.t].name + ': ' + TRAITS[g.t].txt : '')).join('. ') + '. ' : 'Kein General. ') + 'Erfahrung: ' + expText(u) + '.';
}
function refreshGeneral(n, mine) {
  show('p-gen', mine);
  if (!mine) return;
  $('gen-info').textContent = genText(n.g);
  const b = $('b-gen'), has1 = n.g.gen && n.g.gen.length, few = uTotal(n.g) < 5, pool = freeGenerals(n.owner);
  show('gen-new', !has1);
  if (has1) return;
  setHtml('gen-pick', pool.map(g => '<option value="' + g[0] + '">' + g[0] + '</option>').join(''));
  const gp = pool.find(g => g[0] === $('gen-pick').value);
  $('gen-txt').textContent = gp ? TRAITS[gp[1]].txt : '';
  b.disabled = few || S.gold[n.owner] < GEN_COST || S.genOn[n.owner].length >= GEN_MAX || !!n.siege || !pool.length;
  b.textContent = few ? 'Ab 5 Einheiten möglich' : 'Einsetzen · ' + GEN_COST;
}
/* ---------- Entscheidungskarte ---------- */
const desk = { key: '', paused: false, side: null };
function refreshDesk() {
  let side = null;
  if (UI.started && !S.over && !watching() && $('start').hidden) for (const s of meSide() ? [meSide()] : SIDES) if (!side && S.event[s] && EVENTS[S.event[s].id]) side = s;
  const key = side ? side + S.event[side].id + S.event[side].till : '';
  if (key === desk.key) return;
  if (!NET.on) { if (key && !desk.key) { desk.paused = S.paused; S.paused = true; } else if (!key && desk.key) S.paused = desk.paused; }
  desk.key = key; desk.side = side;
  $('desk').hidden = !side;
  if (!side) return;
  const e = EVENTS[S.event[side].id];
  $('desk-side').textContent = 'Auf deinem Schreibtisch · ' + NAME[side];
  $('desk-title').textContent = e.t; $('desk-text').textContent = e.x;
  const box = $('desk-opts');
  box.textContent = '';
  e.o.forEach((o, i) => {
    const b = document.createElement('button'), t = document.createElement('small');
    b.textContent = o[0]; t.textContent = o[1]; b.appendChild(t);
    b.addEventListener('click', () => { act(side, 'decide', i); refreshDesk(); refreshTop(); });
    box.appendChild(b);
  });
  window.sfx('alarm');
}

/* ---------- Kopfzeile und Anbindung ---------- */
function refreshOffice() {
  const me = meSide(), side = S.phase === 'plan' && UI.planSide ? UI.planSide : me;
  show('b-pres', !watching()); show('t-state', !!side);
  if (side) {
    $('ts-sup').textContent = Math.round(S.sup[side]) + ' %'; $('ts-men').textContent = Math.floor(S.men[side]);
    $('ts-sup').classList.toggle('neg', S.sup[side] < 25); $('ts-men').classList.toggle('neg', S.men[side] < 5);
  }
  $('b-pres').classList.toggle('on', !!side && S.offer === other(side));
  $('b-map').classList.toggle('on', !!UI.build); show('b-map', !watching());
  refreshDesk(); refreshCoach(); refreshAdvice(); refreshWorks();
}
function bindOffice() {
  $('b-pres').addEventListener('click', () => openArms('pres'));
  $('b-gen').addEventListener('click', () => {
    const n = UI.sel && UI.sel.kind === 'node' ? S.nodes[UI.sel.i] : null;
    if (!n) return;
    if (act(n.owner, 'general', n.i, $('gen-pick').value)) window.sfx('capture'); else toast(ERR);
    refreshPanel(); refreshTop();
  });
  $('b-para3').addEventListener('click', () => {
    const n = UI.sel && UI.sel.kind === 'node' ? S.nodes[UI.sel.i] : null;
    if (n && !act(n.owner, 'recruit', n.i, 'para', 2)) toast(ERR || 'Hier geht das gerade nicht.');
    refreshPanel(); refreshTop();
  });
  $('s-night').addEventListener('change', e => { send.night = e.target.checked; });
  $('s-care').addEventListener('change', e => { send.care = e.target.checked; refreshPanel(); });
  $('b-rules').addEventListener('click', () => { $('help').hidden = false; });
  $('b-help').addEventListener('click', () => { $('help').hidden = false; });
  $('help-close').addEventListener('click', () => { $('help').hidden = true; });
  $('help').addEventListener('click', e => { if (e.target === $('help')) $('help').hidden = true; });
}
