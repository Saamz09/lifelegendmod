'use strict';
// Feuilles de match : un match est joué quand les deux compositions sont là, que ses joueurs aient un numéro interne ou
// non (0xFFFF, sauvegardes agrandies par FL Mod Studio ou le GigaPack ; retour d'un joueur, 2026-12-21).

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const { readMatches } = require(path.join(__dirname, '..', 'src/save/blReader.js'));

const STRIDE = 0x254, START = 0x10, SIDE = 17;
const HOME = 0x49E311C3, AWAY = 0x49E3D1C7;
const teams = new Map([[HOME, { ref: HOME, name: 'Chainat Hornbill FC' }], [AWAY, { ref: AWAY, name: 'Kasetsart FC' }]]);
const comps = new Map([[930, 'Thai League 2']]);

// Une fiche : date, équipes, score, et 11 titulaires par équipe (slot : numéro interne de chaque ligne ; null = vide).
function sheet(d, i, { day, home = HOME, away = AWAY, score = [0, 0], slot }) {
  const o = START + i * STRIDE;
  d.writeUInt32LE(930, o - 4);
  d.writeUInt16LE(2026, o); d[o + 2] = 8; d[o + 3] = day;
  d.writeUInt32LE(13, o + 8);
  d.writeUInt32LE(home, o + 0x0C); d.writeUInt32LE(away, o + 0x10);
  d[o + 0x14] = score[0]; d[o + 0x17] = score[1];
  for (let k = 0; k < 2 * SIDE; k++) {
    const e = o + 0x1C + 16 * k, filled = slot != null && k % SIDE < 11;
    d.writeUInt32LE(filled ? slot(k) : 0xFFFF, e);
    if (!filled) continue;
    d.writeUInt32LE(118000 + k, e + 4);
    d.writeUInt32LE(k === 9 ? score[0] : k === SIDE + 9 ? score[1] : 0, e + 8);
    d.writeUInt32LE((1 << 21) | (60 << 7) | 90, e + 12);
  }
}

test('feuilles de match : joueurs sans numéro interne lus, matchs à venir et fiches sans équipe écartés', () => {
  const d = Buffer.alloc(START + 5 * STRIDE);
  sheet(d, 0, { day: 15, score: [1, 2], slot: (k) => 0x155 + k });
  sheet(d, 1, { day: 22, score: [3, 0], slot: () => 0xFFFF });
  sheet(d, 2, { day: 23, score: [0, 1], slot: (k) => (k % 2 ? 0xFFFF : 0x200 + k) });
  sheet(d, 3, { day: 30, slot: null });
  sheet(d, 4, { day: 31, home: 0xFFFFFFFF, away: 0xFFFFFFFF, slot: () => 0xFFFF });
  const m = readMatches(d, teams, comps, { standard: true, match: START, matchCount: 5 });
  assert.deepStrictEqual(m.map((x) => [x.date.slice(8), x.played]), [['15', true], ['22', true], ['23', true], ['30', false], ['31', false]]);
  assert.deepStrictEqual(m.slice(0, 3).map((x) => x.score), [[1, 2], [3, 0], [0, 1]]);
  for (const x of m.slice(0, 3)) {
    assert.deepStrictEqual([x.homeLineup.length, x.awayLineup.length], [11, 11], x.date);
    assert.ok([...x.homeLineup, ...x.awayLineup].every((e) => e.starter && e.minutes === 90));
  }
  assert.strictEqual(m[1].homeLineup.find((e) => e.goals)?.playerId, 118009, 'le buteur sans numéro est là');
});

test('synchro : les matchs passés lus trop tard donnent une édition, pas ceux d’un nouveau club', () => {
  const { diffSnapshots } = require(path.join(__dirname, '..', 'src/world/snapshot.js'));
  const f = (day, played, home = HOME) => ({ id: `2026-08-${day}|${home}|${AWAY}|930`, date: `2026-08-${day}`, played });
  const snap = (gameDate, fixtures, ref = HOME) => ({ club: { ref, name: String(ref) }, season: '2026-2027', gameDate, fixtures, table: [], player: { offers: [] }, windows: [], next: null });
  const days = (c) => c.newResults.map((r) => r.date.slice(8));
  const unread = snap('2026-08-31', [f(22, false), f(30, false)]);
  assert.deepStrictEqual(days(diffSnapshots(unread, snap('2026-08-31', [f(22, true), f(30, true)]))), ['30'], 'même date : le plus récent');
  // Un nouveau match depuis : lui seul est une nouvelle.
  const later = { ...f(31, true), id: `2026-09-07|${HOME}|${AWAY}|930`, date: '2026-09-07' };
  assert.deepStrictEqual(diffSnapshots(unread, snap('2026-09-07', [f(22, true), f(30, true), later])).newResults.map((r) => r.date), ['2026-09-07']);
  // Déjà lus, ou matchs passés d'un nouveau club (absents avant) : rien.
  const read = snap('2026-08-31', [f(22, true), f(30, true)]);
  assert.deepStrictEqual(days(diffSnapshots(read, read)), []);
  assert.deepStrictEqual(days(diffSnapshots(read, snap('2026-08-31', [f(23, true, 777)], 777))), []);
});

test('La Transversale : un joueur sans nom connu dans l’équipe type ne bloque pas la relecture', () => {
  const { paperProblems } = require(path.join(__dirname, '..', 'src/world/paperRules.js'));
  const team = ['Bukayo Saka', 'Declan Rice', 'William Saliba', 'Martin Ødegaard', 'Kai Havertz', 'Ben White'];
  const article = (body) => ({ focus: 'world', kind: 'le tour des terrains', competition: 'Premier League', body });
  const coverage = { worldTotw: { 'Premier League': [null, undefined, '', ...team] } };
  assert.deepStrictEqual(paperProblems(article('Bukayo Saka a tout changé.'), coverage), []);
  assert.strictEqual(paperProblems(article(`${team.join(', ')}.`), coverage).length, 1, 'la règle compte toujours les vrais noms');
});
