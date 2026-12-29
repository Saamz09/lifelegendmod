'use strict';
// L'album (idée d'un joueur, 2026-12-22) : une saison, ou toute la carrière, en
// quelques pages à garder (Panthéon › Album), enregistrées en PDF ou partagées en image. Aucune IA : les chiffres et les
// matchs viennent de l'archive des saisons (src/world/seasons.js), le reste de ce que LifeLegend a déjà publié (titres de
// presse, posts de Kop, chapitres de Panthéon). Rien n'est inventé ; ce qui manque ne s'affiche pas.

const { trackedFromStart, coversCareer } = require('./seasons');
const { yearsLabel } = require('./pastCareer');
const { clubWords } = require('./competitionDesk');

const MAX = { season: 12, career: 18, press: 4, voices: 4, mine: 2, chapters: 12 };
const KEEP = { others: 14, mine: 6 }; // posts gardés par saison : le fil de Kop, lui, oublie les plus vieux
const STEPS = { apps: [50, 100, 150, 200, 250, 300, 400, 500, 600], goals: [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500], assists: [10, 25, 50, 75, 100, 150, 200] };

// Ce que vaut un moment : les plus forts sont gardés, puis remis dans l'ordre du calendrier.
const WEIGHT = {
  trophy: 100, first_goal: 90, debut: 88, season_award: 86, first_cap: 85, promotion: 84, nt_goal: 80, poker: 78, hat_trick: 75,
  milestone: 68, first_goal_club: 66, debut_club: 82, derby_goal: 62, winner: 55, motm: 54, top_match: 52, assists_3: 52, brace: 50,
  fans_month: 45, first_assist: 44, first_goal_season: 40, big_win: 30, goal: 26, assist: 22, opener: 20,
};

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
const words = (s) => ` ${fold(s).replace(/[^\p{L}\p{N}@_]+/gu, ' ').trim()} `;
const says = (text, word) => { const w = words(word).trim(); return Boolean(w) && text.includes(` ${w} `); };
const surname = (name) => String(name || '').trim().split(/\s+/).at(-1) || '';
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthEnd = (month) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

// ---------- Les saisons ----------

// Une saison peut compter deux clubs (transfert d'hiver). from (exclu) et to (inclus) bornent ses articles et ses posts.
function seasonGroups(state) {
  const by = new Map();
  for (const x of Object.values(state?.seasons || {})) {
    if (!x?.season || !x.stats) continue;
    if (!by.has(x.season)) by.set(x.season, { season: String(x.season), entries: [] });
    by.get(x.season).entries.push(x);
  }
  const list = [...by.values()];
  for (const g of list) {
    g.entries.sort((a, b) => String(a.lastGameDate).localeCompare(String(b.lastGameDate)));
    g.to = g.entries.at(-1).lastGameDate || '';
    g.complete = Boolean(g.entries.at(-1).complete);
    g.apps = g.entries.reduce((n, x) => n + (x.stats.apps || 0), 0);
  }
  list.sort((a, b) => a.to.localeCompare(b.to));
  list.forEach((g, i) => { g.from = list[i - 1]?.to || ''; });
  return list;
}

function sum(list) {
  const t = { apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0 };
  let n = 0, total = 0;
  for (const x of list) {
    for (const k of Object.keys(t)) t[k] += x?.[k] || 0;
    const rated = x?.rated ?? x?.apps;
    if (Number.isFinite(x?.avgRating) && rated) { total += x.avgRating * rated; n += rated; }
  }
  return { ...t, avgRating: n ? total / n : null };
}

function resultOf(m) {
  if (!Array.isArray(m.score)) return null;
  const [a, b] = m.score;
  if (a !== b) return (a > b) === m.atHome ? 'win' : 'loss';
  return m.pens ? ((m.pens[0] > m.pens[1]) === m.atHome ? 'win' : 'loss') : 'draw';
}

const gamesOf = (g) => g.entries.flatMap((x) => (x.log || []).filter((m) => m.minutes > 0).map((m) => {
  const game = { ...m, club: x.club, season: g.season, atHome: m.home === x.club };
  return { ...game, opponent: game.atHome ? m.away : m.home, result: resultOf(game) };
})).sort(byDate);

