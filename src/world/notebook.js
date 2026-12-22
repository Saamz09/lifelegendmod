'use strict';
// Le carnet (retour d'un joueur, 2026-12-22 : « long-term memory across seasons », « each teammate, manager and fan group
// having their own opinion of the player that changes with real events »). Une page par personne : ses entraîneurs, ses
// coéquipiers, son rival, les supporters de son club, de ses anciens clubs et de ses victimes préférées. Sur chaque page,
// ce qui s'est vraiment passé entre eux, lu dans la sauvegarde (aucune IA, rien d'inventé), et l'avis de la personne sur
// lui (0 à 100), recalculé à chaque synchro à partir de ces faits. Le carnet suit le joueur de saison en saison et de club
// en club : le monde peut reparler d'un fait des mois plus tard (FACTS.recall, un seul par édition).
//
// Seulement ce qui est sûr :
// - une passe pour lui (ou de lui) ne compte que si le match ne laisse aucun doute : la chronologie des buts, ou un match
//   où tous les buts viennent du même joueur ;
// - un match manqué ne vaut « laissé sur le banc » ni blessé, ni suspendu (après son carton rouge), ni écarté par le club ;
// - la sauvegarde ne dit pas qui a fait faute sur lui ni qui a gâché ses occasions : le carnet n'en parle pas.

const { derbyOf } = require('./derby');
const { relationOf } = require('./conduct');

const noon = (iso) => Date.parse(`${iso}T12:00:00Z`);
const daysBetween = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
const norm = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const MAX_FACTS = 12, MAX_PEOPLE = 160;
const BENCH_RUN = 3, START_RUN = 4, TOGETHER_MIN = 5, NEMESIS_GOALS = 3;
// Jours de jeu au bout desquels un fait pèse moitié moins dans l'avis : on pardonne un carton rouge ou un mauvais match en
// quelques semaines, on n'oublie pas des années dans un club. Le fait, lui, reste sur la page.
const HALF_LIFE = 180, FADE = { sent_off: 60, bad_match: 45, top_match: 75, decisive: 120, award: 120, trusted: 120, benched: 120, conduct: 75, rest_refused: 60, objectives: 150, together: 400, left: 3000, scored_former: 400, nemesis: 400 };
const RECALL_AGE = 30, RECALL_AGAIN = 120, RECALL_EVERY = 2; // jours, jours, éditions entre deux souvenirs
const LEVELS = [[75, 4], [57, 3], [47, 2], [28, 1], [0, 0]];
const levelOf = (opinion) => LEVELS.find(([min]) => opinion >= min)[1];

// Ce que chaque fait pèse dans l'avis de la personne ; une fonction reçoit le fait et le caractère du coéquipier
// (src/world/teammates.js) : le même fait ne touche pas tout le monde pareil.
const HOT = ['competitor', 'hothead', 'showman'];
const SENT_OFF = { leader: -14, perfectionist: -12, competitor: -12, workhorse: -10, showman: -6, quiet: -6, mentor: -5, joker: -3, hothead: -2 };
const BOND = { joker: 0.8, workhorse: 0.7, mentor: 0.6, leader: 0.5, quiet: 0.4, perfectionist: 0.3, competitor: 0.3, hothead: 0.3, showman: 0.2 };
const SAID = { leader: 1.3, hothead: 1.4, competitor: 1.2, mentor: 0.7, joker: 0.6, quiet: 0.8 };
const WEIGHT = {
  debut: 3, benched: (f) => -clamp(f.n * 3, 9, 18), trusted: (f) => clamp(f.n * 1.5, 8, 18), objectives: (f) => ({ all: 10, most: 5, some: -2, none: -8 }[f.verdict] ?? 0),
  sent_off: (f, t) => SENT_OFF[t] ?? -9, conduct: (f, t) => -[0, 5, 11, 18][f.level] * (SAID[t] ?? 1), rest_refused: -8, top_match: 5, bad_match: -6,
  combo: (f) => clamp((f.given + f.got) * 6, 6, 26), together: (f, t) => clamp(f.n * (BOND[t] ?? 0.4), 1, 12) + clamp((f.w - f.l) * (HOT.includes(t) || t === 'perfectionist' ? 1.4 : 0.8), -10, 10), competing: (f, t) => (HOT.includes(t) ? -14 : ['mentor', 'leader'].includes(t) ? 2 : -7), took_place: (f, t) => (HOT.includes(t) ? -16 : -6), lost_place: 3, let_down: 0,
  duel: (f) => ({ me: 7, him: -4, even: 2 }[f.better]),
  decisive: (f) => (f.result === 'win' ? 7 : 5), hat_trick: 10, derby_goal: 9, promise_kept: 5, promise_broken: -8, award: 6,
  left: (f) => clamp((f.goals * 1.5) + (f.assists || 0) + f.apps * 0.2, 0, 24) - 8, scored_former: (f) => -4 * Math.min(3, f.goals), nemesis: (f) => -clamp(f.goals * 3, 9, 24),
};

