'use strict';
// La conférence dans sa propre fenêtre : sa place retenue, ses tailles de départ, ce que les réglages acceptent.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cleanPressPrefs, pressBounds } = require('../src/pressWindow');
const { Store } = require('../src/store');

const screen = (x, y, w, h, scaleFactor = 1) => ({ workArea: { x, y, width: w, height: h }, scaleFactor });
const ONE = [screen(0, 0, 1920, 1032)];

test('première ouverture : la zone libre du cadre OBS, en pixels de l’écran', () => {
  assert.deepStrictEqual(pressBounds({}, 'pre', ONE), { width: 1200, height: 662 });
  assert.deepStrictEqual(pressBounds(undefined, 'post', ONE), { width: 1294, height: 724 });
  assert.deepStrictEqual(pressBounds({}, 'pre', [screen(0, 0, 1536, 824, 1.25)]), { width: 960, height: 530 });
});

test('la place retenue sert, une par moment', () => {
  const prefs = { pre: { x: 40, y: 60, width: 1000, height: 560 } };
  assert.deepStrictEqual(pressBounds(prefs, 'pre', ONE), prefs.pre);
  assert.strictEqual(pressBounds(prefs, 'post', ONE).x, undefined);
});

test('un écran débranché : la fenêtre revient sur le premier, à la même taille', () => {
  const prefs = { post: { x: 2200, y: 100, width: 900, height: 500 } };
  assert.deepStrictEqual(pressBounds(prefs, 'post', [...ONE, screen(1920, 0, 1920, 1032)]), prefs.post);
  assert.deepStrictEqual(pressBounds(prefs, 'post', ONE), { width: 900, height: 500 });
});

test('un petit écran : jamais plus grande que lui', () => {
  const b = pressBounds({}, 'post', [screen(0, 0, 1280, 680)]);
  assert.ok(b.width <= 1280 && b.height <= 648);
});

test('seuls les choix connus sont gardés', () => {
  assert.deepStrictEqual(cleanPressPrefs({ on: 'oui', theme: 'rose', text: 9, clean: true, pre: { x: 1, y: 2, width: NaN, height: 3 }, autre: 1 }), { text: 1.8, clean: true });
  assert.deepStrictEqual(cleanPressPrefs(null), {});
});

test('les réglages se complètent sans perdre la place', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-press-'));
  try {
    const store = new Store(dir, { isEncryptionAvailable: () => false });
    store.saveSettings({ pressWindow: { pre: { x: 5, y: 6, width: 700, height: 400 } } });
    store.saveSettings({ pressWindow: { on: true } });
    const s = store.saveSettings({ theme: 'dark' });
    assert.deepStrictEqual(s.pressWindow, { pre: { x: 5, y: 6, width: 700, height: 400 }, on: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
