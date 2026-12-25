'use strict';
// Le film du match (demande d'un joueur, 2026-12-23) : la frise d'un match de son club, minute par minute, avec les
// seuls évènements de la sauvegarde. Aucune IA, rien d'inventé.
// - Buts : la chronologie du jeu (dernier match seulement, archivée à chaque synchro). Sans elle, pas de minute.
// - Changements : les minutes jouées de la feuille de match. Un titulaire sorti a joué jusqu'à sa minute de sortie, un
//   remplaçant a joué de son entrée à la fin (vérifié sur de vraies sauvegardes : chaque sortie a son entrée).
// - Cartons rouges : les minutes jouées s'arrêtent à l'expulsion. Les jaunes n'ont pas de minute.
// - Occasions et fautes : le jeu ne les garde pas, le film n'en parle pas.

const SENT_OFF = new Set(['red', 'second_yellow']);
const PHASE_END = [45, 90, 105, 120];
// Vraies minutes écoulées depuis le coup d'envoi au début de chaque période (mi-temps de 15 minutes, pauses comprises).
const PHASE_SHIFT = [0, 17, 23, 25];

const phaseOfGoal = (g) => (Number.isInteger(g.period) && g.period >= 0 && g.period <= 3 ? g.period : g.minute <= 45 ? 0 : g.minute <= 90 ? 1 : g.minute <= 105 ? 2 : 3);
// Une entrée ou une sortie à la 45e minute se fait à la pause : elle ouvre la période suivante.
const phaseOfMinute = (min, length) => (min < 45 ? 0 : min < 90 || length === 90 ? 1 : min < 105 ? 2 : 3);
// « 27′ », « 45+2′ », « 90+4′ ».
const minuteLabel = (min, phase) => (min > PHASE_END[phase] ? `${PHASE_END[phase]}+${min - PHASE_END[phase]}′` : `${min}′`);

// Les entrées et les sorties d'une équipe, groupées par minute, et ses expulsés.
// Rend { subs: [{ minute, in, out }], reds: [{ name, minute|null, second }], loose: [noms entrés sans minute sûre] }.
function movesOf(lineup, length, nameOf) {
  const name = (e) => nameOf(e.playerId) || null;
  const red = (e) => SENT_OFF.has(e.card);
  const at = new Map();
  const slot = (min) => { if (!at.has(min)) at.set(min, { minute: min, in: [], out: [] }); return at.get(min); };
  for (const e of lineup) if (e.starter && !red(e) && e.minutes < length) slot(e.minutes).out.push(name(e));
  const loose = [];
  for (const e of lineup) {
    if (e.starter || !(e.minutes > 0) || red(e)) continue;
    // Personne n'est sorti à cette minute : ce remplaçant est lui-même ressorti, sa minute d'entrée n'est pas sûre.
    const s = at.get(length - e.minutes);
    if (s) s.in.push(name(e)); else loose.push(name(e));
  }
  // Un remplaçant expulsé : son entrée est la seule sortie restée sans remplaçant, sinon on ne sait pas.
  const alone = [...at.values()].filter((s) => !s.in.length);
  const reds = [];
  for (const e of lineup.filter(red)) {
    const second = e.card === 'second_yellow';
    if (e.starter) { reds.push({ name: name(e), minute: e.minutes, second }); continue; }
    const s = alone.length === 1 && !loose.length && lineup.filter((x) => red(x) && !x.starter).length === 1 ? alone[0] : null;
    if (s) s.in.push(name(e)); else loose.push(name(e));
    reds.push({ name: name(e), minute: s ? s.minute + e.minutes : null, second });
  }
  return { subs: [...at.values()], reds, loose };
}

