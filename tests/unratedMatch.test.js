'use strict';
// Entré trop tard, un joueur n'est pas noté par le jeu (0 dans la sauvegarde, vu le 2026-12-27) : ce n'est pas une note, et
// elle ne doit baisser aucune moyenne. Joueurs inventés.
const test = require('node:test');
const assert = require('node:assert');
const { buildSnapshot, ratingFromRaw, ratingWord } = require('../src/world/snapshot');

const ME = 0x80000007, CLUB = 1, LEAGUE = 50;
const TEAMS = new Map(Array.from({ length: 10 }, (_, k) => [k + 1, { ref: k + 1, id: k + 1, slot: 0, name: `Club ${k + 1}`, roster: [] }]));
const line = (playerId, x = {}) => ({ playerId, starter: true, pos: 9, minutes: 90, ratingRaw: 70, goals: 0, assists: 0, ...x });
const side = (ref, extra = []) => [...Array.from({ length: 11 }, (_, k) => line(ref * 100 + k)), ...extra];
let key = 0;
const match = (round, date, h, a, extra) => ({ key: key++, date, hour: 20, competitionId: LEAGUE, competition: 'Liga', round, home: TEAMS.get(h), away: TEAMS.get(a), played: Boolean(extra),
  ...(extra ? { score: [1, 0], homeLineup: side(h, h === CLUB ? extra : []), awayLineup: side(a, a === CLUB ? extra : []) } : {}) });
const matches = [match(0, '2028-01-08', 1, 2, [line(ME, { ratingRaw: 64 })]), match(1, '2028-01-15', 3, 1, [line(ME, { starter: false, minutes: 4, ratingRaw: 0 })]), match(2, '2028-01-22', 1, 4)];
const s = buildSnapshot({ game: 'SP Football Life 2027', save: { slot: 1, date: '2028-01-16' }, matches, teams: TEAMS, competitions: new Map([[LEAGUE, 'Liga']]), club: TEAMS.get(CLUB), player: { id: ME, name: 'Tom Brand' }, nationalTeam: null, lastMatchEvents: null }, null);

test('une entrée sans note : jouée, mais pas dans la moyenne', () => {
  assert.strictEqual(ratingFromRaw(0), null);
  assert.strictEqual(ratingWord(null), null);
  assert.deepStrictEqual([s.stats.total.apps, s.stats.total.rated, s.stats.total.avgRating], [2, 1, 6.4]);
  const cameo = s.fixtures.find((f) => f.date === '2028-01-15');
  assert.deepStrictEqual([cameo.me.minutes, cameo.me.rating, cameo.me.ratingWord], [4, null, null]);
  assert.strictEqual(s.squad.find((p) => p.me).avgRating, 6.4);
});

test('tous ses matchs notés : rien de plus dans ses chiffres', () => {
  assert.strictEqual('rated' in s.squad.find((p) => !p.me), false);
  assert.strictEqual('ratingSum' in s.stats.total, false);
});

test('une saison déjà archivée : sa moyenne sans les matchs non notés, une seule fois', () => {
  const { archiveSeason } = require('../src/world/seasons');
  const old = { season: '2027', club: 'Club 1', stats: { apps: 3, starts: 2, minutes: 185, goals: 1, assists: 0, avgRating: 4.33 }, trophies: [], lastGameDate: '2027-12-01',
    log: [{ date: '2027-11-01', rating: 6 }, { date: '2027-11-08', rating: 0 }, { date: '2027-11-15', rating: 7 }] };
  const state = { seasons: { '2027|1': old }, snapshot: s };
  archiveSeason(state, s);
  assert.deepStrictEqual([old.stats.avgRating, old.stats.rated, old.log[1].rating], [6.5, 2, null]);
});

test('course aux trophées : un titulaire sans note ne compte pas 0', () => {
  const { playerRanking } = require('../src/world/awards');
  const odd = matches.slice(0, 1).map((m) => ({ ...m, homeLineup: [...m.homeLineup, line(777, { ratingRaw: 0 })] }));
  const x = playerRanking([...odd, { ...matches[0], homeLineup: [line(777, { ratingRaw: 68 })] }]).find((p) => p.id === 777);
  assert.deepStrictEqual([x.apps, x.rated, x.avg], [2, 1, 6.8]);
});
