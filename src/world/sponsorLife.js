'use strict';
// La vie d'un contrat d'équipementier (src/world/sponsors.js), sans IA et sans rien inventer sur ses matchs :
// - ses objectifs de la saison, à sa mesure, comptés sur ses vrais matchs, avec une prime ;
// - sa fidélité : les crampons qu'il porte dans le jeu (src/save/playerBoots.js). Une autre marque : elle lui écrit, puis
//   bloque ses primes s'il continue ;
// - la fin du contrat : la marque prolonge s'il a été bon, sinon elle annonce qu'elle s'en va ;
// - ce que la marque dit de lui sur Kop.

const { slugHandle } = require('./mentions');

const days = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const round = (n, step) => Math.max(step, Math.round(n / step) * step);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// ---------- Ses objectifs ----------

const GOAL_MIN_DAYS = 60, MIN_LEFT = 5; // trop court ou trop peu de matchs : ils attendent la saison d'après
const MAIN = { GB: 'clean', DC: 'clean', DG: 'clean', DD: 'clean', MDC: 'involved', MC: 'involved', MG: 'involved', MD: 'involved', MOC: 'involved', AG: 'goals', AD: 'goals', SA: 'goals', AC: 'goals' };
const PRIOR = { goals: 0.3, involved: 0.35, clean: 0.28 }; // par match, tant qu'il a peu joué
const PRIOR_APPS = 6;
const PRIZE = { goals: 0.2, involved: 0.2, clean: 0.2, apps: 0.08 }; // part de sa somme par saison
const CLEAN_MIN = 60; // minutes jouées pour qu'un match sans but encaissé soit le sien

const played = (f) => Boolean(f.played && f.me && f.me.minutes !== 0);
const homeOf = (f, club) => (club?.ref != null && f.homeRef != null ? f.homeRef === club.ref : f.home === club?.name);
function cleanSheet(f, club) {
  if (!Array.isArray(f.score) || (f.me.minutes ?? 90) < CLEAN_MIN) return false;
  return f.score[homeOf(f, club) ? 1 : 0] === 0;
}
const COUNT = {
  goals: (f) => f.me.goals || 0,
  involved: (f) => (f.me.goals || 0) + (f.me.assists || 0),
  clean: (f, club) => (cleanSheet(f, club) ? 1 : 0),
  apps: () => 1,
};

// Deux objectifs jusqu'à by : ce qu'on attend de son poste, et jouer. Un peu au-dessus de son rythme, d'après ses matchs de
// la saison et ceux qui restent au calendrier. null quand il reste trop peu de temps.
function makeGoals(snapshot, fee, from, by) {
  if (!from || !by || days(from, by) < GOAL_MIN_DAYS) return null;
  const list = snapshot.fixtures || [], club = snapshot.club;
  const known = list.filter((f) => !f.played && f.date >= from && f.date <= by).length;
  const left = known >= MIN_LEFT ? known : Math.round(days(from, by) / 14);
  if (left < MIN_LEFT) return null;
  const clubPlayed = list.filter((f) => f.played).length, mine = list.filter(played);
  const share = clamp((mine.length + 3) / (clubPlayed + 4), 0.4, 0.95);
  const apps = left * share;
  const kind = MAIN[snapshot.player?.profile?.position] || 'involved';
  const sum = mine.reduce((n, f) => n + COUNT[kind](f, club), 0);
  const rate = clamp((sum + PRIOR[kind] * PRIOR_APPS) / (mine.length + PRIOR_APPS), kind === 'clean' ? 0.12 : 0.1, kind === 'clean' ? 0.6 : 1.1);
  const item = (k, target) => ({ kind: k, target, prize: round(fee * PRIZE[k], 100), n: 0, done: null });
  return { from, by, counted: [], items: [item(kind, Math.max(2, Math.ceil(apps * rate * 1.1))), item('apps', Math.max(3, Math.round(apps * 0.9)))] };
}

// Compte ses matchs depuis la dernière synchro. blocked : ils sont vus, mais ne rapportent rien. Rend les objectifs atteints.
function countGoals(deal, snapshot, blocked = false) {
  const g = deal.goals, reached = [];
  if (!g) return reached;
  for (const f of snapshot.fixtures || []) {
    if (!played(f) || f.date < g.from || f.date > g.by || g.counted.includes(f.id)) continue;
    g.counted.push(f.id);
    if (blocked) continue;
    for (const i of g.items) {
      i.n += COUNT[i.kind](f, snapshot.club);
      if (!i.done && i.n >= i.target) { i.done = f.date; deal.prizes = (deal.prizes || 0) + i.prize; reached.push(i); }
    }
  }
  return reached;
}

// ---------- Sa fidélité ----------

const GRACE_DAYS = 14, WARN_DAYS = 21;

// worn : la paire lue dans sa sauvegarde ({ id, brand, model }), null si on ne sait pas. Une paire inconnue ou jamais choisie
// ne lui est pas reprochée. Rend ce qui vient de changer : { kind: 'warn' | 'blocked' | 'back', other } ou null.
function loyaltyTick(deal, worn, snapshot) {
  const today = snapshot.gameDate;
  const l = deal.loyalty ||= { state: 'ok', on: today };
  if (!worn) return null;
  const other = worn.brand && worn.brand !== deal.brand ? worn.brand : null;
  if (!other) {
    if (l.state === 'ok') return null;
    const was = l.threadId;
    deal.loyalty = { state: 'ok', on: today };
    return worn.brand ? { kind: 'back', threadId: was } : null;
  }
  const since = (snapshot.fixtures || []).some((f) => played(f) && f.date > l.on);
  if (!since) return null;
  if (l.state === 'ok' && days(l.on, today) >= GRACE_DAYS) {
    Object.assign(l, { state: 'warned', on: today, by: addDays(today, WARN_DAYS), brand: other });
    return { kind: 'warn', other, by: l.by };
  }
  if (l.state === 'warned' && today >= l.by) {
    Object.assign(l, { state: 'blocked', on: today, brand: other });
    return { kind: 'blocked', other, threadId: l.threadId };
  }
  return null;
}

// ---------- La fin du contrat ----------

const RENEW_DAYS = 75, RENEW_MIN_DAYS = 7;
const renewTime = (deal, today) => { const left = days(today, deal.until); return left <= RENEW_DAYS && left >= RENEW_MIN_DAYS; };

// A-t-il été bon pour la marque ? Ses objectifs d'abord, sinon ses notes de la saison.
function deserves(deal, snapshot) {
  if (deal.loyalty?.state === 'blocked') return false;
  const main = deal.goals?.items?.[0], t = snapshot.stats?.total || {};
  if (main && (main.done || main.n >= main.target * 0.6)) return true;
  return (t.apps || 0) >= 8 && (t.avgRating || 0) >= 6.5;
}

// ---------- Kop ----------

const brandAccount = (brand) => ({ handle: `${slugHandle(brand)}_foot`, name: brand, type: 'brand', verified: true });

// Un grand match depuis la dernière synchro : le dernier, s'il y en a un. Rend 'hat', 'brace', 'big' ou null.
function bigMatch(results) {
  const r = (results || []).filter((x) => x.me).sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1);
  if (!r) return null;
  const goals = r.me.goals || 0, involved = goals + (r.me.assists || 0);
  return goals >= 3 ? 'hat' : goals === 2 ? 'brace' : involved >= 3 || (r.me.rating || 0) >= 8.5 ? 'big' : null;
}

module.exports = { makeGoals, countGoals, loyaltyTick, renewTime, deserves, brandAccount, bigMatch, GRACE_DAYS, WARN_DAYS };