// m : le match brut de la sauvegarde (blReader) ; goals : sa chronologie ([{ minute, period?, side, scorer, assist,
// distance_m }]) ou null ; me : son nom. Rend null si le match n'est pas joué ou n'a pas de feuille.
// timed : tous les buts ont leur minute et font bien le score (un but contre son camp mal attribué, un journal
// incomplet : non). Sans cela, ni score en cours de match, ni score à la mi-temps, ni minute de but.
function matchFilm(m, { goals = null, nameOf = () => null, me = null } = {}) {
  if (!m?.played || !Array.isArray(m.score) || !m.homeLineup?.length || !m.awayLineup?.length) return null;
  const longest = Math.max(...[...m.homeLineup, ...m.awayLineup].map((e) => e.minutes || 0));
  const length = longest === 120 ? 120 : 90;
  const clean = longest === 90 || longest === 120; // sinon les minutes jouées ne disent pas quand on est entré
  const list = goals || [];
  const timed = ['home', 'away'].every((side, k) => list.filter((g) => g.side === side).length === m.score[k]);

  const rows = [];
  const push = (phase, minute, rank, data) => rows.push({ phase, minute, rank, data });
  if (timed) for (const g of list) {
    const phase = phaseOfGoal(g);
    push(phase, g.minute, 1, { k: 'goal', side: g.side, name: g.scorer || null, assist: g.assist || null, ...(g.distance_m ? { distance: g.distance_m } : {}) });
  }
  const loose = { in: [], reds: [], booked: [] };
  [['home', m.homeLineup], ['away', m.awayLineup]].forEach(([side, lineup]) => {
    for (const e of lineup) if (e.card === 'yellow') loose.booked.push({ side, name: nameOf(e.playerId) || null });
    if (!clean) return;
    const x = movesOf(lineup, length, nameOf);
    for (const s of x.subs) push(phaseOfMinute(s.minute, length), s.minute, 2, { k: 'sub', side, in: s.in, out: s.out });
    for (const r of x.reds) {
      if (r.minute === null) loose.reds.push({ side, name: r.name, second: r.second });
      else push(phaseOfMinute(Math.max(0, r.minute - 1), length), r.minute, 0, { k: 'red', side, name: r.name, second: r.second });
    }
    for (const n of x.loose) loose.in.push({ side, name: n });
  });
  rows.sort((a, b) => a.phase - b.phase || a.minute - b.minute || a.rank - b.rank);

  // Le film : coup d'envoi, évènements, pauses, coup de sifflet final. at : vraies minutes depuis le coup d'envoi.
  const moments = [{ k: 'kickoff', at: 0, ...(timed ? { score: [0, 0] } : {}) }];
  const score = [0, 0];
  let last = 0, phase = 0;
  const step = (at) => { last = Math.max(last + 1, at); return last; };
  const pause = (upTo) => {
    for (; phase < upTo; phase++) {
      if (phase === 0) moments.push({ k: 'half', at: step(48), ...(timed ? { score: [...score] } : {}) });
      if (phase === 1) moments.push({ k: 'extra', at: step(113), ...(timed ? { score: [...score] } : {}) });
    }
  };
  for (const r of rows) {
    pause(r.phase);
    if (r.data.k === 'goal') score[r.data.side === 'home' ? 0 : 1]++;
    // Deux évènements à la même minute gardent la même heure ; l'ordre est celui de la liste.
    last = Math.max(last, r.minute + PHASE_SHIFT[r.phase]);
    const mine = me && (r.data.name === me || r.data.assist === me || r.data.in?.includes(me) || r.data.out?.includes(me));
    moments.push({ ...r.data, minute: r.minute, label: minuteLabel(r.minute, r.phase), at: last, ...(timed ? { score: [...score] } : {}), ...(mine ? { me: true } : {}) });
  }
  pause(length === 120 || m.aet ? 2 : 1);
  moments.push({ k: 'end', at: step(length === 120 ? 148 : m.aet ? 148 : 110), score: [...m.score], ...(m.aet || length === 120 ? { aet: true } : {}) });
  if (m.pens) moments.push({ k: 'pens', at: step(last + 14), score: [...m.pens] });

  // Les buteurs et les passeurs quand les minutes manquent.
  const totals = (key) => (timed ? [] : ['home', 'away'].flatMap((side, k) => (k ? m.awayLineup : m.homeLineup).filter((e) => e[key]).map((e) => ({ side, name: nameOf(e.playerId) || null, [key]: e[key] }))));
  const scorers = totals('goals'), assisters = totals('assists');
  const extra = Object.fromEntries(Object.entries(loose).filter(([, v]) => v.length));
  return { timed, length, moments, ...(scorers.length ? { scorers } : {}), ...(assisters.length ? { assisters } : {}), ...extra };
}

// ---------- Pour l'IA ----------
const PHASE_NAMES = { kickoff: 'kick-off', half: 'half-time', extra: 'extra time begins', end: 'full time', pens: 'penalty shoot-out' };
const name = (n) => n || 'a player (name unknown)';
// Une ligne par évènement, en anglais, avec le score du moment quand il est sûr. upTo : seulement jusqu'à ce moment.
function filmLines(film, { home, away }, upTo = Infinity) {
  const teams = { home, away };
  const sc = (x) => (x.score ? ` ${x.score[0]}-${x.score[1]}` : '');
  return film.moments.filter((x, i) => i <= upTo).map((x) => {
    if (x.k === 'goal') return `${x.label} goal for ${teams[x.side]}: ${name(x.name)}${x.assist ? `, assist ${x.assist}` : ''},${sc(x)}`;
    if (x.k === 'sub') return `${x.label} ${teams[x.side]}: ${x.in.length ? `on ${x.in.map(name).join(', ')}` : ''}${x.in.length && x.out.length ? '; ' : ''}${x.out.length ? `off ${x.out.map(name).join(', ')}` : ''}`;
    if (x.k === 'red') return `${x.label} red card${x.second ? ' (second yellow)' : ''} for ${teams[x.side]}: ${name(x.name)}`;
    return `${PHASE_NAMES[x.k]}${x.k === 'kickoff' ? '' : sc(x)}`;
  });
}

module.exports = { matchFilm, filmLines, minuteLabel, movesOf };
