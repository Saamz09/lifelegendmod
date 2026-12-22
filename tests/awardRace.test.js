// La course aux trophées de son championnat (src/world/awardRace.js) : places, écarts, ce qu'il lui faut, nouveautés.
const test = require('node:test');
const assert = require('node:assert');
const { awardRace, raceFacts, raceInNews, averageNeeded } = require('../src/world/awardRace');
const { awardsNews, raceRankings } = require('../src/world/awards');

const ME = 100, TOTAL = 10, NAMES = { [ME]: 'Léo Martin', 200: 'Paul Bruno', 300: 'Marc Petit' };
const day = (r) => new Date(Date.UTC(2026, 7, 10 + r * 7)).toISOString().slice(0, 10);
const line = (playerId, x = {}) => ({ playerId, pos: 9, minutes: 90, goals: 0, assists: 0, ratingRaw: 60, ...x });
// Un championnat à deux clubs, une journée par match. plan[r] : ses chiffres (null : il ne joue pas) et ceux de son rival.
function league(done, mine, rival, more = () => [], total = TOTAL) {
  return Array.from({ length: total }, (_, r) => {
    const played = r < done, x = played ? mine(r) : null;
    return { round: r, date: day(r), played, score: [1, 1], home: { ref: 1, name: 'FC Alpha' }, away: { ref: 2, name: 'FC Beta' },
      homeLineup: played ? [...(x ? [line(ME, x)] : []), line(300, { pos: 4, ratingRaw: 55 })] : [], awayLineup: played ? [line(200, rival(r)), ...more(r)] : [] };
  });
}
const run = (state, matches, extra = {}) => { state.race = awardRace(state, { matches, on: matches.filter((m) => m.played).at(-1)?.date, season: '2026-2027', competition: 'Ligue Test', playerId: ME, nameOf: (id) => NAMES[id] || null, ...extra }); return state.race; };

test('la course : places, écart, avance et égalités', () => {
  const r = run({}, league(6, () => ({ goals: 1, ratingRaw: 70 }), (i) => ({ goals: i < 4 ? 2 : 0, ratingRaw: 65 })));
  assert.ok(r.started && !r.over);
  assert.deepStrictEqual([r.done, r.total, r.left], [6, 10, 4]);
  const g = r.trophies.topScorer;
  assert.deepStrictEqual([g.me.rank, g.me.value, g.gap, g.first], [2, 6, 2, false]);
  assert.strictEqual(g.top[0].name, 'Paul Bruno');
  assert.ok(r.trophies.bestPlayer.first && r.trophies.bestPlayer.lead > 0);
  const tie = run({}, league(6, () => ({ goals: 1 }), () => ({ goals: 1, assists: 1 }))).trophies.topScorer;
  assert.deepStrictEqual([tie.me.rank, tie.first, tie.gap, tie.level], [1, false, 0, 1], 'même nombre de buts : la place est partagée, les passes départagent');
});

test('la course ne commence qu’après 5 journées', () => {
  const r = run({}, league(4, () => ({ goals: 2 }), () => ({})));
  assert.strictEqual(r.started, false);
  assert.strictEqual(r.news, null);
  assert.strictEqual(raceFacts(r), undefined, 'rien pour l’IA');
  assert.strictEqual(raceInNews(r, [], 1), false);
});

test('loin derrière, il n’est pas dans la course et l’IA n’en sait rien', () => {
  const r = run({}, league(8, () => ({ goals: 0, ratingRaw: 45 }), () => ({ goals: 1, ratingRaw: 80 })));
  assert.ok(Object.values(r.trophies).every((t) => !t.contention));
  assert.strictEqual(raceFacts(r), undefined);
});