// ---------- Les moments ----------

// Tous les moments de la carrière, chacun avec sa saison. Un match n'en fait qu'un : son fait le plus fort en titre
// (kind), les autres à côté (also).
function allMoments(state, groups) {
  const out = [];
  // Un vrai joueur (son id n'a pas le bit haut des joueurs créés) a joué avant la partie : jamais de « premier but en
  // carrière ». Son premier match avec le club se dit s'il vient d'y arriver.
  const p = state.snapshot?.player || {}, real = p.id > 0 && p.id < 0x80000000;
  const tracked = trackedFromStart(state) && !real;
  const first = groups.length ? gamesOf(groups[0])[0] : null, joined = p.history?.joinedClub;
  const arrived = Boolean(real && joined && first && first.club === state.snapshot.club?.name && first.date >= joined && Date.parse(first.date) - Date.parse(joined) < 200 * 864e5);
  const motm = new Set((state.achievements?.motm || []).map((x) => `${x.date}|${x.opponent}`));
  const derby = new Set(Object.values(state.notebook?.people || {}).flatMap((p) => (p.facts || []).filter((f) => f.kind === 'derby_goal').map((f) => f.m?.date || f.on)));
  const seen = new Set(), scoredFor = new Set();
  // Ses paliers en carrière : à partir du relevé de la sauvegarde s'il a commencé avant LifeLegend.
  const counts = !real && coversCareer(state);
  const total = { apps: 0, goals: 0, assists: 0, ...(counts && !tracked ? state.pastCareer?.totals : {}) };
  for (const g of groups) {
    let opened = false, scored = false;
    for (const m of gamesOf(g)) {
      const tags = [];
      const tag = (kind, extra = {}) => tags.push({ kind, ...extra });
      const before = { ...total };
      total.apps += 1; total.goals += m.goals || 0; total.assists += m.assists || 0;
      // Ses débuts ne se disent que si LifeLegend suit la carrière depuis le début ; un club suivant, toujours.
      if (!seen.size && tracked) tag('debut');
      else if ((seen.size || arrived) && !seen.has(m.club)) tag('debut_club', { club: m.club });
      else if (!opened) tag('opener');
      if (m.goals > 0) {
        if (!before.goals && tracked) tag('first_goal');
        else if (!scoredFor.has(m.club) && (tracked || arrived || seen.size > (seen.has(m.club) ? 1 : 0))) tag('first_goal_club', { club: m.club });
        else if (!scored) tag('first_goal_season');
      }
      if (m.assists > 0 && !before.assists && tracked) tag('first_assist');
      if (counts) for (const [stat, steps] of Object.entries(STEPS)) for (const n of steps) if (before[stat] < n && total[stat] >= n) tag('milestone', { stat, n });
      if (m.goals >= 4) tag('poker', { n: m.goals }); else if (m.goals === 3) tag('hat_trick'); else if (m.goals === 2) tag('brace');
      if (m.assists >= 3) tag('assists_3', { n: m.assists });
      const margin = Array.isArray(m.score) ? Math.abs(m.score[0] - m.score[1]) : 0;
      if (m.goals > 0 && derby.has(m.date)) tag('derby_goal');
      if (m.result === 'win' && m.goals > 0 && margin > 0 && m.goals >= margin) tag('winner');
      if (motm.has(`${m.date}|${m.opponent}`)) tag('motm');
      if (m.rating >= 8) tag('top_match', { rating: m.rating });
      if (m.result === 'win' && margin >= 4) tag('big_win');
      // Rien de plus fort à dire de ce match : son but, ou sa passe décisive.
      if (m.goals > 0 && !tags.some((t) => /goal|winner|poker|hat_trick|brace/.test(t.kind))) tag('goal');
      else if (m.assists > 0 && !tags.some((t) => /assist/.test(t.kind)) && !m.goals) tag('assist', { n: m.assists });
      seen.add(m.club); opened = true;
      if (m.goals > 0) { scoredFor.add(m.club); scored = true; }
      if (tags.length) out.push(moment(g, m.date, tags, m));
    }
    for (const x of g.entries) {
      for (const t of x.trophies || []) out.push(trophyMoment(g, x, t));
      for (const t of x.national?.trophies || []) out.push(moment(g, g.to, [{ kind: 'trophy', competition: t.competition || String(t), cup: 'national', club: x.national.name }]));
    }
    const aw = state.awards?.seasons?.[g.season];
    if (aw?.won?.length) out.push(moment(g, g.to, aw.won.map((k) => ({ kind: 'season_award', award: k, competition: aw.competition }))));
    for (const a of monthsOf(state, g)) out.push(moment(g, a.date, [{ kind: 'fans_month', month: a.month, percent: a.percent, club: a.club }]));
    for (const id of ['first_cap', 'nt_goal', 'promotion']) {
      const u = state.achievements?.unlocked?.[id];
      if (u && !u.undated && inside(g, u.on)) out.push(moment(g, u.on, [{ kind: id, opponent: u.detail?.opponent || null }]));
    }
  }
  return out;
}

