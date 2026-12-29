'use strict';
// Les matchs archivés avec des minutes mal lues (src/world/timelineFix.js) : réparés seulement quand la feuille de match
// prouve l'erreur, et les posts de Kop de ce match avec eux. Joueurs inventés.
const test = require('node:test');
const assert = require('node:assert');
const { repairTimelines, repairLivePosts, misread } = require('../src/world/timelineFix');
const { matchFilm } = require('../src/world/matchFilm');

const nameOf = (id) => ({ 1: 'Ilan Morel', 2: 'Enzo Basilio', 12: 'Noah Klein', 101: 'Jules Mercier', 102: 'Tom Garnier' }[id] || `Joueur ${id}`);
const starter = (id, x = {}) => ({ playerId: id, starter: true, pos: 9, minutes: 90, ratingRaw: 60, goals: 0, assists: 0, card: null, ...x });
const eleven = (from, x = {}) => Array.from({ length: 11 }, (_, i) => starter(from + i, x[from + i]));
const ID = '2026-09-19|100|1|9';
const m = { id: ID, played: true, date: '2026-09-19', score: [2, 2], homeLineup: eleven(101), awayLineup: [...eleven(1, { 5: { minutes: 75 } }), { ...starter(12), starter: false, minutes: 15 }] };
const goal = (minute, period, side, scorer, assist = null) => ({ minute, period, side, scorer, assist, distance_m: 9 });
const BAD = () => [goal(39, 0, 'away', 'Ilan Morel', 'Enzo Basilio'), goal(42, 0, 'home', 'Jules Mercier'), goal(47, 1, 'home', 'Jules Mercier'), goal(53, 1, 'away', 'Noah Klein', 'Ilan Morel')];
const tools = { idOf: (x) => x.id, sameMatch: (a, b) => a === b, nameOf };

test('un remplaçant entré à la 75e et buteur « à la 53e » : la 2e mi-temps est décalée de 45 minutes, une seule fois', () => {
  const state = { timelines: { [ID]: BAD() } };
  const done = repairTimelines(state, [m], tools);
  assert.deepStrictEqual(state.timelines[ID].map((g) => g.minute), [39, 42, 92, 98]);
  assert.deepStrictEqual([...done.get(ID)], [['47′', '90+2′'], ['53′', '90+8′']]);
  assert.strictEqual(repairTimelines(state, [m], tools).size, 0, 'déjà réparé');
});

test('sans preuve sur la feuille, rien n’est touché', () => {
  const ok = [goal(47, 1, 'home', 'Jules Mercier'), goal(53, 1, 'away', 'Ilan Morel')]; // deux titulaires : possible
  assert.strictEqual(misread(ok, m, nameOf), false);
  assert.strictEqual(misread([...BAD(), goal(80, 1, 'home', 'Tom Garnier')], m, nameOf), false, 'un but à la 80e : les minutes sont bonnes');
  // Entré puis ressorti : la minute de son entrée n'est pas sûre.
  assert.strictEqual(misread(BAD(), { ...m, awayLineup: m.awayLineup.map((e) => (e.playerId === 5 ? { ...e, minutes: 60 } : e)) }, nameOf), false);
  const old = [{ ...goal(53, 1, 'away', 'Noah Klein'), period: undefined }]; // archivée avant la 1.4.6 : sans période
  assert.strictEqual(misread(old, m, nameOf), true);
});

