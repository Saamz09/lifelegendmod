'use strict';
// La course aux trophées de son championnat (idée d'un joueur, 2026-12-22) : meilleur joueur (note moyenne), meilleur buteur,
// meilleur passeur et meilleur gardien, au fil des journées. Aucune IA : les matchs de la sauvegarde, avec les mêmes
// règles que les trophées de fin de saison (src/world/awards.js) : le premier d'aujourd'hui serait celui de ce soir.
// Tout est recalculé à chaque synchro : une sauvegarde rechargée ne laisse pas de trace. Le monde en parle quand son
// joueur est dans la course : FACTS.award_race (règle 50), La Transversale, Kop et le compte du championnat.
const { completeRounds, raceRankings, SHAPE } = require('./awards');

const START = 5; // journées finies avant que le classement veuille dire quelque chose
const TOP = 5;
const TROPHIES = ['bestPlayer', 'topScorer', 'topAssists', 'bestKeeper'];
const VALUE = { bestPlayer: 'avg', bestKeeper: 'avg', topScorer: 'goals', topAssists: 'assists' };
const isAvg = (t) => VALUE[t] === 'avg';
const round2 = (x) => Math.round(x * 100) / 100;

// Est-il dans la course ? Dans les cinq premiers ou tout près du premier, avec un écart qui se rattrape dans les matchs
// qui restent : un but tous les trois matchs de plus que lui, ou un demi-point de mieux que sa moyenne.
function inContention(trophy, me, gap, left) {
  if (!me || !me.value || (me.rank > 5 && gap > (isAvg(trophy) ? 0.05 : 2))) return false;
  if (me.rank === 1) return true;
  return isAvg(trophy) ? gap <= Math.max(0.02, (0.6 * left) / (me.rated + left)) : gap <= Math.ceil(left / 3);
}

// La moyenne qu'il lui faut sur ses prochains matchs pour passer devant, si le premier ne bouge pas. null si c'est
// hors de portée (plus de 9 de moyenne) ou s'il ne reste rien à jouer.
function averageNeeded(me, leader, left) {
  const n = Math.min(5, left);
  if (!n || !me || !leader) return null;
  const avg = Math.ceil((((leader.value + 0.01) * (me.rated + n) - me.value * me.rated) / n) * 10 - 1e-6) / 10;
  return avg <= 9 ? { matches: n, avg: Math.max(avg, 0) } : null;
}

// Un trophée aujourd'hui : les premiers, sa place (les ex æquo la partagent), l'écart avec le premier, son avance (lead).
// first : il l'aurait si la saison finissait ce soir ; level : combien d'autres ont le même chiffre que lui.
const sharedRank = (list, key, i) => list.findIndex((a) => a[key] === list[i][key]) + 1;
function standing(trophy, list, { playerId, nameOf, left }) {
  const key = VALUE[trophy];
  const row = (a, i) => ({ rank: sharedRank(list, key, i), name: nameOf(a.id) || null, club: a.club, ref: a.ref, value: a[key], rated: a.rated, apps: a.apps, ...(a.id === playerId ? { me: true } : {}) });
  const at = list.findIndex((a) => a.id === playerId);
  const me = at >= 0 ? row(list[at], at) : null, first = list.length ? row(list[0], 0) : null, second = list.length > 1 ? row(list[1], 1) : null;
  const gap = me && first ? round2(first.value - me.value) : null;
  return {
    top: list.slice(0, TOP).map(row), of: list.length, me, gap, first: at === 0, level: me ? list.filter((a) => a[key] === me.value).length - 1 : 0,
    ...(at === 0 && second ? { lead: round2(me.value - second.value) } : {}),
    contention: inContention(trophy, me, gap, left),
    ...(isAvg(trophy) && at > 0 ? { chase: averageNeeded(me, first, left) } : {}),
  };
}

const rankIn = (list, id, key = 'avg') => { const i = list.findIndex((a) => a.id === id); return i >= 0 ? sharedRank(list, key, i) : null; };

