'use strict';
// Sa carrière jouée sans LifeLegend (demande de deux joueurs, 2026-12-25) : le relevé par club que la sauvegarde garde quand
// elle efface les matchs des saisons finies, moins ce que LifeLegend a suivi.
const test = require('node:test');
const assert = require('node:assert');
const { readCareerRecord, readSeasonAwards } = require('../src/save/blReader');
const { archiveSeason, careerFacts } = require('../src/world/seasons');
const { achievementsTick } = require('../src/world/achievements');
const { careerScore } = require('../src/world/careerScore');
const { clubRoute } = require('../src/world/retirement');
const { formerClubs } = require('../src/world/reunion');
const { albumFor } = require('../src/world/album');
const { pantheonEvents } = require('../src/world/pantheon');

const TEAMS = new Map([[11, { ref: 11, name: 'Porto Azul' }], [12, { ref: 12, name: 'Rovers' }], [90, { ref: 90, name: 'Atlantide', national: true }]]);
const COMPS = new Map([[29, 'Série A'], [31, 'Copa']]);
const ME = 0x80000007;

function line(d, o, { ref, apps = 0, goals = 0, assists = 0, sum = 0, rated = apps, from, to = 0, titles = [] }) {
  d.writeUInt32LE(ref, o); d.writeUInt32LE((goals << 12) | apps, o + 8); d.writeUInt32LE(sum, o + 0xC);
  d.writeUInt32LE((assists << 12) | rated, o + 0x10); d.writeUInt32LE((to << 11) | from, o + 0x14);
  titles.forEach((id, i) => d.writeUInt16LE(id, o + 0x18 + i * 2));
}

test('le relevé : un club par ligne, sa sélection à part, les lignes vides ignorées', () => {
  const d = Buffer.alloc(0x1000, 0xFF);
  line(d, 0x2B0, { ref: 12, apps: 28, goals: 8, assists: 2, sum: 1820, from: 2026, to: 2027 });
  line(d, 0x2E0, { ref: 11, apps: 74, goals: 58, assists: 47, sum: 6350, from: 2027, titles: [31, 29] });
  line(d, 0x310, { ref: 777, apps: 5, from: 2027 }); // club inconnu
  line(d, 0x2B0 + 60 * 0x30, { ref: 90, apps: 6, goals: 4, assists: 1, sum: 467, from: 2027 });
  const r = readCareerRecord(d, TEAMS, COMPS, 0);
  assert.deepStrictEqual(r.clubs.map((c) => [c.club, c.from, c.to, c.apps, c.goals, c.assists, c.ratingSum, c.titles.map((t) => t.competition)]),
    [['Rovers', 2026, 2027, 28, 8, 2, 182, []], ['Porto Azul', 2027, null, 74, 58, 47, 635, ['Copa', 'Série A']]]);
  assert.deepStrictEqual([r.national.club, r.national.apps, r.national.goals], ['Atlantide', 6, 4]);
  assert.deepStrictEqual(readCareerRecord(Buffer.alloc(16), TEAMS, COMPS, 0), { clubs: [], national: null }, 'une sauvegarde trop courte ne donne rien');
});

test('ses récompenses de fin de saison, retrouvées par son numéro ; une ligne isolée ne compte pas', () => {
  const d = Buffer.alloc(0x2000, 0xFF);
  let o = 0x400;
  d.writeUInt32LE(29, o); o += 4;
  const row = (type, id, value) => { [type, 1, id, 11].forEach((v, i) => d.writeUInt32LE(v, o + i * 4)); d.writeUInt16LE(2027, o + 16); d.writeUInt16LE(value, o + 18); o += 20; };
  row(1, ME, 27); row(2, 555, 14); row(10, ME, 85);
  for (const t of [3, 4, 5, 6, 7, 8, 9, 11, 12, 13]) row(t, 600 + t, 63);
  row(0, ME, 85);
  d.writeUInt32LE(14, o);
  o = 0x1000; row(1, ME, 9);
  assert.deepStrictEqual(readSeasonAwards(d, ME, TEAMS, COMPS, 0), [{ id: 29, competition: 'Série A', year: 2027, won: ['bestPlayer', 'topScorer', 'xi'], goals: 27 }]);
});

