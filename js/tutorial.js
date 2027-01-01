'use strict';
/* Tutorial in Kapiteln. Schritt: t Titel, x Text, do Aufgabe, ok Aufgabe erledigt, pre Vorbereitung, sel/tab Stadt und Reiter öffnen,
   win Fenster öffnen, glow Element hervorheben, ping Stadt markieren, run Zeit läuft. Jeder Schritt lässt sich auch mit „Weiter“ überspringen. */

const cityN = id => S.nodes[CITY_IDX[id]];
const T_ = {
  rich() { S.gold.DE = Math.max(S.gold.DE, 1500); S.men.DE = Math.max(S.men.DE, 60); },
  war() { T_.rich(); if (S.phase !== 'war') { declareWar('DE'); EV.length = 0; } },
  fly() { T_.war(); S.weather = 'klar'; S.wNext = S.day + 30; const n = cityN('fra'); if (n.owner !== 'DE') return; n.air.ready = 0; n.air.bo = Math.max(3, n.air.bo); n.air.jg = Math.max(3, n.air.jg); },
  hold() { const n = cityN('saa'); if (n.owner === 'DE') { n.g.pz = Math.max(n.g.pz, 6); n.g.inf = Math.max(n.g.inf, 9); n.g.art = Math.max(n.g.art, 3); } },
};
const CHAPTERS = [
  { name: 'Das Ziel', steps: [
    { t: 'Willkommen, Präsident!', x: 'Du führst Deutschland (gelb). Dein Gegner ist Frankreich (blau). Graue Länder sind neutral. Hier lernst du alles in kleinen Schritten.' },
    { t: 'So gewinnst du', x: 'Erobere Paris und halte die Stadt 15 Tage lang. Dann gibt Frankreich auf. Der Gegner gewinnt genauso, wenn er Berlin hält.', ping: 'par' },
    { t: 'Die Karte', x: 'Jeder Kreis ist eine Stadt. Die Zahl darunter zeigt, wie viele Truppen dort sind. Ein „?“ heißt: Du weißt es nicht. Die rot-weiße Linie ist die Front.', ping: 'saa' },
    { t: 'Karte bewegen', x: 'Ziehe an einer leeren Stelle, um die Karte zu verschieben. Mit dem Mausrad oder zwei Fingern zoomst du.' },
    { t: 'Deine vier Werte', x: 'Oben siehst du dein Geld, das Volk, die Rekruten und die Stärke beider Armeen. Geld und Rekruten brauchst du für Truppen. Das Volk muss hinter dir stehen.', glow: '#t-state' },
    { t: 'Die Zeit', x: 'Mit Pause hältst du die Zeit an. Auch in der Pause kannst du alle Befehle geben. Mit 1×, 2× und 4× läuft sie schneller. Hier im Tutorial steht die Zeit meistens still.', glow: '#sp-0' },
    { t: 'Eine Stadt öffnen', x: 'Klicke eine Stadt an, um ihr Befehle zu geben.', do: 'Klicke auf Saarbrücken (blinkender Ring).', ping: 'saa', ok: () => UI.sel && UI.sel.i === CITY_IDX.saa && UI.sel.kind === 'node' },
    { t: 'Vier Reiter', x: '„Truppen“ schickt Armeen los. „Luft“ ist für Flugzeuge. „Ausbilden“ macht neue Truppen. „Bauen“ macht die Stadt stärker.', sel: 'saa', glow: '#p-tabs' },
  ] },
  { name: 'Truppen und Armeen', steps: [
    { t: 'Drei Arten von Truppen', x: 'Soldaten sind billig und halten die Stellung. Panzer sind schnell und stark im offenen Feld. Kanonen schießen Festungen kaputt, sind aber allein schutzlos. Am besten mischst du alle drei.', sel: 'saa', tab: 'heer', glow: '#p-units' },
    { t: 'Truppen ausbilden', x: 'Jede Einheit kostet Geld und Rekruten. Im Krieg dauert die Ausbildung ein paar Tage.', do: 'Klicke drei Mal auf „Panzer“.', pre: T_.rich, sel: 'saa', tab: 'aus', glow: '#r-pz', ok: b => b.gold - S.gold.DE >= 200 },
    { t: 'Dauerauftrag', x: 'Hier stellst du ein, was die Stadt immer weiter ausbilden soll. Das läuft von selbst, solange Geld und Rekruten reichen.', sel: 'saa', tab: 'aus', glow: '#l-auto' },
    { t: 'Ein General', x: 'Eine Armee mit General ist besser. Jeder General kann etwas anderes. Du suchst ihn dir selbst aus. Ein Stern auf der Karte zeigt, wo er ist.', do: 'Wähle einen General und klicke auf „Einsetzen“.', pre() { T_.rich(); T_.hold(); }, sel: 'saa', tab: 'heer', glow: '#p-gen', ok: () => S.genOn.DE.length > 0 },
    { t: 'Erfahrung', x: 'Truppen, die Kämpfe überleben, werden immer besser. Neue Rekruten machen die Armee wieder unerfahrener. Geht die Armee unter, ist auch der General weg.' },
    { t: 'Truppen verschieben', x: 'Du kannst Truppen jederzeit in eine andere Stadt bringen. Mit den Reglern wählst du genau, wie viele gehen. Vor dem Krieg sind sie sofort da.', sel: 'fra', tab: 'heer', glow: '#p-goal' },
  ] },
  { name: 'Angreifen und verteidigen', steps: [
    { t: 'Kampfweise', x: 'Vor dem Krieg wählst du eine Kampfweise. „Schneller Angriff“ hilft Panzern. „Gute Verteidigung“ hilft Festungen. „Starke Luftwaffe“ macht Flugzeuge billiger. Später kannst du sie im Büro ändern.', glow: '#pl-doc', plan: true },
    { t: 'Krieg erklären', x: 'Wer den Krieg erklärt, kämpft acht Tage lang 20 % stärker. Du kannst auch erst im Frieden aufrüsten. Dann kann der Gegner dich aber überraschen.', do: 'Klicke auf „Krieg erklären“.', glow: '#pl-war', plan: true, ok: () => S.phase === 'war' },
    { t: 'Ziel aussuchen', x: 'In der Liste stehen alle Nachbarstädte. Grün heißt gute Chance, Gelb heißt knapp, Rot heißt: Lass es lieber.', do: 'Klicke auf „Angriff: Metz“.', pre() { T_.war(); T_.hold(); const m = cityN('met'); if (m.owner === 'FR' && !m.siege) { m.g = uZero(); m.g.inf = 3; m.fort = 0; m.ent = 0; } }, sel: 'saa', tab: 'heer', glow: '#p-goal', ping: 'met', ok: b => S.armies.some(a => a.side === 'DE' && !b.ids.includes(a.id)) },
    { t: 'Deine Armee marschiert', x: 'Schau zu, wie sie läuft. Trifft sie auf den Feind, beginnt der Kampf von selbst. Schneller geht es auch: Ziehe einfach mit der Maus von deiner Stadt zum Ziel.', run: true, ping: 'met' },
    { t: 'Eigene Wege', x: 'Du musst nicht auf den Straßen bleiben. Zeichne den Weg selbst, zum Beispiel um eine Festung herum. Im Gelände geht es langsamer, und ohne Nachschub verlierst du Leute.', do: 'Klicke auf „Eigenen Weg zeichnen“. Zeichne dann von Frankfurt zu einer anderen Stadt.', pre: T_.war, sel: 'fra', tab: 'heer', glow: '#b-way', ok: () => S.armies.some(a => a.side === 'DE' && a.way) },
    { t: 'Unterwegs umlenken', x: 'Klicke eine marschierende Armee an. Du kannst ihren Weg löschen. Dann läuft sie zurück oder bleibt stehen. Mit „Umlenken“ schickst du sie zu einer anderen Stadt. Aus einem Kampf kommst du mit „Rückzug“ heraus.' },
    { t: 'Durchbruch und Eilmarsch', x: 'Bei „Durchbruch“ stürmen deine Truppen nach dem Sieg sofort weiter. Bei „Eilmarsch“ sind sie schneller, aber einige fallen aus.', sel: 'saa', tab: 'heer', open: 'd-more', glow: '#d-more' },
    { t: 'Beschießen', x: 'Stehen Kanonen in der Stadt, kannst du die Nachbarstadt beschießen. Das schwächt den Gegner vor dem Angriff.', pre: T_.hold, sel: 'saa', tab: 'heer', open: 'd-more', glow: '#b-shell' },
    { t: 'Verteidigen', x: 'Du bestimmst, wie die Stadt sich wehrt. „Bis zuletzt halten“ schützt besser. Bei „Lieber ausweichen“ fliehen die Truppen, bevor sie vernichtet werden.', sel: 'saa', tab: 'heer', open: 'd-more', glow: '#l-stance' },
    { t: 'Rückzug', x: 'Läuft ein Angriff schlecht, klicke die umkämpfte Stadt an und befiehl den Rückzug. So rettest du den Rest deiner Armee.' },
  ] },
  { name: 'Nachschub, Gelände, Wetter', steps: [
    { t: 'Nachschub', x: 'Truppen brauchen Essen und Munition. Das kommt aus Städten mit einem Quadrat in der Mitte, den Depots. Eine Stadt ohne Verbindung zum Depot bekommt ein rotes Warndreieck.', ping: 'dor' },
    { t: 'Einkesseln', x: 'Schneide dem Gegner den Weg zu seinen Depots ab. Seine Truppen werden dann jeden Tag schwächer. Pass auf, dass dir das nicht selbst passiert.' },
    { t: 'Gelände', x: 'Zwei blaue Striche auf der Straße sind ein Fluss. Er hilft dem Verteidiger. In Wald (gepunktet) und Gebirge (gestrichelt) sind Panzer schwächer und alle langsamer.' },
    { t: 'Wetter', x: 'Bei Regen bleiben Flugzeuge am Boden und die Straßen werden schlammig. Schnee macht alle langsamer. Das Wetter steht oben neben dem Datum.', glow: '.clock' },
    { t: 'Neutrale Länder', x: 'Durch Belgien kommst du an den Festungen vorbei. Aber wer zuerst ein neutrales Land angreift, verliert Ansehen, und der Gegner bekommt extra Truppen.', ping: 'lue' },
  ] },
  { name: 'Flugzeuge und Bomben', steps: [
    { t: 'Jäger und Bomber', x: 'Bomber greifen Städte und Armeen an. Jäger beschützen sie und schießen feindliche Flugzeuge ab. Beide starten nur in einem Umkreis um ihre Stadt.', pre: T_.fly, sel: 'fra', tab: 'luft', glow: '#p-air' },
    { t: 'Bomben auswählen', x: 'Jede Bombe ist für etwas anderes gut. Klicke eine an, dann steht darunter, was sie kann. Neue Bomben kaufst du oben unter „Waffen“.', pre: T_.fly, sel: 'fra', tab: 'luft', glow: '#air-load' },
    { t: 'Einen Angriff fliegen', x: 'Bomben können danebengehen, vor allem nachts oder wenn du das Ziel nicht siehst.', do: 'Klicke auf „Bomben“ und danach auf Metz.', pre: T_.fly, sel: 'fra', tab: 'luft', glow: '[data-ak=strike]', ping: 'met', ok: () => S.flights.some(f => f.side === 'DE' && f.kind === 'strike') },
    { t: 'Die Bomber fliegen', x: 'Nach dem Angriff kehren sie zurück und müssen ein paar Tage gewartet werden.', run: true },
    { t: 'Aufklären und verlegen', x: '„Aufklären“ zeigt dir zwölf Tage lang, was in einer Stadt steht. „Verlegen“ bringt die Flugzeuge in eine andere Stadt. Wird eine Stadt überrannt, verlierst du Flugzeuge.', pre: T_.fly, sel: 'fra', tab: 'luft', glow: '[data-ak=recon]' },
    { t: 'Automatik', x: 'Hier bestimmst du, was die Flugzeuge von allein tun: den Truppen helfen, ständig bombardieren oder auf deinen Befehl warten.', pre: T_.fly, sel: 'fra', tab: 'luft', open: 'd-air', glow: '#d-air' },
  ] },
  { name: 'Luftlandung und Raketen', steps: [
    { t: 'Fallschirmspringer', x: 'Sie springen hinter der Front ab. So nimmst du schwach besetzte Städte ein oder schneidest den Nachschub ab.', do: 'Klicke zwei Mal auf „2 Springer ausbilden“.', pre() { T_.fly(); if (S.phase === 'war') cityN('fra').para = Math.max(cityN('fra').para, 2); }, sel: 'fra', tab: 'luft', glow: '#b-para3', ok: () => cityN('fra').para + cityN('fra').queue.filter(q => q.ty === 'para').length >= 4 },
    { t: 'Abspringen', x: 'Die Landung kann klappen, verstreut enden oder ganz schiefgehen. Flak, Schnee und Nacht machen es schwerer. Ein bekanntes Ziel macht es leichter.', do: 'Klicke auf „Hinter der Front abspringen“ und danach auf Straßburg.', pre() { T_.fly(); cityN('fra').para = Math.max(cityN('fra').para, 4); }, sel: 'fra', tab: 'luft', glow: '[data-ak=drop]', ping: 'str', ok: () => S.flights.some(f => f.side === 'DE' && f.kind === 'drop') },
    { t: 'Die Springer sind unterwegs', x: 'Schick ihnen bald normale Truppen nach. Allein halten sie nicht lange durch.', run: true, ping: 'str' },
    { t: 'Nachteinsatz', x: 'Nachts treffen dich weniger Jäger und Flak. Dafür geht öfter etwas daneben. Der Schalter gilt für Bomber und Springer.', sel: 'fra', tab: 'luft', glow: '#l-night' },
    { t: 'Fernraketen', x: 'Erforsche zuerst die Raketentechnik, dann kannst du Raketen kaufen. Sie fliegen auch bei Regen, und niemand kann sie abschießen. Treffen müssen sie trotzdem erst.', sel: 'fra', tab: 'luft', glow: '#b-rocket' },
  ] },
  { name: 'Spione', steps: [
    { t: 'Einen Spion losschicken', x: 'Klicke eine feindliche Stadt an. Bei jedem Auftrag stehen der Preis und die Chance.', do: 'Klicke auf „Ausspähen“.', pre() { T_.war(); S.agents.DE = Math.max(2, S.agents.DE); }, sel: 'rei', glow: '#p-agent', ok: b => S.ops.DE.length > b.ops },
    { t: 'Was passieren kann', x: 'Ein Auftrag dauert ein paar Tage. Er kann ganz klappen, halb klappen oder scheitern. Wird dein Spion verhaftet, ist er weg. Manchmal gibt es einen Skandal, oder er arbeitet dann für den Gegner.', run: true },
    { t: 'Der Maulwurf', x: 'Ein Maulwurf sitzt beim Gegner im Stab und verrät dir seine Pläne. Er kann scheitern, auffliegen oder dir falsche Berichte schicken. Glaub ihm also nicht alles.', sel: 'rei', glow: '[data-op=mole]' },
    { t: 'Gründlich vorbereiten', x: 'Mit diesem Haken dauert es doppelt so lang, klappt aber öfter.', sel: 'rei', glow: '#l-care' },
    { t: 'Dein Geheimdienst', x: 'Hier wirbst du neue Spione an. Mit der Spionageabwehr fängst du die Spione des Gegners.', win: 'spy' },
  ] },
  { name: 'Bauen', steps: [
    { t: 'In der Stadt bauen', x: 'Eine Festung schützt die Truppen. Flak schießt auf Flugzeuge. Fabriken bringen mehr Geld. Minen treffen den nächsten Angreifer. Ein Depot liefert Nachschub.', pre: T_.rich, sel: 'saa', tab: 'bau', glow: '#p-build' },
    { t: 'Überall bauen', x: 'Du kannst auch mitten in die Landschaft bauen. Der Kreis zeigt, wie weit ein Bau wirkt. Grün heißt: Hier geht es.', do: 'Wähle „Bunker“ und klicke auf eine freie Stelle in Deutschland.', pre: T_.rich, map: true, glow: '#works', ok: b => S.works.filter(w => w.side === 'DE').length > b.works },
    { t: 'Sechs Bauten', x: 'Bunker schießen auf Feinde. Straßensperren bremsen sie. Minenfelder explodieren. Flakstellungen treffen Flugzeuge. Radartürme zeigen Städte. Versorgungslager liefern Nachschub. Nimmt der Gegner das Gebiet ein, sind sie weg.', pre: T_.rich, map: true, glow: '#works' },
  ] },
  { name: 'Waffen, Forschung, Geld', steps: [
    { t: 'Forschen', x: 'Forschung macht deine Truppen auf Dauer besser. Jede Technik hat drei Stufen. Im Krieg laufen zwei Projekte gleichzeitig.', do: 'Kaufe irgendeine Technik.', pre: T_.rich, win: 'tech', ok: b => S.lab.DE.length > b.lab || Object.keys(S.tech.DE).length > b.tech },
    { t: 'Bomben kaufen', x: 'Hier kaufst du Bomben und Raketen auf Vorrat. Gegen Festungen nimmst du Bunkerbrecher, gegen Fabriken Brandbomben, gegen Armeen Splitterbomben.', win: 'bomb' },
    { t: 'Geld', x: 'Deine Städte bringen jeden Tag Geld. Truppen kosten jeden Tag etwas. Reicht es nicht, kannst du dir Geld leihen. Du musst es aber zurückzahlen. Propaganda macht deine Truppen zwölf Tage stärker.', win: 'fin' },
  ] },
  { name: 'Dein Amt als Präsident', steps: [
    { t: 'Das Volk', x: 'Der Rückhalt zeigt, wie viele Menschen hinter dir stehen. Viel Rückhalt bringt mehr Geld und stärkere Truppen. Verluste senken ihn, Siege heben ihn. Fällt er fast auf null, wirst du gestürzt.', win: 'pres' },
    { t: 'Reden', x: 'Eine mutige Rede bringt viel, kann aber schiefgehen. Eine ehrliche ist sicherer. Mit einem Versprechen gewinnst du sofort viel. Brichst du es, wird das Volk wütend.', win: 'pres' },
    { t: 'Gesetze', x: 'Du bestimmst die Wehrpflicht, die Steuern, was die Fabriken bauen, wer Essen bekommt, was Zeitungen schreiben und wie du mit eroberten Städten umgehst. Alles hat einen Vorteil und einen Nachteil.', do: 'Ändere irgendein Gesetz.', win: 'law', ok: b => JSON.stringify([S.law.DE, S.draft.DE, S.doc.DE]) !== b.law },
    { t: 'Andere Länder', x: 'Großbritannien, die USA und Italien können dir helfen. Schicke erst Gesandte. Ist das Verhältnis gut genug, bekommst du Waffen, Sanktionen gegen den Gegner oder sogar Truppen.', win: 'dip' },
    { t: 'Dein Schreibtisch', x: 'Immer wieder musst du schwierige Fragen entscheiden. Oft weißt du nicht, wie es ausgeht.', do: 'Entscheide dich.', low: true, pre() { T_.rich(); S.event.DE = { id: 'streik', till: S.day + 99 }; }, ok: () => !S.event.DE },
    { t: 'Frieden', x: 'Ab Tag 16 kannst du verhandeln. Du kannst ein Unentschieden anbieten, den Gegner zum Aufgeben auffordern oder selbst aufgeben. Je besser du dastehst, desto eher sagt er Ja.', win: 'pres' },
  ] },
  { name: 'Tipps und los', steps: [
    { t: 'Dein Berater', x: 'Er zeigt dir links immer die wichtigsten Dinge. Klicke auf einen Satz, und du landest gleich an der richtigen Stelle.', pre: T_.war, adv: true, glow: '#advice' },
    { t: 'Drei gute Regeln', x: 'Greife nur mit doppelter Stärke an, am besten aus zwei Städten zugleich. Lass keine Stadt an der Front leer. Gib dein Geld aus, statt es zu sammeln.' },
    { t: 'Eigene Spielregeln', x: 'Im Startfenster unter „Eigene Regeln“ bestimmst du Startgeld, Wetter, Jahreszeit, wie stark der Gegner ist und vieles mehr.' },
    { t: 'Gegen andere spielen', x: 'Im Menü unter „Online“ eröffnest du eine Partie und lädst einen Freund ein. Alle anderen können zuschauen. Beide Seiten müssen auf „Bereit“ klicken.', glow: '#b-menu' },
    { t: 'Fertig!', x: 'Du kennst jetzt alles. Du kannst dieses Übungsspiel weiterspielen oder im Menü ein neues Spiel starten. Unter „Hilfe“ kannst du alles nachlesen. Viel Erfolg, Präsident!', glow: '#b-menu' },
  ] },
];