// Sa place après chaque journée finie, dans l'ordre où elles se sont finies : les matchs d'après, comme s'ils étaient à jouer.
function pathOf(matches, playerId) {
  return completeRounds(matches).map(({ round, matches: ms }) => ({ round: round + 1, date: ms.map((m) => m.date).sort().at(-1) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.round - b.round).map((r, i) => {
      const lists = raceRankings(matches.map((m) => (m.played && m.date > r.date ? { ...m, played: false } : m)), { done: i + 1 });
      return { ...r, ...Object.fromEntries(TROPHIES.map((t) => [t, rankIn(lists[t], playerId, VALUE[t])])) };
    }).filter((r, i) => i >= 2);
}

// Ce qui a changé depuis la dernière synchro, ou null : il prend la tête, il la perd, il monte sur le podium, il revient
// à un but, ou il est encore dans la course à trois journées de la fin. Une seule nouvelle, la plus forte.
function newsOf(race, prev) {
  if (!race.started || race.over || (prev && race.done < prev.done)) return null;
  const quiet = prev?.told && race.left > 5 && race.done - prev.told.done < 2; // pas de tête prise et reprise à chaque match
  const found = [];
  race.order.forEach((t, i) => {
    const now = race.trophies[t], was = prev?.trophies?.[t] || null;
    if (!now?.me) return;
    const a = was?.me?.rank ?? null, b = now.me.rank;
    // Première synchro avec la course : s'il était déjà en tête la journée d'avant, rien de nouveau.
    const top = prev ? a === 1 : race.path.at(-2)?.[t] === 1, led = prev ? Boolean(was?.first) : top;
    const add = (kind, weight) => found.push({ kind, trophy: t, weight: weight - i });
    if (now.first && !led) add('lead', 100);
    else if (top && b > 1) add('lost', 90); // rejoint à égalité, il n'a rien perdu
    else if (!top && b === 1 && now.contention) add('level', 85);
    else if (now.contention && race.left > 0 && race.left <= 3 && !prev?.sprint) add('sprint', 80);
    else if (now.contention && b <= 3 && a !== null && a > 3) add('podium', 60);
    else if (now.contention && !isAvg(t) && now.gap <= 1 && was?.gap > 1) add('close', 50);
  });
  const best = found.sort((x, y) => y.weight - x.weight)[0];
  return best && !(quiet && best.kind !== 'sprint') ? { kind: best.kind, trophy: best.trophy } : null;
}

// La course, pour state.race. null sans championnat, ou avant le premier match joué.
// on : la date du jeu. La même sauvegarde relue garde la nouvelle du jour.
function awardRace(state, { matches, season, competition, playerId, nameOf, on = null }) {
  if (!matches.some((m) => m.played)) return null;
  const total = new Set(matches.map((m) => m.round)).size, done = completeRounds(matches).length;
  const key = `${competition}|${season}`, prev = state.race?.key === key ? state.race : null;
  const lists = raceRankings(matches);
  const mine = lists.everyone.find((a) => a.id === playerId) || null;
  const club = mine?.ref;
  const left = matches.filter((m) => !m.played && club !== undefined && (m.home.ref === club || m.away.ref === club)).length;
  const need = Math.ceil(total / 2), keeper = mine?.line === 'gk';
  const order = keeper ? ['bestKeeper', 'bestPlayer'] : ['bestPlayer', 'topScorer', 'topAssists'];
  const race = {
    key, on, league: competition, season, done, total, left, started: done >= Math.min(START, total), over: matches.every((m) => m.played), order,
    trophies: Object.fromEntries(TROPHIES.map((t) => [t, standing(t, lists[t], { playerId, nameOf, left })])),
    // Pour être meilleur joueur, il faut la moitié des journées avec au moins 45 minutes.
    rated: mine?.rated || 0, need, missing: Math.max(0, need - (mine?.rated || 0)),
    path: pathOf(matches, playerId),
  };
  const line = mine?.line, inLine = line ? lists.bestPlayer.filter((a) => a.line === line) : [];
  const place = inLine.findIndex((a) => a.id === playerId) + 1, slots = SHAPE.find(([l]) => l === line)?.[1] || 0;
  race.xi = place ? { line, rank: place, slots, in: place <= slots } : null;
  // Le trophée dont il est le plus près : celui qu'on montre d'abord.
  race.best = [...race.order].filter((t) => race.trophies[t].me).sort((a, b) => race.trophies[b].contention - race.trophies[a].contention || race.trophies[a].me.rank - race.trophies[b].me.rank)[0] || race.order[0];
  race.news = newsOf(race, prev) || (prev?.news && on && prev.on === on && prev.done === done ? prev.news : null);
  race.sprint = Boolean(prev?.sprint || (race.news && race.left <= 3));
  race.told = race.news && race.news !== prev?.news ? { done, kind: race.news.kind } : prev?.told || null;
  return race;
}

const NAMES = { bestPlayer: 'player of the season', topScorer: 'top scorer', topAssists: 'most assists', bestKeeper: 'goalkeeper of the season' };
const NEWS = {
  lead: (t) => `he is now first in the race for ${NAMES[t]}`, lost: (t) => `he has just lost first place in the race for ${NAMES[t]}`,
  level: (t) => `he has just drawn level with the leader in the race for ${NAMES[t]}`,
  podium: (t) => `he has just moved into the top three of the race for ${NAMES[t]}`, close: (t) => `he is now within one of the leader in the race for ${NAMES[t]}`,
  sprint: (t) => `the season is almost over and he is still in the race for ${NAMES[t]}`,
};
const UNIT = { bestPlayer: 'average_rating', bestKeeper: 'average_rating', topScorer: 'goals', topAssists: 'assists' };

// Ce que le monde en sait (FACTS.award_race) : seulement les trophées où il est dans la course. undefined sinon.
function raceFacts(race) {
  if (!race?.started || race.over) return undefined;
  const open = race.order.filter((t) => race.trophies[t].contention);
  if (!open.length && !race.news) return undefined;
  const shown = [...new Set([...(race.news ? [race.news.trophy] : []), ...open])];
  return {
    league: race.league, matchdays_played: `${race.done} of ${race.total}`, his_matches_left: race.left,
    races: shown.map((t) => {
      const s = race.trophies[t];
      return {
        award: NAMES[t], his_place: s.me?.rank, [`his_${UNIT[t]}`]: s.me?.value,
        ...(s.first ? { would_win_today: true, ahead_of_second_by: s.lead } : s.gap ? { behind_leader_by: s.gap } : { level_with_the_leader: true }), ...(s.level ? { level_with_other_players: s.level } : {}),
        standings: s.top.filter((r) => r.name).slice(0, 4).map((r) => ({ place: r.rank, player: r.name, club: r.club, [UNIT[t]]: r.value })),
      };
    }),
    ...(race.news ? { today: NEWS[race.news.kind](race.news.trophy) } : {}),
    decided: 'on the last matchday, by the numbers of the season: nobody has won anything yet',
  };
}

// La course fait-elle parler dans cette édition ? Quand il se passe quelque chose, sinon une édition sur `every`.
const raceInNews = (race, editions, every) => Boolean(race?.started && !race.over) && (Boolean(race.news) || (race.order.some((t) => race.trophies[t].contention) && editions % every === every - 1));

module.exports = { awardRace, raceFacts, raceInNews, averageNeeded, NAMES, TROPHIES };
