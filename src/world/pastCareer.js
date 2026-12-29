'use strict';
// Sa carrière d'avant LifeLegend (demande de deux joueurs, 2026-12-25). La sauvegarde efface les matchs des saisons finies
// mais garde un relevé par club : années, matchs, buts, passes, note moyenne, titres (readCareerRecord, src/save/blReader.js).
// Ce que LifeLegend n'a pas suivi (avant son arrivée, ou pendant une longue pause sans synchro) = ce relevé moins les
// saisons archivées. Aucun détail par saison n'existe : on n'en invente pas. Rangé dans state.pastCareer à chaque synchro (archiveSeason).

const yearOf = (season, end = false) => Number(end ? String(season).slice(-4) : String(season).slice(0, 4)) || null;
const yearsLabel = (x) => (!x.from ? '' : x.until && x.until !== x.from ? `${x.from}-${x.until}` : String(x.from));

// La note moyenne de ce qui reste une fois retirés les matchs suivis (sum : somme des notes du relevé). null si incohérent.
function restRating(row, tracked) {
  const n = row.rated - tracked.rated;
  if (!row.ratingSum || n < 1) return null;
  const avg = (row.ratingSum - tracked.ratingSum) / n;
  return avg >= 3 && avg <= 10 ? Math.round(avg * 100) / 100 : null;
}

const MISSED = 5; // moins de matchs que ça dans un club suivi : une synchro oubliée, pas une période à montrer
function pastCareer(state) {
  const p = state?.snapshot?.player, rec = p?.record;
  // Un instantané d'une ancienne version n'a pas de relevé : on garde ce qui était déjà connu.
  if (!rec?.clubs) return state?.pastCareer || null;
  const seasons = Object.entries(state.seasons || {}).map(([key, x]) => ({ ...x, ref: Number(key.split('|')[1]) }));
  const clubs = [];
  // Un club peut avoir deux relevés (parti, puis revenu) : les saisons suivies se retirent du plus récent d'abord.
  const left = new Map();
  for (const row of [...rec.clubs].reverse()) {
    if (!left.has(row.ref)) {
      const mine = seasons.filter((x) => x.ref === row.ref || x.club === row.club);
      const t = { apps: 0, goals: 0, assists: 0, rated: 0, ratingSum: 0, titles: mine.flatMap((x) => (x.trophies || []).map((c) => c.competition)), first: mine.map((x) => String(x.season)).sort()[0] || null };
      for (const x of mine) {
        const s = x.stats || {};
        t.apps += s.apps || 0; t.goals += s.goals || 0; t.assists += s.assists || 0;
        if (Number.isFinite(s.avgRating)) { const n = s.rated ?? s.apps ?? 0; t.rated += n; t.ratingSum += s.avgRating * n; }
      }
      left.set(row.ref, t);
    }
    const t = left.get(row.ref), used = {};
    const avgRating = restRating(row, t);
    for (const k of ['apps', 'goals', 'assists']) { used[k] = Math.min(t[k], row[k]); t[k] -= used[k]; }
    t.rated = 0; t.ratingSum = 0;
    const titles = (row.titles || []).filter((x) => { const i = t.titles.indexOf(x.competition); if (i >= 0) t.titles.splice(i, 1); return i < 0; });
    const apps = row.apps - used.apps;
    if (!titles.length && apps < (t.first ? MISSED : 1)) continue;
    // Jusqu'à son départ, ou jusqu'à la première saison suivie là-bas (sauf si elle est la première au club : une pause).
    const start = t.first ? yearOf(t.first) - (t.first.includes('-') ? 0 : 1) : null;
    const until = Math.max(row.from, Math.min(...[row.to, start >= row.from ? start : null, yearOf(state.snapshot.gameDate)].filter(Boolean)));
    clubs.unshift({ club: row.club, ref: row.ref, from: row.from, until, apps, goals: row.goals - used.goals, assists: row.assists - used.assists, avgRating, titles });
  }
  // En sélection : une saison compte une fois, même avec deux clubs.
  const seen = {};
  for (const x of seasons) if (x.national) for (const k of ['apps', 'goals', 'assists']) seen[`${x.season}|${k}`] = Math.max(seen[`${x.season}|${k}`] || 0, x.national.stats?.[k] || 0);
  const known = (k) => Object.entries(seen).reduce((n, [key, v]) => n + (key.endsWith(`|${k}`) ? v : 0), 0);
  const nt = rec.national;
  const national = nt ? { name: nt.club, from: nt.from, apps: Math.max(0, nt.apps - known('apps')), goals: Math.max(0, nt.goals - known('goals')), assists: Math.max(0, nt.assists - known('assists')) } : null;
  // Les récompenses de fin de saison : le jeu ne garde que la dernière ; LifeLegend retient celles des saisons non suivies.
  const followed = new Set(seasons.map((x) => yearOf(x.season, true)));
  const awards = new Map((state.pastCareer?.awards || []).map((a) => [`${a.competition}|${a.year}`, a]));
  for (const a of rec.awards || []) if (!followed.has(a.year)) awards.set(`${a.competition}|${a.year}`, a);
  const add = (k) => clubs.reduce((n, c) => n + c[k], 0);
  return {
    clubs,
    national: national?.apps ? national : null,
    awards: [...awards.values()].filter((a) => !followed.has(a.year)).sort((a, b) => a.year - b.year),
    totals: { apps: add('apps'), goals: add('goals'), assists: add('assists'), trophies: clubs.reduce((n, c) => n + c.titles.length, 0) },
    // Un vrai joueur (son id n'a pas le bit haut des joueurs créés) a joué avant la partie : ce relevé n'est pas toute sa carrière.
    whole: !(p.id > 0 && p.id < 0x80000000) && state.playerKind !== 'real',
  };
}