const weightOf = (t) => WEIGHT[t.kind] + (t.kind === 'milestone' && t.n >= 100 ? 10 : 0);
function moment(g, date, tags, match = null) {
  const list = [...tags].sort((a, b) => weightOf(b) - weightOf(a));
  const { kind, ...detail } = list[0];
  return {
    id: `${kind}|${date}|${detail.competition || detail.award || match?.opponent || ''}`, season: g.season, date, kind, detail, also: list.slice(1),
    match: match && slim(match), weight: weightOf(list[0]) + list.slice(1).reduce((n, t) => n + weightOf(t), 0) * 0.04 + (match?.rating || 0) * 0.2,
  };
}
// Les plus forts, sans que dix triplés cachent sa première sélection : un fait qui se répète pèse un peu moins à chaque fois.
function strongest(moments, max) {
  const times = {};
  const order = (a, b) => b.w - a.w || byDate(a.m, b.m);
  return moments.map((m) => ({ m, w: m.weight })).sort(order).map((x) => ({ m: x.m, w: x.w - 7 * (times[x.m.kind] = (times[x.m.kind] ?? -1) + 1) })).sort(order).slice(0, max).map((x) => x.m);
}
const slim = (m) => ({
  date: m.date, competition: m.competition, home: m.home, away: m.away, score: m.score || null, ...(m.aet ? { aet: true } : {}), ...(m.pens ? { pens: m.pens } : {}),
  club: m.club, opponent: m.opponent, result: m.result, minutes: m.minutes, starter: Boolean(m.starter), rating: m.rating ?? null, goals: m.goals || 0, assists: m.assists || 0,
});

// Un titre : le jour du dernier match qu'il a joué dans la compétition ; pour une coupe gagnée, ce match est la finale.
function trophyMoment(g, x, t) {
  const last = gamesOf({ ...g, entries: [x] }).filter((m) => m.competition === t.competition).at(-1);
  const final = t.kind === 'cup' && last?.result === 'win' && String(t.final || '').startsWith(last.home) && String(t.final).endsWith(last.away) ? last : null;
  return moment(g, last?.date || g.to, [{ kind: 'trophy', competition: t.competition, cup: t.kind || null, club: x.club }], final);
}

const inside = (g, date) => Boolean(date) && String(date) > g.from && String(date) <= g.to;
const monthsOf = (state, g) => (state.fanAwards || []).filter((a) => g.entries.some((x) => x.club === a.club))
  .map((a) => ({ month: a.month, club: a.club, percent: a.percent ?? null, date: monthEnd(a.month) > g.to ? g.to : monthEnd(a.month) }))
  .filter((a) => a.month.slice(0, 7) <= g.to.slice(0, 7) && inside(g, a.date));

// ---------- La presse ----------

function articlesOf(state, from, to) {
  return (state.editions || []).filter((e) => String(e.gameDate) > from && String(e.gameDate) <= to)
    .flatMap((e) => [...(e.national || []).map((a) => [a, false]), ...(e.local || []).map((a) => [a, true])]
      .filter(([a]) => a && String(a.headline || '').trim() && a.focus !== 'world')
      .map(([a, local], i) => ({
        id: `${e.id}:${i}`, date: e.gameDate, headline: String(a.headline).trim(), dek: String(a.dek || '').trim(), body: String(a.body || ''), kind: a.kind || null,
        author: a.author || null, local, text: words(`${a.headline} ${a.dek || ''}`), title: words(a.headline),
      })));
}