function ensureBook(state) {
  // from : le jour où il commence. Avant, une absence sans explication ne prouve rien (LifeLegend n'était pas là).
  return (state.notebook ||= { from: state.snapshot?.gameDate || null, people: {} });
}
function personOf(book, key, base) {
  const p = (book.people[key] ||= { key, facts: [], since: base.on, opinion: 50, before: 50 });
  p.name = base.name; p.role = base.role; p.seen = base.on;
  if (base.club !== undefined) p.club = base.club;
  if (base.clubRef !== undefined) p.clubRef = base.clubRef;
  return p;
}
const playerKey = (name) => `p|${norm(name)}`;
const coachKey = (name) => `c|${norm(name)}`;
const fansKey = (club) => `f|${norm(club)}`;

// Deux totaux avec un coéquipier : matchs partagés (gagnés, nuls, perdus), passes pour lui, buts sur ses passes.
const add2 = (a, b) => Object.fromEntries(['n', 'w', 'd', 'l', 'given', 'got'].map((k) => [k, (a?.[k] || 0) + (b?.[k] || 0)]));

// Un fait de plus, ou le même qui grandit (id identique : une série, un duo, un total).
function note(person, id, kind, data) {
  const old = person.facts.find((f) => f.id === id);
  if (old) { Object.assign(old, data); return old; }
  const f = { id, kind, ...data };
  person.facts.push(f);
  return f;
}
const importance = (f) => Math.abs(typeof WEIGHT[f.kind] === 'function' ? WEIGHT[f.kind](f) : WEIGHT[f.kind] || 0) + (['debut', 'left', 'let_down'].includes(f.kind) ? 12 : 0) - (f.kind === 'together' ? 6 : 0);
function trim(person) {
  person.facts.sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id)); // du plus ancien au plus récent
  if (person.facts.length <= MAX_FACTS) return;
  const recent = new Set([...person.facts].sort((a, b) => b.on.localeCompare(a.on)).slice(0, 4));
  person.facts = person.facts.map((f, i) => ({ f, i, v: importance(f) + (recent.has(f) ? 100 : 0) })).sort((a, b) => b.v - a.v).slice(0, MAX_FACTS).sort((a, b) => a.i - b.i).map((x) => x.f);
}

// ----- Lire un match de son club -----
const labelOf = (f) => ({ date: f.date, home: f.home, away: f.away, score: f.score || null });
function readMatch(f, club, me) {
  const home = f.home === club, side = home ? 'home' : 'away';
  const gf = f.score?.[home ? 0 : 1] ?? null, ga = f.score?.[home ? 1 : 0] ?? null;
  const ev = f.events?.[side] || {};
  const red = (n) => (ev.cards || []).some((c) => c.name === n && c.card !== 'yellow');
  return { f, m: labelOf(f), opponent: home ? f.away : f.home, opponentRef: home ? f.awayRef : f.homeRef, gf, ga, me: f.me || null,
    result: gf === null ? null : gf > ga ? 'win' : gf < ga ? 'loss' : 'draw', myRed: red(me), reds: (ev.cards || []).filter((c) => c.name && c.name !== me && c.card !== 'yellow').map((c) => c.name), ev };
}
// Les buts qu'il a mis sur une passe d'un coéquipier, et l'inverse : [{ name, given, got }] ; seulement les certains.
function linksOf(x, club, me) {
  const out = new Map();
  const add = (name, k, n = 1) => { if (!name || name === me) return; const r = out.get(name) || { name, given: 0, got: 0 }; r[k] += n; out.set(name, r); };
  const line = (x.f.goalTimeline || []).filter((g) => g.team === club);
  if (line.length) {
    for (const g of line) { if (g.scorer === me) add(g.assist, 'given'); else if (g.assist === me) add(g.scorer, 'got'); }
    return [...out.values()];
  }
  const scorers = x.ev.scorers || [], assisters = x.ev.assisters || [];
  const goals = scorers.reduce((n, s) => n + (s.goals || 0), 0), assists = assisters.reduce((n, a) => n + (a.assists || 0), 0);
  // Tous les buts sont de lui : chaque passe est pour lui. Toutes les passes sont de lui, une par but : chaque buteur l'a eue.
  if (goals && scorers.length === 1 && scorers[0].name === me) for (const a of assisters) add(a.name, 'given', a.assists);
  else if (assists && assists === goals && assisters.length === 1 && assisters[0].name === me) for (const s of scorers) add(s.name, 'got', s.goals);
  return [...out.values()];
}

// Les matchs manqués qui ne disent rien de son coach : blessé, suspendu après son carton rouge, écarté par le club, au repos.
function excusedMatches(state, matches) {
  const out = new Set();
  const left = new Set([...(state.conduct?.history || []), state.conduct?.pending].filter(Boolean).flatMap((h) => (h.matches || []).map((m) => m.id)));
  for (const b of [...(state.bench?.history || []), state.bench?.active]) if (b?.reason === 'rest' && b.applied && b.target?.id) left.add(b.target.id); // un repos décidé avec lui (src/world/bench.js)
  let banned = false;
  for (const x of matches) {
    const played = x.me?.minutes > 0;
    if (played) banned = false;
    else if (banned || x.f.injured || left.has(x.f.id)) out.add(x.f.id);
    if (x.myRed) banned = true;
  }
  return out;
}

