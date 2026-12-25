'use strict';
// Le tour d'une coupe (rapport d'un joueur, 2026-12-25) : son club venait de gagner sa demi-finale, et « partout dans
// l'app » il était qualifié pour la demi-finale. La sauvegarde donne le tour ; LifeLegend envoyait à l'IA le code brut.
const test = require('node:test');
const assert = require('node:assert');
const { cupRounds, cupRuns } = require('../src/world/cupRound');
const { buildSnapshot } = require('../src/world/snapshot');
const { buildScores } = require('../src/world/scores');

const ME = 0x80000007, CLUB = 1, LEAGUE = 50, CUP = 53, NONE = 0xFFFFFFFF;
const TEAMS = new Map(Array.from({ length: 32 }, (_, k) => [k + 1, { ref: k + 1, id: k + 1, slot: 0, name: k ? `Club ${k + 1}` : 'Hafen SV', roster: [] }]));
const team = (ref) => TEAMS.get(ref) || { ref: NONE, id: 0, slot: 0, name: null, coach: null };
const line = (playerId) => ({ playerId, starter: true, pos: 9, minutes: 90, ratingRaw: 70, goals: 0, assists: 0 });
const side = (ref) => [...Array.from({ length: 10 }, (_, k) => line(ref * 100 + k)), ...(ref === CLUB ? [line(ME)] : [])];
let key = 0;
const match = (comp, round, date, h, a, score = null, more = {}) => ({
  key: key++, date, hour: 20, competitionId: comp, competition: comp === CUP ? 'Pokal' : 'Liga', round, home: team(h), away: team(a), played: Boolean(score),
  ...(score ? { score, homeLineup: side(h), awayLineup: side(a) } : {}), ...more,
});
// Une coupe à 32 clubs : le premier club cité gagne. played : le nombre de tours joués ; le tour d'après est tiré au sort.
const DATES = ['2027-09-25', '2027-10-17', '2028-02-14', '2028-03-28', '2028-05-16'], CODES = [46, 47, 51, 52, 53];
function cup(played, { drawn = played + 1 } = {}) {
  const out = [];
  let alive = Array.from({ length: 32 }, (_, k) => k + 1);
  CODES.forEach((code, r) => {
    const winners = [];
    for (let i = 0; i < 2 ** (4 - r); i++) {
      const [h, a] = r < drawn ? [alive[i * 2], alive[i * 2 + 1]] : [NONE, NONE];
      out.push(match(CUP, code, DATES[r], h, a, r < played ? [2, 1] : null));
      winners.push(h);
    }
    alive = winners;
  });
  return out;
}
// Un championnat aller simple à 10 clubs.
function league(until) {
  const out = [], ring = Array.from({ length: 9 }, (_, k) => k + 2);
  for (let r = 0; r < 9; r++) {
    const date = `2028-0${1 + Math.floor(r / 2)}-${r % 2 ? 22 : '08'}`;
    [[CLUB, ring[0]], [ring[1], ring[8]], [ring[2], ring[7]], [ring[3], ring[6]], [ring[4], ring[5]]].forEach(([h, a]) => out.push(match(LEAGUE, r, date, h, a, date <= until ? [1, 0] : null)));
    ring.unshift(ring.pop());
  }
  return out;
}
const career = (matches, date) => ({
  game: 'SP Football Life 2027', save: { slot: 1, date }, matches: [...matches].sort((a, b) => a.date.localeCompare(b.date)), teams: TEAMS,
  competitions: new Map([[LEAGUE, 'Liga'], [CUP, 'Pokal']]), club: TEAMS.get(CLUB), player: { id: ME, name: 'Tom Brand' }, nationalTeam: null, lastMatchEvents: null,
});
const keysOf = (ms) => { const r = cupRounds(ms); return [...new Map(ms.map((m) => [m.round, r.get(m)?.key]))]; };

test('chaque tour a son nom, de la finale vers le premier tour', () => {
  assert.deepStrictEqual(keysOf(cup(0)), [[46, 'r32'], [47, 'r16'], [51, 'quarter'], [52, 'semi'], [53, 'final']]);
  // Un tour préliminaire (12 matchs avant les 16es) n'a pas de nom sûr ; une coupe à 8 clubs commence en quarts.
  const pre = [...Array.from({ length: 12 }, (_, i) => match(CUP, 46, '2027-08-01', 40 + i, 60 + i)), ...cup(0).map((m) => (m.round < 51 ? { ...m, round: m.round + 1 } : m))];
  assert.deepStrictEqual(keysOf(pre), [[46, null], [47, 'r32'], [48, 'r16'], [51, 'quarter'], [52, 'semi'], [53, 'final']]);
  const small = [[1, 2], [3, 4], [5, 6], [7, 8]].map(([h, a]) => match(CUP, 46, '2027-09-01', h, a));
  assert.deepStrictEqual(keysOf([...small, match(CUP, 52, '2027-10-01', NONE, NONE), match(CUP, 52, '2027-10-01', NONE, NONE), match(CUP, 53, '2027-11-01', NONE, NONE)]), [[46, 'quarter'], [52, 'semi'], [53, 'final']]);
});

