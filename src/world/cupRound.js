'use strict';
// Le tour d'une coupe (rapport d'un joueur, 2026-12-25 : son club est en finale, « partout dans l'app » il est en
// demi-finale). La sauvegarde range un numéro de journée dans chaque match ; pour une coupe, c'est un code : 53 la
// finale, 52 les demi-finales, 51 les quarts, 46 à 50 les tours d'avant (54 : le match pour la 3e place). LifeLegend
// l'envoyait tel quel (« round: 53 » pour une demi-finale) et l'IA devinait le tour. Vérifié le 2026-12-25 sur 303
// passages d'un tour au suivant dans une vraie sauvegarde : 302 fois, ceux qui jouent un tour ont gagné celui d'avant.
const { winnerOf, shootoutWinner, scoreLabel } = require('./matchResult');

const FIRST_CODE = 46, FINAL = 53, THIRD = 54;
const NOT_DRAWN = 0xFFFFFFFF; // l'équipe d'un tour à venir, pas encore connue
const NAMED = { 51: 'quarter', 52: 'semi', 53: 'final' };
const BY_TIES = { 1: 'final', 2: 'semi', 4: 'quarter', 8: 'r16', 16: 'r32', 32: 'r64' };
const MAX_TIES = { quarter: 4, semi: 2, final: 1 };
// Les mots donnés à l'IA (elle écrit ensuite dans la langue du joueur).
const WORDS = { final: 'final', semi: 'semi-final', quarter: 'quarter-final', r16: 'round of 16', r32: 'round of 32', r64: 'round of 64', third: 'third-place match' };

const drawn = (m) => m.home.ref !== NOT_DRAWN && m.away.ref !== NOT_DRAWN;
const pairOf = (m) => [m.home.ref, m.away.ref].sort((a, b) => a - b).join('-');

// Le nombre de confrontations d'un tour. need : le nombre d'équipes que le tour suivant attend ; un tour ne peut pas
// avoir plus de confrontations, donc plus de matchs que ça veut dire aller et retour.
function tiesOf(ms, need) {
  if (ms.every(drawn)) return new Set(ms.map(pairOf)).size;
  return ms.length > need ? ms.length / 2 : ms.length;
}

// Le tour de chaque match de coupe : Map(match → { key, n, of, leg, legs }). key est null quand rien ne permet de nommer
// le tour (tours préliminaires, barrage isolé, supercoupe) : on ne le nomme alors nulle part. Un match de championnat
// n'y est pas, même dans un championnat de plus de 46 journées.
function cupRounds(matches) {
  const byComp = new Map();
  for (const m of matches) {
    if (!byComp.has(m.competitionId)) byComp.set(m.competitionId, new Map());
    const rounds = byComp.get(m.competitionId);
    if (!rounds.has(m.round)) rounds.set(m.round, []);
    rounds.get(m.round).push(m);
  }
  const out = new Map();
  for (const rounds of byComp.values()) {
    const codes = [...rounds.keys()].sort((a, b) => a - b);
    if (codes[0] < FIRST_CODE || codes.at(-1) > THIRD) continue;
    const main = codes.filter((c) => c !== THIRD);
    const names = new Map(codes.map((c) => [c, null]));
    if (main.length > 1) {
      if (rounds.has(THIRD)) names.set(THIRD, 'third');
      // De la finale vers les premiers tours : chaque tour a deux fois plus de confrontations que le suivant.
      let need = 1;
      for (const c of [...main].reverse()) {
        const ms = rounds.get(c);
        const ties = c === FINAL && !ms.every(drawn) && ms.length === 2 && ms[0].date !== ms[1].date ? 1 : tiesOf(ms, need);
        // Un code connu garde son nom, même si un match n'est pas encore au calendrier.
        const key = NAMED[c] ? (ties <= MAX_TIES[NAMED[c]] ? NAMED[c] : null) : ties === need ? BY_TIES[need] || null : null;
        if (!key) break;
        names.set(c, key);
        need = 2 * Number(Object.keys(BY_TIES).find((n) => BY_TIES[n] === key));
      }
    }
    codes.forEach((c, i) => {
      const legs = new Map();
      for (const m of [...rounds.get(c)].sort((a, b) => a.date.localeCompare(b.date))) {
        const k = drawn(m) ? pairOf(m) : null;
        const same = k ? legs.get(k) || legs.set(k, []).get(k) : null;
        same?.push(m);
        out.set(m, { key: names.get(c), code: c, n: i + 1, of: codes.length, leg: same ? same.length : null });
      }
      for (const same of legs.values()) for (const m of same) { const r = out.get(m); r.legs = same.length; if (same.length < 2) r.leg = null; }
    });
  }
  return out;
}