// Les séries de ces matchs : titulaire d'affilée, ou pas titulaire d'affilée. [{ starter, list }]
function runsOf(matches, excused) {
  const runs = [];
  for (const x of matches) {
    if (excused.has(x.f.id)) continue;
    const starter = Boolean(x.me?.starter && x.me.minutes > 0);
    if (runs.at(-1)?.starter === starter) runs.at(-1).list.push(x); else runs.push({ starter, list: [x] });
  }
  return runs;
}

// Ses buts contre chaque club, sur toutes ses saisons (state.seasons garde le journal de ses matchs).
function goalsByOpponent(state) {
  const out = new Map();
  for (const s of Object.values(state.seasons || {})) {
    for (const g of s.log || []) {
      if (!g.goals) continue;
      const opp = g.home === s.club ? g.away : g.home;
      const r = out.get(opp) || { club: opp, goals: 0, matches: [] };
      r.goals += g.goals; r.matches.push({ date: g.date, home: g.home, away: g.away, score: g.score, goals: g.goals });
      out.set(opp, r);
    }
  }
  return out;
}

// ----- À chaque synchro -----
// Relit tous les matchs de sa saison au club, puis recalcule les avis. Ne rend rien : tout est dans state.notebook. Les faits
// de la saison (marqués s) sont refaits à chaque fois : une sauvegarde rechargée ou un match rejoué ne laisse pas de trace.
// Ceux des saisons et des clubs d'avant restent tels quels ; les totaux avec un coéquipier (past) s'y ajoutent.
function notebookAtSync(state, s) {
  const me = s.player?.name, club = s.club?.name, today = s.gameDate;
  if (!me || !club || !today) return;
  const first = !state.notebook;
  const book = ensureBook(state);
  book.from ||= today;
  const coachName = s.club.coach || s.coaches?.mine || null;
  const since = s.player.history?.joinedClub || '';
  const all = (s.fixtures || []).filter((f) => f.played && (f.home === club || f.away === club) && f.date >= since).map((f) => readMatch(f, club, me)).sort((a, b) => a.f.date.localeCompare(b.f.date));
  // La tendance (before) compare à l'avis d'avant le dernier match : une synchro sans match ne l'efface pas.
  const last = all.at(-1)?.f.id || null;
  if (last !== book.last) for (const p of Object.values(book.people)) p.before = p.opinion;
  book.last = last;
  // Une nouvelle saison, ou un nouveau club : les totaux de la précédente sont gardés.
  const season = `${s.season || ''}|${s.club.ref ?? club}`;
  if (season !== book.season) {
    for (const p of Object.values(book.people)) if (p.now) { p.past = add2(p.past, p.now); delete p.now; }
    book.season = season;
  }
  const roster = new Set((s.rosters?.mine || []).filter((n) => n && n !== me));

  // Qui est là aujourd'hui. Les autres gardent leur page, avec le rôle d'ancien.
  const coach = coachName ? personOf(book, coachKey(coachName), { name: coachName, role: 'coach', on: today, club, clubRef: s.club.ref }) : null;
  // Un entraîneur n'est jugé que sur les matchs depuis son arrivée : après le dernier mail d'un autre coach de ce club.
  if (coach?.left) { delete coach.left; delete coach.from; }
  if (coach && !coach.from) {
    const other = (state.mail || []).filter((m) => m.role === 'coach' && m.club === club && norm(m.from) !== norm(coachName)).flatMap((m) => m.messages || []).map((m) => m.gameDate).filter(Boolean).sort().at(-1);
    const known = Object.values(book.people).filter((p) => p.role === 'coach' && p !== coach && p.clubRef === s.club.ref).map((p) => p.left || p.seen).sort().at(-1);
    coach.from = first ? other || since || '0000' : known || other || since || '0000';
  }
  for (const p of Object.values(book.people)) {
    if (p.role === 'coach' && p !== coach) { p.role = 'former_coach'; p.left = p.left || today; }
    if (p.role === 'teammate' && roster.size && !roster.has(p.name)) {
      p.role = 'former_teammate'; p.left = today;
      const to = (state.transfers || []).filter((t) => t.player === p.name && t.direction === 'départ').at(-1)?.to;
      if (to) p.club = to;
    }
    if (p.role === 'fans' && p.club !== club) p.role = 'other_fans';
  }
  // Les faits de la saison sont refaits ; « raconté le » (told) les suit.
  const told = new Map();
  for (const p of Object.values(book.people)) {
    p.facts = p.facts.filter((f) => {
      const redo = f.s === season && ['coach', 'teammate', 'fans'].includes(p.role);
      if (redo && f.told) told.set(`${p.key}|${f.id}`, f.told);
      return !redo && f.on <= today; // une sauvegarde plus ancienne : pas encore arrivé
    });
    if (p.role === 'teammate') delete p.now;
  }
  const seasonal = (p, id, kind, data) => { const f = note(p, id, kind, { ...data, s: season }), at = told.get(`${p.key}|${id}`); if (at) f.told = at; return f; };
  const mate = (name) => personOf(book, playerKey(name), { name, role: 'teammate', on: today, club, clubRef: s.club.ref });
  const fans = personOf(book, fansKey(club), { name: club, role: 'fans', on: today, club, clubRef: s.club.ref });

  // Ses matchs de la saison.
  for (const x of all) {
    const f = x.f, on = f.date, minutes = x.me?.minutes || 0;
    const underCoach = coach && on > coach.from;
    if (underCoach && minutes && !coach.facts.some((y) => y.kind === 'debut')) seasonal(coach, 'debut', 'debut', { on, m: x.m, starter: Boolean(x.me.starter) });
    for (const l of linksOf(x, club, me)) {
      if (!roster.has(l.name)) continue;
      const p = mate(l.name);
      p.now = add2(p.now, { given: l.given, got: l.got });
      p.combo = { on, m: x.m };
    }
    if (minutes) {
      for (const e of f.clubLineup || []) {
        if (!e.name || e.name === me || !e.minutes || !roster.has(e.name)) continue;
        const p = mate(e.name);
        p.now = add2(p.now, { n: 1, ...(x.result ? { [x.result[0]]: 1 } : {}) });
        p.together = on;
        if (x.myRed) seasonal(p, `sent|${f.id}`, 'sent_off', { on, m: x.m, result: x.result });
      }
      if (x.result && x.result !== 'win') for (const n of x.reds) if (roster.has(n)) seasonal(mate(n), `red|${f.id}`, 'let_down', { on, m: x.m, result: x.result });
    }
    if (x.myRed) {
      const data = { on, m: x.m, result: x.result };
      seasonal(fans, `sent|${f.id}`, 'sent_off', data);
      if (underCoach) seasonal(coach, `sent|${f.id}`, 'sent_off', data);
    }
    const goals = x.me?.goals || 0;
    if (goals && x.result) {
      const margin = x.gf - x.ga;
      if (goals >= 3) seasonal(fans, `hat|${f.id}`, 'hat_trick', { on, m: x.m, goals });
      else if (derbyOf(f.home, f.away)) seasonal(fans, `derby|${f.id}`, 'derby_goal', { on, m: x.m, goals });
      else if ((x.result === 'win' && margin - goals <= 0) || x.result === 'draw') seasonal(fans, `dec|${f.id}`, 'decisive', { on, m: x.m, goals, result: x.result });
    }
    // Un très grand ou un très mauvais match, d'après la note du jeu, quand rien d'autre ne le dit déjà.
    const rating = minutes >= 45 ? x.me.rating : null, known = fans.facts.some((y) => y.id.endsWith(`|${f.id}`));
    if (rating >= 8 || (rating != null && rating < 5 && !x.myRed)) {
      const kind = rating >= 8 ? 'top_match' : 'bad_match', data = { on, m: x.m, rating, goals, assists: x.me.assists || 0 };
      if (!known) seasonal(fans, `note|${f.id}`, kind, data);
      if (underCoach) seasonal(coach, `note|${f.id}`, kind, data);
    }
  }
  // Les buts construits ensemble et les matchs partagés, toutes saisons comprises.
  for (const p of Object.values(book.people)) {
    if (p.role !== 'teammate') continue;
    const c = add2(p.past, p.now);
    if (c.given + c.got > 0 && p.combo?.on <= today) note(p, 'combo', 'combo', { ...p.combo, given: c.given, got: c.got });
    else p.facts = p.facts.filter((f) => f.id !== 'combo');
    if (c.n >= TOGETHER_MIN && p.together <= today) note(p, 'together', 'together', { on: p.together, n: c.n, w: c.w, d: c.d, l: c.l });
    else p.facts = p.facts.filter((f) => f.id !== 'together');
  }

  // Les séries : pas titulaire, ou titulaire sans interruption. Une série d'avant le carnet, sans une seule entrée en jeu,
  // ne prouve rien (une blessure d'avant LifeLegend) : elle n'est pas notée.
  if (coach) {
    for (const { starter, list } of runsOf(all.filter((x) => x.f.date > coach.from), excusedMatches(state, all))) {
      const run = { on: list.at(-1).f.date, from: list[0].f.date, n: list.length };
      if (starter && run.n >= START_RUN) seasonal(coach, `start|${list[0].f.id}`, 'trusted', run);
      const minutes = list.reduce((n, x) => n + (x.me?.minutes || 0), 0);
      if (!starter && run.n >= BENCH_RUN && (minutes || run.from > book.from)) seasonal(coach, `bench|${list[0].f.id}`, 'benched', { ...run, minutes });
    }
  }

  // Ce qu'il a dit de son coach et de ses coéquipiers (src/world/conduct.js), refus de repos compris. Le Vestiaire reste privé.
  for (const x of state.conduct?.incidents || []) {
    if (x.date < since) continue;
    const id = `said|${x.date}|${norm(x.quote).slice(0, 24)}`;
    const isPrivate = !(typeof x.public === 'boolean' ? x.public : x.source !== 'huddle');
    const data = { on: x.date, level: x.level, ...(x.source === 'rest' ? {} : { quote: x.quote }), ...(isPrivate ? { private: true } : {}) };
    if (x.target === 'coach' && coach && x.date > coach.from) note(coach, id, x.source === 'rest' ? 'rest_refused' : 'conduct', data);
    if (x.target === 'teammates') for (const p of Object.values(book.people)) if (p.role === 'teammate' && p.facts.length) note(p, id, 'conduct', data);
  }
  // Ses objectifs, jugés par l'entraîneur.
  if (coach) for (const h of state.objectives?.history || []) if (h.status === 'reviewed' && h.closed > coach.from && (h.clubRef == null || h.clubRef === s.club.ref)) note(coach, `obj|${h.kind}|${h.closed}`, 'objectives', { on: h.closed, verdict: h.verdict, private: true });
  // La place de titulaire : celui qui la lui dispute aujourd'hui, prise ou perdue (src/world/positionBattle.js).
  const rivalForPlace = s.positionBattle?.rival?.name;
  for (const p of Object.values(book.people)) if (/teammate$/.test(p.role) && p.name !== rivalForPlace) p.facts = p.facts.filter((f) => f.kind !== 'competing');
  if (rivalForPlace && roster.has(rivalForPlace)) note(mate(rivalForPlace), 'competing', 'competing', { on: today, starts: s.positionBattle.rival.starts, his: s.positionBattle.me.starts, n: s.positionBattle.matches });
  for (const h of state.battle?.history || []) {
    if (!['overtook', 'lost_place'].includes(h.kind) || !roster.has(h.rival)) continue;
    note(mate(h.rival), `place|${h.on}`, h.kind === 'overtook' ? 'took_place' : 'lost_place', { on: h.on });
  }
  // Ses promesses publiques et le joueur du mois des supporters.
  for (const p of state.promises || []) if (['kept', 'broken'].includes(p.status) && (p.clubRef == null || p.clubRef === s.club.ref) && p.text) note(fans, `promise|${p.id}`, p.status === 'kept' ? 'promise_kept' : 'promise_broken', { on: p.matchDate || p.madeOn, quote: String(p.text).slice(0, 160) });
  for (const a of state.fanAwards || []) if (a.club === club) note(fans, `award|${a.month}`, 'award', { on: `${a.month}-28`, month: a.month, percent: a.percent });

  // Le rival de la saison, et ses duels. Ceux des saisons d'avant gardent leur page.
  const r = state.rival;
  for (const p of Object.values(book.people)) if (p.role === 'rival' && p.name !== r?.name) p.role = 'former_rival';
  if (r?.name && !roster.has(r.name)) {
    const p = personOf(book, playerKey(r.name), { name: r.name, role: 'rival', on: today, club: r.team, clubRef: r.ref });
    for (const d of r.h2h || []) {
      if (!d.him?.minutes || !d.rival?.minutes) continue;
      const score = (e) => e.goals * 2 + e.assists + (e.rating || 6) - 6;
      const gap = score(d.him) - score(d.rival);
      note(p, `duel|${d.date}`, 'duel', { on: d.date, m: { date: d.date, home: d.home, away: d.away, score: d.score }, him: d.him, rival: d.rival, better: gap > 0.4 ? 'me' : gap < -0.4 ? 'him' : 'even' });
    }
  }

  // Ses anciens clubs, et ceux à qui il marque souvent.
  const byClub = goalsByOpponent(state), old = new Map();
  for (const e of Object.values(state.seasons || {})) {
    if (!e?.club || e.club === club) continue;
    const o = old.get(e.club) || { club: e.club, apps: 0, goals: 0, assists: 0, last: null };
    o.apps += e.stats?.apps || 0; o.goals += e.stats?.goals || 0; o.assists += e.stats?.assists || 0;
    if (e.lastGameDate && (!o.last || e.lastGameDate > o.last)) o.last = e.lastGameDate;
    old.set(e.club, o);
  }
  for (const o of old.values()) {
    if (!o.apps || !o.last) continue;
    const p = personOf(book, fansKey(o.club), { name: o.club, role: 'other_fans', on: today, club: o.club });
    p.former = true;
    note(p, 'left', 'left', { on: o.last, apps: o.apps, goals: o.goals, assists: o.assists });
    const after = (byClub.get(o.club)?.matches || []).filter((g) => g.date > o.last);
    if (after.length) note(p, 'scored_former', 'scored_former', { on: after.at(-1).date, m: after.at(-1), goals: after.reduce((n, g) => n + g.goals, 0) });
  }
  for (const v of byClub.values()) {
    if (v.goals < NEMESIS_GOALS || v.club === club || old.has(v.club)) continue;
    const p = personOf(book, fansKey(v.club), { name: v.club, role: 'other_fans', on: today, club: v.club });
    note(p, 'nemesis', 'nemesis', { on: v.matches.at(-1).date, m: v.matches.at(-1), goals: v.goals, matches: v.matches.length });
  }

  for (const p of Object.values(book.people)) { trim(p); p.opinion = opinionOf(state, s, p); }
  if (first) for (const p of Object.values(book.people)) p.before = p.opinion;
  // Les pages restées vides de gens partis s'effacent ; au-delà de la limite, les plus anciennes.
  const keep = Object.values(book.people).filter((p) => p.facts.length || !/^former_/.test(p.role)).sort((a, b) => b.seen.localeCompare(a.seen) || b.facts.length - a.facts.length).slice(0, MAX_PEOPLE);
  book.people = Object.fromEntries(keep.map((p) => [p.key, p]));
}

