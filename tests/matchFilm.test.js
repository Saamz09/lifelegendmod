'use strict';
// Le film du match (demande d'un joueur, 2026-12-23) : la frise d'un match avec les seuls évènements de la sauvegarde, et
// Kop pendant le match (posts des clubs, réactions, garde-fou, ordre, place dans le fil). Joueurs inventés.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const src = (f) => require(path.join(__dirname, '..', 'src/world', f));
const { matchFilm, filmLines } = src('matchFilm.js');
const { livePosts, liveSlots, liveForAi, spoils, invents, quietNow, orderLive } = src('liveMatch.js');
const { capFeed } = src('community.js');
const { LIVE } = src('liveTexts.js');

const ME = 'Ilan Morel', CLUB = 'AS Nancy Lorraine', OPP = 'Stade Lavallois';
const nameOf = (id) => ({ 1: ME, 2: 'Enzo Basilio', 3: 'Léo Petit', 12: 'Noah Klein', 13: 'Sami Roux', 101: 'Jules Mercier', 112: 'Tom Garnier' }[id] || `Joueur ${id}`);
const starter = (id, x = {}) => ({ playerId: id, starter: true, pos: 1 + (id % 9), minutes: 90, ratingRaw: 60, goals: 0, assists: 0, card: null, ...x });
const sub = (id, minutes, x = {}) => ({ ...starter(id, x), starter: false, minutes });
const eleven = (from, changes = {}) => Array.from({ length: 11 }, (_, i) => starter(from + i, { ...(i === 10 ? { pos: 0 } : {}), ...changes[from + i] }));
const match = (x = {}) => ({ played: true, date: '2026-10-28', score: [2, 1], homeLineup: [...eleven(1, { 1: { goals: 1, minutes: 74, ratingRaw: 80 }, 2: { goals: 1, assists: 1 } }), sub(12, 16), sub(13, 0)], awayLineup: eleven(101, { 101: { goals: 1 } }), ...x });
const GOALS = [
  { minute: 47, period: 0, side: 'home', scorer: ME, assist: 'Enzo Basilio', distance_m: 14 },
  { minute: 58, period: 1, side: 'away', scorer: 'Jules Mercier', assist: null, distance_m: 9 },
  { minute: 93, period: 1, side: 'home', scorer: 'Enzo Basilio', assist: null, distance_m: 6 },
];
const film = (m = match(), goals = GOALS) => matchFilm(m, { goals, nameOf, me: ME });
const kinds = (f) => f.moments.map((x) => `${x.k}${x.label ? ` ${x.label}` : ''}${x.score ? ` ${x.score.join('-')}` : ''}`);

test('film : buts avec le score, mi-temps, changements à leur minute, temps additionnel', () => {
  const f = film();
  assert.strictEqual(f.timed, true);
  assert.deepStrictEqual(kinds(f), ['kickoff 0-0', 'goal 45+2′ 1-0', 'half 1-0', 'goal 58′ 1-1', 'sub 74′ 1-1', 'goal 90+3′ 2-1', 'end 2-1']);
  const s = f.moments.find((x) => x.k === 'sub');
  assert.deepStrictEqual([s.in, s.out, s.me], [['Noah Klein'], [ME], true]);
  assert.ok(f.moments.every((x, i, l) => !i || x.at >= l[i - 1].at), 'les heures ne reculent jamais');
});

test('film : sans chronologie, ou qui ne fait pas le score (but contre son camp), aucune minute de but', () => {
  for (const goals of [null, GOALS.slice(0, 2), GOALS.map((g) => ({ ...g, side: 'home' }))]) {
    const f = film(match(), goals);
    assert.strictEqual(f.timed, false);
    assert.deepStrictEqual(kinds(f), ['kickoff', 'half', 'sub 74′', 'end 2-1']);
    assert.deepStrictEqual(f.scorers.map((x) => x.name), [ME, 'Enzo Basilio', 'Jules Mercier']);
    assert.deepStrictEqual(f.assisters, [{ side: 'home', name: 'Enzo Basilio', assists: 1 }]);
  }
  // Un 0-0 est connu d'un bout à l'autre, même sans journal.
  const nil = matchFilm(match({ score: [0, 0], homeLineup: eleven(1), awayLineup: eleven(101) }), { nameOf });
  assert.deepStrictEqual(kinds(nil), ['kickoff 0-0', 'half 0-0', 'end 0-0']);
  assert.strictEqual(matchFilm({ played: false }), null);
});