// Une carrière commencée en 2026, suivie par LifeLegend à partir de 2028.
const total = { apps: 7, starts: 7, minutes: 602, goals: 5, assists: 3, avgRating: 8.4 };
function snap(over = {}, record = {}) {
  const t = { ...total, ...over.stats };
  return {
    season: '2028', gameDate: '2028-04-08', club: { ref: 11, name: 'Porto Azul' }, league: { name: 'Série A' }, table: [], stats: { total: t, byCompetition: { 'Série A': t } }, scorerRace: {}, trophies: [], fixtures: [],
    nationalTeam: { name: 'Atlantide', stats: { apps: 2, goals: 1, assists: 0 }, trophies: [] },
    player: { id: ME, name: 'Léo Martin', history: { firstClub: 'Rovers', previousClub: 'Rovers', joinedClub: '2027-01-01', debuts: [{ kind: 'club', date: '2026-02' }] }, record: {
      clubs: [{ club: 'Rovers', ref: 12, from: 2026, to: 2026, apps: 28, goals: 8, assists: 2, rated: 28, ratingSum: 182, titles: [] },
        { club: 'Porto Azul', ref: 11, from: 2027, to: null, apps: 46, goals: 40, assists: 30, rated: 46, ratingSum: 390, titles: [{ id: 29, competition: 'Série A', kind: 'league' }] }],
      national: { club: 'Atlantide', ref: 90, from: 2027, to: null, apps: 6, goals: 4, assists: 1, rated: 6, ratingSum: 46, titles: [] },
      awards: [{ id: 29, competition: 'Série A', year: 2027, won: ['topScorer', 'xi'], goals: 27, kind: 'league' }], ...record } },
    ...over.snap,
  };
}
function synced(s = snap()) { const state = {}; state.snapshot = s; const news = archiveSeason(state, s); return { state, news }; }

test('première synchro en 3e saison : ses deux premières années reviennent, club par club', () => {
  const { state, news } = synced(), p = state.pastCareer;
  assert.deepStrictEqual(p.clubs.map((c) => [c.club, c.from, c.until, c.apps, c.goals, c.assists, c.titles.length]), [['Rovers', 2026, 2026, 28, 8, 2, 0], ['Porto Azul', 2027, 2027, 39, 35, 27, 1]]);
  assert.strictEqual(p.clubs[1].avgRating, 8.49, 'la note sans les matchs suivis');
  assert.deepStrictEqual([p.national.apps, p.national.goals, p.totals.apps, p.totals.goals], [4, 3, 67, 43]);
  assert.deepStrictEqual(news.milestones, [], 'des paliers d’hier ne sont pas une nouvelle');
  const f = careerFacts(state);
  assert.deepStrictEqual([f.totals.apps, f.totals.goals, f.totals.seasons, f.totals.minutes, f.totals_cover_whole_career], [74, 48, 3, null, true]);
  assert.deepStrictEqual(f.before_tracking.clubs[1].titles_won, ['Série A']);
  assert.deepStrictEqual(f.before_tracking.season_awards[0].won, ['top scorer', 'team of the season']);
  assert.match(f.before_tracking.note, /never give the numbers/);
});