// L'article qui raconte ce match : dans les dix jours, son titre nomme l'adversaire et il donne ce score tout près de
// son nom (une édition sortie le matin du match l'annonce, elle ne le raconte pas ; un autre a pu finir sur le même score).
function articleOn(articles, m, name, used) {
  if (!Array.isArray(m.score)) return null;
  const about = [m.opponent, ...clubWords(m.opponent)];
  const [h, v] = m.score, line = new RegExp(`(?<!\\d)(?:${h}\\s*[-–—:]\\s*${v}|${v}\\s*[-–—:]\\s*${h})(?!\\d)`, 'g');
  const told = (a) => { const all = `${a.headline} ${a.dek} ${a.body}`; return [...all.matchAll(line)].some((x) => { const near = words(all.slice(Math.max(0, x.index - 110), x.index + 110)); return about.some((w) => says(near, w)); }); };
  const until = addDays(m.date, 10);
  const score = (a) => (says(a.title, name) ? 3 : says(a.text, name) ? 1 : 0) + (a.local ? 0 : 1) - (a.date > addDays(m.date, 4) ? 1 : 0);
  return articles.filter((a) => a.date >= m.date && a.date <= until && !used.has(a.id) && about.some((w) => says(a.text, w)) && told(a))
    .sort((a, b) => score(b) - score(a) || byDate(a, b))[0] || null;
}