test('film : carton rouge, jaunes sans minute, remplaçant ressorti ou expulsé', () => {
  const f = film(match({ homeLineup: [...eleven(1, { 1: { goals: 1 }, 2: { goals: 1 }, 3: { card: 'yellow' }, 4: { card: 'second_yellow', minutes: 60 } })] }));
  const red = f.moments.find((x) => x.k === 'red');
  assert.deepStrictEqual([red.label, red.name, red.second], ['60′', 'Joueur 4', true]);
  assert.ok(!f.moments.some((x) => x.k === 'sub'), 'un expulsé n’est pas remplacé');
  assert.deepStrictEqual(f.booked, [{ side: 'home', name: 'Léo Petit' }]);
  // Entré à la 30e, ressorti à la 70e : sa minute d'entrée n'est pas devinée.
  const g = film(match({ homeLineup: [...eleven(1, { 1: { goals: 1 }, 2: { goals: 1 }, 5: { minutes: 30 } }), sub(12, 40), sub(13, 20)] }));
  assert.deepStrictEqual(g.moments.filter((x) => x.k === 'sub').map((x) => [x.label, x.in, x.out]), [['30′', [], ['Joueur 5']]]);
  assert.deepStrictEqual(g.in.map((x) => x.name), ['Noah Klein', 'Sami Roux']);
  // Un remplaçant expulsé : entré à la place du seul sortant.
  const h = film(match({ homeLineup: [...eleven(1, { 1: { goals: 1 }, 2: { goals: 1 }, 5: { minutes: 60 } }), sub(12, 10, { card: 'red' })] }));
  assert.deepStrictEqual(h.moments.filter((x) => ['sub', 'red'].includes(x.k)).map((x) => `${x.k} ${x.label}`), ['sub 60′', 'red 70′']);
});

test('film : prolongation et tirs au but', () => {
  const up = (l) => l.map((e) => ({ ...e, minutes: 120 }));
  const m = match({ score: [1, 1], pens: [4, 3], homeLineup: [...up(eleven(1, { 1: { goals: 1 } })).map((e) => (e.playerId === 3 ? { ...e, minutes: 100 } : e)), sub(12, 20)], awayLineup: up(eleven(101, { 101: { goals: 1 } })) });
  const f = matchFilm(m, { goals: [{ ...GOALS[0], minute: 20 }, { minute: 105, period: 2, side: 'away', scorer: 'Jules Mercier' }], nameOf });
  assert.deepStrictEqual(kinds(f), ['kickoff 0-0', 'goal 20′ 1-0', 'half 1-0', 'extra 1-0', 'sub 100′ 1-0', 'goal 105′ 1-1', 'end 1-1', 'pens 4-3']);
});

const lineup = match().homeLineup.map((e) => ({ name: nameOf(e.playerId), starter: e.starter, minutes: e.minutes, rating: e.ratingRaw / 10, goals: e.goals, assists: e.assists, position: ['gardien', 'défenseur central', 'arrière latéral', 'milieu défensif', 'milieu central', 'milieu latéral', 'milieu offensif', 'second attaquant', 'ailier', 'avant-centre'][e.pos] }));
const result = { id: '2026-10-28|1|2|7', date: '2026-10-28', home: CLUB, away: OPP, homeRef: 1, awayRef: 2, venue: 'domicile', stadium: 'Stade Marcel Picot', score: [2, 1], clubLineup: lineup, me: { starter: true, minutes: 74, goals: 1, assists: 0, rating: 8 } };
const snapshot = { gameDate: '2026-10-28', club: { ref: 1, name: CLUB }, player: { name: ME }, stats: { total: { goals: 5 } } };
const posts = (x = {}) => livePosts({ film: film(), result, snapshot, handle: 'ilanmorel', language: 'fr', ...x });

