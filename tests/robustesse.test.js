'use strict';
// Le lot du 2026-12-22 (retour d'un joueur) : carrière abîmée, copies, autre emplacement, dernière synchro, stature.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../src/store.js');
const { pickNewerSlot, MARGIN } = require('../src/save/slots.js');
const { synced, failed } = require('../src/syncStatus.js');
const { standingFacts } = require('../src/world/standing.js');

const safe = { isEncryptionAvailable: () => false };
const ID = '42-joueur';
const career = (n) => ({ careerId: ID, editions: Array.from({ length: n }, (_, i) => ({ id: i })), snapshot: { gameDate: `2026-0${n}-15`, club: { name: 'Club' }, player: { name: 'Joueur' } } });
function withStore(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-store-'));
  try { return fn(new Store(dir, safe), dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// Enregistre la carrière avec une date de fichier choisie : deux enregistrements de la même milliseconde se confondraient.
function save(store, n, at) {
  store.saveCareer(career(n));
  fs.utimesSync(store.careerFile(ID), new Date(at), new Date(at));
}
const files = (store) => fs.readdirSync(path.dirname(store.careerFile(ID)));

test('une carrière absente reste une première fois, sans réparation annoncée', () => withStore((store) => {
  assert.strictEqual(store.loadCareer(ID), null);
  assert.strictEqual(store.takeRecovery(), null);
}));

test('un fichier abîmé est mis de côté et la dernière copie revient', () => withStore((store) => {
  save(store, 1, 1e12);
  store.copyCareer(ID);
  save(store, 2, 1e12 + 5000);
  store.copyCareer(ID);
  const file = store.careerFile(ID), text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.slice(0, text.length / 2));
  assert.strictEqual(store.loadCareer(ID).editions.length, 2);
  const r = store.takeRecovery();
  assert.strictEqual(r.restored.editions, 2);
  assert.ok(files(store).includes(r.aside), 'le fichier abîmé est gardé');
  assert.strictEqual(store.takeRecovery(), null, 'dit une seule fois');
  assert.strictEqual(store.loadCareer(ID).editions.length, 2);
}));

test('un fichier abîmé sans copie n’est jamais effacé', () => withStore((store) => {
  save(store, 3, 1e12);
  fs.writeFileSync(store.careerFile(ID), '{"careerId":"42-jou');
  assert.strictEqual(store.loadCareer(ID), null);
  const r = store.takeRecovery();
  assert.strictEqual(r.restored, null);
  store.saveCareer(career(1)); // la synchro suivante recommence la carrière
  assert.strictEqual(fs.readFileSync(path.join(path.dirname(store.careerFile(ID)), r.aside), 'utf8'), '{"careerId":"42-jou');
}));

test('un fichier occupé arrête la lecture au lieu de passer pour une carrière vide', () => withStore((store) => {
  // Un dossier à la place du fichier : la lecture échoue, sans que le fichier soit absent.
  fs.mkdirSync(store.careerFile(ID), { recursive: true });
  assert.throws(() => store.loadCareer(ID), /occupé par un autre programme/);
  assert.deepStrictEqual(store.listCareers(), []);
}));

test('cinq copies au plus, la même version une seule fois, et retour à une version puis à celle d’avant', () => withStore((store) => {
  for (let n = 1; n <= 7; n++) { save(store, n, 1e12 + n * 1000); store.copyCareer(ID); store.copyCareer(ID); }
  assert.deepStrictEqual(store.listCopies(ID).map((c) => c.editions), [7, 6, 5, 4, 3]);
  save(store, 8, 1e12 + 8000); // pas encore copiée
  const oldest = store.listCopies(ID).at(-1);
  assert.strictEqual(store.restoreCopy(ID, oldest.name).editions.length, 3);
  const now = store.listCopies(ID).find((c) => c.editions === 8);
  assert.ok(now, 'la version du moment est dans la liste');
  assert.strictEqual(store.restoreCopy(ID, now.name).editions.length, 8);
  assert.throws(() => store.restoreCopy(ID, '../state.json'), /introuvable/);
}));

test('réglages abîmés : ceux de l’enregistrement d’avant reviennent', () => withStore((store, dir) => {
  store.saveSettings({ savePath: 'C:/a' });
  store.saveSettings({ theme: 'dark' });
  fs.writeFileSync(path.join(dir, 'settings.json'), '{"savePa');
  assert.strictEqual(new Store(dir, safe).getSettings().savePath, 'C:/a');
}));

test('active.json abîmé : la carrière enregistrée en dernier', () => withStore((store, dir) => {
  assert.strictEqual(store.activeId(), null);
  save(store, 1, 1e12);
  fs.writeFileSync(path.join(dir, 'active.json'), '');
  assert.strictEqual(store.activeId(), ID);
}));

test('autre emplacement : seulement un plus récent, ni celui qu’on suit, ni un emplacement mis en sourdine', () => {
  const at = 1e12, slots = [{ path: 'A', modified: at }, { path: 'B', modified: at + MARGIN + 1 }, { path: 'C', modified: at + 2 * MARGIN }, { path: 'D', modified: at - 5 }];
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  assert.strictEqual(pickNewerSlot(slots, { followed: 'a', followedAt: at, same }).path, 'C');
  assert.strictEqual(pickNewerSlot(slots, { followed: 'A', followedAt: at, muted: ['c'], same }).path, 'B');
  assert.strictEqual(pickNewerSlot(slots, { followed: 'C', followedAt: at + 2 * MARGIN, same }), null);
  assert.strictEqual(pickNewerSlot([{ path: 'B', modified: at + 1000 }], { followed: 'A', followedAt: at, same }), null, 'deux emplacements écrits dans la foulée');
});

test('dernière synchro : ce qui est nouveau, ce qui a échoué, et la dernière réussie après un échec', () => {
  const ok = synced({ careerId: ID, lastSync: { published: true, gameDate: '2026-05-01', report: { matches: 1, articles: 6, posts: 12, mails: 0, problems: [{ kind: 'threads', detail: 'x' }, { kind: 'inconnu' }] } } }, 100);
  assert.deepStrictEqual([ok.kind, ok.matches, ok.articles, ok.problems], ['edition', 1, 6, [{ kind: 'threads', detail: 'x' }]]);
  const ko = failed(ok, new Error('Sauvegarde introuvable'), 'save', 200);
  assert.deepStrictEqual([ko.ok, ko.error, ko.hint, ko.lastOk], [false, 'Sauvegarde introuvable', 'save', { at: 100, gameDate: '2026-05-01' }]);
  assert.deepStrictEqual(failed(ko, new Error('encore'), null, 300).lastOk, { at: 100, gameDate: '2026-05-01' });
  assert.strictEqual(synced({ lastSync: { published: false, gameDate: '2026-05-01' } }, 1).kind, 'nothing', 'une carrière d’avant le rapport');
});

test('stature : le palier de carrière, relevé par la valeur marchande, et sa place dans l’équipe', () => {
  const match = (starter, minutes) => ({ played: true, date: '2026-04-01', me: { starter, minutes } });
  const s = (value, fixtures) => ({ player: { name: 'J', profile: { marketValue: value } }, club: {}, fixtures });
  const bench = standingFacts({ careerScore: { tierIndex: 0 } }, s(1e6, [match(false, 20), match(false, 0), match(false, 15), match(true, 60)]));
  assert.strictEqual(bench.level, 'prospect');
  assert.match(bench.team_role, /^mostly a substitute \(started 1 of his club's last 4 matches, came on in 2\)$/);
  assert.strictEqual(standingFacts({ careerScore: { tierIndex: 0 } }, s(60e6, [])).level, 'star');
  assert.strictEqual(standingFacts({ careerScore: { tierIndex: 5 } }, s(1e6, [])).level, 'legend');
  assert.strictEqual(standingFacts({}, s(1e6, [match(true, 90)])).team_role, undefined, 'trop peu de matchs pour le dire');
  assert.strictEqual(standingFacts(null, s(1e6, [])), undefined);
});

test('les deux règles « Stature » sont dans les consignes', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/ai/prompts.js'), 'utf8');
  assert.match(src, /\n48\. Stature: FACTS\.player\.standing/);
  assert.match(src, /\n16\. Stature: FACTS\.player\.standing/);
});

test('un article, un post ou un mail vide est écarté à la lecture, le reste est gardé', () => withStore((store) => {
  const s = career(1);
  Object.assign(s, { editions: [{ national: [null, { headline: 'a' }], local: [] }], feed: [{ text: 'sans auteur' }, { text: 'b', author: { isMe: true } }, null], mail: [null, { id: 1 }] });
  store.saveCareer(s);
  const r = store.loadCareer(ID);
  assert.deepStrictEqual([r.editions[0].national.length, r.feed.map((p) => p.text), r.mail.length], [1, ['b'], 1]);
}));