// Qui passe : le cumul, puis la séance de tirs au but du dernier match, sinon null (à égalité sans séance).
function tieWinner(ms, ref) {
  let mine = 0, theirs = 0;
  for (const m of ms) { const home = m.home.ref === ref; mine += m.score[home ? 0 : 1]; theirs += m.score[home ? 1 : 0]; }
  if (mine !== theirs) return mine > theirs;
  const last = ms.at(-1), w = shootoutWinner(last) || (ms.length === 1 ? winnerOf(last) : null);
  return w ? (w === 'home') === (last.home.ref === ref) : null;
}

// Où en est une équipe dans chaque coupe qu'elle joue, en clair pour l'IA : [{ competition, now, last_tie, next_tie }].
function cupRuns(matches, rounds, ref, nameOf = (id, m) => m.competition) {
  const byComp = new Map();
  for (const m of matches) {
    const r = rounds.get(m);
    if (!r || r.of < 2 || r.code === THIRD) continue;
    if (!byComp.has(m.competitionId)) byComp.set(m.competitionId, []);
    byComp.get(m.competitionId).push(m);
  }
  const out = [];
  for (const [id, all] of byComp) {
    const own = all.filter((m) => m.home.ref === ref || m.away.ref === ref).sort((a, b) => a.date.localeCompare(b.date));
    if (!own.length) continue;
    const word = (code) => WORDS[rounds.get(all.find((m) => rounds.get(m).code === code)).key] || null;
    const at = (code) => own.filter((m) => rounds.get(m).code === code);
    const label = (m) => `${m.home.name || 'opponent not known yet'} ${m.played ? scoreLabel(m, 'en') : '–'} ${m.away.name || 'opponent not known yet'} (${m.date})`;
    const codes = [...new Set(own.map((m) => rounds.get(m).code))].sort((a, b) => a - b);
    const done = codes.filter((c) => at(c).every((m) => m.played)), coming = codes.find((c) => !at(c).every((m) => m.played));
    const last = done.at(-1);
    const later = last === undefined ? undefined : [...new Set(all.map((m) => rounds.get(m).code))].sort((a, b) => a - b).find((c) => c > last);
    // Il est déjà placé au tour d'après : il est passé, quel que soit le calcul (buts à l'extérieur…).
    const won = last === undefined ? null : coming !== undefined ? true : tieWinner(at(last), ref);
    const name = (code) => word(code) || 'next round (its name is not known: do not name it)';
    let now;
    if (coming !== undefined) {
      const played = at(coming).filter((m) => m.played).length;
      now = word(coming) ? `${played ? 'playing' : last === undefined ? 'starts in' : 'through to'} the ${word(coming)}${played ? ' (first leg played)' : ''}` : `still in it, ${played ? 'first leg played' : 'next tie to come'} (the name of this round is not known: do not name it)`;
    } else if (last === FINAL) now = won === null ? 'final played' : won ? 'WON THE CUP' : 'lost the final (runner-up)';
    else if (won === null) now = 'last tie level: who went through is not known';
    else if (won) now = later === undefined ? 'still in it' : `through to the ${name(later)}`;
    else now = word(last) ? `out of it, beaten in the ${word(last)}` : 'out of it';
    const next = coming !== undefined ? coming : won && last !== FINAL ? later : undefined;
    const nextMs = next === undefined ? [] : coming !== undefined ? at(coming).filter((m) => !m.played) : all.filter((m) => rounds.get(m).code === next);
    out.push({
      competition: nameOf(id, all[0]),
      now,
      last_tie: last === undefined ? null : { round: word(last), result: won === null ? 'level' : won ? 'won' : 'lost', matches: at(last).map(label) },
      next_tie: nextMs.length ? { round: word(next), date: nextMs.map((m) => m.date).sort()[0], ...(coming !== undefined ? { matches: nextMs.map(label) } : { opponent: 'not known yet' }) } : null,
    });
  }
  return out;
}

module.exports = { cupRounds, cupRuns, WORDS };