test('les paliers et les succès comptent toute la carrière, sans annoncer ceux d’avant', () => {
  const { state } = synced();
  assert.deepStrictEqual(achievementsTick(state, state.snapshot, { firstSync: true }), []);
  const u = state.achievements.unlocked;
  for (const id of ['first_goal', 'first_assist', 'apps_50', 'first_trophy', 'league_title', 'season_award', 'first_cap', 'nt_goal']) assert.ok(u[id]?.undated, id);
  assert.ok(!u.goals_50);
  const log = [{ date: '2028-04-12', competition: 'Série A', home: 'Porto Azul', away: 'Estrela', score: [2, 0], minutes: 90, goals: 2, assists: 0, rating: 7.5 }];
  const s = snap({ stats: { apps: 8, goals: 7 }, snap: { gameDate: '2028-04-12' } });
  Object.assign(s.player.record.clubs[1], { apps: 47, goals: 42, rated: 47, ratingSum: 397.5 });
  state.snapshot = s;
  assert.deepStrictEqual(archiveSeason(state, s).milestones, ['50e but en carrière']);
  state.seasons['2028|11'].log = log;
  assert.deepStrictEqual(achievementsTick(state, s).map((x) => x.id).includes('goals_50'), true, 'le 50e but, lui, est une nouvelle');
});

test('LifeLegend mis à jour en cours de carrière : les succès retrouvés sont rangés sans bruit', () => {
  const { state } = synced();
  state.achievements = { unlocked: {}, motm: [] };
  assert.deepStrictEqual(achievementsTick(state, state.snapshot), []);
  assert.ok(state.achievements.unlocked.league_title.quiet);
});

test('carrière suivie depuis le début : rien de plus, même avec une synchro oubliée', () => {
  const s = snap({}, { clubs: [{ club: 'Porto Azul', ref: 11, from: 2028, to: null, apps: 7, goals: 5, assists: 3, rated: 7, ratingSum: 58.8, titles: [] }], national: null, awards: [] });
  assert.deepStrictEqual(synced(s).state.pastCareer.clubs, []);
  s.player.record.clubs[0].apps = 8;
  assert.deepStrictEqual(synced(s).state.pastCareer.clubs, []);
  const old = snap(); delete old.player.record;
  assert.strictEqual(synced(old).state.pastCareer, null, 'un ancien instantané, sans relevé');
});

test('les récompenses d’avant restent quand le jeu les remplace ; un titre suivi n’est pas compté deux fois', () => {
  const { state } = synced();
  const s = snap({}, { awards: [{ id: 29, competition: 'Série A', year: 2028, won: ['bestPlayer'], kind: 'league' }] });
  s.trophies = [{ competition: 'Série A', kind: 'league' }];
  s.player.record.clubs[1].titles.push({ id: 29, competition: 'Série A', kind: 'league' });
  state.snapshot = s; archiveSeason(state, s);
  assert.deepStrictEqual(state.pastCareer.awards.map((a) => a.year), [2027]);
  assert.strictEqual(careerFacts(state).totals.trophies, 2);
});

test('le reste suit : score, retraite, ancien club, album, premier match', () => {
  const { state } = synced(), s = state.snapshot;
  achievementsTick(state, s, { firstSync: true });
  const parts = Object.fromEntries(careerScore(state, s).parts.map((p) => [p.k, p.detail]));
  assert.deepStrictEqual([parts.matches.apps, parts.trophies.leagues, parts.national.caps, parts.national.career, parts.honours.seasonAwards], [74, 1, 6, true, 2]);
  assert.deepStrictEqual(clubRoute(state).map((r) => [r.club, r.seasons, r.apps, r.from, r.to]), [['Rovers', 1, 28, '2026', '2026'], ['Porto Azul', 2, 46, '2027', '2028']]);
  assert.deepStrictEqual(formerClubs(state, s).map((c) => [c.club, c.ref, c.matches, c.seasons[0], c.before_career]), [['Rovers', 12, 28, '2026', undefined]]);
  const a = albumFor(state, 'career');
  assert.deepStrictEqual([a.figures.apps, a.figures.minutes, a.rows.map((r) => r.season), a.clubs, a.honours.trophies.length, a.honours.awards.length], [74, null, ['2026', '2027', '2028'], ['Rovers', 'Porto Azul'], 1, 2]);
  assert.strictEqual(albumFor(state, '2028').figures.apps, 7, 'l’album d’une saison ne change pas');
  state.pantheon = { chapters: [{}] };
  assert.deepStrictEqual(pantheonEvents({ state, before: [], snapshot: s, changes: {} }), [], 'ni « premier match », ni « premier but » au club');
});