test('la moyenne qu’il lui faut est exacte', () => {
  const need = averageNeeded({ avg: 6.5, rated: 10 }, 6.8, 5);
  if (need) assert.ok((6.5 * 10 + need.avg * need.matches) / (10 + need.matches) >= 6.8);
  const r = run({}, league(6, () => ({ ratingRaw: 66 }), () => ({ ratingRaw: 69 }))), s = r.trophies.bestPlayer;
  assert.ok(s.chase && s.chase.matches <= r.left && s.chase.avg <= 10);
  assert.ok((s.me.value * s.me.rated + s.chase.avg * s.chase.matches) / (s.me.rated + s.chase.matches) >= s.top[0].value);
});

test('prendre puis perdre la tête : une nouvelle chaque fois, une seule fois', () => {
  const long = (d, a, b, more) => league(d, a, b, more, 20), state = {}, mine = (r) => ({ goals: r === 5 ? 3 : 0 }), rival = (r) => ({ goals: r === 0 ? 2 : r === 7 ? 4 : 0, ratingRaw: 65 });
  run(state, long(5, mine, rival));
  const up = run(state, long(6, mine, rival));
  assert.deepStrictEqual(up.news, { ...up.news, kind: 'lead', trophy: 'topScorer' });
  assert.deepStrictEqual(run(state, long(6, mine, rival)).news, up.news, 'la même sauvegarde relue ne change rien');
  assert.strictEqual(run(state, long(6, mine, rival), { on: '2026-09-20' }).news, null, 'un match de coupe plus tard, ce n’est plus une nouvelle');
  // Rejoint à égalité (le rival a plus de passes) : la tête n'est pas perdue ; elle l'est quand il passe devant.
  const tied = { ...state };
  assert.strictEqual(run(tied, long(8, mine, (r) => ({ ...rival(r), goals: r === 0 ? 2 : r === 7 ? 1 : 0, assists: 1 }))).news, null);
  assert.deepStrictEqual([tied.race.trophies.topScorer.me.rank, tied.race.trophies.topScorer.first], [1, false]);
  const caught = {};
  run(caught, long(6, (r) => ({ goals: r === 0 ? 1 : 0 }), () => ({ goals: 0, assists: 1, ratingRaw: 65 }), () => [line(999, { goals: 0.5 })]));
  assert.strictEqual(run(caught, long(7, (r) => ({ goals: r === 0 ? 1 : r === 6 ? 2.5 : 0 }), () => ({ ratingRaw: 65 }), () => [line(999, { goals: 0.5, assists: 1 })])).news?.kind, 'level');
  const down = run(state, long(8, mine, rival));
  assert.deepStrictEqual([down.news.kind, down.news.trophy], ['lost', 'topScorer']);
  assert.ok(raceInNews(down, [], 6));
});

test('déjà en tête avant la première synchro : ce n’est pas une nouvelle', () => {
  const r = run({}, league(6, () => ({ goals: 1, ratingRaw: 80 }), () => ({})));
  assert.ok(r.trophies.topScorer.first);
  assert.strictEqual(r.news, null);
});

test('un joueur sans nom reste au classement : il n’est pas premier à tort', () => {
  const r = run({}, league(6, () => ({ goals: 1 }), () => ({}), () => [line(999, { goals: 2 })]));
  assert.strictEqual(r.trophies.topScorer.me.rank, 2);
  assert.strictEqual(r.trophies.topScorer.top[0].name, null);
});

test('un gardien court après le trophée des gardiens', () => {
  const r = run({}, league(6, () => ({ pos: 0, ratingRaw: 72 }), () => ({ pos: 0, ratingRaw: 60 })));
  assert.strictEqual(r.order[0], 'bestKeeper');
  assert.ok(r.trophies.bestKeeper.first);
});

