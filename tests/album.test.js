'use strict';
// L'album (src/world/album.js) : tout vient de l'archive des saisons et de ce qui est déjà publié, sans IA.
const test = require('node:test');
const assert = require('node:assert');
const { albumFor, seasonGroups, keepPosts, excerpt } = require('../src/world/album');

const ME = 'Léo Martin', CLUB = 'Pacific FC';
const game = (date, opponent, score, me = {}, home = true) => ({ date, competition: 'CPL', home: home ? CLUB : opponent, away: home ? opponent : CLUB, score, minutes: 90, starter: true, rating: 6, goals: 0, assists: 0, ...me });
function season(name, log, extra = {}) {
  const club = extra.club || CLUB;
  const played = log.filter((m) => m.minutes > 0), add = (k) => played.reduce((n, m) => n + m[k], 0);
  const stats = { apps: played.length, starts: played.length, minutes: add('minutes'), goals: add('goals'), assists: add('assists'), avgRating: played.length ? add('rating') / played.length : null };
  return { season: name, club, league: 'CPL', position: 3, teams: 8, record: { p: 10, w: 5, d: 2, l: 3, gf: 12, ga: 9, pts: 17 }, stats, byCompetition: { CPL: stats }, scorerRank: 4, trophies: [], lastGameDate: log.at(-1)?.date, complete: false,
    ...extra, log: log.map((m) => ({ ...m, home: m.home === CLUB ? club : m.home, away: m.away === CLUB ? club : m.away })) };
}
function career(seasons, extra = {}) {
  const first = seasons[0].log[0].date;
  return { snapshot: { player: { name: ME, history: { debuts: [{ kind: 'club', date: first.slice(0, 7) }] } }, season: seasons.at(-1).season }, profile: { handle: 'LeoMartin' }, seasons: Object.fromEntries(seasons.map((s, i) => [`${s.season}|${i}`, s])), editions: [], feed: [], ...extra };
}
const kinds = (a) => a.moments.map((m) => m.kind);
const at = (a, date) => a.moments.find((m) => m.date === date);

test('une saison : les chiffres, le premier match, le premier but, et un seul moment par match', () => {
  const st = career([season('2026', [game('2026-02-21', 'Halifax', [0, 1]), game('2026-03-07', 'Cavalry', [1, 0], { goals: 1, rating: 8.1 }), game('2026-04-11', 'Forge', [2, 2], { goals: 1 }), game('2026-05-02', 'York', [0, 0])])]);
  const a = albumFor(st, '2026');
  assert.strictEqual(a.kind, 'season');
  assert.strictEqual(a.complete, false);
  assert.deepStrictEqual([a.figures.apps, a.figures.goals, a.figures.minutes], [4, 2, 360]);
  assert.deepStrictEqual(kinds(a), ['debut', 'first_goal', 'goal'], 'le 0-0 sans rien à dire n’est pas un grand moment');
  assert.deepStrictEqual(at(a, '2026-03-07').also.map((t) => t.kind), ['winner', 'top_match']);
  assert.strictEqual(a.best.match.opponent, 'Cavalry');
  assert.strictEqual(a.form.length, 4);
});

test('un joueur suivi en cours de carrière : jamais « premier but en carrière »', () => {
  const st = career([season('2026', [game('2026-02-21', 'Halifax', [1, 1], { goals: 1 })])]);
  st.snapshot.player.history.debuts[0].date = '2021-08';
  assert.deepStrictEqual(kinds(albumFor(st, '2026')), ['first_goal_season']);
});

test('un vrai joueur a joué avant la partie : premier match avec le club, jamais en carrière', () => {
  const log = [game('2026-09-19', 'Reims', [1, 1], { goals: 1, assists: 1 })];
  const st = career([season('2026-2027', log)]);
  Object.assign(st.snapshot, { club: { name: CLUB } });
  Object.assign(st.snapshot.player, { id: 159475 });
  st.snapshot.player.history.joinedClub = '2026-07-01';
  const a = albumFor(st, '2026-2027');
  assert.deepStrictEqual([a.moments[0].kind, ...a.moments[0].also.map((t) => t.kind)], ['debut_club', 'first_goal_club']);
  st.snapshot.player.history.joinedClub = '2023-07-01';
  assert.deepStrictEqual([a, albumFor(st, '2026-2027')].map((x) => x.moments[0].kind), ['debut_club', 'first_goal_season']);
  st.snapshot.player.id = 0x80000000 + 186;
  assert.strictEqual(albumFor(st, '2026-2027').moments[0].kind, 'first_goal');
});

