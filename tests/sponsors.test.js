'use strict';
// Contrats d'équipementier (src/world/sponsors.js) : une offre à la fois, une marque à sa portée, des primes comptées une seule fois,
// et le catalogue lu dans la table du jeu.

const test = require('node:test');
const assert = require('node:assert');
const { parseBoots, splitBrand } = require('../src/save/boots');
const { repairBrands, chooseBoots, sponsorTick, answerSponsor, sponsorFacts, eligible, tierOf, brandPool, seasonEnd } = require('../src/world/sponsors');
const { sponsorTexts, SPONSOR_LANGUAGES } = require('../src/world/sponsorTexts');
const { dealTexts, DEAL_LANGUAGES } = require('../src/world/sponsorDealTexts');
const { makeGoals, countGoals, loyaltyTick, bigMatch } = require('../src/world/sponsorLife');
const { contactFacts, openOffers, signingPost } = require('../src/world/sponsors');
const { startLifestyle, lifestyleTick } = require('../src/world/lifestyle');

const CATALOG = [
  ...Array.from({ length: 30 }, (_, i) => ({ id: 1010 + i, brand: 'Marque A' })),
  ...Array.from({ length: 30 }, (_, i) => ({ id: 2010 + i, brand: 'Marque B' })),
  ...Array.from({ length: 19 }, (_, i) => ({ id: 3010 + i, brand: 'Marque C' })),
  ...Array.from({ length: 9 }, (_, i) => ({ id: 4010 + i, brand: 'Marque D' })),
  { id: 5010, brand: 'Marque E' }, { id: 5011, brand: 'Marque F' },
];
let n = 0;
const newId = () => `id${++n}`;
const snap = (gameDate, o = {}) => ({
  gameDate, club: { name: 'AS Nancy Lorraine' }, player: { name: 'Ilan Morel', salary: 268500 },
  stats: { total: { apps: 5, avgRating: 6.5, goals: 2, assists: 0, ...o.stats } }, fixtures: o.fixtures || [],
});
const world = (o = {}) => ({ careerId: '1-essai', profile: { displayName: 'Ilan Morel', followers: 6740, ...o.profile }, agent: { name: 'Lucas Vermeulen' }, mail: [], ...o.state });
function offered(state, date = '2026-10-28', snapshot = snap(date)) {
  state.snapshot = snapshot;
  const out = sponsorTick(state, snapshot, { language: 'fr', newId, catalog: CATALOG });
  if (out.mail) state.mail.push(out.mail);
  return out;
}

test('la table du jeu : numéro et marque, la faute de frappe corrigée, une autre forme ne donne rien', () => {
  const rec = (id, brand) => { const b = Buffer.alloc(304); b.writeUInt16LE(id, 0); b.write(`ID ${id}`, 4); b.write(brand, 204); return b; };
  assert.deepStrictEqual(parseBoots(Buffer.concat([rec(1010, 'Marque A'), rec(4010, 'New Balace')])), [{ id: 1010, brand: 'Marque A' }, { id: 4010, brand: 'New Balance' }]);
  assert.deepStrictEqual(parseBoots(Buffer.alloc(100)), []);
  assert.deepStrictEqual(parseBoots(null), []);
});

test('il faut avoir joué et compter : 3 matchs, une note correcte ou des buts', () => {
  assert.ok(eligible(snap('2026-10-28')));
  assert.ok(!eligible(snap('2026-10-28', { stats: { apps: 2 } })));
  assert.ok(!eligible(snap('2026-10-28', { stats: { avgRating: 5.5, goals: 1 } })));
  assert.ok(eligible(snap('2026-10-28', { stats: { avgRating: 5.5, goals: 1, assists: 1 } })));
});

