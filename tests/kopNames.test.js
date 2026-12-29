'use strict';
// Kop : des noms variés (un testeur : « c'est toujours les mêmes noms qui reviennent ») et des prénoms du pays du club de
// chaque compte (sa demande : un supporter de Leverkusen n'a pas un prénom français).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { tribunePlan, newVoices, langOf, FIRST_NAMES, NICKNAMES, MEME_ACCOUNTS } = require(path.join(__dirname, '..', 'src/world/tribunePlan.js'));

// Le prénom d'un compte (« Emre | Club », « Emre Y. », « Emre Yılmaz »), ou son pseudo de supporter en entier.
const NICKS = new Set(Object.values(NICKNAMES).flat());
const first = (name) => { const n = String(name).split(' | ')[0].replace(/\s+\p{Lu}\.$/u, '').trim(); return NICKS.has(n) ? n : n.split(' ')[0]; };
const state = (accounts = {}) => ({ careerId: 'essai', editions: [], clubPages: {}, accounts, feed: [] });
const snapshot = { gameDate: '2026-12-02', league: { name: 'Ligue 2 BKT' }, club: { name: 'AS Nancy Lorraine', coach: 'Oswald Tanchot' }, player: { history: {}, contractUntil: '2028-06-30' }, fixtures: [],
  table: [{ team: 'AS Nancy Lorraine', mine: true, pos: 9 }, { team: 'Pau FC', pos: 18 }] };
const clubLeague = new Map([['AS Nancy Lorraine', 'Ligue 2 BKT'], ['Pau FC', 'Ligue 2 BKT'], ['Bayer 04 Leverkusen', 'Bundesliga'], ['Fenerbahçe SK', 'Trendyol Süper Lig'], ['Manchester City', 'Premier League']]);

test('noms : chaque championnat a la langue de son pays (Bundesliga n’est pas espagnole)', () => {
  const expect = { 'Ligue 2 BKT': 'fr', 'Premier League': 'en', 'EFL Championship': 'en', 'Scottish Premiership': 'en', 'Serie A': 'it', 'Serie BKT': 'it', LaLiga: 'es', 'LaLiga 2': 'es', Bundesliga: 'de', Eredivisie: 'nl', 'Liga Portugal Betclic': 'pt', 'Mir Russian Premier Liga': 'ru', 'Trendyol Süper Lig': 'tr', 'Jupiler Pro League': 'be', 'Super League': 'el', Superliga: 'da' };
  for (const [league, lang] of Object.entries(expect)) assert.strictEqual(langOf(league), lang, league);
});

test('noms : un supporter d’un club étranger a un prénom de son pays, un neutre ceux du championnat du joueur', () => {
  const world = { stories: [{ competition: 'UEFA Champions League', teams: ['Fenerbahçe SK', 'Manchester City'], story: 'Haaland' }, { competition: 'Bundesliga', teams: ['FC Köln', 'Bayer 04 Leverkusen'], story: 'Dallinga' }] };
  const plan = tribunePlan({ state: state(), snapshot, changes: { newResults: [] }, handle: 'ilan', world, clubLeague });
  const of = (club) => plan.find((p) => p.supports === club);
  const pool = (lang) => [...FIRST_NAMES[lang], ...NICKNAMES[lang]];
  assert.ok(pool('tr').includes(first(of('Fenerbahçe SK').name)), `Fenerbahçe : ${of('Fenerbahçe SK').name}`);
  assert.ok(pool('de').includes(first(of('Bayer 04 Leverkusen').name)), `Leverkusen : ${of('Bayer 04 Leverkusen').name}`);
  const local = plan.filter((p) => p.new && !p.supports && (p.type === 'fan' || p.type === 'rival'));
  assert.ok(local.length && local.every((p) => pool('fr').includes(first(p.name))), local.map((p) => p.name).join(', '));
});

