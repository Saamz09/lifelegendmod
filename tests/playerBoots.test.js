'use strict';
// Les crampons de son joueur (src/save/playerBoots.js) : lus dans sa fiche d'apparence, écrits sans toucher au reste du mot ;
// et l'écriture dans la sauvegarde de référence quand elle est là (sur une copie, voir tests/README.md).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { readBoots, bootsInData, applyBoots } = require(path.join(ROOT, 'src/save/playerBoots.js'));
const FIXTURES = process.env.LIFELEGEND_FIXTURES || path.join(__dirname, 'fixtures');
const SAVE = path.join(FIXTURES, 'BL00000000'), KEY = path.join(FIXTURES, 'key.bin');

// Une fiche de synthèse : id à at, répété à at + 0xF78, puis le mot des crampons.
function block(word, id = 99) {
  const at = 0x40, d = Buffer.alloc(at + 0x1100);
  d.writeUInt32LE(id, at);
  d.writeUInt32LE(id, at + 0xF78);
  d.writeUInt32LE(word >>> 0, at + 0xF7C);
  return { d, at };
}

test('les mots lus dans de vraies sauvegardes', () => {
  // Trois joueurs créés qui ont choisi leur paire, dont un avant et après l'avoir changée ; 0 : jamais choisi.
  for (const [word, id] of [[0x900c, 2304], [0xbf0c, 3056], [0xbf08, 3056], [0x139bb, 5019], [0, 0]]) { const { d, at } = block(word); assert.strictEqual(readBoots(d, at), id); }
  const lost = block(0x900c);
  lost.d.writeUInt32LE(5, lost.at + 0xF78);
  assert.strictEqual(readBoots(lost.d, lost.at), null, 'id pas répété : pas le bon bloc');
  assert.strictEqual(readBoots(Buffer.alloc(8), 0), null);
});

test('écrire une paire : les autres réglages et les gants ne bougent pas', () => {
  const { d, at } = block((37 << 18) | (3056 << 4) | 0xc);
  const r = bootsInData(d, { playerId: 99, at, bootId: 2304 });
  assert.deepStrictEqual([r.before, r.after, readBoots(r.data, at)], [3056, 2304, 2304]);
  assert.strictEqual(r.data.readUInt32LE(at + 0xF7C), ((37 << 18) | (2304 << 4) | 0xc) >>> 0);
  assert.strictEqual(readBoots(d, at), 3056, 'la source ne change pas');
  const same = Buffer.from(r.data);
  d.copy(same, at + 0xF7C, at + 0xF7C, at + 0xF80);
  assert.ok(same.equals(d), 'un seul mot change');
  const never = block(0);
  assert.strictEqual(readBoots(bootsInData(never.d, { playerId: 99, at: never.at, bootId: 3056 }).data, never.at), 3056, 'jamais choisi : la paire compte quand même');
});

test('rien n’est écrit pour un autre joueur, une paire impossible ou une fiche introuvable', () => {
  const { d, at } = block(0x900c);
  assert.throws(() => bootsInData(d, { playerId: 98, at, bootId: 2304 }), /pas la sauvegarde de ton joueur/);
  for (const bootId of [0, -1, 1.5, 0x4000, null]) assert.throws(() => bootsInData(d, { playerId: 99, at, bootId }), /Crampons inconnus/);
  d.writeUInt32LE(5, at + 0xF78);
  assert.throws(() => bootsInData(d, { playerId: 99, at, bootId: 2304 }), /introuvables/);
});

test('une paire écrite dans une copie de la sauvegarde de référence', { skip: !(fs.existsSync(SAVE) && fs.existsSync(KEY)) && 'fichiers de référence absents' }, (ctx) => {
  const { setSaveKeys } = require(path.join(ROOT, 'src/save/pesCrypt.js'));
  ctx.after(() => setSaveKeys([]));
  setSaveKeys([fs.readFileSync(KEY)]);
  const { readCareer } = require(path.join(ROOT, 'src/save/blReader.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-crampons-'));
  ctx.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const copy = path.join(dir, 'BL00000000');
  fs.copyFileSync(SAVE, copy);
  const before = readCareer(copy);
  const r = applyBoots({ savePath: copy, backupDir: path.join(dir, 'copies'), playerId: before.player.id, bootId: 3056 });
  const after = readCareer(copy);
  assert.deepStrictEqual([r.before, after.player.boots], [before.player.boots, 3056]);
  assert.ok(fs.readFileSync(r.backup).equals(fs.readFileSync(SAVE)), 'la copie est la sauvegarde d’avant');
  assert.deepStrictEqual({ ...after.player, boots: null }, { ...before.player, boots: null }, 'rien d’autre ne bouge');
});