// Le début de l'article, coupé à la fin d'une phrase.
function excerpt(body, max = 460) {
  const text = String(body || '').replace(/[*_#>`]+/g, '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).join(' ');
  if (text.length <= max) return text;
  const cut = text.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('» '));
  return end > max * 0.4 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

// Les titres sur lui qui n'ont pas encore servi : un par rubrique d'abord, les plus récents, puis dans l'ordre des dates.
function pressPick(articles, name, used, max) {
  const byKind = new Map();
  for (const a of articles.filter((x) => !used.has(x.id) && says(x.title, name)).reverse()) {
    const k = a.kind || (a.local ? 'blog' : '');
    if (!byKind.has(k)) byKind.set(k, []);
    byKind.get(k).push(a);
  }
  const lines = [...byKind.values()], out = [];
  for (let i = 0; out.length < max && lines.some((l) => l[i]); i++) for (const l of lines) if (l[i] && out.length < max) out.push(l[i]);
  return out.sort(byDate);
}
const paperLine = (a) => a && ({ date: a.date, headline: a.headline, dek: a.dek, kind: a.kind, author: a.author, local: a.local });

// ---------- Les posts de Kop ----------

const NOT_VOICES = new Set(['stats', 'betting', 'competition', 'club', 'agent', 'sponsor', 'brand']);
function voiceOf(state, p) {
  const a = p?.author, text = String(p?.text || '').trim();
  if (!a || !text || !p.gameDate || p.official || p.billet || text.length > 260) return null;
  const mine = Boolean(a.isMe) || a.type === 'me';
  if (!mine) {
    if (NOT_VOICES.has(a.type) || text.length < 25) return null;
    const t = words(text), handle = state.profile?.handle;
    if (!says(t, surname(state.snapshot?.player?.name)) && !(handle && says(t, `@${handle}`))) return null;
  }
  return { id: p.id, name: a.name, handle: a.handle, type: a.type, text, date: p.gameDate, likes: p.likes || 0, ...(mine ? { mine: true } : {}) };
}
const byLikes = (a, b) => b.likes - a.likes || byDate(a, b);
// Pour un album, un mot de supporter vaut mieux qu'une phrase pleine de chiffres.
const charm = (v) => (v.likes + 50) * (v.type === 'journalist' ? 0.5 : 1) * ((v.text.match(/\d+/g) || []).length > 2 ? 0.3 : 1);
const byCharm = (a, b) => charm(b) - charm(a) || byDate(a, b);
// Un seul post par compte, les plus parlants.
function bestVoices(list, max) {
  const seen = new Set();
  return [...list].sort(byCharm).filter((v) => !seen.has(v.handle) && seen.add(v.handle)).slice(0, max);
}

// À la fin d'une édition : les meilleurs posts de la saison mis de côté, avant que le fil oublie les plus vieux.
function keepPosts(state) {
  const g = seasonGroups(state).at(-1);
  if (!g || !state.snapshot) return 0;
  const box = (state.keepsakes ||= {});
  const pool = new Map((box[g.season] || []).map((v) => [v.id, v]));
  for (const p of state.feed || []) { const v = voiceOf(state, p); if (v && inside(g, v.date)) pool.set(v.id, v); }
  const all = [...pool.values()];
  box[g.season] = [...bestVoices(all.filter((v) => !v.mine), KEEP.others), ...all.filter((v) => v.mine).sort(byLikes).slice(0, KEEP.mine)].sort(byDate);
  return box[g.season].length;
}

function voicesFor(state, from, to) {
  const pool = new Map(Object.values(state.keepsakes || {}).flat().map((v) => [v.id, v]));
  for (const p of state.feed || []) { const v = voiceOf(state, p); if (v) pool.set(v.id, v); }
  const all = [...pool.values()].filter((v) => v.date > from && v.date <= to);
  return { others: bestVoices(all.filter((v) => !v.mine), MAX.voices).sort(byDate), mine: all.filter((v) => v.mine).sort(byLikes).slice(0, MAX.mine).sort(byDate) };
}

// ---------- L'album ----------

function honoursOf(state, groups, past = []) {
  const from = groups[0].from, to = groups.at(-1).to;
  const seasons = new Set(groups.map((g) => g.season));
  const aw = state.awards || {};
  const rounds = (aw.rounds || []).filter((r) => seasons.has(String(r.season)));
  return {
    trophies: [...past.flatMap((c) => c.titles.map((t) => ({ competition: t.competition, kind: t.kind || null, season: yearsLabel(c), club: c.club }))), ...groups.flatMap((g) => g.entries.flatMap((x) => [
      ...(x.trophies || []).map((t) => ({ competition: t.competition, kind: t.kind || null, season: g.season, club: x.club })),
      ...(x.national?.trophies || []).map((t) => ({ competition: t.competition || String(t), kind: 'national', season: g.season, club: x.national.name })),
    ]))],
    awards: [...past.length ? (state.pastCareer.awards || []).flatMap((a) => a.won.map((k) => ({ award: k, competition: a.competition, season: String(a.year) }))) : [], ...groups.flatMap((g) => (aw.seasons?.[g.season]?.won || []).map((k) => ({ award: k, competition: aw.seasons[g.season].competition, season: g.season })))],
    rounds: { team: rounds.filter((r) => r.inTeam).length, best: rounds.filter((r) => r.best).length },
    months: groups.flatMap((g) => monthsOf(state, g).map(({ month, club, percent }) => ({ month, club, percent }))),
    motm: (state.achievements?.motm || []).filter((x) => x.date > from && x.date <= to).length,
    achievements: Object.entries(state.achievements?.unlocked || {}).filter(([, u]) => !u.undated && u.on > from && u.on <= to).map(([id, u]) => ({ id, on: u.on, opponent: u.detail?.opponent || null })).sort((a, b) => a.on.localeCompare(b.on)),
  };
}

// key : une saison (« 2026-2027 ») ou « career ». null s'il n'y a encore aucun match à raconter.
function albumFor(state, key) {
  const every = seasonGroups(state);
  const career = key === 'career';
  const groups = (career ? every : every.filter((g) => g.season === key)).filter((g) => g.apps > 0);
  if (!groups.length || !state.snapshot?.player) return null;
  const from = career ? '' : groups[0].from, to = groups.at(-1).to;
  const entries = groups.flatMap((g) => g.entries.filter((x) => x.stats.apps > 0 || g.entries.length === 1));
  const games = groups.flatMap(gamesOf);
  // Avant LifeLegend (src/world/pastCareer.js) : une ligne par club, sans minutes (la sauvegarde ne les a plus).
  const past = career ? state.pastCareer?.clubs || [] : [];
  const pastStats = past.map(({ apps, goals, assists, avgRating }) => ({ apps, goals, assists, avgRating }));
  const name = surname(state.snapshot.player.name);
  const articles = articlesOf(state, from, to), used = new Set();

  // Le match de la saison (ou de la carrière), avec son article ; les moments prennent ensuite les autres titres.
  const worth = (m) => m.rating + m.goals * 0.8 + m.assists * 0.5 + (m.result === 'win' ? 1 : 0);
  const top = games.filter((m) => Number.isFinite(m.rating) && m.rating > 0).reduce((a, m) => (!a || worth(m) > worth(a) ? m : a), null);
  const story = top && articleOn(articles, top, name, used);
  if (story) used.add(story.id);

  const wanted = new Set(groups.map((g) => g.season));
  const moments = strongest(allMoments(state, every).filter((m) => wanted.has(m.season)), career ? MAX.career : MAX.season);
  for (const m of moments) {
    if (!m.match || (top && m.match.date === top.date && m.match.opponent === top.opponent)) continue;
    const a = articleOn(articles, m.match, name, used);
    if (a) { used.add(a.id); m.press = paperLine(a); }
  }
  moments.sort((a, b) => byDate(a, b) || b.weight - a.weight);

  // Les lignes du tableau : par compétition pour une saison, par saison et par club pour la carrière.
  const byComp = new Map();
  for (const x of entries) for (const [c, t] of Object.entries(x.byCompetition || {})) byComp.set(c, [...(byComp.get(c) || []), t]);
  const national = groups.map((g) => ({ season: g.season, n: g.entries.at(-1).national })).filter((x) => x.n?.stats?.apps);
  const rows = career
    ? [...past.map((c, i) => ({ season: yearsLabel(c), club: c.club, stats: pastStats[i], past: true })), ...entries.map((x) => ({ season: x.season, club: x.club, stats: sum([x.stats]), position: x.position, teams: x.teams }))]
    : [...byComp].map(([competition, list]) => ({ competition, stats: sum(list) }));
  const r = career && state.retirement?.status === 'done' ? state.retirement : null;

  return {
    key: career ? 'career' : groups[0].season, kind: career ? 'career' : 'season',
    seasons: groups.map((g) => g.season), from: games[0]?.date || null, to, complete: career ? Boolean(r) : groups[0].complete,
    player: state.snapshot.player.name,
    clubs: [...new Set([...past, ...entries].map((x) => x.club))],
    figures: { ...sum([...pastStats, ...entries.map((x) => x.stats)]), ...(past.length ? { minutes: null } : {}) }, rows,
    ...(past.length ? { since: String(past[0].from) } : {}),
    national: national.map((x) => ({ season: x.season, name: x.n.name, ...x.n.stats })),
    tables: entries.filter((x) => x.position && x.record).map((x) => ({ season: x.season, club: x.club, league: x.league, position: x.position, teams: x.teams, record: x.record, scorerRank: x.scorerRank || null })),
    form: games.map((m) => ({ date: m.date, rating: m.rating ?? null, goals: m.goals || 0, home: m.home, away: m.away, score: m.score || null })),
    moments: moments.map(({ weight, ...m }) => m),
    best: top ? { match: slim(top), press: story ? { ...paperLine(story), excerpt: excerpt(story.body) } : null } : null,
    press: pressPick(articles, name, used, MAX.press).map(paperLine),
    voices: voicesFor(state, from, to),
    chants: Object.values(state.chants || {}).filter((c) => c?.lines?.length && String(c.gameDate) > from && String(c.gameDate) <= to).map((c) => ({ club: c.club, title: c.title, lines: c.lines })),
    honours: honoursOf(state, career ? every : groups, past),
    chapters: (state.pantheon?.chapters || []).filter((c) => career || (String(c.gameDate) > from && String(c.gameDate) <= to)).slice(-MAX.chapters).map((c) => ({ date: c.gameDate, title: c.title, text: c.text })),
    farewell: r ? { on: r.farewellOn || r.announcedOn || null, statement: r.statement || '', honour: r.honour || null, epilogue: r.epilogue ? { headline: r.epilogue.headline, body: r.epilogue.body } : null } : null,
  };
}

module.exports = { albumFor, seasonGroups, keepPosts, WEIGHT, excerpt };