test('la saison finie : la course donne les mêmes vainqueurs que les trophées', () => {
  const matches = league(TOTAL, () => ({ goals: 1, ratingRaw: 74 }), (r) => ({ goals: r % 2, assists: 1, ratingRaw: 66 })), state = {};
  const r = run(state, matches);
  awardsNews(state, { matches, season: '2026-2027', competition: 'Ligue Test', playerId: ME, nameOf: (id) => NAMES[id] || null });
  const won = state.awards.seasons['2026-2027'].won;
  assert.ok(r.over);
  assert.strictEqual(raceFacts(r), undefined, 'les trophées de fin de saison prennent le relais');
  for (const t of ['bestPlayer', 'topScorer', 'topAssists']) assert.strictEqual(Boolean(r.trophies[t].first), won.includes(t), t);
});

test('trop peu de matchs joués : il ne peut pas être le meilleur joueur', () => {
  const list = raceRankings(league(9, (r) => (r === 0 ? { ratingRaw: 99 } : null), () => ({ ratingRaw: 60 }))).bestPlayer;
  assert.ok(!list.some((a) => a.id === ME));
});

test('ce que l’IA reçoit : ses places et les premiers, jamais un vainqueur', () => {
  const f = raceFacts(run({}, league(8, () => ({ goals: 1, ratingRaw: 74 }), () => ({ goals: 1, assists: 1, ratingRaw: 66 }))));
  const text = JSON.stringify(f);
  assert.match(text, /Paul Bruno/);
  assert.match(text, /would_win_today/);
  assert.doesNotMatch(text, /"(winner|won)"/);
});

test('le compte du championnat fait le point toutes les 5 journées et à la fin, dans la langue du joueur', () => {
  const { competitionPosts } = require('../src/world/competitions');
  const clubs = ['AS Nancy Lorraine', 'AS Saint-Étienne', 'FC Nantes', 'Red Star FC', 'Amiens SC', 'Grenoble Foot 38', 'Stade Lavallois', 'US Boulogne'];
  const arr = clubs.map((_, i) => i), legs = [];
  for (let r = 0; r < 7; r++) { legs.push([0, 1, 2, 3].map((i) => [arr[i], arr[7 - i]])); arr.splice(1, 0, arr.pop()); }
  const all = [...legs, ...legs.map((g) => g.map(([a, b]) => [b, a]))];
  const squad = (c, r) => [line(1000 + c, { ratingRaw: 60 + c + (r % 2) })];
  const at = (done) => all.flatMap((g, r) => g.map(([a, b]) => ({ key: `${r}-${a}`, competitionId: 77, competition: 'Ligue 2 BKT', round: r, date: day(r), hour: 20, played: r < done, score: r < done ? [1, 0] : null,
    home: { ref: a + 1, id: 5000 + a, name: clubs[a] }, away: { ref: b + 1, id: 5000 + b, name: clubs[b] }, homeLineup: r < done ? squad(a, r) : [], awayLineup: r < done ? squad(b, r) : [], events: [], goals: [] })));
  const post = (done, language) => competitionPosts({ career: { matches: at(done) }, from: day(done - 2), nameOf: (id) => `Joueur ${id}`, language, max: 20,
    snapshot: { gameDate: day(done - 1), season: '2026-2027', club: { ref: 1, name: clubs[0] }, league: { id: 77, name: 'Ligue 2 BKT' }, player: { id: 1000 }, scorerRace: null } }).find((p) => /🏅/.test(p.text));
  const fr = post(10, 'fr');
  assert.match(fr.text, /Course au meilleur joueur/);
  assert.match(fr.text, /\(10\/14\)/);
  assert.match(fr.text, /1\. Joueur 1007 \(US Boulogne\) · 6,75|1\. Joueur 1007 \(US Boulogne\)/);
  assert.match(fr.text, /8\. Joueur 1000/, 'sa place, même hors des cinq premiers');
  assert.match(post(10, 'en').text, /Player of the season race/);
  assert.strictEqual(post(9, 'fr'), undefined);
  assert.ok(post(12, 'fr'), 'les trois dernières journées');
  assert.ok(!/Course au meilleur/.test(post(14, 'fr')?.text || ''), 'saison finie : les trophées, plus la course');
});
