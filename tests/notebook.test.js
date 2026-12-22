'use strict';
// Le carnet (2026-12-22, retour d'un joueur) : ce que chacun retient de lui, et son avis, lus dans la sauvegarde.
const test = require('node:test');
const assert = require('node:assert');
const { notebookAtSync, peopleFacts, viewFor, viewsFor, pickRecall, recallTold, linksOf, levelOf, FACT_EN, WEIGHT } = require('../src/world/notebook.js');
const { tribunePlan } = require('../src/world/tribunePlan.js');

const ME = 'Junior', CLUB = 'Nancy', COACH = 'Oswald T';
const MATES = ['Bouaoune', 'Kandil', 'Ndenbe', 'Ba'];
const day = (n) => new Date(Date.UTC(2026, 7, 1 + n * 7)).toISOString().slice(0, 10);
// Un match de son club : me (minutes, titulaire…), buteurs et passeurs, exclus.
function match(n, { opp = `Club ${n}`, score = [1, 0], me = null, scorers = [], assisters = [], cards = [], timeline = null, lineup = MATES, ...more } = {}) {
  return { id: `${day(n)}|1|${n}|81`, date: day(n), home: CLUB, away: opp, homeRef: 1, awayRef: 100 + n, venue: 'domicile', played: true, score,
    events: { home: { scorers, assisters, cards }, away: { scorers: [], assisters: [], cards: [] } }, ...(timeline ? { goalTimeline: timeline } : {}),
    me, clubLineup: [...lineup.map((name) => ({ name, starter: true, minutes: 90 })), ...(me ? [{ name: ME, minutes: me.minutes }] : [])], ...more };
}
const plays = (o = {}) => ({ starter: true, minutes: 90, rating: 6, goals: 0, assists: 0, ...o });
const snap = (fixtures, more = {}) => ({ gameDate: fixtures.at(-1)?.date || day(0), player: { name: ME, history: { joinedClub: '2026-07-01' } }, club: { name: CLUB, ref: 1, coach: COACH, ...more.club },
  fixtures, last: fixtures.at(-1), next: null, rosters: { mine: [ME, ...MATES] }, coaches: { mine: COACH }, table: [], ...more, ...(more.club ? { club: { name: CLUB, ref: 1, coach: COACH, ...more.club } } : {}) });
const page = (state, name) => Object.values(state.notebook.people).find((p) => p.name === name);
const kinds = (state, name) => (page(state, name)?.facts || []).map((f) => f.kind);

test('le banc : une série de matchs sans être titulaire compte, et l’avis du coach baisse', () => {
  const state = {};
  notebookAtSync(state, snap([match(1, { me: plays() })]));
  const before = page(state, COACH).opinion;
  notebookAtSync(state, snap([match(1, { me: plays() }), match(2), match(3, { me: plays({ starter: false, minutes: 12 }) }), match(4)]));
  const f = page(state, COACH).facts.find((x) => x.kind === 'benched');
  assert.strictEqual(f.n, 3);
  assert.strictEqual(f.minutes, 12);
  assert.ok(page(state, COACH).opinion < before);
  assert.match(peopleFacts(state, snap([match(4)])).coach.because.join(' '), /did not start him in 3 club matches in a row/);
});

test('jamais « laissé sur le banc » : blessé, suspendu, écarté par le club ou au repos', () => {
  const miss = (mark, extra = {}) => { const state = { notebook: { from: day(0), people: {} }, ...extra }; notebookAtSync(state, snap([match(1, { me: plays() }), match(2, mark), match(3, mark), match(4, mark)])); return kinds(state, COACH); };
  assert.ok(miss({}).includes('benched'), 'sans raison, la série compte');
  assert.ok(!miss({ injured: true }).includes('benched'));
  const ids = [2, 3, 4].map((n) => match(n).id);
  assert.ok(!miss({}, { conduct: { history: [{ matches: ids.map((id) => ({ id })) }], incidents: [] } }).includes('benched'));
  assert.ok(!miss({}, { bench: { history: [{ reason: 'rest', applied: day(1), target: { id: ids[0] } }], active: null } }).includes('benched'), 'un repos décidé avec le coach raccourcit la série');
  const red = { notebook: { from: day(0), people: {} } };
  notebookAtSync(red, snap([match(1, { me: plays(), cards: [{ name: ME, card: 'red' }], score: [0, 1] }), match(2), match(3), match(4)]));
  assert.ok(!kinds(red, COACH).includes('benched'));
  assert.ok(kinds(red, COACH).includes('sent_off'));
});

test('une absence d’avant LifeLegend, sans une minute jouée, n’accuse personne', () => {
  const state = {};
  notebookAtSync(state, snap([match(1), match(2), match(3), match(4, { me: plays() })]));
  assert.ok(!kinds(state, COACH).includes('benched'));
});

