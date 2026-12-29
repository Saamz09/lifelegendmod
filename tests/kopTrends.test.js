'use strict';
// Kop : les tendances et les likes suivent sa notoriété (2026-12-27, un joueur : « tu viens de commencer ta carrière, tu peux
// pas avoir 60k tweets ou être top tendance »).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { postLikes, aboutHim, fameShare } = require('../src/world/engagement');

// Le calcul est dans l'interface : on prend ses fonctions telles quelles.
const app = fs.readFileSync(path.join(__dirname, '../lifelegend/app.js'), 'utf8');
const from = app.indexOf('const TREND_SHARE ='), to = app.indexOf('const isoDaysBefore');
const hash = app.slice(app.indexOf('function hashOf(str)'), app.indexOf('\n}\n', app.indexOf('function hashOf(str)')) + 2);
const T = vm.runInNewContext(`${hash}\n${app.slice(from, to)}\n({ TREND_SHARE, trendVolume, trendOrder })`);

test('tendances : le nombre de posts suit le public du sujet', () => {
  const me = (followers) => T.trendVolume({ audience: followers, share: T.TREND_SHARE.me, n: 12, seed: 'me' });
  assert.ok(me(8450) < 600, `un débutant : ${me(8450)}`);
  assert.ok(me(3000000) > 60000, `une star : ${me(3000000)}`);
  const club = (followers) => T.trendVolume({ audience: followers, share: T.TREND_SHARE.club, n: 12, seed: 'c' });
  assert.ok(club(136000) > me(8450), 'son club fait plus parler que lui');
  assert.ok(club(90000000) > 200000, 'le Real Madrid');
});

test('tendances : un inconnu n’est jamais dans les premières, une star si', () => {
  const list = (volume) => [{ label: 'Lui', me: true, volume }, { label: 'Son club', mine: true, volume: 900 }, ...[300, 250, 200, 150].map((v, i) => ({ label: `Club ${i}`, volume: v })), { label: 'Real Madrid', world: true, volume: 300000 }, { label: 'Petit', volume: 40 }];
  const small = T.trendOrder(list(400));
  assert.ok(small.findIndex((c) => c.me) >= 5, small.map((c) => c.label).join(', '));
  assert.ok(!small.some((c) => c.label === 'Petit'), 'moins de 100 posts : pas une tendance');
  assert.ok(T.trendOrder(list(50000)).findIndex((c) => c.me) < 2);
});

test('likes : un grand compte qui parle d’un inconnu ne fait pas ses chiffres habituels ; son club et ses supporters, si', () => {
  const state = (followers) => ({ profile: { handle: 'moi10', followers }, snapshot: { player: { name: 'Alex Tremblot' } }, clubPages: {} });
  assert.ok(aboutHim(state(1), 'Quel match de Tremblot !') && aboutHim(state(1), 'bravo @Moi10') && !aboutHim(state(1), 'Tremblotine'));
  assert.ok(fameShare(state(8000)) < 0.3 && fameShare(state(400000)) === 1);
  const mean = (type, s, text) => { let n = 0; for (let i = 0; i < 4000; i++) n += postLikes({ handle: 'Scoreline_FR', type }, s, 1, text); return n / 4000; };
  const text = '2 - Tremblot marque encore';
  assert.ok(mean('stats', state(8000), text) < 0.45 * mean('stats', state(8000), 'Une autre actu'));
  assert.ok(mean('stats', state(8000), text) < 0.45 * mean('stats', state(400000), text));
  assert.ok(mean('club', state(8000), text) > 0.7 * mean('club', state(400000), text));
});

test('likes : ses posts restent à la mesure de ses abonnés, même viraux', () => {
  const s = { profile: { handle: 'moi10', followers: 8450 }, snapshot: { player: { name: 'Alex Tremblot' } }, clubPages: {} };
  const all = Array.from({ length: 4000 }, () => postLikes({ handle: 'moi10', type: 'me', isMe: true }, s, 2.5)).sort((a, b) => a - b);
  assert.ok(all.at(-1) <= Math.round(8450 * 0.25 + 20), String(all.at(-1)));
  assert.ok(all[2000] > 800, 'un but se fête quand même');
});