test('la marque suit sa notoriété, les marques venant de la table du jeu', () => {
  assert.deepStrictEqual([tierOf(6740), tierOf(100000), tierOf(2000000)], ['starter', 'rising', 'star']);
  assert.deepStrictEqual(brandPool(CATALOG, 'star', [], '2026-10-28'), ['Marque A', 'Marque B', 'Marque C']);
  assert.ok(!brandPool(CATALOG, 'starter', [], '2026-10-28').includes('Marque A'), 'une grande marque ne court pas après un débutant');
  const refused = [{ brand: 'Marque C', status: 'declined', on: '2026-09-01' }];
  assert.ok(!brandPool(CATALOG, 'starter', refused, '2026-10-28').includes('Marque C'), 'refusée il y a moins d’un an');
  assert.ok(brandPool(CATALOG, 'starter', refused, '2027-10-28').includes('Marque C'), 'un an plus tard, elle peut revenir');
});

test('la fin de contrat tombe le 30 juin de la dernière saison', () => {
  assert.strictEqual(seasonEnd('2026-10-28', 1), '2027-06-30');
  assert.strictEqual(seasonEnd('2026-10-28', 2), '2028-06-30');
  assert.strictEqual(seasonEnd('2027-02-10', 1), '2027-06-30');
});

test('une offre : un mail, un montant à la mesure de son salaire, puis plus rien tant qu’elle est ouverte', () => {
  const state = world();
  const out = offered(state);
  assert.ok(out.mail && out.offer);
  assert.strictEqual(out.mail.sponsorOffer, out.offer.id);
  assert.ok(CATALOG.some((b) => b.id === out.offer.bootId && b.brand === out.offer.brand), 'un modèle de cette marque');
  assert.ok(out.offer.fee >= 10000 && out.offer.fee <= 22000, `montant ${out.offer.fee}`);
  assert.match(out.mail.messages[0].body, new RegExp(out.offer.brand));
  assert.strictEqual(offered(state, '2026-10-31').mail, null, 'une offre à la fois');
});

test('rien sans catalogue, sans matchs, ni à la première synchro de la marque suivante trop tôt', () => {
  const state = world();
  assert.strictEqual(sponsorTick(state, snap('2026-10-28'), { language: 'fr', newId, catalog: [] }).mail, null);
  assert.strictEqual(sponsorTick(state, snap('2026-10-28', { stats: { apps: 1 } }), { language: 'fr', newId, catalog: CATALOG }).mail, null);
});

test('même carrière, même jour : la même offre', () => {
  const a = offered(world()).offer, b = offered(world()).offer;
  assert.deepStrictEqual([a.brand, a.bootId, a.fee, a.via, a.person], [b.brand, b.bootId, b.fee, b.via, b.person]);
});

test('accepter : le contrat démarre, la marque répond, ses primes se comptent une seule fois', () => {
  const state = world();
  const { offer, mail } = offered(state);
  const deal = answerSponsor(state, 'accept', { language: 'fr', gameDate: '2026-10-29' });
  assert.strictEqual(state.sponsor.offer, null);
  assert.strictEqual(state.sponsor.deal, deal);
  assert.strictEqual(deal.brand, offer.brand);
  assert.deepStrictEqual(state.sponsor.news, { kind: 'signed', brand: offer.brand, until: offer.until });
  assert.strictEqual(mail.messages.at(-1).who, 'them', 'ses boutons ne le font pas écrire');
  assert.deepStrictEqual(sponsorFacts(state), { brand: offer.brand, since: '2026-10-29', until: offer.until });
  const fixtures = [{ id: 'avant', played: true, date: '2026-10-01', me: { goals: 3, assists: 0 } }, { id: 'a', played: true, date: '2026-11-01', me: { goals: 1, assists: 1 } }, { id: 'b', played: true, date: '2026-11-08', me: { goals: 0, assists: 0 } }];
  const s = snap('2026-11-10', { fixtures });
  sponsorTick(state, s, { language: 'fr', newId, catalog: CATALOG });
  sponsorTick(state, s, { language: 'fr', newId, catalog: CATALOG });
  assert.strictEqual(state.sponsor.deal.contributions, 2, 'seulement après la signature, et pas deux fois');
  assert.strictEqual(sponsorTick(state, snap('2026-12-01', { fixtures }), { language: 'fr', newId, catalog: CATALOG }).mail, null, 'pas d’offre sous contrat');
  assert.throws(() => answerSponsor(state, 'accept', { language: 'fr', gameDate: '2026-12-01' }), /n’attend plus/);
});

