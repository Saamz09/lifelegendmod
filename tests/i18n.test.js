'use strict';
// Traductions : les huit dictionnaires (lifelegend/i18n) ont les mêmes textes, les mêmes paramètres {x}, et couvrent
// tout ce que l'interface et le moteur affichent (textes passés à tr()/trn(), tables de libellés, erreurs, étapes).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const LANGS = ['en', 'es', 'it', 'pt', 'de', 'ru', 'vi', 'nl'];
const unq = (s) => s.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');
const params = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

function loadDict(lang) {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(read(`lifelegend/i18n/${lang}.js`), ctx, { filename: `${lang}.js` });
  return ctx.window.LL_I18N[lang];
}
const dicts = Object.fromEntries(LANGS.map((l) => [l, loadDict(l)]));

// Tous les textes français que l'interface et le moteur font passer par les dictionnaires.
function expectedKeys() {
  const keys = new Set();
  const add = (list) => list.forEach((x) => { if (typeof x === 'string' && /\p{L}/u.test(x)) keys.add(x); });
  const app = read('lifelegend/app.js');
  for (const m of app.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(unq(m[1]));
  for (const m of app.matchAll(/\btrn\([^,]+,\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'/g)) { keys.add(unq(m[1])); keys.add(unq(m[2])); }
  for (const m of app.matchAll(/\['(\{who\}[^']*)', '(\{who\}[^']*)'\]/g)) { keys.add(m[1]); keys.add(m[2]); }
  for (const m of app.matchAll(/^const REAL_PEOPLE_NOTE = '((?:[^'\\]|\\.)*)';/gm)) keys.add(unq(m[1]));
  ['V', 'N', 'D'].forEach((k) => keys.add(`forme ${k}`));

  // Tables de libellés traduites à l'affichage : app.js exécuté dans un bac à sable (sans démarrer l'interface).
  const stub = new Proxy(function () {}, { get: () => stub, apply: () => stub, construct: () => stub });
  const ctx = vm.createContext({ window: {}, document: stub, addEventListener() {}, matchMedia: () => ({ matches: false }), localStorage: stub, live: stub, navigator: stub, setTimeout() {}, setInterval() {}, clearInterval() {}, console: { log() {}, error() {} }, CSS: { escape: (x) => x } });
  try { vm.runInContext(app, ctx, { filename: 'app.js' }); } catch { /* init() échoue sans la vraie page */ }
  const t = (expr) => vm.runInContext(expr, ctx);
  add(Object.values(t('TYPE_LABEL')));
  add(Object.values(t('PROMISE_BADGE')).map((x) => x[1]));
  add(Object.values(t('MENTION_KIND')));
  for (const name of ['TW_NAV', 'TW_MORE', 'TW_TABS', 'TW_PROFILE_TABS', 'TW_ACCOUNT_TABS', 'TW_NOTIF_TABS', 'TW_COMM_TABS', 'MAIL_FOLDERS', 'SK_SECTIONS', 'RG_TABS', 'LS_TABS', 'LS_FILTERS', 'MAIL_GROUPS']) add(t(name).map((x) => x[1]));
  add(t('RG_TABS').map((x) => x[2]).filter(Boolean));
  // Influence : ses onglets et l'onglet Tactique (consignes, curseurs, styles prêts, instructions avancées).
  add(t('IB_TABS').map((x) => x[1]));
  add(t('PRESS_SIZES').map((x) => x[1]));
  add(t('IB_SET').flatMap((x) => x[1]));
  add(t('IB_SLIDERS').flatMap((x) => x.slice(0, 2)));
  add(t('IB_PRESETS').flatMap((x) => [x[0], ...x[1]]));
  add(Object.values(t('TW_TITLE')));
  // La Licence : ses étapes, ses questions (et leurs variantes), ses réponses, ses champs.
  for (const s of t('LC_STEPS')) {
    add([s.title, s.sub]);
    for (const q of s.qs || []) {
      add([q.q, q.hint, q.clubFree, ...Object.values(q.qBy || {})]);
      for (const o of q.opts || []) add(o.slice(1));
      for (const f of [...(q.fields || []), ...(q.field ? [q.field] : [])]) add(f.slice(1));
    }
  }
  // Ses frères et sœurs : ce qu'il ou elle fait, leur lien.
  add(t('LC_SIB_DOES').flatMap((x) => x.slice(1)));
  add(t('LC_SIB_BOND').map((x) => x[1]));
  // Ses rêves : leurs genres, pour qui, leurs phrases.
  add(t('LC_DREAM_KINDS').map((x) => x[1]));
  add(t('LC_DREAM_FOR').map((x) => x[1]));
  // Son caractère : ce que chaque trait change dans LifeStyle.
  add(Object.values(t('LC_TRAIT_LIFE')));
  add(Object.values(t('LC_MEDIA_LIFE')));
  add(Object.values(t('LC_DREAM_TEXT')).flatMap((x) => Object.values(x)));
  add(Object.values(t('SYNC_HELP')).flatMap((x) => x.slice(0, 2)));
  add([...Object.values(t('SYNC_PROBLEM')), ...Object.values(t('SYNC_TONE_LABEL')), '{n} mail', '{n} mails']);
  add(Object.values(t('TW_EMPTY')).flat());
  add(Object.values(t('ACCOUNT_BIO')));
  add(Object.values(t('PROFILE_MEDIA')).map((x) => x.title));
  for (const name of ['ROLE_LABEL', 'STANCE_LABEL', 'REQUEST_OUTCOME', 'ABILITY_LABELS', 'INF_KIND', 'INF_STATUS', 'INF_REASON', 'INF_POS', 'TRAINING_BARS', 'LS_GAUGE', 'LS_PART', 'LS_CAT', 'LS_ROLE', 'LS_LEDGER', 'LS_TIER', 'LS_BLOCKED', 'LS_PACE', 'MAIL_JOBS', 'LS_KIND', 'LS_HINT', 'SETUP_STEPS', 'HEIR_REL', 'ACH_LABEL', 'ACH_DESC', 'ACH_TIER', 'CAREER_TIER', 'PT_SCORE_PART', 'IB_GROUP', 'IB_CLUB_STATUS', 'IB_COACH_STYLE', 'IB_COACH_DESC', 'IB_COACH_FX', 'IB_WHY_STATUS', 'IB_WHY_TITLE', 'IB_DUEL', 'IB_STRIP', 'REL_SOURCE']) add(Object.values(t(name)));
  // L'album : ses moments, ses paliers, ses distinctions.
  for (const name of ['AL_MOMENT', 'AL_STEP', 'PT_AWARD', 'RACE_NAME', 'RACE_NEWS']) add(Object.values(t(name)));
  add(Object.keys(t('ARROW_ICON')));
  add(Object.values(t('GZ_SHORT')).filter((v) => !/^(Ligue [12]|LaLiga( 2)?|Serie [AB]|FA Cup|Libertadores|Championship|Liga Portugal)$/.test(v)));

  // LifeStyle : ce qui s'achète sans marque (logements, vacances, cadeaux, dons) est traduit à l'affichage.
  add(require(path.join(ROOT, 'src/world/lifestyleCatalog.js')).CATALOG.map((x) => x.label));

  // Moteur : libellés lus dans la sauvegarde, étapes de la barre de progression, rôles, genres d'articles.
  const prof = read('src/save/playerProfile.js');
  for (const name of ['STYLES', 'TEAM_ROLES', 'FORM_ARROWS']) add([...prof.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`))[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => unq(m[1])));
  add(['droit', 'gauche', 'aucun']);
  const { SKILL_NAMES, POSITION_NAMES } = require(path.join(ROOT, 'src/save/training.js'));
  add([...Object.values(SKILL_NAMES), ...Object.values(POSITION_NAMES)]);
  const world = read('src/world/world.js');
  for (const m of world.matchAll(/tracker\(progress, '([^']+)'/g)) keys.add(m[1]);
  for (const m of world.matchAll(/\['([^']+)', \d+\]/g)) keys.add(m[1]);
  for (const m of world.matchAll(/t\.step\(\d+, '([^']+)'\)/g)) keys.add(m[1]);
  add([...read('src/ai/prompts.js').match(/TRANSVERSALE_KINDS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  add([...read('src/world/agent.js').match(/BUCKETS = \[([^\n]*)\];/)[1].matchAll(/\['([^']+)'/g)].map((m) => m[1]));
  for (const m of read('src/ai/providers.js').matchAll(/label: '([^']+)'/g)) keys.add(m[1]);

  // Messages d'erreur écrits en toutes lettres (ceux qui contiennent un nom passent par les motifs de src/i18n.js).
  const sources = ['main.js', 'src/store.js', ...['src/world', 'src/save', 'src/ai'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`))];
  for (const f of sources) {
    for (const m of read(f).matchAll(/throw new (?:AI)?Error\((?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)) keys.add(unq(m[1] ?? m[2]));
  }
  // Erreurs techniques réservées au journal (jamais vues seules par le joueur).
  ['Type de colonne CPK inconnu'].forEach((k) => keys.delete(k));
  return keys;
}

test('les huit dictionnaires ont exactement les mêmes textes', () => {
  const en = Object.keys(dicts.en).sort();
  for (const l of LANGS) assert.deepStrictEqual(Object.keys(dicts[l]).sort(), en, `${l} diffère de en`);
});

test('chaque traduction garde les paramètres {x} du texte français et n’est pas vide', () => {
  for (const l of LANGS) {
    for (const [k, v] of Object.entries(dicts[l])) {
      // Russe : une forme plurielle est un objet { few, many } (voir trn dans app.js) ; chaque forme est vérifiée.
      const forms = typeof v === 'string' ? [v] : Object.values(v);
      if (typeof v !== 'string') assert.ok(v.few && v.many, `${l} : pluriel incomplet pour ${JSON.stringify(k)}`);
      for (const f of forms) {
        assert.ok(String(f).trim(), `${l} : traduction vide pour ${JSON.stringify(k)}`);
        assert.strictEqual(params(f), params(k), `${l} : paramètres de ${JSON.stringify(k)} → ${JSON.stringify(f)}`);
      }
    }
  }
});

test('tout ce que l’interface et le moteur affichent est traduit', () => {
  const { trError } = require(path.join(ROOT, 'src/i18n.js'));
  const missing = [...expectedKeys()].filter((k) => !(k in dicts.en) && trError('en', k) === k);
  assert.deepStrictEqual(missing, [], `textes sans traduction :\n${missing.join('\n')}`);
});

test('les messages d’erreur avec un nom sont traduits par leur motif', () => {
  const { trError } = require(path.join(ROOT, 'src/i18n.js'));
  assert.strictEqual(trError('en', 'Rennes ne répond plus à tes messages.'), 'Rennes no longer answers your messages.');
  assert.strictEqual(trError('de', 'Erreur Groq (429) : quota'), 'Groq-Fehler (429): quota');
  assert.strictEqual(trError('en', 'Sauvegarde introuvable : C:\\save\\BL00000000'), 'Save file not found: C:\\save\\BL00000000');
  assert.strictEqual(trError('fr', 'Ton post est vide.'), 'Ton post est vide.');
  assert.strictEqual(trError('es', 'message inconnu'), 'message inconnu');
  // Restés en français dans toutes les langues jusqu'au 2026-12-22, alors que ce sont les plus vus avec une clé gratuite.
  assert.strictEqual(trError('en', 'Quota du jour épuisé chez Google : 5 modèles essayés.'), 'Today’s quota is used up at Google: 5 models tried.');
  assert.strictEqual(trError('en', 'Google ne répond pas pour le moment : 5 modèles essayés, tous surchargés ou limités.'), 'Google is not responding right now: 5 models tried, all overloaded or limited.');
});

test('un texte dont le pluriel change selon le nombre (russe) passe par trn, jamais par tr', () => {
  const dir = require('path').join(__dirname, '..', 'lifelegend'), fs2 = require('fs'), box = {};
  for (const f of fs2.readdirSync(dir + '/i18n').filter((x) => x.endsWith('.js'))) new Function('window', fs2.readFileSync(dir + '/i18n/' + f, 'utf8'))(box);
  const plural = new Set(Object.values(box.LL_I18N).flatMap((d) => Object.entries(d).filter(([, v]) => v && typeof v === 'object').map(([k]) => k)));
  assert.ok(plural.size > 20);
  const code = fs2.readFileSync(dir + '/app.js', 'utf8');
  const wrong = [...code.matchAll(/(?<![\w.])tr\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'")).filter((k) => plural.has(k));
  assert.deepStrictEqual(wrong, []);
});