test('les buts construits ensemble : seulement quand le match ne laisse aucun doute', () => {
  const read = (m) => linksOf({ f: m, ev: m.events.home }, CLUB, ME);
  assert.deepStrictEqual(read(match(1, { timeline: [{ team: CLUB, scorer: ME, assist: 'Ba' }, { team: CLUB, scorer: 'Kandil', assist: ME }, { team: 'Club 1', scorer: 'X', assist: 'Y' }] })), [{ name: 'Ba', given: 1, got: 0 }, { name: 'Kandil', given: 0, got: 1 }]);
  assert.deepStrictEqual(read(match(1, { scorers: [{ name: ME, goals: 1 }], assisters: [{ name: 'Ba', assists: 1 }] })), [{ name: 'Ba', given: 1, got: 0 }]);
  // Deux buteurs, une passe : on ne sait pas pour qui elle était.
  assert.deepStrictEqual(read(match(1, { scorers: [{ name: ME, goals: 1 }, { name: 'Kandil', goals: 1 }], assisters: [{ name: 'Ba', assists: 1 }] })), []);
});

test('le même match ne pèse pas pareil selon le caractère', () => {
  const state = { teammates: { club: 1, traits: { Ba: { trait: 'leader' }, Kandil: { trait: 'joker' } } } };
  notebookAtSync(state, snap([match(1, { me: plays(), cards: [{ name: ME, card: 'red' }], score: [0, 2] })]));
  assert.ok(page(state, 'Ba').opinion < page(state, 'Kandil').opinion);
});

test('relire la même sauvegarde ne compte rien deux fois', () => {
  const state = {}, s = snap([1, 2, 3, 4, 5, 6].map((n) => match(n, { me: plays({ goals: 1 }), scorers: [{ name: ME, goals: 1 }], assisters: [{ name: 'Ba', assists: 1 }] })));
  notebookAtSync(state, s);
  const once = structuredClone(state.notebook.people);
  notebookAtSync(state, s);
  assert.deepStrictEqual(state.notebook.people, once);
  assert.strictEqual(page(state, 'Ba').facts.find((f) => f.kind === 'combo').given, 6);
  assert.strictEqual(page(state, 'Ba').facts.find((f) => f.kind === 'together').n, 6);
});

test('une sauvegarde plus ancienne efface ce qui n’est pas encore arrivé', () => {
  const state = {}, one = match(1, { me: plays() }), hat = match(2, { me: plays({ goals: 3 }), scorers: [{ name: ME, goals: 3 }], score: [3, 0] });
  notebookAtSync(state, snap([one, hat]));
  assert.ok(kinds(state, CLUB).includes('hat_trick'));
  notebookAtSync(state, snap([one]));
  assert.ok(!kinds(state, CLUB).includes('hat_trick'));
  notebookAtSync(state, snap([one, hat]));
  assert.ok(kinds(state, CLUB).includes('hat_trick'), 'relu une fois rejoué');
});

test('un match rejoué remplace l’ancien, et les totaux ne comptent rien en double', () => {
  const state = {}, one = match(1, { me: plays() });
  notebookAtSync(state, snap([one, match(2, { me: plays(), cards: [{ name: ME, card: 'red' }], score: [0, 1] })]));
  assert.ok(kinds(state, COACH).includes('sent_off'));
  const again = match(2, { me: plays({ goals: 1 }), scorers: [{ name: ME, goals: 1 }], assisters: [{ name: 'Ba', assists: 1 }] });
  for (let i = 0; i < 3; i++) notebookAtSync(state, snap([one, again]));
  assert.ok(!kinds(state, COACH).includes('sent_off'));
  assert.ok(!kinds(state, 'Ba').includes('sent_off'));
  assert.strictEqual(page(state, 'Ba').facts.find((f) => f.kind === 'combo').given, 1);
});

test('d’une saison à l’autre, les souvenirs restent et les totaux continuent', () => {
  const state = {}, goal = (n) => match(n, { me: plays({ goals: 3 }), scorers: [{ name: ME, goals: 3 }], assisters: [{ name: 'Ba', assists: 2 }], score: [3, 0] });
  notebookAtSync(state, snap([1, 2, 3].map(goal), { season: '2026-2027' }));
  const s = snap([50, 51, 52].map(goal), { season: '2027-2028' });
  for (let i = 0; i < 2; i++) notebookAtSync(state, s);
  assert.strictEqual(page(state, 'Ba').facts.find((f) => f.kind === 'combo').given, 12);
  assert.strictEqual(page(state, 'Ba').facts.find((f) => f.kind === 'together').n, 6);
  assert.strictEqual(kinds(state, CLUB).filter((k) => k === 'hat_trick').length, 6);
  assert.strictEqual(kinds(state, COACH).filter((k) => k === 'debut').length, 1);
});