// Le caractère d'un coéquipier (src/world/teammates.js), ou null.
const traitOf = (state, p) => (p.clubRef === state.teammates?.club ? state.teammates?.traits?.[p.name]?.trait : null) || p.trait || null;

// L'avis d'une personne : 50, plus ses faits (qui s'effacent avec le temps), sa forme du moment pour ceux de son club, et
// la relation du moment (une relation tendue ou rompue plafonne l'avis).
function opinionOf(state, s, p) {
  const trait = traitOf(state, p);
  if (trait) p.trait = trait;
  const today = s.gameDate;
  let x = 50;
  for (const f of p.facts) {
    const w = typeof WEIGHT[f.kind] === 'function' ? WEIGHT[f.kind](f, trait) : WEIGHT[f.kind] || 0;
    x += w * 0.5 ** (Math.max(0, daysBetween(f.on, today)) / (FADE[f.kind] || HALF_LIFE));
  }
  if (['coach', 'teammate', 'fans'].includes(p.role)) {
    const rated = (s.fixtures || []).filter((f) => f.played && f.me?.minutes >= 45 && f.me.rating != null).slice(-6);
    if (rated.length >= 3) {
      const avg = rated.reduce((n, f) => n + f.me.rating, 0) / rated.length;
      const care = p.role === 'teammate' ? ({ perfectionist: 12, competitor: 9, leader: 8, showman: -5, quiet: 3 }[trait] ?? 5) : p.role === 'coach' ? 14 : 12;
      x += clamp((avg - 6) * care, -18, 18);
    }
  }
  if (p.role === 'fans' && state.fanMood?.level) x -= ['player', 'both'].includes(state.fanMood.target) ? state.fanMood.level * 7 : state.fanMood.level * 2;
  if (p.role === 'coach' || p.role === 'teammate') {
    const rel = relationOf(state, today)[p.role === 'coach' ? 'coach' : 'teammates'];
    if (rel === 'tense') x = Math.min(x - (trait === 'leader' ? 8 : 4), p.role === 'coach' ? 45 : 55);
    if (rel === 'broken') x = Math.min(x - (trait === 'leader' ? 14 : 9), p.role === 'coach' ? 24 : 38);
  }
  return Math.round(clamp(x, 0, 100));
}