test('noms : un nouveau compte prend un prénom pas encore vu sur Kop, six nouvelles voix pour les discussions', () => {
  // Tous les prénoms français sauf trois sont déjà pris : les nouveaux comptes prennent d'abord ces trois-là (un prénom
  // déjà vu ne revient qu'une fois les libres épuisés).
  const free = ['Mounir', 'Gwen', 'Salomé'];
  const accounts = Object.fromEntries(FIRST_NAMES.fr.filter((n) => !free.includes(n)).map((n, i) => [`compte${i}`, { name: n, type: 'fan' }]));
  const voices = newVoices({ state: state(accounts), snapshot, clubLeague });
  assert.strictEqual(voices.length, 6);
  const names = voices.map((v) => first(v.name));
  const people = names.filter((n) => !NICKNAMES.fr.includes(n));
  assert.deepStrictEqual(people.slice(0, 3).sort(), [...free].sort(), names.join(', '));
  assert.strictEqual(new Set(names).size, names.length, 'six noms différents');
});

test('noms : un compte inventé par l’IA dans une discussion est renommé, avec un prénom du pays de son club', () => {
  const { renameInvented } = require(path.join(__dirname, '..', 'src/world/tribunePlan.js'));
  const st = state({ Clara_ASE: { name: 'Clara | AS Saint-Étienne', type: 'rival' } });
  const keep = new Set(['clara_ase', 'nouvellevoix1']);
  const authors = [
    { handle: 'anaisavf98', name: 'Anaïs | Aston Villa FC', type: 'fan' },
    { handle: 'Clara_ASE', name: 'Clara | AS Saint-Étienne', type: 'rival' },
    { handle: 'NouvelleVoix1', name: 'Gwen', type: 'fan' },
    { handle: 'statsfoot', name: 'Stats Foot', type: 'stats' },
  ];
  const map = renameInvented({ state: st, snapshot, clubLeague: new Map([['Aston Villa FC', 'Premier League']]), authors, keep });
  assert.deepStrictEqual([...map.keys()], ['anaisavf98'], 'seul le compte inventé est renommé (pas un compte connu, une nouvelle voix ou un compte de stats)');
  const p = map.get('anaisavf98');
  assert.match(p.name, / \| Aston Villa FC$/, 'son club reste dans le nom');
  assert.ok([...FIRST_NAMES.en, ...NICKNAMES.en].includes(first(p.name)), `prénom anglais : ${p.name}`);
});

test('voix : consultants, mèmes et un deuxième journaliste naissent quand il en manque ; les marques gardent leur compte', () => {
  const st = state({ JulienMercier_: { name: 'Julien Mercier', type: 'journalist' } });
  st.editions = [{ gameDate: '2026-11-28' }];
  st.feed = [{ id: 'a', author: { handle: 'JulienMercier_', name: 'Julien Mercier', type: 'journalist' }, text: 'x', gameDate: '2026-11-28', replies: [] }];
  const next = { date: '2026-12-05', hour: 20, home: 'Pau FC', away: 'AS Nancy Lorraine', venue: 'extérieur', competition: 'Ligue 2 BKT', odds: { home: 2.1, draw: 3.2, away: 3.4 } };
  // Un championnat sans journalistes « clins d'œil » (src/world/journalists.js) : le casting inventé.
  const plan = tribunePlan({ state: st, snapshot: { ...snapshot, league: { name: 'Ligue 1 Congo' }, next }, changes: { newResults: [] }, handle: 'ilan', clubLeague });
  const of = (type) => plan.filter((p) => p.type === type);
  assert.strictEqual(of('pundit').length, 1, 'le consultant parle du coach');
  assert.ok(of('pundit')[0].new && / /.test(of('pundit')[0].name), `prénom et nom : ${of('pundit')[0].name}`);
  assert.strictEqual(of('meme').length, 1);
  assert.ok(MEME_ACCOUNTS.fr.some(([h]) => h === of('meme')[0].handle));
  const j = of('journalist')[0];
  assert.ok(j.new && j.handle !== 'JulienMercier_', 'Julien Mercier a parlé à la dernière édition : un deuxième journaliste arrive');
  assert.deepStrictEqual(of('stats').map((p) => p.handle), ['Scoreline_FR']);
  assert.deepStrictEqual(of('betting').map((p) => p.handle), ['CoteFoot']);
  assert.ok(plan.some((p) => /travelling to Pau FC/.test(p.angle)), 'le déplacement à Pau');
  // Le journaliste habitué revient quand il n'a pas parlé la fois d'avant, ou quand le casting est complet.
  st.editions = [{ gameDate: '2026-11-21' }];
  const again = tribunePlan({ state: st, snapshot: { ...snapshot, league: { name: 'Ligue 1 Congo' }, next }, changes: { newResults: [] }, handle: 'ilan', clubLeague });
  assert.strictEqual(again.find((p) => p.type === 'journalist').handle, 'JulienMercier_');
});