const hasPast = (past) => Boolean(past && (past.clubs.length || past.national || past.awards.length));
// Son passé dans un club précis (ou rien).
function pastAt(state, club) {
  const rows = (state?.pastCareer?.clubs || []).filter((c) => c.club === club);
  return { apps: rows.reduce((n, c) => n + c.apps, 0), goals: rows.reduce((n, c) => n + c.goals, 0), assists: rows.reduce((n, c) => n + c.assists, 0), titles: rows.flatMap((c) => c.titles) };
}
// Saisons jouées sur un relevé qui n'en donne que les années : 2026-2027 fait une saison d'août à mai, ou deux années
// civiles. Le nombre de matchs tranche (30 par saison), sans jamais dépasser les années.
const seasonsIn = (c) => (c.apps < 5 ? 0 : Math.max(1, Math.min(c.until - c.from + 1, Math.round(c.apps / 30))));

// Pour les rédacteurs (FACTS.career.before_tracking).
const AWARD_EN = { bestPlayer: 'best player', topScorer: 'top scorer', topAssists: 'top assister', xi: 'team of the season' };
function pastFacts(past) {
  if (!hasPast(past)) return {};
  return {
    clubs: past.clubs.map((c) => ({ club: c.club, years: yearsLabel(c), matches: c.apps, goals: c.goals, assists: c.assists, ...(c.avgRating ? { average_rating: c.avgRating } : {}), ...(c.titles.length ? { titles_won: c.titles.map((t) => t.competition) } : {}) })),
    ...(past.national ? { national_team: { team: past.national.name, caps: past.national.apps, goals: past.national.goals, assists: past.national.assists } } : {}),
    ...(past.awards.length ? { season_awards: past.awards.map((a) => ({ competition: a.competition, year: a.year, won: a.won.map((k) => AWARD_EN[k]), ...(a.goals ? { goals: a.goals } : {}), ...(a.assists ? { assists: a.assists } : {}) })) } : {}),
    note: 'exact totals per club read in the game, for the matches that FACTS.career.seasons does not have. The game keeps nothing per season for them: never give the numbers, the matches or the exact year of a title of one of those seasons.',
  };
}

module.exports = { pastCareer, pastFacts, pastAt, hasPast, yearsLabel, seasonsIn };
