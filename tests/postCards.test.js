'use strict';
// Les images des posts de Kop (src/world/postCards.js) : seulement des chiffres connus, jamais la suite du match.
const test = require('node:test');
const assert = require('node:assert');
const { scoreCard, lineupCard, tableCard, addPictures, slotForAi, POSITIONS } = require('../src/world/postCards');
const { mediaNote } = require('../src/world/postMedia');

const film = { timed: true, moments: [
  { k: 'kickoff', score: [0, 0] }, { k: 'goal', side: 'away', name: 'Ali Test', label: '39′', score: [0, 1] }, { k: 'half', label: '', score: [0, 1] },
  { k: 'goal', side: 'home', name: 'Bob Essai', label: '90+2′', score: [1, 1] }, { k: 'end', score: [1, 1] }] };
const xi = POSITIONS.slice(0, 10).concat('ailier').map((position, i) => ({ name: `Joueur ${i}`, starter: true, position }));
const r = { id: 'm1', home: 'Alpha', away: 'Beta', score: [1, 1], competition: 'Ligue', round: 6, clubLineup: xi, events: { home: { scorers: [{ name: 'Bob Essai', goals: 2 }] }, away: { scorers: [] } } };
const rows = Array.from({ length: 12 }, (_, i) => ({ team: `Club ${i + 1}`, p: 6, gf: 9, ga: 9 - i, pts: 20 - i }));

test('le score au moment d’un but ne dit rien de la suite', () => {
  const c = scoreCard(r, { film, at: 1 });
  assert.deepStrictEqual([c.score, c.stage, c.label, c.scorers], [[0, 1], 'live', '39′', [[], [['Ali Test', '39′']]]]);
  assert.deepStrictEqual(scoreCard(r, { film }).scorers, [[['Bob Essai', '90+2′']], [['Ali Test', '39′']]]);
  assert.deepStrictEqual(scoreCard(r).scorers, [[['Bob Essai', '×2']], []]);
  assert.strictEqual(scoreCard({ ...r, score: undefined }), null);
});

test('le onze : onze noms et onze postes connus, sinon pas d’image', () => {
  const c = lineupCard(r, { team: 'Beta' });
  assert.strictEqual(c.players.length, 11);
  assert.strictEqual(c.opponent, 'Alpha');
  assert.strictEqual(lineupCard({ ...r, clubLineup: [{ ...xi[0], name: null }, ...xi.slice(1)] }, { team: 'Beta' }), null);
  assert.strictEqual(lineupCard({ ...r, clubLineup: xi.slice(1) }, { team: 'Beta' }), null);
});

test('le classement : les cinq premiers, son club et ses voisins', () => {
  assert.deepStrictEqual(tableCard({ competition: 'Ligue', rows, club: 'Club 9' }).rows.map((x) => x[0]), [1, 2, 3, 4, 5, 8, 9, 10]);
  assert.strictEqual(tableCard({ competition: 'Ligue', rows, club: 'Inconnu' }), null);
  assert.strictEqual(tableCard({ competition: 'Ligue', rows: undefined, club: 'Club 1' }), null);
});

test('deux images au plus par édition, et l’IA ne reçoit que leur description', () => {
  const plan = () => [
    { handle: 'a', type: 'fan', live: { k: 'goal', label: '39′', score: [0, 1] } }, { handle: 'b', type: 'fan', live: { k: 'half', label: null, score: [0, 1] } },
    { handle: 'c', type: 'fan', about: 'table' }, { handle: 'd', type: 'fan' }];
  const p = addPictures(plan(), { live: { film, result: r }, table: tableCard({ competition: 'Ligue', rows, club: 'Club 9' }) });
  assert.strictEqual(p.filter((x) => x.card).length, 2);
  assert.ok(p.find((x) => x.live && x.card).card.score.join() === '0,1');
  assert.ok(p.map(slotForAi).every((x) => !x.card && !x.about));
  assert.match(mediaNote(p[2].card), /\[picture: the league table of Ligue after round 6/);
  // Un compte à deux places : on ne saurait pas quel post porte l'image.
  assert.strictEqual(addPictures([{ handle: 'c', about: 'table' }, { handle: 'C' }], { table: { kind: 'card' } }).some((x) => x.card), false);
});