const tut = { on: false, c: 0, i: 0, b: {}, adv: false };
function startTutorial(c) {
  netLeave(); chosenMode = 'ai'; chosenDiff = 'easy'; chosenSide = 'DE';
  startGame(false, {}); S.opt.events = 0; S.aiNext = 9999;
  $('help').hidden = true; tut.on = true; tutStep(Number.isInteger(c) ? c : 0, 0);
}
function tutEnd() {
  tut.on = false; tut.adv = false; UI.ping = -1;
  if (S) S.event.DE = null;
  document.querySelectorAll('.glow').forEach(e => e.classList.remove('glow'));
  document.body.classList.remove('tut', 'tut-low', 'tut-plan');
  $('coach').hidden = true;
  if (S && !NET.on && S.mode === 'ai') { S.opt.events = 1; S.evNext.DE = S.day + 12; S.evNext.FR = S.day + 12; S.aiNext = S.day + 2; if (!S.over) S.paused = false; }
  if (arms.open) closeArms();
  stopBuild(); refreshTop(); refreshPanel();
}
function tutStep(c, i) {
  if (c >= CHAPTERS.length) { tutEnd(); return; }
  if (c < 0) { c = 0; i = 0; }
  const ch = CHAPTERS[c], s = ch.steps[i];
  tut.c = c; tut.i = i; tut.adv = !!s.adv; tut.done = false;
  document.querySelectorAll('.glow').forEach(e => e.classList.remove('glow'));
  UI.air = null; UI.draw = null; UI.ping = s.ping ? CITY_IDX[s.ping] : -1;
  /* „Krieg erklären“ gibt es nur, solange noch keiner herrscht */
  if (s.plan && S.phase !== 'plan') { const keep = S.opt; newGame('ai', 'easy', 'DE'); S.opt = keep; S.aiNext = 9999; EV.length = 0; syncDisp(); UI.planSide = 'DE'; }
  S.event.DE = null; // eine übersprungene Entscheidung darf nicht offen bleiben
  if (s.pre) s.pre();
  economy(0);
  if (s.win) openArms(s.win); else if (arms.open) closeArms();
  if (s.map) startBuildMap('bunker'); else stopBuild();
  if (s.sel) { if (s.tab) $('panel').dataset.tab = s.tab; resetSend(CITY_IDX[s.sel]); select({ kind: 'node', i: CITY_IDX[s.sel] }); } else if (!s.ok && !s.map) select(null);
  document.querySelectorAll('#panel details').forEach(d => { d.open = d.id === s.open; });
  tut.b = { gold: S.gold.DE, ids: S.armies.map(a => a.id), ops: S.ops.DE.length, works: S.works.filter(w => w.side === 'DE').length, lab: S.lab.DE.length, tech: Object.keys(S.tech.DE).length, law: JSON.stringify([S.law.DE, S.draft.DE, S.doc.DE]) };
  S.paused = !s.run; if (s.run) S.speed = 1;
  document.body.classList.add('tut');
  document.body.classList.toggle('tut-low', !!(s.win || s.plan || s.adv || s.low));
  document.body.classList.toggle('tut-plan', !!s.plan);
  $('coach').hidden = false;
  $('co-chap').value = c;
  const all = CHAPTERS.reduce((n, q) => n + q.steps.length, 0), at = CHAPTERS.slice(0, c).reduce((n, q) => n + q.steps.length, 0) + i;
  $('co-bar').style.width = ((at + 1) / all * 100).toFixed(1) + '%';
  $('co-t').textContent = s.t; $('co-x').textContent = s.x;
  $('co-do').hidden = !s.do; $('co-do').textContent = s.do ? 'Deine Aufgabe: ' + s.do : '';
  $('co-back').disabled = c === 0 && i === 0;
  const last = c === CHAPTERS.length - 1 && i === ch.steps.length - 1;
  $('co-next').textContent = last ? 'Los geht es' : 'Weiter';
  $('co-next').className = s.do ? '' : 'main';
  refreshTop(); refreshPanel();
  const g = s.glow && document.querySelector(s.glow);
  if (g) { g.classList.add('glow'); if (g.scrollIntoView) g.scrollIntoView({ block: 'nearest' }); }
}
function tutNext() { const n = CHAPTERS[tut.c].steps.length; if (tut.i + 1 < n) tutStep(tut.c, tut.i + 1); else tutStep(tut.c + 1, 0); }
function tutBack() { if (tut.i > 0) tutStep(tut.c, tut.i - 1); else if (tut.c > 0) tutStep(tut.c - 1, CHAPTERS[tut.c - 1].steps.length - 1); }
function refreshCoach() {
  if (!tut.on) return;
  if (!UI.started || S.over || NET.on) { tutEnd(); return; }
  const s = CHAPTERS[tut.c].steps[tut.i];
  $('coach').hidden = !$('start').hidden || !$('help').hidden;
  if (!arms.open && $('start').hidden) S.paused = !s.run;
  if (s.ok && !tut.done && s.ok(tut.b)) {
    tut.done = true; window.sfx('capture');
    $('co-do').textContent = 'Geschafft!';
    const c = tut.c, i = tut.i;
    setTimeout(() => { if (tut.on && tut.c === c && tut.i === i) tutNext(); }, 900);
  }
}
function drawPing(now, k) {
  if (!(UI.ping >= 0) || !tut.on) return;
  const n = S.nodes[UI.ping], t = REDUCED ? 0.5 : (now / 1100) % 1;
  cx.strokeStyle = 'rgba(255,214,110,' + (1 - t * 0.8) + ')'; cx.lineWidth = 3 * k;
  cx.beginPath(); cx.arc(n.x, n.y, nodeR(n, k) + (8 + t * 26) * k, 0, TAU); cx.stroke();
}
function bindTutorial() {
  $('co-chap').innerHTML = CHAPTERS.map((c, i) => '<option value="' + i + '">' + (i + 1) + '. ' + c.name + '</option>').join('');
  $('help-chaps').innerHTML = CHAPTERS.map((c, i) => '<button data-chap="' + i + '">' + (i + 1) + '. ' + c.name + '</button>').join('');
  $('help-chaps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) startTutorial(+b.dataset.chap); });
  $('co-chap').addEventListener('change', e => tutStep(+e.target.value, 0));
  $('co-next').addEventListener('click', tutNext); $('co-back').addEventListener('click', tutBack); $('co-end').addEventListener('click', tutEnd);
  for (const id of ['b-tut', 'help-tut', 'b-tut2']) $(id).addEventListener('click', () => startTutorial(0));
}