test('le contrat prend fin : un message, l’historique, et une nouvelle offre seulement après un délai', () => {
  const state = world();
  const { offer, mail } = offered(state);
  answerSponsor(state, 'accept', { language: 'fr', gameDate: '2026-10-29' });
  const out = sponsorTick(state, snap(offer.until), { language: 'fr', newId, catalog: CATALOG });
  assert.strictEqual(state.sponsor.deal, null);
  assert.strictEqual(state.sponsor.history.at(-1).status, 'ended');
  assert.ok(mail.unread);
  assert.strictEqual(out.mail, null, 'pas tout de suite');
  assert.ok(sponsorTick(state, snap('2029-01-01'), { language: 'fr', newId, catalog: CATALOG }).mail, 'plus tard, oui');
});

test('refuser : la marque répond, un délai, et elle ne revient pas tout de suite', () => {
  const state = world();
  const { offer } = offered(state);
  assert.strictEqual(answerSponsor(state, 'decline', { language: 'fr', gameDate: '2026-10-29' }), null);
  assert.strictEqual(state.sponsor.history.at(-1).status, 'declined');
  assert.strictEqual(offered(state, '2026-11-20').mail, null, 'moins de 60 jours');
  const next = offered(state, '2027-01-15');
  assert.ok(next.offer);
  assert.notStrictEqual(next.offer.brand, offer.brand);
});

test('sans réponse en 30 jours, l’offre tombe', () => {
  const state = world();
  const { offer, mail } = offered(state);
  mail.unread = false;
  offered(state, offer.expires);
  assert.strictEqual(state.sponsor.offer, null);
  assert.strictEqual(state.sponsor.history.at(-1).status, 'lapsed');
  assert.ok(mail.unread, 'le message de retrait se voit');
});

test('négocier une seule fois : plus d’argent ou non, jamais moins, et l’offre reste ouverte', () => {
  let ups = 0;
  for (let i = 0; i < 30; i++) {
    const state = world();
    const { offer, mail } = offered(state, `2026-10-${String((i % 28) + 1).padStart(2, '0')}`);
    const before = offer.fee, count = mail.messages.length;
    answerSponsor(state, 'negotiate', { language: 'fr', gameDate: offer.on });
    assert.ok(state.sponsor.offer, 'toujours ouverte');
    assert.ok(offer.fee >= before);
    if (offer.fee > before) { ups++; assert.ok(offer.fee <= Math.ceil(before * 1.21) + 500); }
    assert.strictEqual(mail.messages.length, count + 1);
    assert.throws(() => answerSponsor(state, 'negotiate', { language: 'fr', gameDate: offer.on }), /déjà négocié/);
  }
  assert.ok(ups > 5 && ups < 30, `parfois oui, parfois non (${ups} sur 30)`);
});

test('sans agent : la marque écrit directement, et on ne peut pas négocier', () => {
  const state = world({ state: { agent: null } });
  const { offer } = offered(state);
  assert.strictEqual(offer.via, 'direct');
  assert.throws(() => answerSponsor(state, 'negotiate', { language: 'fr', gameDate: offer.on }), /pas d’agent/);
});

test('les neuf langues ont tous leurs textes, sans trou', () => {
  const o = { first: 'Ilan', club: 'Nancy', brand: 'Marque', person: 'Clara', agent: 'Lucas', fee: '10 €', bonus: '1 €', until: '30 juin', deadline: '1 mai' };
  assert.strictEqual(SPONSOR_LANGUAGES.length, 9);
  for (const lang of SPONSOR_LANGUAGES) {
    const L = sponsorTexts(lang);
    const all = [L.subject(o), L.direct(o), L.agent(o), ...['accepted', 'declined', 'up', 'no', 'lapsed', 'ended'].flatMap((k) => [L[k].direct(o), L[k].agent(o)])];
    for (const text of all) assert.ok(text && !/undefined/.test(text), `${lang} : ${text}`);
  }
});