test('une supercoupe, un barrage isolé ou un long championnat ne donnent aucun nom de tour', () => {
  assert.deepStrictEqual(keysOf([match(CUP, 53, '2027-08-01', 1, 2)]), [[53, null]]);
  assert.deepStrictEqual(keysOf([match(CUP, 53, '2027-08-01', 1, 2), match(CUP, 53, '2027-08-08', 2, 1)]), [[53, null]]);
  const long = Array.from({ length: 50 }, (_, r) => match(LEAGUE, r, '2027-08-01', 1, 2));
  assert.strictEqual(cupRounds(long).size, 0);
});

test('aller et retour : le cumul décide, puis les tirs au but', () => {
  const two = (a, b, more) => [match(CUP, 52, '2028-03-01', 1, 2, a), match(CUP, 52, '2028-03-08', 2, 1, b, more), match(CUP, 52, '2028-03-01', 3, 4, [1, 0]), match(CUP, 52, '2028-03-08', 4, 3, [0, 0]), match(CUP, 53, '2028-05-16', NONE, NONE)];
  const now = (ms) => cupRuns(ms, cupRounds(ms), CLUB)[0].now;
  assert.strictEqual(now(two([0, 1], [0, 2])), 'through to the final');
  assert.strictEqual(now(two([1, 0], [2, 0])), 'out of it, beaten in the semi-final');
  assert.strictEqual(now(two([1, 0], [1, 0], { pens: [3, 4] })), 'through to the final');
  const first = two([1, 0], null);
  assert.strictEqual(now(first), 'playing the semi-final (first leg played)');
  assert.deepStrictEqual([cupRounds(first).get(first[0]).leg, cupRounds(first).get(first[1]).leg], [1, 2]);
});

test('le cas du joueur : la demi-finale gagnée, son club est en finale, avec ou sans adversaire connu', () => {
  for (const drawn of [4, 5]) {
    const s = buildSnapshot(career([...league('2028-04-02'), ...cup(4, { drawn })], '2028-04-02'), null);
    const [run] = s.cupRuns;
    assert.strictEqual(run.now, 'through to the final');
    assert.deepStrictEqual([run.last_tie.round, run.last_tie.result], ['semi-final', 'won']);
    assert.deepStrictEqual([run.next_tie.round, run.next_tie.date], ['final', '2028-05-16']);
    if (drawn === 4) assert.strictEqual(run.next_tie.opponent, 'not known yet');
    const semi = s.fixtures.find((f) => f.date === '2028-03-28');
    assert.deepStrictEqual([semi.round, semi.cupRound], [null, { key: 'semi' }], 'plus de « 53e journée » pour une demi-finale');
    assert.ok(s.fixtures.filter((f) => f.competitionId === LEAGUE).every((f) => f.round >= 1 && !f.cupRound));
    assert.strictEqual(s.competitions.find((c) => c.kind === 'cup').cupStage, 'semi');
    assert.ok(s.next.home && s.next.away);
  }
});

test('la suite : la coupe gagnée, la finale perdue, l’élimination', () => {
  const run = (ms, ref = CLUB) => cupRuns(ms, cupRounds(ms), ref)[0];
  assert.deepStrictEqual([run(cup(5)).now, run(cup(5)).next_tie], ['WON THE CUP', null]);
  assert.strictEqual(run(cup(5), 17).now, 'lost the final (runner-up)');
  assert.strictEqual(run(cup(5), 5).now, 'out of it, beaten in the quarter-final');
  assert.strictEqual(run(cup(0)).now, 'starts in the round of 32');
  assert.deepStrictEqual(cupRuns(cup(5), cupRounds(cup(5)), 99), []);
});

test('Scoreline : les tours d’une coupe sont numérotés à la suite, avec leur nom', () => {
  const c = career([...league('2028-04-02'), ...cup(4, { drawn: 4 })], '2028-04-02');
  const s = buildScores(c, { nameOf: () => null, clubRef: CLUB, leagueId: LEAGUE, playerId: ME, today: '2028-04-02' });
  const at = s.comps.findIndex((x) => x.kind === 'cup');
  assert.deepStrictEqual(s.comps[at].rounds, { 1: 'r32', 2: 'r16', 3: 'quarter', 4: 'semi', 5: 'final' });
  assert.deepStrictEqual([...new Set(s.matches.filter((m) => m[2] === at).map((m) => m[3]))], [1, 2, 3, 4, 5]);
});
