'use strict';
// Les images des posts de Kop (2026-12-27, l'idée d'un joueur : « des images que les utilisateurs kop peuvent poster ») :
// le score, le onze, le classement. Ici, seulement leurs chiffres, tirés de la sauvegarde ; l'interface les dessine
// (kopCardHtml, lifelegend/app.js). Ni photo ni IA. Un chiffre qui manque : pas d'image, le post reste en texte.
// - Comptes officiels : le onze et le score final de son club, le classement de son championnat. `caption` est le texte
//   montré à côté de l'image ; le texte entier reste dans le post, pour l'IA, la recherche et les tendances.
// - Autres comptes : deux images au plus par édition, sur les places du plan qui en parlent. L'IA est prévenue
//   (`picture`) pour que le texte aille avec ; `note` le rappelle quand on discute sous le post.

const POSITIONS = ['gardien', 'défenseur central', 'arrière latéral', 'milieu défensif', 'milieu central', 'milieu latéral', 'milieu offensif', 'second attaquant', 'ailier', 'avant-centre'];
const hash = (v) => { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const firstLines = (text) => String(text || '').split('\n\n')[0];

// Les buteurs d'une équipe : [[nom, « 42′, 90+2′ »]] avec le film, [[nom, « ×2 »]] sans lui.
function scorersOf(r, side, goals) {
  if (!goals) return (r.events?.[side]?.scorers || []).filter((x) => x.name).map((x) => [x.name, x.goals > 1 ? `×${x.goals}` : '']);
  const by = new Map();
  for (const g of goals) if (g.side === side) by.set(g.name || '', [...(by.get(g.name || '') || []), g.label]);
  return [...by].map(([name, labels]) => [name, labels.filter(Boolean).join(', ')]);
}

// Le score d'un match de son club : final, ou au moment `at` de son film (un but, la mi-temps).
function scoreCard(r, { film = null, at = null, caption = null } = {}) {
  const x = at === null ? null : film?.moments?.[at];
  const score = at === null ? r?.score : film?.timed ? x?.score : null;
  if (!Array.isArray(score)) return null;
  const goals = film?.timed ? film.moments.slice(0, at === null ? undefined : at + 1).filter((m) => m.k === 'goal') : null;
  return {
    kind: 'card', card: 'score', home: r.home, away: r.away, score: [...score], stage: !x ? 'end' : x.k === 'half' ? 'half' : 'live',
    ...(x?.label ? { label: x.label } : {}), ...(!x && r.pens ? { pens: r.pens } : !x && r.aet ? { aet: true } : {}),
    ...(r.competition ? { competition: r.competition } : {}), ...(r.round ? { round: r.round } : {}), ...(r.cupRound?.key ? { cup: r.cupRound.key } : {}),
    scorers: [scorersOf(r, 'home', goals), scorersOf(r, 'away', goals)], ...(caption ? { caption } : {}),
  };
}

// Le onze de départ : onze noms et onze postes connus, sinon rien.
function lineupCard(r, { team, caption = null }) {
  const xi = (r?.clubLineup || []).filter((p) => p.starter);
  const players = xi.map((p) => [p.name, POSITIONS.indexOf(p.position)]);
  if (players.length !== 11 || players.some(([name, pos]) => !name || pos < 0)) return null;
  return { kind: 'card', card: 'lineup', team, opponent: r.home === team ? r.away : r.home, players, ...(caption ? { caption } : {}) };
}

// Le classement : les cinq premiers, et son club avec ses voisins. rows : leagueTable (src/save/blReader.js).
function tableCard({ competition, rows, club, caption = null }) {
  const mine = (rows || []).findIndex((x) => x.team === club);
  if (mine < 0 || !rows[mine].p) return null;
  const keep = rows.filter((x, i) => i < 5 || Math.abs(i - mine) <= 1);
  return { kind: 'card', card: 'table', competition, round: rows[mine].p, club, rows: keep.map((x) => [rows.indexOf(x) + 1, x.team, x.p, x.gf - x.ga, x.pts]), ...(caption ? { caption } : {}) };
}

// Les images des autres comptes : le score affiché à la télé après un but ou à la pause, et le classement. Change le plan.
function addPictures(plan, { live = null, table = null }) {
  const alone = (s) => plan.filter((x) => x.handle.toLowerCase() === s.handle.toLowerCase()).length === 1;
  const give = (slot, card, picture) => { if (!slot || !card) return false; slot.card = { ...card, note: picture }; slot.picture = picture; return true; };
  if (live?.film?.timed) {
    const { film, result: r } = live;
    const show = (k) => {
      const slot = plan.find((s) => s.live?.k === k && s.type !== 'rival' && alone(s));
      const at = slot ? film.moments.findIndex((x) => x.k === k && (x.label || null) === (slot.live.label || null) && String(x.score) === String(slot.live.score)) : -1;
      const x = film.moments[at];
      return at >= 0 && give(slot, scoreCard(r, { film, at }), `the scoreboard on television ${k === 'half' ? 'at half-time' : `after this goal (${x.label || 'live'})`}: ${r.home} ${x.score[0]}-${x.score[1]} ${r.away}`);
    };
    const order = hash(r.id) % 2 ? ['goal', 'half'] : ['half', 'goal'];
    if (!show(order[0])) show(order[1]);
  }
  const race = plan.find((s) => s.about === 'table' && alone(s));
  if (race && table) give(race, table, `the league table of ${table.competition} after round ${table.round}: the first five and ${table.club}`);
  return plan;
}

// Ce que l'IA reçoit d'une place du plan : sans l'image elle-même ni les repères du code.
const slotForAi = ({ card, about, ...slot }) => slot;

module.exports = { scoreCard, lineupCard, tableCard, addPictures, slotForAi, firstLines, POSITIONS };