test('un pack qui met le modèle entier dans la table : la marque et le modèle sont séparés', () => {
  const rec = (id, name) => { const b = Buffer.alloc(304); b.writeUInt16LE(id, 0); b.write(name, 204); return b; };
  const names = ['Nike Mercurial Vapor 16 Prism', 'Nike Phantom GX 2 Prism', 'Under Armour Shadow Elite 3', 'New Balance Furon 8 Energy Rush', 'Kelme', 'Zeta Pro Alpha 1', 'Zeta Pro Beta'];
  assert.deepStrictEqual(parseBoots(Buffer.concat(names.map((n, i) => rec(10 + i, n)))), [
    { id: 10, brand: 'Nike', model: 'Mercurial Vapor 16 Prism' }, { id: 11, brand: 'Nike', model: 'Phantom GX 2 Prism' }, { id: 12, brand: 'Under Armour', model: 'Shadow Elite 3' },
    { id: 13, brand: 'New Balance', model: 'Furon 8 Energy Rush' }, { id: 14, brand: 'Kelme' }, { id: 15, brand: 'Zeta Pro', model: 'Alpha 1' }, { id: 16, brand: 'Zeta Pro', model: 'Beta' },
  ]);
  assert.deepStrictEqual(splitBrand('Nikea Turbo'), { brand: 'Nikea Turbo', model: null }, 'une marque ne se coupe pas au milieu d’un mot');
});

test('une carrière d’avant retrouve ses marques : contrat, mails, argent, et une marque refusée ne revient pas', () => {
  const old = 'Nike Mercurial Vapor 16 Prism', state = world();
  state.mail = [{ id: 't1', org: old, subject: `${old} : proposition`, messages: [{ who: 'them', body: `Bienvenue chez ${old} !` }, { who: 'me', body: `J’aime ${old}` }] }];
  state.sponsor = { offer: null, deal: { id: 'd', brand: old, bootId: 10, threadId: 't1' }, news: { kind: 'signed', brand: old }, closedOn: null,
    history: [{ id: 'h', brand: 'Puma King Ultimate', bootId: 30, status: 'declined', on: '2026-09-01' }, { id: 'k', brand: 'Kelme', bootId: 5010, status: 'lapsed', on: '2026-09-01' }] };
  state.lifestyle = { ledger: [{ kind: 'sponsor', brand: old, amount: 5 }], season: { by: { [`sponsor:${old}`]: { kind: 'sponsor', brand: old, amount: 5 }, 'sponsor:Nike': { kind: 'sponsor', brand: 'Nike', amount: 2 } } }, seasons: [{ money: { income: [{ kind: 'bonus', brand: old, amount: 1 }], spent: [] } }] };
  assert.strictEqual(repairBrands(state), 2);
  assert.deepStrictEqual([state.sponsor.deal.brand, state.sponsor.deal.model, state.sponsor.news.brand], ['Nike', 'Mercurial Vapor 16 Prism', 'Nike']);
  assert.deepStrictEqual(state.sponsor.history.map((h) => h.brand), ['Puma', 'Kelme']);
  assert.deepStrictEqual([state.mail[0].org, state.mail[0].subject, ...state.mail[0].messages.map((m) => m.body)], ['Nike', 'Nike : proposition', 'Bienvenue chez Nike !', `J’aime ${old}`], 'ses propres messages restent');
  assert.deepStrictEqual(state.lifestyle.season.by, { 'sponsor:Nike': { kind: 'sponsor', brand: 'Nike', amount: 7 } });
  assert.deepStrictEqual([state.lifestyle.ledger[0].brand, state.lifestyle.seasons[0].money.income[0].brand], ['Nike', 'Nike']);
  assert.strictEqual(repairBrands(state), 0, 'une seule fois');
  const catalog = [...'12345'].map((k) => ({ id: Number(k), brand: 'Puma', model: `M${k}` }));
  assert.ok(!brandPool([...catalog, ...CATALOG], 'star', state.sponsor.history, '2026-10-28').includes('Puma'), 'Puma a été refusé, quel que soit le modèle');
});