test('posts des clubs : le match dans l’ordre, son but à sa minute, le vote déjà dépouillé', () => {
  const l = posts();
  assert.deepStrictEqual(l.map((p) => p.live.k), ['lineup', 'kickoff', 'goal', 'half', 'goal', 'sub', 'goal', 'after']);
  assert.match(l[0].text, /^📋 Notre onze de départ face à Stade Lavallois\n\n🧤 Joueur 11\n/);
  assert.match(l[0].text, /Ilan Morel \(@ilanmorel\) débute la rencontre\.$/);
  assert.match(l[2].text, /^⚽ 45\+2′ \| BUUUT d’Ilan Morel \(@ilanmorel\) !\n🅰️ Passe décisive d’Enzo Basilio\n\nAS Nancy Lorraine 1-0 Stade Lavallois\n\nSon 5e but de la saison\.$/);
  assert.match(l[4].text, /^58′ \| But pour Stade Lavallois \(Jules Mercier\)\./);
  const poll = l.at(-1).poll;
  assert.strictEqual(poll.percents.reduce((a, b) => a + b, 0), 100);
  assert.ok(poll.options.includes(ME));
  // Énorme : le club adverse suit aussi le match, de son côté.
  const theirs = posts({ huge: true }).filter((p) => p.author.name === OPP);
  assert.deepStrictEqual(theirs.map((p) => p.live.k), ['half', 'goal', 'end']);
  // Sans minute de but : ni but ni score en cours de match.
  const plain = livePosts({ film: film(match(), null), result, snapshot, language: 'fr' });
  assert.ok(!plain.some((p) => p.live.k === 'goal' || /\d-\d/.test(p.text)));
});

