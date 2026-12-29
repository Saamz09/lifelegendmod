'use strict';
// Mémoire des saisons. La sauvegarde ne garde que la saison en cours : LifeLegend archive un
// résumé de chaque saison (et de chaque club, en cas de transfert) à chaque synchro.

const { pastCareer, pastFacts, seasonsIn } = require('./pastCareer');

const PALIERS = {
  apps: [50, 100, 150, 200, 250, 300, 400, 500],
  goals: [10, 25, 50, 75, 100, 150, 200, 250, 300],
  assists: [10, 25, 50, 75, 100, 150],
};
const LIBELLES = { apps: 'match', goals: 'but', assists: 'passe décisive' };

const seasonKey = (s) => `${s.season}|${s.club.ref}`;

function summarize(s) {
  const row = s.table.find((r) => r.mine) || null;
  return {
    season: s.season,
    club: s.club.name,
    league: s.league.name,
    position: row ? row.pos : null,
    teams: s.table.length,
    record: row ? { p: row.p, w: row.w, d: row.d, l: row.l, gf: row.gf, ga: row.ga, pts: row.pts } : null,
    stats: s.stats.total,
    byCompetition: s.stats.byCompetition,
    scorerRank: s.scorerRace.myRank,
    trophies: s.trophies || [],
    // Sa sélection cette saison (les rêves de La Licence : sélections, buts, titres).
    ...(s.nationalTeam ? { national: { name: s.nationalTeam.name, stats: { apps: s.nationalTeam.stats?.apps || 0, goals: s.nationalTeam.stats?.goals || 0, assists: s.nationalTeam.stats?.assists || 0 }, trophies: s.nationalTeam.trophies || [] } } : {}),
    lastGameDate: s.gameDate,
    complete: Boolean(s.leagueComplete),
    // Ses matchs de la saison avec ce club : après un transfert, la sauvegarde ne les a plus, Scoreline si (courbe de
    // forme, minutes, liste des matchs de toute la saison).
    log: matchLog(s),
  };
}

function matchLog(s) {
  return (s.fixtures || []).filter((f) => f.played && f.me).map((f) => ({
    date: f.date, competition: f.competition, home: f.home, away: f.away, score: f.score, ...(f.aet ? { aet: true } : {}), ...(f.pens ? { pens: f.pens } : {}),
    minutes: f.me.minutes, starter: f.me.starter, rating: f.me.rating, goals: f.me.goals, assists: f.me.assists,
  }));
}

// Toute sa carrière : les saisons archivées, plus ce que la sauvegarde garde d'avant LifeLegend (src/world/pastCareer.js).
function careerTotals(state) {
  const t = totals(Object.values(state.seasons || {})), past = state.pastCareer?.totals;
  if (past?.apps || past?.trophies) {
    for (const k of ['apps', 'goals', 'assists', 'trophies']) t[k] += past[k];
    t.seasons += state.pastCareer.clubs.reduce((n, c) => n + seasonsIn(c), 0);
    t.minutes = null; // la sauvegarde ne garde pas les minutes des saisons finies
  }
  return t;
}
const coversCareer = (state) => trackedFromStart(state) || Boolean(state.pastCareer?.whole);

function totals(seasons) {
  const t = { seasons: 0, apps: 0, goals: 0, assists: 0, minutes: 0, trophies: 0 };
  for (const s of seasons) {
    t.seasons++;
    t.apps += s.stats.apps; t.goals += s.stats.goals; t.assists += s.stats.assists; t.minutes += s.stats.minutes;
    t.trophies += s.trophies.length;
  }
  return t;
}

// La carrière est suivie depuis le début si le premier match en club a eu lieu pendant une saison archivée.
function trackedFromStart(state) {
  const debut = state.snapshot?.player?.history?.debuts?.find((d) => d.kind === 'club');
  const first = Object.values(state.seasons || {}).sort((a, b) => String(a.season).localeCompare(String(b.season)))[0];
  if (!debut || !first) return false;
  return String(first.season).includes(debut.date.slice(0, 4));
}

// Met l'archive à jour avec l'instantané ; renvoie les nouveautés à signaler aux journalistes.
// Une saison archivée avant le 2026-12-27 comptait 0 pour un match non noté (entré trop tard) : sa moyenne, recalculée.
function fixUnrated(x) {
  if (!x?.stats || !x.log?.some((m) => m.rating === 0) || x.log.length !== x.stats.apps) return;
  for (const m of x.log) if (m.rating === 0) m.rating = null;
  const notes = x.log.map((m) => m.rating).filter(Number.isFinite);
  x.stats.rated = notes.length;
  x.stats.avgRating = notes.length ? Math.round((notes.reduce((a, b) => a + b, 0) / notes.length) * 100) / 100 : null;
}

function archiveSeason(state, snapshot) {
  state.seasons ||= {};
  Object.values(state.seasons).forEach(fixUnrated);
  const before = totals(Object.values(state.seasons)), firstTime = !before.seasons;
  const previous = state.seasons[seasonKey(snapshot)];
  // Une saison remplacée par la suivante dans la sauvegarde est close.
  for (const s of Object.values(state.seasons)) if (s.season !== snapshot.season) s.complete = true;
  const current = summarize(snapshot);
  state.seasons[seasonKey(snapshot)] = current;
  state.pastCareer = pastCareer(state);
  const after = careerTotals(state);
  for (const k of ['apps', 'goals', 'assists']) before[k] += state.pastCareer?.totals[k] || 0;

  const news = { milestones: [], trophies: [] };
  const known = new Set((previous?.trophies || []).map((t) => t.competition));
  news.trophies = current.trophies.filter((t) => !known.has(t.competition));
  // À la première synchro d'une carrière déjà commencée, un palier franchi plus tôt n'est pas une nouvelle.
  if (trackedFromStart(state) || (coversCareer(state) && !firstTime)) {
    for (const [k, steps] of Object.entries(PALIERS)) {
      for (const n of steps) {
        if (before[k] < n && after[k] >= n) news.milestones.push(`${n}e ${LIBELLES[k]} en carrière`);
      }
    }
  }
  return news;
}

// Pour les rédacteurs : le parcours avant le suivi, chaque saison archivée et les totaux.
function careerFacts(state) {
  const seasons = Object.values(state.seasons || {})
    .sort((a, b) => String(a.season).localeCompare(String(b.season)))
    .map(({ byCompetition, log, ...s }) => s);
  return {
    before_tracking: state.snapshot?.player?.history || state.pastCareer ? { ...state.snapshot?.player?.history, ...pastFacts(state.pastCareer) } : null,
    seasons,
    totals: careerTotals(state),
    totals_cover_whole_career: coversCareer(state),
  };
}

module.exports = { archiveSeason, careerFacts, totals, careerTotals, coversCareer, trackedFromStart, matchLog };