test('sa paire : un modèle de sa marque, sous contrat seulement', () => {
  const catalog = [{ id: 1, brand: 'Nike', model: 'A' }, { id: 2, brand: 'Nike', model: 'B' }, { id: 3, brand: 'Puma', model: 'C' }];
  assert.throws(() => chooseBoots(world(), 1, catalog), /pas de contrat/);
  const state = world({ state: { sponsor: { offer: null, deal: { brand: 'Nike', bootId: 1, model: 'A', since: '2026-10-29', until: '2027-06-30' }, history: [], news: null, closedOn: null } } });
  assert.throws(() => chooseBoots(state, 3, catalog), /pas de ta marque/);
  assert.throws(() => chooseBoots(state, 99, catalog), /pas de ta marque/);
  chooseBoots(state, 2, catalog);
  assert.deepStrictEqual([state.sponsor.deal.bootId, state.sponsor.deal.model], [2, 'B']);
  assert.deepStrictEqual(sponsorFacts(state), { brand: 'Nike', boots: 'B', since: '2026-10-29', until: '2027-06-30' });
});

// ---------- La vie du contrat (src/world/sponsorLife.js) ----------

const ctx = (o = {}) => ({ language: 'fr', newId, catalog: CATALOG, ...o });
const game = (id, date, me = {}, o = {}) => ({ id, date, played: true, home: 'AS Nancy Lorraine', away: 'Metz', score: [1, 0], me: { minutes: 90, goals: 0, assists: 0, rating: 6, ...me }, ...o });
// Une offre à deux marques : on essaie des dates jusqu'à en avoir une.
function duel() {
  for (let d = 1; d <= 28; d++) {
    const state = world({ profile: { followers: 200000 } });
    const out = offered(state, `2026-10-${String(d).padStart(2, '0')}`);
    if (out.rival) { state.mail.push(out.rival.mail); return { state, out }; }
  }
  throw new Error('jamais deux marques');
}
function signed(o = {}) {
  const state = world(o);
  offered(state);
  if (state.sponsor.rival) { state.sponsor.rival = null; }
  const deal = answerSponsor(state, 'accept', { language: 'fr', gameDate: '2026-10-28' });
  return { state, deal };
}

test('deux marques à la fois : deux offres, deux mails, deux interlocuteurs, et chacune parle de l’autre', () => {
  const { state, out } = duel();
  assert.strictEqual(openOffers(state.sponsor).length, 2);
  assert.notStrictEqual(out.offer.brand, out.rival.offer.brand);
  assert.notStrictEqual(out.offer.person, out.rival.offer.person);
  assert.notStrictEqual(out.offer.id, out.rival.offer.id);
  assert.match(out.mail.messages[0].body, new RegExp(out.rival.offer.brand));
  assert.match(out.rival.mail.messages[0].body, new RegExp(out.offer.brand));
});

test('signer avec l’une ferme l’autre, sans la fâcher : elle pourra revenir', () => {
  const { state, out } = duel();
  const deal = answerSponsor(state, 'accept', { language: 'fr', gameDate: state.snapshot.gameDate, id: out.rival.offer.id });
  assert.strictEqual(deal.brand, out.rival.offer.brand);
  assert.deepStrictEqual(openOffers(state.sponsor), []);
  assert.strictEqual(state.sponsor.history.at(-1).status, 'passed');
  assert.match(out.mail.messages.at(-1).body, new RegExp(deal.brand));
  assert.ok(brandPool(CATALOG, 'star', state.sponsor.history, '2026-11-01').includes(out.offer.brand));
});

