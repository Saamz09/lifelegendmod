'use strict';
// La photo ou la vidéo jointe à son post sur Kop (2026-12-27) : copiée dans sa carrière, jamais envoyée à l'IA, qui ne lit
// que sa description.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { attach, detach, mediaNote, kindOf } = require('../src/world/postMedia');
const world = require('../src/world/world');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-photo-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const photo = path.join(dir, 'Vacances.PNG'), video = path.join(dir, 'but.mp4');
fs.writeFileSync(photo, 'image'); fs.writeFileSync(video, 'film');
const run = (media) => attach({ dataDir: dir, careerId: 'c1', id: 'p1', media });

test('photo : copiée dans sa carrière ; vidéo : laissée où elle est', () => {
  assert.deepStrictEqual(run({ path: photo, note: '  moi   au centre ' }), { kind: 'photo', file: 'p1.png', note: 'moi au centre' });
  const copy = path.join(dir, 'careers', 'c1', 'posts', 'p1.png');
  assert.strictEqual(fs.readFileSync(copy, 'utf8'), 'image');
  assert.deepStrictEqual(run({ path: video }), { kind: 'video', path: video, mine: true });
  detach({ dataDir: dir, careerId: 'c1', media: { kind: 'photo', file: '../../../Vacances.PNG' } });
  detach({ dataDir: dir, careerId: 'c1', media: { kind: 'video', path: video, mine: true } });
  assert.ok(fs.existsSync(photo) && fs.existsSync(video), 'ses fichiers ne sont jamais supprimés');
  detach({ dataDir: dir, careerId: 'c1', media: { kind: 'photo', file: 'p1.png' } });
  assert.ok(!fs.existsSync(copy) && fs.existsSync(photo));
});

test('un fichier que Kop ne sait pas montrer est refusé, sans rien copier', () => {
  assert.strictEqual(run(null), null);
  assert.strictEqual(kindOf('script.exe'), null);
  assert.throws(() => run({ path: path.join(dir, 'notes.txt') }), /Choisis une photo/);
  assert.throws(() => run({ path: path.join(dir, 'absente.jpg') }), /n’existe plus/);
});

test('l’IA lit la description, jamais le chemin du fichier', async () => {
  assert.strictEqual(mediaNote({ kind: 'photo', file: 'p1.png', note: 'moi au centre' }), ' [photo attached: moi au centre]');
  assert.strictEqual(mediaNote({ kind: 'video', path: video, mine: true }), ' [video attached, content unknown]');
  assert.strictEqual(mediaNote({ kind: 'video', path: video }), '', 'un ralenti du match n’est pas une vidéo jointe');
  const asked = [], before = global.fetch;
  global.fetch = async (url, init) => { asked.push(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: '{"replies":[],"mentions":[]}' } }] }), { status: 200 }); };
  try {
    const state = { careerId: 'c1', profile: { handle: 'moi10', displayName: 'Moi', followers: 5000 }, feed: [], editions: [], mail: [], accounts: {}, clubPages: {}, promises: [],
      snapshot: { gameDate: '2026-12-01', player: { name: 'Alex Tremblot', history: {} }, club: { name: 'Union Club', short: 'UNI' }, league: { id: 1, name: 'League' }, fixtures: [], table: [], squad: [], coaches: {}, stats: { total: {}, league: {}, byCompetition: [] }, rosters: {}, roundResults: [], nextRound: [], otherLeagues: [], competitions: [], scorers: [], leaders: [] } };
    const store = { dir, activeCareer: () => state, saveCareer: () => {}, getKey: () => 'k' };
    await world.post({ store, settings: { provider: 'custom', baseUrl: 'http://127.0.0.1:9/v1', model: 'essai', language: 'fr' }, text: 'Belle journée', media: { path: photo, note: 'moi au centre' } }).catch((err) => { if (!asked.length) throw err; });
    assert.ok(asked.length && asked[0].includes('photo attached: moi au centre'), 'la description part');
    assert.ok(!asked.join('').includes('Vacances') && !asked.join('').includes('p1.png'), 'pas le fichier');
    assert.strictEqual(state.feed[0].media.kind, 'photo');
    world.deletePost({ store, postId: state.feed[0].id });
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'careers', 'c1', 'posts')), []);
  } finally { global.fetch = before; }
});