test('triplé, but du derby, homme du match, palier', () => {
  const many = Array.from({ length: 9 }, (_, i) => game(`2026-03-${String(i + 10)}`, `Club${i}`, [1, 1], { goals: 1 }));
  const st = career([season('2026', [...many, game('2026-04-10', 'Forge', [3, 1], { goals: 3, rating: 9 }), game('2026-04-20', 'York', [2, 2], { goals: 1 })])], {
    achievements: { motm: [{ date: '2026-04-20', opponent: 'York' }], unlocked: {} },
    notebook: { people: { 'f|pacific': { facts: [{ kind: 'derby_goal', on: '2026-04-10', m: { date: '2026-04-10' } }] } } },
  });
  const a = albumFor(st, '2026'), trick = at(a, '2026-04-10');
  assert.strictEqual(trick.kind, 'hat_trick');
  assert.deepStrictEqual(trick.also.map((t) => t.kind), ['milestone', 'derby_goal', 'winner', 'top_match']);
  assert.deepStrictEqual(trick.also[0], { kind: 'milestone', stat: 'goals', n: 10 });
  assert.strictEqual(at(a, '2026-04-20').kind, 'motm');
  assert.ok(a.moments.length <= 12);
});

test('deux clubs la même saison : un seul album, avec le premier match au nouveau club', () => {
  const st = career([season('2026-2027', [game('2026-09-01', 'Halifax', [1, 0], { goals: 1 })]), season('2026-2027', [game('2027-02-01', 'Lyon', [0, 2], {}, false), game('2027-02-10', 'Lens', [1, 0], { goals: 1 })], { club: 'Nancy', complete: true })]);
  const a = albumFor(st, '2026-2027');
  assert.deepStrictEqual(a.clubs, [CLUB, 'Nancy']);
  assert.strictEqual(a.figures.apps, 3);
  assert.strictEqual(a.complete, true);
  assert.deepStrictEqual(kinds(a), ['first_goal', 'debut_club', 'first_goal_club']);
  assert.strictEqual(a.tables.length, 2);
  assert.strictEqual(albumFor(st, 'career').rows.length, 2);
});

test('un titre se date de son dernier match dans la compétition ; la finale gagnée est montrée', () => {
  const log = [game('2026-09-01', 'Halifax', [1, 0]), { ...game('2026-10-01', 'Forge', [2, 1]), competition: 'Coupe' }, game('2026-10-20', 'York', [0, 0])];
  const st = career([season('2026', log, { complete: true, trophies: [{ competition: 'Coupe', kind: 'cup', final: `${CLUB} 2-1 Forge` }, { competition: 'CPL', kind: 'league' }] })]);
  const cups = albumFor(st, '2026').moments.filter((m) => m.kind === 'trophy');
  assert.deepStrictEqual(cups.map((m) => [m.detail.competition, m.date, m.match?.opponent || null]), [['Coupe', '2026-10-01', 'Forge'], ['CPL', '2026-10-20', null]]);
  assert.strictEqual(albumFor(st, '2026').honours.trophies.length, 2);
});

const article = (headline, dek = '', body = '', extra = {}) => ({ headline, dek, body, author: 'Marc', kind: 'récit du match', focus: 'club', ...extra });
test('un titre de presse va au bon match : il nomme l’adversaire et donne le score, après le match', () => {
  const st = career([season('2026', [game('2026-02-21', 'Halifax', [0, 1]), game('2026-03-07', 'Cavalry', [1, 0], { goals: 1, rating: 8 }), game('2026-03-20', 'Forge', [1, 0], { goals: 1 })], { lastGameDate: '2026-03-21' })], {
    editions: [
      { id: 'a', gameDate: '2026-02-21', national: [article('Pacific prêt pour Halifax', 'La saison commence.'), article('Le PSG écrase Halifax 1-0', '', '', { focus: 'world' })], local: [] },
      { id: 'b', gameDate: '2026-03-07', national: [article('Léo Martin délivre Pacific face à Cavalry', '', 'Un succès 1-0 devant Cavalry. '.repeat(3)), null], local: [article('Avant Forge, l’heure du bilan', '', `Pacific a battu Cavalry 1-0. ${'Le groupe travaille bien. '.repeat(12)}`)] },
      { id: 'c', gameDate: '2026-03-21', national: [article('Forge plie sur un but de Martin', 'Victoire 1 - 0.'), article('Léo Martin, portrait', '', '', { kind: 'portrait' })], local: [] },
    ],
  });
  const a = albumFor(st, '2026');
  assert.strictEqual(at(a, '2026-02-21').press, undefined, 'un article d’avant-match ne raconte pas le match');
  assert.strictEqual(a.best.press.headline, 'Léo Martin délivre Pacific face à Cavalry');
  assert.strictEqual(at(a, '2026-03-20').press.headline, 'Forge plie sur un but de Martin');
  assert.deepStrictEqual(a.press.map((p) => p.headline), ['Léo Martin, portrait'], 'un titre déjà montré ne revient pas');
});