test('refuser l’une laisse l’autre ouverte', () => {
  const { state, out } = duel();
  answerSponsor(state, 'decline', { language: 'fr', gameDate: state.snapshot.gameDate, id: out.offer.id });
  assert.strictEqual(state.sponsor.offer.id, out.rival.offer.id);
  assert.strictEqual(state.sponsor.rival, null);
});

test('faire jouer la concurrence : une fois par marque ; elle monte, ne bouge pas, ou se retire', () => {
  const seen = { up: 0, no: 0, left: 0 };
  for (let i = 0; i < 120; i++) {
    const { state, out } = duel();
    out.offer.id = `essai-${i}`;
    const fee = out.offer.fee, prize = out.offer.goals?.items[0].prize;
    const r = answerSponsor(state, 'raise', { language: 'fr', gameDate: state.snapshot.gameDate, id: out.offer.id });
    if (!r) { seen.left++; assert.strictEqual(state.sponsor.history.at(-1).status, 'withdrawn'); assert.strictEqual(openOffers(state.sponsor).length, 1); continue; }
    if (r.fee > fee) { seen.up++; assert.ok(r.fee <= fee * 1.4 + 500); assert.ok(r.goals.items[0].prize > prize); } else seen.no++;
    assert.throws(() => answerSponsor(state, 'raise', { language: 'fr', gameDate: state.snapshot.gameDate, id: out.offer.id }), /déjà fait jouer/);
  }
  assert.ok(seen.up > 40 && seen.no > 10 && seen.left > 5, JSON.stringify(seen));
  const state = world();
  offered(state);
  state.sponsor.rival = null;
  assert.throws(() => answerSponsor(state, 'raise', { language: 'fr', gameDate: '2026-10-28' }), /pas d’autre marque/);
});

test('ses objectifs suivent son poste, son rythme et les matchs qui restent', () => {
  const at = (position, games, coming = 20) => makeGoals({ gameDate: '2026-11-01', club: { name: 'AS Nancy Lorraine' }, player: { profile: { position } },
    fixtures: [...games, ...Array.from({ length: coming }, (_, i) => ({ id: `c${i}`, date: '2027-02-01', played: false }))] }, 20000, '2026-11-01', '2027-06-30');
  const quiet = Array.from({ length: 8 }, (_, i) => game(`q${i}`, '2026-09-01')), hot = quiet.map((g) => ({ ...g, me: { ...g.me, goals: 1 } }));
  assert.strictEqual(at('AC', quiet).items[0].kind, 'goals');
  assert.strictEqual(at('MC', quiet).items[0].kind, 'involved');
  assert.strictEqual(at('GB', quiet).items[0].kind, 'clean');
  assert.ok(at('AC', hot).items[0].target > at('AC', quiet).items[0].target, 'un buteur en forme a plus à faire');
  for (const g of [at('AC', hot), at('AC', quiet), at('GB', quiet)]) for (const i of g.items) assert.ok(i.target >= 2 && i.target <= 24 && i.prize > 0, JSON.stringify(i));
  assert.strictEqual(makeGoals({ gameDate: '2027-05-20', club: {}, player: {}, fixtures: [] }, 20000, '2027-05-20', '2027-06-30'), null, 'trop court');
});