// ----- Pour l'IA -----
const VIEW = {
  coach: ['has lost faith in him', 'is not convinced by him', 'has no strong opinion of him yet', 'trusts him', 'counts on him completely'],
  teammate: ['is cold with him on the pitch', 'keeps his distance', 'has no strong opinion of him', 'likes playing with him', 'is a real ally'],
  rival: ['looks down on him', 'is not impressed by him', 'is wary of him', 'respects him', 'has great respect for him'],
  fans: ['have turned against him', 'are critical of him', 'are waiting to see', 'are behind him', 'adore him'],
  other_fans: ['cannot stand him (in sport only)', 'have a grudge against him', 'have mixed feelings about him', 'remember him fondly', 'still love him'],
};
const viewKind = (role) => ({ former_coach: 'coach', former_teammate: 'teammate', former_rival: 'rival' }[role] || role);
const viewOf = (p) => VIEW[viewKind(p.role)][levelOf(p.opinion)];
const matchEN = (m) => (m ? `${m.home} ${m.score ? `${m.score[0]}-${m.score[1]}` : 'v'} ${m.away} on ${m.date}` : '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const FACT_EN = {
  debut: (f) => `gave him his first match under him: ${matchEN(f.m)}${f.starter ? ' (in the starting eleven)' : ' (as a substitute)'}`,
  benched: (f) => `did not start him in ${plural(f.n, 'club match', 'club matches')} in a row, from ${f.from} to ${f.on} (${plural(f.minutes, 'minute')} played in all)`,
  trusted: (f) => `started him in ${plural(f.n, 'match', 'matches')} in a row, from ${f.from} to ${f.on}`,
  objectives: (f) => `reviewed the goals he had set him on ${f.on}: ${{ all: 'all reached', most: 'most reached', some: 'only some reached', none: 'none reached' }[f.verdict]}`,
  top_match: (f) => `saw his big match in ${matchEN(f.m)}: rating ${f.rating}, ${plural(f.goals, 'goal')}, ${plural(f.assists, 'assist')}`,
  bad_match: (f) => `saw his bad match in ${matchEN(f.m)}: rating ${f.rating}`,
  competing: (f) => `competes with him for the same place: ${f.starts} starts against his ${f.his} in the last ${f.n} club matches`,
  sent_off: (f) => `saw him sent off in ${matchEN(f.m)}`,
  conduct: (f, role) => `${role === 'teammate' ? 'heard him criticise his teammates' : 'was criticised by him'} ${f.private ? 'in the private group chat' : 'in public'} on ${f.on}${f.quote ? `: "${f.quote}"` : ''}`,
  rest_refused: (f) => `saw him refuse the rest he had decided, on ${f.on}`,
  combo: (f) => `goals made together: ${[f.given ? `${plural(f.given, 'assist')} for him` : '', f.got ? `${plural(f.got, 'goal')} from his assists` : ''].filter(Boolean).join(', ')} (last one in ${matchEN(f.m)})`,
  together: (f) => `${plural(f.n, 'match', 'matches')} played together (${f.w} won, ${f.d} drawn, ${f.l} lost)`,
  took_place: (f) => `lost his place in the starting eleven to him around ${f.on}`,
  lost_place: (f) => `took his place in the starting eleven around ${f.on}`,
  let_down: (f) => `was sent off in ${matchEN(f.m)}, a match he played in and the team did not win`,
  duel: (f) => `${matchEN(f.m)}: him ${plural(f.him.goals, 'goal')}, rating ${f.him.rating ?? 'none'}; the rival ${plural(f.rival.goals, 'goal')}, rating ${f.rival.rating ?? 'none'}`,
  decisive: (f) => `his ${f.goals === 1 ? 'goal' : `${f.goals} goals`} ${f.result === 'win' ? 'won' : 'saved a point in'} ${matchEN(f.m)}`,
  hat_trick: (f) => `his ${plural(f.goals, 'goal')} in ${matchEN(f.m)}`,
  derby_goal: (f) => `his ${f.goals === 1 ? 'goal' : `${f.goals} goals`} in the derby ${matchEN(f.m)}`,
  promise_kept: (f) => `he kept a public promise on ${f.on}: "${f.quote}"`,
  promise_broken: (f) => `he broke a public promise on ${f.on}: "${f.quote}"`,
  award: (f) => `they voted him player of the month (${f.month})`,
  left: (f) => `he left after ${plural(f.apps, 'match', 'matches')}, ${plural(f.goals, 'goal')} and ${plural(f.assists || 0, 'assist')} (last match there: ${f.on})`,
  scored_former: (f) => `he has scored ${plural(f.goals, 'goal')} against them since he left (last: ${matchEN(f.m)})`,
  nemesis: (f) => `he has scored ${plural(f.goals, 'goal')} against them in ${plural(f.matches, 'match', 'matches')} (last: ${matchEN(f.m)})`,
};
const factEN = (f, role = null) => FACT_EN[f.kind](f, role);
const byWeight = (a, b) => importance(b) - importance(a) || b.on.localeCompare(a.on);
const ROLE_EN = { coach: 'his coach', former_coach: 'a former coach of his', teammate: 'a teammate', former_teammate: 'a former teammate', rival: 'his rival', former_rival: 'a former rival of his', fans: 'the fans of his club', other_fans: 'the fans of another club' };
const roleEN = (p) => (p.role === 'other_fans' && p.former ? 'the fans of his former club' : ROLE_EN[p.role]);
// secret : les écarts du Vestiaire, les objectifs et le refus de repos, connus d'eux deux seulement.
const say = (p, { max = 3, secret = false } = {}) => ({ name: p.name, who: roleEN(p), view_of_him: viewOf(p), because: p.facts.filter((f) => secret || !f.private).sort(byWeight).slice(0, max).map((f) => factEN(f, viewKind(p.role))) });