const post = (id, text, author, likes = 10, gameDate = '2026-03-08') => ({ id, text, author: { handle: `h${id}`, name: `N${id}`, ...author }, likes, gameDate, createdAt: 1 });
test('les posts sur lui sont mis de côté avant que le fil les oublie', () => {
  const st = career([season('2026', [game('2026-02-21', 'Halifax', [0, 1]), game('2026-05-07', 'Cavalry', [1, 0])])], { feed: [
    post(1, 'Martin nous a fait lever du siège ce soir', { type: 'fan' }, 80), post(2, 'Quel match de @LeoMartin, quel plaisir', { type: 'fan' }, 5), post(3, 'Communiqué : Martin titulaire contre York ce soir', { type: 'club' }, 900),
    post(4, 'Rien à voir avec notre joueur, juste la météo', { type: 'fan' }, 999), post(5, 'Merci !', { type: 'me', isMe: true }, 3), { ...post(6, 'Martin élu joueur du mois par la ligue', { type: 'fan' }), official: true },
  ] });
  assert.strictEqual(keepPosts(st), 3);
  st.feed = [];
  const v = albumFor(st, '2026').voices;
  assert.deepStrictEqual(v.others.map((x) => x.id).sort(), [1, 2]);
  assert.deepStrictEqual(v.mine.map((x) => x.text), ['Merci !']);
  // La saison suivante a sa propre boîte.
  st.seasons['2027|0'] = season('2027', [game('2027-02-21', 'Halifax', [0, 1])]);
  st.feed = [post(7, 'Martin repart pour un tour avec nous', { type: 'fan' }, 10, '2027-02-20')];
  keepPosts(st);
  assert.deepStrictEqual(Object.keys(st.keepsakes), ['2026', '2027']);
  assert.deepStrictEqual(albumFor(st, '2027').voices.others.map((x) => x.id), [7]);
});

test('à la retraite, l’album de carrière raconte aussi l’adieu', () => {
  const st = career([season('2026', [game('2026-02-21', 'Halifax', [0, 1])], { complete: true })], { retirement: { status: 'done', farewellOn: '2026-11-01', statement: 'Merci.', honour: { kind: 'plaque', club: CLUB }, epilogue: { headline: 'Cinq ans après', body: 'Il va bien.' } } });
  const a = albumFor(st, 'career');
  assert.strictEqual(a.complete, true);
  assert.strictEqual(a.farewell.statement, 'Merci.');
  assert.strictEqual(albumFor(st, '2026').farewell, null);
});

test('rien à raconter, ou une carrière abîmée : pas d’album, pas d’erreur', () => {
  assert.strictEqual(albumFor({}, '2026'), null);
  assert.strictEqual(albumFor(career([season('2026', [game('2026-02-21', 'Halifax', [0, 1], { minutes: 0 })])]), '2026'), null);
  const st = career([season('2026', [game('2026-02-21', 'Halifax', null, { rating: null })])], { feed: [null, { text: 'x' }], editions: [{ id: 'z', gameDate: '2026-02-22', national: [null, { headline: '' }] }] });
  assert.strictEqual(albumFor(st, '2026').moments[0].kind, 'debut');
  assert.strictEqual(albumFor(st, '1999'), null);
  assert.strictEqual(seasonGroups(st).length, 1);
});

test('le début d’un article se coupe à la fin d’une phrase', () => {
  assert.strictEqual(excerpt('Une phrase courte. Puis une autre bien plus longue qui dépasse.', 30), 'Une phrase courte.');
  assert.strictEqual(excerpt('Tout tient.', 30), 'Tout tient.');
});