// 2026-12-27 : un joueur, « manque de réalisme dans les noms en fonction des ligues ». Le pays de chaque club vient du jeu.
const { FAMILIES, NATIONS, familyOf, surnameOf } = require(path.join(__dirname, '..', 'src/world/fanNames.js'));
const { parseNations, clubNations } = require(path.join(__dirname, '..', 'src/world/nations.js'));
const { LAST_NAMES } = require(path.join(__dirname, '..', 'src/world/tribunePlan.js'));
const at = (code, club = 'Union Club', other = 'City Rivals') => ({ snapshot: { ...snapshot, league: { name: 'League' }, club: { name: club }, table: [{ team: club, mine: true, pos: 4 }, { team: other, pos: 7 }] }, clubNation: new Map([[club, code], [other, code]]) });

test('noms : un pays que le nom du championnat ne dit pas a ses prénoms, plus ceux de la France', () => {
  for (const [code, family] of [['EGY', 'eg'], ['JPN', 'jp'], ['SEN', 'sn'], ['BRA', 'br'], ['SAU', 'gulf'], ['POL', 'pl'], ['CAN', 'ca']]) {
    assert.strictEqual(familyOf(code), family);
    const { snapshot: s, clubNation } = at(code);
    const plan = tribunePlan({ state: state(), snapshot: s, changes: { newResults: [] }, handle: 'moi', clubNation });
    const pages = (p) => /Union Club|Union$/.test(p.name) && !p.name.includes(' | ');
    const people = [...newVoices({ state: state(), snapshot: s, clubNation }), ...plan.filter((p) => p.new && ['fan', 'rival'].includes(p.type) && !pages(p))];
    assert.ok(people.length >= 8);
    for (const p of people) assert.ok([...FIRST_NAMES[family], ...NICKNAMES[family]].includes(first(p.name)), `${code} : ${p.name}`);
    for (const p of people) assert.match(p.handle, /^[A-Za-z0-9_]{4,15}$/);
  }
});

test('noms : chaque famille est complète, et le nom de famille va avec le prénom', () => {
  for (const [k, f] of Object.entries(FAMILIES)) {
    assert.ok(f.first.length >= 28 && f.last.length >= 10 && f.nick.length >= 4 && f.pages.length >= 2 && f.ball.length >= 2, k);
    assert.strictEqual(new Set(f.first).size, f.first.length, `${k} : un prénom en double`);
  }
  assert.ok(Object.keys(NATIONS).every((k) => FIRST_NAMES[k]), 'une famille par pays');
  const pick = (l) => l[0];
  const of = (k, n) => surnameOf(k, n, FIRST_NAMES[k], LAST_NAMES[k], pick);
  assert.strictEqual(of('cz', 'Tereza'), 'Nováková');
  assert.strictEqual(of('is', 'Birna'), 'Jónsdóttir');
  assert.strictEqual(of('ca', 'Harjit'), 'Singh');
  assert.strictEqual(of('ru', 'Olga'), 'Smirnova');
});

test('pays : lus dans les tables du jeu ; la Grèce et la Turquie d’après leur championnat ; une autre forme ne donne rien', () => {
  const put = (b, o, bit, n, v) => { for (let i = 0; i < n; i++) if ((v >> i) & 1) b[o + ((bit + i) >> 3)] |= 1 << ((bit + i) & 7); };
  const countries = Buffer.alloc(1420 * 3), teams = Buffer.alloc(1532 * 3);
  [[208, 'FRA'], [38, 'VNM'], [17, 'EGY']].forEach(([id, code], i) => { put(countries, 1420 * i, 10, 9, id); countries.write(code, 1420 * i + 708); });
  [[101, 208], [102, 38], [103, 17]].forEach(([id, c], i) => { teams.writeUInt32LE(id, 1532 * i + 8); put(teams, 1532 * i, 562, 9, c); });
  assert.deepStrictEqual([...parseNations(teams, countries)], [[101, 'FRA'], [102, 'VNM'], [103, 'EGY']]);
  assert.strictEqual(parseNations(teams.subarray(0, 2000), countries).size, 0);
  assert.strictEqual(clubNations({ comps: [], teams: {} }, 'C:/nulle/part').size, 0);
  // Le même numéro sous un autre nom (carrière d'un autre pack) : pas de pays.
  const records = new Map([[101, Buffer.from('..Olympique Bleu..')], [102, Buffer.from('..Hà Nội Rouge..')]]);
  const world = { comps: [], teams: { [101 * 16384]: ['Olympique Bleu'], [102 * 16384]: ['Al-Nasr Beyrouth'] } };
  assert.deepStrictEqual([...clubNations(world, '', { nations: parseNations(teams, countries), records })], [['Olympique Bleu', 'FRA']]);
});