test('Kop : la bonne minute sur les posts du club, chacun à sa place, et la réaction fausse retirée', () => {
  const before = matchFilm(m, { goals: BAD(), nameOf });
  const state = { timelines: { [ID]: BAD() } };
  const labels = repairTimelines(state, [m], tools).get(ID);
  const after = matchFilm(m, { goals: state.timelines[ID], nameOf });
  const at = (k, label) => before.moments.find((x) => x.k === k && (!label || x.label === label)).at;
  let n = 0;
  const post = (k, label, score, text, x = {}) => ({ id: String(++n), createdAt: 1000 + n, text, official: true, author: { handle: 'club' }, live: { m: ID, at: at(k, label) + (x.shift || 0), k, label, score }, ...x });
  const feed = [{ id: 'avant', text: 'La 53e édition', createdAt: 5 }, post('half', undefined, [1, 1], 'MI-TEMPS'), post('goal', '47′', [2, 1], '47′ | But'),
    post('goal', '47′', [2, 1], 'Juste après la pause ! 47e minute', { official: false, shift: 1 }), post('goal', '53′', [2, 2], '⚽ 53′ | BUT'),
    post('goal', '53′', [2, 2], 'La 53e, quel but !', { official: false, shift: 1, likedByMe: true }), post('sub', '75′', [2, 2], '🔁 75′ | Changement'), post('end', undefined, [2, 2], 'TERMINÉ')];
  const out = repairLivePosts(feed, ID, labels, before, after);
  assert.deepStrictEqual(out.map((p) => p.text), ['La 53e édition', 'MI-TEMPS', '🔁 75′ | Changement', '90+2′ | But', '⚽ 90+8′ | BUT', 'La 90+8e, quel but !', 'TERMINÉ']);
  assert.deepStrictEqual(out[2].live.score, [1, 1], 'au moment du changement, le score était 1-1');
  assert.ok(out.every((p, i) => !i || p.createdAt >= out[i - 1].createdAt));
  assert.ok(out.slice(2).every((p, i) => p.live.at >= out[i + 1].live.at));
});

test('textes déjà parus : la vraie minute dans la phrase du but, « après la pause » retiré, le reste intact', () => {
  const { rightMinutes, repairTexts } = require('../src/world/timelineFix');
  const goals = [{ from: 47, to: 92, names: ['mercier'] }, { from: 53, to: 98, names: ['klein', 'morel'] }];
  assert.strictEqual(rightMinutes('Mercier a doublé la mise juste après la pause à la 47e minute. À Lens, un autre but à la 47e minute.', goals),
    'Mercier a doublé la mise dans le temps additionnel à la 92e minute. À Lens, un autre but à la 47e minute.');
  assert.strictEqual(rightMinutes('Mercier scored in the 47th minute, Klein in the 53rd, 47 days later.', goals), 'Mercier scored in the 92nd minute, Klein in the 98th, 47 days later.');
  assert.strictEqual(rightMinutes('Mercier traf kurz nach der Pause in der 47. Minute.', goals), 'Mercier traf in der Nachspielzeit in der 92. Minute.');
  assert.strictEqual(rightMinutes('Mercier scoorde vlak na rust in de 47e minuut, Klein in de 53ste minuut.', goals), 'Mercier scoorde in blessuretijd in de 92e minuut, Klein in de 98ste minuut.');
  assert.strictEqual(rightMinutes('Mercier marcó en el minuto 47 y Klein en el 53.', goals), 'Mercier marcó en el minuto 92 y Klein en el 53.');
  const state = { timelines: { [ID]: BAD().map((g) => (g.period ? { ...g, minute: g.minute + 45 } : g)) }, films: {},
    editions: [{ gameDate: '2026-09-22', national: [{ headline: 'Nul', dek: '', body: 'Klein égalise à la 53e.' }], local: [] }, { gameDate: '2026-12-01', national: [{ headline: '', dek: '', body: 'Klein marque à la 53e.' }], local: [] }],
    press: { gameDate: '2026-09-22', questions: [{ question: 'Votre passe pour Noah Klein à la 53e, racontez !' }] } };
  assert.strictEqual(repairTexts(state, { until: () => '2026-10-10' }), 2);
  assert.strictEqual(state.editions[0].national[0].body, 'Klein égalise à la 98e.');
  assert.strictEqual(state.press.questions[0].question, 'Votre passe pour Noah Klein à la 98e, racontez !');
  assert.strictEqual(state.editions[1].national[0].body, 'Klein marque à la 53e.');
  // Une seule passe : un texte écrit ensuite n'est plus touché.
  state.editions[0].national[0].body = 'Klein, déjà buteur à la 53e contre Lens.';
  assert.strictEqual(repairTexts(state, { until: () => '2026-10-10' }), 0);
});
