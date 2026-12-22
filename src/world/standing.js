'use strict';
// Sa stature, donnée à l'IA (retour d'un joueur, 2026-12-22 : « a young bench player should not be called the most feared
// player in Europe, and a legend should not be treated like a nobody »). Trois faits calculés par le code :
// - son niveau : le palier de son score de carrière (src/world/careerScore.js), relevé par sa valeur marchande quand le
//   jeu la donne (un joueur qui commence sa carrière dans LifeLegend déjà connu, à 60 M€, n'est pas un espoir) ;
// - jusqu'où son nom porte : la pression médiatique de sa situation (src/world/toneContext.js) ;
// - sa place dans l'équipe : ses titularisations sur les 5 derniers matchs de son club, blessures à part.
// Une règle des consignes (prompts.js : 48, et 16 pour La Transversale) dit au monde de s'y tenir.

const { toneContext } = require('./toneContext');

const LEVELS = [
  ['prospect', 'a prospect: few people know him outside his club'],
  ['professional', 'a professional among others: known by the fans of his club and those who follow his league'],
  ['established', 'an established player: respected in his league'],
  ['star', 'a star: one of the big names of his league'],
  ['superstar', 'a superstar: every football fan knows him'],
  ['legend', 'a legend of the game: his career is already history'],
];
// Valeur marchande (M€) à partir de laquelle il est au moins à ce niveau ; une légende ne s'achète pas.
const VALUE_FLOOR = [[90, 4], [40, 3], [15, 2], [5, 1]];
const LAST = 5, MIN_MATCHES = 3;

function roleOf(s) {
  const since = s.player?.history?.joinedClub || null;
  const list = (s.fixtures || []).filter((f) => f.played && (!since || f.date >= since)).slice(-LAST).filter((f) => !f.injured);
  if (list.length < MIN_MATCHES) return undefined;
  const starts = list.filter((f) => f.me?.starter && f.me.minutes > 0).length, on = list.filter((f) => f.me?.minutes > 0).length;
  const share = starts / list.length;
  const word = share >= 0.75 ? 'a regular starter' : share >= 0.4 ? 'in and out of the starting eleven' : on ? 'mostly a substitute' : 'not used by his coach';
  return `${word} (started ${starts} of his club's last ${list.length} matches${on > starts ? `, came on in ${on - starts}` : ''})`;
}

// { level, meaning, name_carries, team_role } ou undefined tant que le score de carrière n'existe pas (première synchro : 0).
function standingFacts(state, s) {
  if (!state || !s?.player) return undefined;
  const value = (s.player.profile?.marketValue || 0) / 1e6;
  const i = Math.max(state.careerScore?.tierIndex || 0, VALUE_FLOOR.find(([min]) => value >= min)?.[1] || 0);
  let market = 40;
  try { market = toneContext({ snapshot: s, state }).market; } catch { /* situation incomplète : portée moyenne */ }
  return {
    level: LEVELS[i][0],
    meaning: LEVELS[i][1],
    name_carries: market >= 75 ? 'well beyond his country' : market >= 50 ? 'in his country' : 'in his league, hardly beyond',
    team_role: roleOf(s),
  };
}

module.exports = { standingFacts, LEVELS };
