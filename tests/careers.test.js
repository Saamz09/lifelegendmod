'use strict';
// Changer de carrière (src/careers.js) : chaque carrière retrouve sa sauvegarde, et on n'écrit jamais dans celle d'une autre.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { careersView } = require('../src/careers');
const { pickNewerSlot } = require('../src/save/slots');

// Deux joueurs créés : le même numéro dans le jeu, seul le nom change.
const careers = [
  { id: '2147483834-alitest', name: 'Ali Test', club: 'Alpha', gameDate: '2026-11-07', savePath: null, at: 5 },
  { id: '2147483834-bobessai', name: 'Bob Éssai', club: 'Beta', gameDate: '2028-01-01', savePath: null, at: 9 },
  { id: '159-zoevieille', name: 'Zoé Vieille', club: 'Gamma', gameDate: '2027-04-11', savePath: 'C', at: 1 }];
const slot = (p, player, more) => ({ path: p, modified: 100, fileType: 'BL', player, club: 'X', date: '2026-11-15', ...more });

test('chaque carrière retrouve sa sauvegarde par le nom du joueur', () => {
  const v = careersView({ careers, slots: [slot('A', 'Ali Test'), slot('B', 'Bob Éssai', { modified: 50, date: '2028-01-01' })], active: '2147483834-alitest', followed: 'A' });
  assert.deepStrictEqual(v.careers.map((c) => [c.name, c.save?.path || null, c.ahead, c.current]), [['Ali Test', 'A', true, true], ['Bob Éssai', 'B', false, false], ['Zoé Vieille', null, false, false]]);
  assert.deepStrictEqual(v.fresh, []);
});

test('la même carrière dans deux emplacements : celui qu’on suit, sinon celui de la dernière synchro, sinon le plus récent', () => {
  const slots = [slot('A', 'Ali Test'), slot('A2', 'Ali Test', { modified: 200 })];
  const save = (list, more) => careersView({ careers: list, slots, ...more }).careers.find((c) => c.name === 'Ali Test').save.path;
  assert.strictEqual(save(careers, { active: careers[0].id, followed: 'A' }), 'A');
  assert.strictEqual(save([{ ...careers[0], savePath: 'A' }], { active: 'autre', followed: 'Z' }), 'A');
  assert.strictEqual(save(careers, { active: 'autre', followed: 'Z' }), 'A2');
});

test('un emplacement jamais suivi est proposé ; un Master League ou un fichier illisible, non', () => {
  const v = careersView({ careers, slots: [slot('N', 'Nouveau Joueur'), slot('M', 'Coach', { fileType: 'ML' }), { path: 'E', modified: 3, error: 'illisible' }] });
  assert.deepStrictEqual(v.fresh.map((f) => [f.path, f.player]), [['N', 'Nouveau Joueur']]);
});

test('la sauvegarde occupée par le jeu reste celle de la carrière', () => {
  const v = careersView({ careers, slots: [{ path: 'A', modified: 3, error: 'EBUSY' }], active: careers[0].id, followed: 'A' });
  assert.deepStrictEqual([v.careers[0].name, v.careers[0].save.path, v.careers[0].current], ['Ali Test', 'A', true]);
  assert.strictEqual(v.careers.find((c) => c.name === 'Zoé Vieille').save, null);
});

test('après un changement de carrière, une sauvegarde plus ancienne que ce changement n’est pas signalée', () => {
  const slots = [{ path: 'A', modified: 1e6 }];
  assert.strictEqual(pickNewerSlot(slots, { followed: 'B', followedAt: 10 })?.path, 'A');
  assert.strictEqual(pickNewerSlot(slots, { followed: 'B', followedAt: Math.max(10, 2e6) }), null);
});

test('toute écriture vérifie le nom, pas seulement le numéro du joueur', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'world', 'world.js'), 'utf8');
  assert.doesNotMatch(src, /career\.player\.id !== state\.snapshot\.player\.id/);
  // Chaque fonction qui écrit dans la sauvegarde passe par checkOwner, ou par benchCheckSave qui l'appelle.
  const writers = src.split(/\r?\n(?=(?:async )?function )/).filter((f) => /\b(apply(Formation|Style|Transfer|Suspension|TrainingBonus|PreferredPositions|Boots)|redirectOfferInSave)\(\{/.test(f));
  assert.ok(writers.length >= 6, `${writers.length} fonctions`);
  for (const f of writers) assert.match(f, /checkOwner\(|benchCheckSave\(/, f.split('\n')[0]);
});