test('posts des clubs : les 9 langues, sans texte manquant', () => {
  assert.strictEqual(Object.keys(LIVE).length, 9);
  for (const language of Object.keys(LIVE)) {
    assert.deepStrictEqual(Object.keys(LIVE[language]), Object.keys(LIVE.fr), language);
    for (const p of posts({ language, huge: true })) assert.doesNotMatch(p.text, /undefined|null|NaN|\[object/, `${language} : ${p.key}`);
  }
});

test('places du plan : cinq en normal, onze au plus en énorme, chacune ne sait que le passé', () => {
  const args = { film: film(), result, snapshot, handle: 'ilanmorel' };
  const l = liveSlots(args);
  assert.deepStrictEqual(l.map((x) => `${x.who} ${x.live.moment}`), ['fan one hour before kick-off, the line-ups are out', 'fan 45+2′', 'fan half-time', 'rival 58′', 'fan the final whistle']);
  const half = l[2].live;
  assert.strictEqual(half.score_now, `${CLUB} 1-0 ${OPP}`);
  assert.ok(!JSON.stringify(half.so_far).includes('58′') && !JSON.stringify(l[0]).includes('2-1'));
  assert.deepStrictEqual(Object.keys(liveForAi(half)), ['match', 'moment', 'score_now', 'so_far']);
  const big = liveSlots({ ...args, huge: true });
  assert.ok(big.length > 7 && big.length <= 11);
  assert.ok(big.every((x, i) => !i || x.live.at >= big[i - 1].live.at));
  assert.deepStrictEqual(liveSlots({ ...args, film: film(match(), null) }).map((x) => x.live.k), ['lineup', 'end'], 'sans minutes : avant et après seulement');
  assert.ok(filmLines(film(), result)[1].startsWith(`45+2′ goal for ${CLUB}: ${ME}, assist Enzo Basilio, 1-0`));
});

test('garde-fou : un post du match qui connaît la suite est écarté', () => {
  const f = film(), at = (k) => { const x = f.moments.find((y) => y.k === k); return { at: x.at + 1, k }; };
  assert.ok(spoils('Victoire 2-1, quel match !', at('half'), f));
  assert.ok(spoils('Ce but à la 58e minute nous a fait mal', at('half'), f));
  assert.ok(spoils('58’ et tout bascule', at('half'), f));
  assert.ok(!spoils('1-0 à la pause, encore 45 minutes à tenir', at('half'), f));
  assert.ok(!spoils('Notre 4-2-3-1 marche bien', at('half'), f));
  assert.ok(!spoils('2-1 ce soir, je le sens', { at: -57, k: 'lineup' }, f), 'un pronostic avant le match est permis');
  assert.ok(!spoils('2-1 !!!', { at: 200, k: 'end' }, f));
  // Un match fini sur un nul : en menant 1-0, personne ne peut déjà en parler ; à 1-1, si.
  const nul = film(match({ score: [1, 1] }), GOALS.slice(0, 2)), lead = { at: nul.moments.find((x) => x.k === 'half').at, k: 'half' }, level = { at: nul.moments.filter((x) => x.k === 'goal').at(-1).at, k: 'goal' };
  assert.ok(spoils('Le nul était presque écrit.', lead, nul));
  assert.ok(spoils('Le score final fait mal', lead, nul));
  assert.ok(!spoils('On va pas prendre un nul, si ?', level, nul));
  assert.ok(!spoils('Nulle part ailleurs !', lead, nul));
  const late = { moments: [{ k: 'kickoff', at: 0, score: [0, 0] }, { k: 'goal', minute: 60, label: '60′', at: 77, score: [1, 0] }, { k: 'goal', minute: 92, label: '90+2′', at: 109, score: [1, 1] }, { k: 'end', at: 112, score: [1, 1] }] };
  const then = { at: 78, k: 'goal' };
  for (const said of ['Ce but à la 90+2′ fait mal', 'Égalisation à la 90e+2 minute', 'À la 92e minute, terrible']) assert.ok(spoils(said, then, late), said);
  assert.ok(!spoils('Il reste 30 minutes, tenez bon', then, late));
  // en néerlandais
  for (const said of ['Die goal in de 92e minuut doet pijn', 'In de 92ste minuut, verschrikkelijk']) assert.ok(spoils(said, then, late), said);
  assert.ok(!spoils('Nog 30 minuten, hou vol', then, late));
  assert.ok(spoils('Het gelijkspel hing in de lucht.', lead, nul) && spoils('De eindstand doet pijn', lead, nul));
  assert.ok(invents('Le Pacific domine la possession') && invents('Forge dominated the first half') && !invents('Dommage, dimanche on gagne'));
  assert.ok(quietNow('betting', lead) && quietNow('stats', level) && !quietNow('fan', lead) && !quietNow('betting', { at: -57, k: 'lineup' }) && !quietNow('stats', { at: 200, k: 'end' }) && !quietNow('stats', undefined));
});

test('fil : les posts du match dans leur ordre, avant le reste de la synchro', () => {
  const p = (id, createdAt, at) => ({ id, createdAt, author: {}, ...(at === undefined ? {} : { live: { m: 'x', at } }) });
  const feed = orderLive([p('ancien', 1), p('fin', 100, 110), p('autre', 101), p('fan', 102, 28), p('but', 103, 27), { id: 'lui', createdAt: 104, author: { isMe: true } }], 'x', 100);
  assert.deepStrictEqual(feed.map((x) => x.id), ['ancien', 'but', 'fan', 'fin', 'autre', 'lui']);
  assert.ok(feed.every((x, i) => !i || x.createdAt >= feed[i - 1].createdAt));
});

test('fil : les posts du match ne prennent la place de personne, cinq matchs gardés', () => {
  const feed = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` }));
  for (let m = 0; m < 7; m++) for (let i = 0; i < 3; i++) feed.push({ id: `m${m}-${i}`, live: { m: `m${m}` }, ...(m === 0 && i === 0 ? { likedByMe: true } : {}) });
  const out = capFeed(feed, 8);
  assert.strictEqual(out.filter((x) => !x.live).length, 8);
  assert.deepStrictEqual([...new Set(out.filter((x) => x.live).map((x) => x.live.m))], ['m0', 'm2', 'm3', 'm4', 'm5', 'm6']);
  assert.strictEqual(out.filter((x) => x.live?.m === 'm0').length, 1, 'aimé : gardé');
});
