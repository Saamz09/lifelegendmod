'use strict';
// Noms des compétitions finissant par « I » ou « II » : les deux moitiés du championnat colombien (« Liga BetPlay
// DIMAYOR I » et « II ») n'en font qu'un, mais « NB I » et « NB II » sont deux divisions hongroises (vu le 2026-12-22 :
// Scoreline les réunissait sous « NB », les matchs de la D2 mêlés au classement de la D1).

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { compName, compAccount, setCompetitionNames } = require(path.join(__dirname, '..', 'src/world/competitions.js'));
const { buildScores } = require(path.join(__dirname, '..', 'src/world/scores.js'));

test('deux divisions gardent leur nom et leur compte', () => {
  setCompetitionNames([[253, 'NB I'], [454, 'NB II']]);
  assert.deepStrictEqual([compName(253, 'NB I'), compName(454, 'NB II')], ['NB I', 'NB II']);
  assert.notStrictEqual(compAccount(253, 'NB I').handle, compAccount(454, 'NB II').handle);
  assert.strictEqual(compAccount(null, 'NB II').name, 'NB II', 'un post déjà signé garde son compte');
  setCompetitionNames([]);
});

test('les deux moitiés du championnat colombien et leurs phases finales restent réunies', () => {
  for (const [id, n] of [[119, ''], [168, ' I'], [169, ' II'], [160, ' I Playoffs'], [161, ' II Playoffs']]) assert.strictEqual(compName(id, `Liga BetPlay DIMAYOR${n}`), 'Liga BetPlay DIMAYOR');
  assert.deepStrictEqual([compName(168, 'Primera A I'), compName(169, 'Primera A II')], ['Primera A', 'Primera A'], 'même rebaptisées par un pack');
  assert.strictEqual(compName(500, 'Liga MX Apertura Playoffs'), 'Liga MX Apertura');
  assert.strictEqual(compName(166, 'MLS First Round'), compName(167, 'MLS Second Round'));
});

// Un championnat aller simple de n équipes inventées, tout joué (1-0 pour la première citée).
function league(competitionId, competition, base, n) {
  const teams = Array.from({ length: n }, (_, i) => ({ id: base + i, ref: base + i, name: `${competition} club ${i + 1}` }));
  const out = [];
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < n / 2; i++) {
    const at = (x) => (x === n - 1 ? n - 1 : (x + r) % (n - 1));
    const [home, away] = [teams[at(i)], teams[at(n - 1 - i)]];
    out.push({ key: `${competitionId}-${r}-${i}`, competitionId, competition, round: r, date: `2026-08-${String(r + 1).padStart(2, '0')}`, hour: 18, home, away, played: true, score: [1, 0], homeLineup: [], awayLineup: [] });
  }
  return out;
}

test('Scoreline : chaque division a sa page, ses clubs et ses matchs', () => {
  const matches = [...league(253, 'NB I', 2000, 12), ...league(454, 'NB II', 3000, 16)];
  const career = { matches, competitions: new Map([[253, 'NB I'], [454, 'NB II']]), teams: new Map(), players: new Map(), playerOfYear: [] };
  const s = buildScores(career, { nameOf: String, clubRef: 2000, leagueId: 253, playerId: 1, today: '2026-08-20' });
  assert.deepStrictEqual(s.comps.map((c) => [c.name, c.table.length, c.mine]), [['NB I', 12, true], ['NB II', 16, false]]);
  assert.deepStrictEqual([0, 1].map((i) => s.matches.filter((m) => m[2] === i).length), [66, 120]);
});