// Les prochains et derniers adversaires : leurs supporters, leur entraîneur et leurs joueurs qu'il a connus.
function acrossThePitch(book, s) {
  const club = s.club?.name, opp = (f) => (f ? (f.home === club ? f.away : f.home) : null);
  const names = [opp(s.next), s.last && daysBetween(s.last.date, s.gameDate) <= 4 ? opp(s.last) : null].filter(Boolean);
  const coach = s.coaches?.nextOpponent && book.people[coachKey(s.coaches.nextOpponent)];
  const players = (s.rosters?.opponent?.players || []).map((n) => book.people[playerKey(n)]).filter(Boolean);
  return [...names.map((n) => book.people[fansKey(n)]), coach, ...players].filter((p) => p && p.facts.length && !['coach', 'teammate', 'fans'].includes(p.role));
}

// FACTS.people : l'avis de ceux qui comptent dans cette édition, avec leurs raisons (réelles et publiques).
function peopleFacts(state, s) {
  const book = state?.notebook;
  if (!book) return undefined;
  const people = Object.values(book.people);
  const strong = (p) => Math.abs(p.opinion - 50) + p.facts.filter((f) => f.kind !== 'together').length * 4;
  const mates = people.filter((p) => p.role === 'teammate' && p.facts.length && (levelOf(p.opinion) !== 2 || p.facts.some((f) => f.kind !== 'together'))).sort((a, b) => strong(b) - strong(a)).slice(0, 6);
  const coach = people.find((p) => p.role === 'coach'), fans = people.find((p) => p.role === 'fans'), rival = people.find((p) => p.role === 'rival');
  const across = [...new Set(acrossThePitch(book, s))].slice(0, 4);
  const out = {
    ...(coach ? { coach: say(coach) } : {}),
    ...(mates.length ? { teammates: mates.map((p) => say(p, { max: 2 })) } : {}),
    ...(fans ? { fans: say(fans) } : {}),
    ...(rival?.facts.length ? { rival: say(rival, { max: 2 }) } : {}),
    ...(across.length ? { on_the_other_side: across.map((p) => say(p, { max: 2 })) } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

// L'avis d'une seule personne, pour un message privé ou un mail : elle connaît aussi ce qui est resté entre eux.
function viewFor(state, name, role = null) {
  const book = state?.notebook;
  const p = book && (role === 'coach' ? book.people[coachKey(name)] : book.people[playerKey(name)] || book.people[coachKey(name)]);
  return p ? { view_of_him: viewOf(p), because: say(p, { max: 4, secret: true }).because } : undefined;
}
// Pour le Vestiaire : l'avis de ceux du groupe qui en ont un (les autres n'ont rien de spécial à montrer).
function viewsFor(state, names) {
  const book = state?.notebook, out = {};
  if (!book) return undefined;
  for (const n of names || []) { const p = book.people[playerKey(n)]; if (p?.role === 'teammate' && p.facts.length && levelOf(p.opinion) !== 2) out[n] = viewOf(p); }
  return Object.keys(out).length ? out : undefined;
}

// Le souvenir du jour (FACTS.recall) : un fait vieux d'un mois au moins, que quelqu'un ressort parce que l'actualité y
// ramène. D'abord l'adversaire du moment, puis un anniversaire, puis un retournement. Une édition sur trois au plus, et le
// même fait pas avant quatre mois.
function pickRecall(state, s) {
  const book = state.notebook;
  if (!book || !s?.gameDate) return null;
  const today = s.gameDate, editions = state.editions?.length || 0;
  if (book.lastRecall != null && editions - book.lastRecall < RECALL_EVERY) return null;
  const ok = (f, min = RECALL_AGE) => !f.private && !['together', 'competing'].includes(f.kind) && daysBetween(f.on, today) >= min && (!f.told || daysBetween(f.told, today) >= RECALL_AGAIN);
  const best = (p, min) => p.facts.filter((f) => ok(f, min)).sort(byWeight)[0];
  const options = [];
  const add = (p, f, why, score) => { if (p && f) options.push({ p, f, why, score: score + importance(f) }); };
  for (const p of acrossThePitch(book, s)) add(p, best(p, 7), `his club ${s.next ? 'is about to play' : 'has just played'} against ${p.role === 'other_fans' ? p.name : `${p.name}'s club`}`, 100);
  const rival = Object.values(book.people).find((p) => p.role === 'rival');
  if (rival && s.next && [s.next.home, s.next.away].includes(rival.club)) add(rival, best(rival, 7), `he is about to face ${rival.name} again`, 90);
  for (const p of Object.values(book.people)) {
    for (const f of p.facts) {
      const age = daysBetween(f.on, today);
      if (ok(f) && age >= 360 && Math.abs(age - Math.round(age / 365.25) * 365.25) <= 4) add(p, f, `it was ${plural(Math.round(age / 365.25), 'year')} ago this week`, 80);
    }
  }
  const coach = Object.values(book.people).find((p) => p.role === 'coach');
  const bench = coach?.facts.filter((f) => f.kind === 'benched' && ok(f)).at(-1), start = coach?.facts.filter((f) => f.kind === 'trusted').at(-1);
  if (bench && start && start.on > bench.on) add(coach, bench, `the same coach now starts him every week (${factEN(start)})`, 60);
  if (coach && start && ok(start) && !bench) { const now = coach.facts.filter((f) => f.kind === 'benched' && f.on > start.on).at(-1); if (now) add(coach, start, `the same coach now leaves him out (${factEN(now)})`, 60); }
  for (const p of Object.values(book.people)) {
    if (p.role !== 'teammate') continue;
    const duo = p.facts.find((f) => f.kind === 'combo'), out = p.facts.filter((f) => f.kind === 'let_down' && ok(f)).at(-1);
    if (duo && duo.given + duo.got >= 2 && ok(duo)) add(p, duo, 'the two of them have made goals together before, and it has been a while', 30);
    if (out) add(p, out, 'that night is still talked about in the dressing room and among the fans; no cruelty', 20);
  }
  const fans = Object.values(book.people).find((p) => p.role === 'fans');
  const old = fans?.facts.filter((f) => ok(f, 60) && importance(f) >= 7).sort(byWeight)[0];
  if (old) add(fans, old, 'the fans still talk about it', 10);
  const top = options.sort((a, b) => b.score - a.score || a.p.key.localeCompare(b.p.key))[0];
  // voice : qui le ressort sur Kop (src/world/tribunePlan.js).
  const voice = top && (top.p.role === 'fans' ? { type: 'fan', club: s.club?.name } : top.p.role === 'other_fans' ? { type: 'rival', club: top.p.club, former: Boolean(top.p.former) } : { type: 'journalist' });
  return top ? { key: top.p.key, fact: top.f.id, voice, facts: { who: `${top.p.name} (${roleEN(top.p)})`, view_of_him: viewOf(top.p), memory: factEN(top.f, viewKind(top.p.role)), why_now: top.why } } : null;
}
// L'édition est parue : ce souvenir a été raconté.
function recallTold(state, recall, gameDate) {
  const book = state.notebook, f = recall && book?.people[recall.key]?.facts.find((x) => x.id === recall.fact);
  if (!f) return;
  f.told = gameDate;
  book.lastRecall = state.editions?.length || 0;
}

module.exports = { notebookAtSync, peopleFacts, viewFor, viewsFor, pickRecall, recallTold, levelOf, linksOf, factEN, FACT_EN, WEIGHT, VIEW };