test('couverture : un joueur connu dans son seul championnat est suivi par la presse locale, une star par les médias nationaux', () => {
  const s = { ...snapshot, last: null }, small = { level: 'prospect', name_carries: 'in his league, hardly beyond' };
  const res = { date: '2026-12-01', home: 'AS Nancy Lorraine', away: 'Pau FC', homeGoals: 1, awayGoals: 0, venue: 'domicile', played: true, me: { minutes: 90, goals: 0, rating: 6.4, starter: true } };
  const run = (standing, more = {}, st = state()) => tribunePlan({ state: st, snapshot: s, changes: { newResults: [{ ...res, ...more }] }, handle: 'ilan', clubLeague, standing });
  const about = (plan) => plan.filter((p) => p.type === 'journalist' || p.type === 'pundit');
  const low = about(run(small));
  assert.ok(low.length >= 2 && low.every((p) => p.local === 'AS Nancy Lorraine' && !p.persona), low.map((p) => p.name).join(', '));
  assert.ok(new Set(low.map((p) => p.handle)).size <= 3);
  assert.ok(about(run({ level: 'star', name_carries: 'in his country' })).some((p) => p.persona), 'les personnalités nationales');
  assert.ok(about(run(null)).every((p) => !p.local), 'sans notoriété connue : comme avant');
  // Un triplé : une voix nationale le découvre.
  const feat = about(run(small, { me: { ...res.me, goals: 3 } })).filter((p) => p.persona);
  assert.strictEqual(feat.length, 1);
  assert.match(feat[0].angle, /discovers him/);
  // Le journaliste local déjà connu revient.
  const again = run(small, {}, state({ LucMorel_: { name: 'Luc Morel', type: 'journalist', local: 'AS Nancy Lorraine' }, AutreVille: { name: 'Jean Petit', type: 'journalist', local: 'Pau FC' } }));
  assert.ok(again.some((p) => p.handle === 'LucMorel_') && !again.some((p) => p.handle === 'AutreVille'));
});

test('fil : une petite compétition étrangère n’y passe pas, sauf s’il suit son compte ; celles de son pays restent', () => {
  const { nearClub } = require(path.join(__dirname, '..', 'src/world/nations.js'));
  const team = (id, name) => ({ ref: id * 16384, name });
  const records = new Map([[1, Buffer.from('AS Nancy Lorraine')], [2, Buffer.from('Pau FC')], [3, Buffer.from('Muangthong')], [4, Buffer.from('Port FC')]]);
  const tables = { nations: new Map([[1, 'FRA'], [2, 'FRA'], [3, 'THA'], [4, 'THA']]), records };
  const near = nearClub(team(1, 'AS Nancy Lorraine'), '', tables);
  assert.ok(near([{ home: team(1, 'AS Nancy Lorraine'), away: team(2, 'Pau FC') }]));
  assert.ok(!near([{ home: team(3, 'Muangthong'), away: team(4, 'Port FC') }]));
  assert.strictEqual(nearClub(team(9, 'Club inconnu'), '', tables), null, 'pays inconnu : pas de tri');
});

test('journaliste local : l’audience d’un journaliste local', () => {
  const { followersOf } = require(path.join(__dirname, '..', 'src/world/engagement.js'));
  for (const handle of ['LucMorel_', 'AliceMoreau', 'SamiaCollet', 'BasLambert']) {
    const n = followersOf({ handle, type: 'journalist' }, { accounts: { [handle]: { local: 'AS Nancy Lorraine' } } });
    assert.ok(n >= 1500 && n <= 20000, `${handle} : ${n}`);
  }
});