test('un objectif atteint : la prime une seule fois, un mail, un post, et l’argent arrive dans LifeStyle', () => {
  const { state, deal } = signed();
  const base = snap('2026-10-28');
  startLifestyle(state, base);
  const cash = state.lifestyle.cash;
  deal.goals = { from: '2026-10-28', by: '2027-06-30', counted: [], items: [{ kind: 'goals', target: 3, prize: 4000, n: 0, done: null }, { kind: 'apps', target: 30, prize: 1000, n: 0, done: null }] };
  const s = snap('2026-11-20', { fixtures: [game('a', '2026-11-05', { goals: 2 }), game('b', '2026-11-12', { goals: 1 }), game('c', '2026-11-19', { goals: 0 }, { me: null })] });
  const out = sponsorTick(state, s, ctx());
  assert.strictEqual(deal.prizes, 4000);
  assert.strictEqual(deal.goals.items[1].n, 2, 'un match sans lui ne compte pas');
  assert.match(out.mails[0].subject, /3 buts/);
  assert.strictEqual(out.posts.length, 1);
  assert.strictEqual(out.posts[0].author.type, 'brand');
  assert.match(state.sponsor.news.objective, /3 goals/);
  assert.strictEqual(sponsorTick(state, s, ctx()).mails.length, 0, 'pas deux fois');
  lifestyleTick(state, s);
  const paid = state.lifestyle.ledger.filter((e) => e.kind === 'bonus').reduce((n, e) => n + e.amount, 0);
  assert.strictEqual(paid, 4000 + 3 * deal.bonus);
  lifestyleTick(state, s);
  assert.strictEqual(state.lifestyle.ledger.filter((e) => e.kind === 'bonus').reduce((n, e) => n + e.amount, 0), paid);
  assert.ok(state.lifestyle.cash > cash);
  assert.strictEqual(contactFacts(state).targets[0].so_far, 3);
});

test('un contrat d’avant cette version reçoit ses objectifs, sans compter les matchs déjà joués', () => {
  const { state, deal } = signed();
  delete deal.goals; delete deal.loyalty; delete deal.prizes;
  const out = sponsorTick(state, snap('2026-11-10', { fixtures: [game('a', '2026-11-10', { goals: 2 })] }), ctx());
  assert.ok(deal.goals.items.every((i) => i.n === 0));
  assert.match(out.mails[0].subject, /objectifs/);
});

test('sa fidélité : jamais de reproche sans preuve ; un avertissement, puis les primes bloquées, puis tout reprend', () => {
  const { state, deal } = signed();
  const other = CATALOG.find((b) => b.brand !== deal.brand && b.brand !== 'Marque E' && b.brand !== 'Marque F'), own = CATALOG.find((b) => b.brand === deal.brand);
  const at = (date, boots, games) => { const s = snap(date, { fixtures: games }); s.player.boots = boots; return sponsorTick(state, s, ctx()); };
  const g = [game('a', '2026-11-20')];
  for (const unknown of [undefined, 0, 999]) at('2026-11-21', unknown, g);
  assert.strictEqual(deal.loyalty.state, 'ok');
  let out = at('2026-11-21', other.id, g);
  assert.strictEqual(deal.loyalty.state, 'warned');
  const warning = out.mails.find((m) => /crampons/.test(m.subject));
  assert.match(warning.messages[0].body, new RegExp(other.brand));
  state.mail.push(warning);
  at('2026-12-20', other.id, g);
  assert.strictEqual(deal.loyalty.state, 'warned', 'pas de match depuis : elle attend');
  g.push(game('b', '2026-12-19', { goals: 1 }));
  at('2026-12-21', other.id, g);
  assert.strictEqual(deal.loyalty.state, 'blocked');
  assert.strictEqual(deal.contributions, 1, 'joué avant le blocage : compté');
  assert.strictEqual(warning.messages.length, 2);
  g.push(game('c', '2027-01-10', { goals: 2 }));
  out = at('2027-01-11', other.id, g);
  assert.strictEqual(deal.contributions, 1, 'bloqué : ça ne rapporte rien');
  assert.strictEqual(out.posts.length, 0, 'ni félicitations');
  at('2027-01-20', own.id, g);
  assert.strictEqual(deal.loyalty.state, 'ok');
  assert.strictEqual(warning.messages.length, 3);
  assert.strictEqual(deal.contributions, 1, 'et pas de rattrapage');
  g.push(game('d', '2027-01-25', { goals: 1 }));
  at('2027-01-26', own.id, g);
  assert.strictEqual(deal.contributions, 2);
});