test('un nouveau coach n’hérite pas des matchs de l’autre ; l’ancien garde sa page', () => {
  const state = {}, list = [1, 2, 3, 4, 5].map((n) => match(n, { me: plays() }));
  notebookAtSync(state, snap(list));
  assert.ok(kinds(state, COACH).includes('trusted'));
  notebookAtSync(state, snap([...list, match(6, { me: plays() })], { club: { coach: 'Nouveau' } }));
  assert.strictEqual(page(state, COACH).role, 'former_coach');
  assert.ok(kinds(state, COACH).includes('trusted'));
  assert.deepStrictEqual(kinds(state, 'Nouveau'), ['debut']);
});

test('ce qu’il dit dans le Vestiaire reste entre eux', () => {
  const state = { conduct: { incidents: [{ date: day(2), source: 'huddle', level: 2, target: 'coach', quote: 'Il comprend rien', public: false }, { date: day(2), source: 'press', level: 2, target: 'coach', quote: 'Ses choix sont mauvais', public: true }] } };
  const s = snap([match(1, { me: plays() }), match(3, { me: plays() })]);
  notebookAtSync(state, s);
  const said = JSON.stringify(peopleFacts(state, s));
  assert.ok(!said.includes('Il comprend rien'));
  assert.ok(said.includes('Ses choix sont mauvais'));
  assert.ok(JSON.stringify(viewFor(state, COACH, 'coach')).includes('Il comprend rien'), 'le coach, lui, s’en souvient dans ses mails');
});

test('un souvenir revient quand il recroise un club, une seule fois', () => {
  const goals = match(1, { opp: 'Metz', me: plays({ goals: 3 }), scorers: [{ name: ME, goals: 3 }], score: [3, 0] });
  const state = { editions: [{}, {}], seasons: { a: { club: CLUB, log: [{ date: goals.date, home: CLUB, away: 'Metz', score: [3, 0], goals: 3 }] } } };
  const s = snap([goals, match(9, { me: plays() })], { next: { home: 'Metz', away: CLUB, date: day(10) } });
  notebookAtSync(state, s);
  const r = pickRecall(state, s);
  assert.match(r.facts.who, /Metz/);
  assert.match(r.facts.memory, /3 goals against them/);
  assert.deepStrictEqual(r.voice, { type: 'rival', club: 'Metz', former: false });
  state.editions.push({});
  recallTold(state, r, s.gameDate);
  assert.strictEqual(pickRecall(state, s), null, 'pas à l’édition suivante');
  state.editions.push({}, {}, {});
  assert.notStrictEqual(pickRecall(state, s)?.key, r.key, 'pas le même avant des mois');
});

test('le souvenir a sa place dans le plan de Kop', () => {
  const s = { ...snap([match(1, { me: plays() })]), table: [{ team: CLUB, mine: true }, { team: 'Metz' }], league: { name: 'Ligue 2' }, competitions: null, squad: [] };
  const state = { careerId: 'x', feed: [], accounts: {}, editions: [], clubPages: {} };
  const recall = { voice: { type: 'rival', club: 'Metz', former: false }, facts: { memory: 'he has scored 3 goals', why_now: 'they meet again' } };
  const plan = tribunePlan({ state, snapshot: s, changes: { newResults: [] }, handle: 'junior', recall });
  assert.ok(plan.some((p) => /FACTS\.recall/.test(p.about || JSON.stringify(p)) && JSON.stringify(p).includes('he has scored 3 goals')));
});

test('un avis reste entre 0 et 100, les paliers et les phrases couvrent tous les faits', () => {
  assert.deepStrictEqual([0, 28, 47, 57, 75, 100].map(levelOf), [0, 1, 2, 3, 4, 4]);
  assert.deepStrictEqual(Object.keys(FACT_EN).sort(), Object.keys(WEIGHT).sort());
  const app = require('fs').readFileSync(require('path').join(__dirname, '../lifelegend/app.js'), 'utf8');
  const screen = app.slice(app.indexOf('const NB_FACT = {'), app.indexOf('const nbFacts ='));
  for (const k of Object.keys(FACT_EN)) assert.ok(screen.includes(`\n  ${k}: (`), `${k} n’est pas affiché dans le Dossier`);
  assert.ok(app.includes('const NB_LEVELS = [[75, 4], [57, 3], [47, 2], [28, 1], [0, 0]];'), 'les paliers de l’écran suivent le moteur');
});

test('le Vestiaire : seulement ceux qui ont un avis marqué', () => {
  const state = { teammates: { club: 1, traits: { Ba: { trait: 'leader' } } } };
  notebookAtSync(state, snap([match(1, { me: plays({ rating: 4 }), cards: [{ name: ME, card: 'red' }], score: [0, 2] })]));
  assert.deepStrictEqual(Object.keys(viewsFor(state, ['Ba', 'Inconnu']) || {}), ['Ba']);
});