test('s’il a été bon, la marque prolonge ; le nouveau contrat prend la suite le jour où l’ancien finit', () => {
  const { state, deal } = signed();
  const good = { stats: { apps: 25, avgRating: 7 } };
  deal.until = '2027-06-30'; deal.goals = null;
  const out = sponsorTick(state, snap('2027-05-10', good), ctx());
  const offer = state.sponsor.offer, mail = out.mails.find((m) => m.sponsorOffer);
  assert.strictEqual(offer.kind, 'renewal');
  assert.strictEqual(offer.brand, deal.brand);
  assert.ok(offer.fee > deal.fee && offer.until > deal.until && offer.expires < deal.until);
  assert.strictEqual(mail.sponsorOffer, offer.id);
  state.mail.push(mail);
  const next = answerSponsor(state, 'accept', { language: 'fr', gameDate: '2027-05-11', id: offer.id });
  assert.strictEqual(state.sponsor.deal, deal, 'l’ancien court toujours');
  assert.match(signingPost(state, next, 'fr').text, /prolonge/);
  sponsorTick(state, snap('2027-07-12', good), ctx());
  assert.strictEqual(state.sponsor.deal.id, offer.id);
  assert.strictEqual(state.sponsor.deal.since, '2027-06-30');
  assert.strictEqual(state.sponsor.history.at(-1).status, 'ended');
  assert.ok(state.sponsor.deal.goals, 'avec ses objectifs de la saison');
  assert.strictEqual(state.sponsor.next, null);
});

test('sinon, elle prévient qu’elle s’en va, et ne revient pas avant un an', () => {
  const { state, deal } = signed();
  deal.until = '2027-06-30'; deal.goals = null;
  const out = sponsorTick(state, snap('2027-05-10', { stats: { apps: 4, avgRating: 5.4 } }), ctx());
  assert.strictEqual(state.sponsor.offer, null);
  assert.match(out.mails[0].messages[0].body, /ne pas prolonger/);
  assert.strictEqual(sponsorTick(state, snap('2027-05-20'), ctx()).mails.length, 0, 'une fois');
  sponsorTick(state, snap('2027-07-01'), ctx());
  assert.strictEqual(state.sponsor.deal, null);
  assert.ok(!brandPool(CATALOG, 'star', state.sponsor.history, '2027-09-15').includes(deal.brand));
});

test('un grand match : la marque en parle ; un match ordinaire, non', () => {
  assert.strictEqual(bigMatch([{ date: '2026-11-01', me: { goals: 3 } }]), 'hat');
  assert.strictEqual(bigMatch([{ date: '2026-11-01', me: { goals: 2 } }]), 'brace');
  assert.strictEqual(bigMatch([{ date: '2026-11-01', me: { goals: 1, assists: 0, rating: 7 } }]), null);
  assert.strictEqual(bigMatch([]), null);
});

test('la vie du contrat a tous ses textes dans les neuf langues', () => {
  assert.deepStrictEqual([...DEAL_LANGUAGES].sort(), [...SPONSOR_LANGUAGES].sort());
  const o = { first: 'Ilan', name: 'Ilan Morel', handle: 'ilan', club: 'Nancy', brand: 'Marque', other: 'Autre', person: 'Clara', agent: 'Lucas', fee: '10 €', bonus: '1 €', prize: '5 €', goal: '3 buts', list: '• 3 buts', by: '30 juin', until: '30 juin', deadline: '1 mai' };
  let count = 0;
  for (const lang of DEAL_LANGUAGES) {
    const D = dealTexts(lang), all = [];
    const walk = (x) => { if (typeof x === 'function') all.push(x(x.length ? o : undefined)); else for (const v of Object.values(x)) walk(v); };
    const { unit, ...rest } = D;
    walk(rest);
    for (const k of ['goals', 'involved', 'clean', 'apps']) for (const n of [2, 5, 11, 21, 22]) all.push(unit[k](n));
    assert.strictEqual(all.length, count ||= all.length, lang); // autant de textes que la première langue
    for (const text of all) assert.ok(text && !/undefined|null|NaN/.test(text), `${lang} : ${text}`);
  }
});
