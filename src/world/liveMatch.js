'use strict';
// Kop pendant le match (demande d'un joueur, 2026-12-23), à partir du film du match (src/world/matchFilm.js).
// - livePosts : les comptes officiels des clubs suivent le match (onze, coup d'envoi, buts, mi-temps, changements, fin,
//   vote du joueur du match), sans IA.
// - liveSlots : des supporters réagissent au moment même ; leurs places dans le plan des posts (src/world/tribunePlan.js),
//   écrites dans la même requête que l'édition. Chacun ne connaît que ce qui s'est déjà passé (so_far).
// - spoils : le garde-fou, un post qui connaît la suite du match est écarté.
// - orderLive : après l'édition, tout est rangé dans l'ordre du match.
// Réglage « Kop les jours de match » : normal, ou énorme (le club adverse et plus de réactions).

const { clubAuthor } = require('./clubPosts');
const { postTexts } = require('./postTexts');
const { liveTexts } = require('./liveTexts');
const { scoreLabel } = require('./matchResult');
const { percentsOf } = require('./fanVote');
const { filmLines } = require('./matchFilm');
const { lineupCard } = require('./postCards');

const hash = (v) => { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const LINES = [['🧤', ['gardien']], ['🛡️', ['défenseur central', 'arrière latéral']], ['⚙️', ['milieu défensif', 'milieu central', 'milieu latéral', 'milieu offensif']], ['🎯', ['second attaquant', 'ailier', 'avant-centre']]];
const LINEUP_AT = -60;

// Le repère d'un post du match : m, le match ; at, les vraies minutes depuis le coup d'envoi ; k, le moment ; score.
const mark = (r, at, k, x = {}) => ({ m: r.id, at, k, ...(x.label ? { label: x.label } : {}), ...(x.score ? { score: x.score } : {}) });

// Les posts des comptes officiels : [{ key, author, text, weight, importance, live, poll? }], dans l'ordre du match.
function livePosts({ film, result: r, snapshot: s, handle = null, language = 'fr', huge = false }) {
  if (!film || !r) return [];
  const T = liveTexts(language), P = postTexts(language);
  const me = s.player.name, club = s.club.name;
  const side = r.venue === 'domicile' ? 'home' : 'away', opp = side === 'home' ? r.away : r.home;
  const mine = clubAuthor(s.club), theirs = clubAuthor({ name: opp });
  const tag = (n) => (n === me && handle ? `${n} (@${handle})` : n);
  const at = (score) => (score ? `\n\n${r.home} ${score[0]}-${score[1]} ${r.away}` : '');
  const out = [];
  const post = (key, author, text, live, { weight = 1, importance = 60, poll, media } = {}) => out.push({ key: `live|${r.id}|${key}`, author, text, live, weight, importance, ...(poll ? { poll } : {}), ...(media ? { media } : {}) });

  // Le onze, ligne par ligne ; lui, titulaire ou sur le banc (rien s'il n'est pas sur la feuille).
  const eleven = (r.clubLineup || []).filter((p) => p.starter && p.name);
  if (eleven.length >= 7) {
    const rows = LINES.map(([icon, pos]) => [icon, eleven.filter((p) => pos.includes(p.position)).map((p) => p.name)]).filter(([, l]) => l.length);
    const placed = rows.reduce((n, [, l]) => n + l.length, 0);
    const list = placed === eleven.length ? rows.map(([icon, l]) => `${icon} ${l.join(', ')}`).join('\n') : eleven.map((p) => p.name).join(', ');
    const him = r.me ? `\n\n${r.me.starter ? T.starts(tag(me)) : T.bench(tag(me))}` : '';
    post('lineup', mine, `${T.lineup(opp)}\n\n${list}${him}`, mark(r, LINEUP_AT, 'lineup'), { weight: 1.3, importance: 84, media: lineupCard(r, { team: club, caption: `${T.lineup(opp)}${him}` }) });
  }
  post('kickoff', mine, `${T.kickoff}\n\n${r.home} – ${r.away}${r.stadium ? `\n📍 ${r.stadium}` : ''}`, mark(r, 0, 'kickoff', { score: film.timed ? [0, 0] : null }), { importance: 40 });

  // Ses buts de la saison : le total de la sauvegarde compte déjà ce match.
  const myGoals = film.moments.filter((x) => x.k === 'goal' && x.name === me).length;
  let scored = 0;
  film.moments.forEach((x, i) => {
    const key = `${x.k}|${i}`, ours = x.side === side;
    if (x.k === 'goal') {
      if (ours) {
        const his = x.name === me;
        const total = his && s.stats?.total?.goals ? s.stats.total.goals - (myGoals - ++scored) : 0;
        const text = `${x.name ? T.goal(x.label, tag(x.name)) : T.goalNoName(x.label)}${x.assist ? `\n${T.assist(tag(x.assist))}` : ''}${at(x.score)}${total > 0 ? `\n\n${P.seasonGoal(total)}` : ''}`;
        post(key, mine, text, mark(r, x.at, 'goal', x), { weight: his ? 2.5 : 1.8, importance: his ? 98 : x.assist === me ? 97 : 88 });
      } else {
        post(key, mine, `${T.conceded(x.label, opp, x.name)}${at(x.score)}`, mark(r, x.at, 'goal', x), { weight: 0.6, importance: 72 });
      }
      if (huge && !ours) post(`${key}|opp`, theirs, `${x.name ? T.goal(x.label, x.name) : T.goalNoName(x.label)}${x.assist ? `\n${T.assist(x.assist)}` : ''}${at(x.score)}`, mark(r, x.at, 'goal', x), { weight: 1.4, importance: 70 });
    } else if (x.k === 'half' || x.k === 'extra') {
      post(key, mine, `${x.k === 'half' ? T.half : T.extra}${at(x.score)}`, mark(r, x.at, x.k, x), { importance: 66 });
      if (huge && x.k === 'half') post(`${key}|opp`, theirs, `${T.half}${at(x.score)}`, mark(r, x.at, x.k, x), { importance: 40 });
    } else if (x.k === 'sub' && ours) {
      const names = (l) => l.filter(Boolean).map(tag);
      const lines = [...names(x.in).map((n) => `⬆️ ${n}`), ...names(x.out).map((n) => `⬇️ ${n}`)];
      if (lines.length) post(key, mine, `${T.sub(x.label, x.in.length)}\n\n${lines.join('\n')}`, mark(r, x.at, 'sub', x), { importance: x.me ? 86 : 45, weight: x.me ? 1.4 : 0.7 });
    } else if (x.k === 'red') {
      post(key, mine, `${ours ? T.red(x.label, x.name && tag(x.name)) : T.redOpp(x.label, opp, x.name)}${at(x.score)}`, mark(r, x.at, 'red', x), { importance: x.me ? 97 : 80 });
    } else if (x.k === 'end' && huge) {
      post(`${key}|opp`, theirs, `${T.end}\n\n${r.home} ${scoreLabel(r, language)} ${r.away}`, mark(r, endOf(film), 'end', { score: r.score }), { importance: 60 });
    }
  });

  // Le vote du joueur du match, déjà dépouillé (comme celui du joueur du mois, src/world/fanVote.js) : les quatre
  // meilleures notes de son club, sa popularité à lui, un hasard stable.
  const rated = (r.clubLineup || []).filter((p) => p.name && p.minutes >= 20 && Number.isFinite(p.rating))
    .sort((a, b) => b.rating - a.rating || (b.goals + b.assists) - (a.goals + a.assists)).slice(0, 4);
  if (rated.length === 4) {
    const seed = hash(`${r.id}|vote`);
    const percents = percentsOf(rated.map((p, k) => Math.exp((p.rating * 1.6 + (p.goals || 0) * 1.4 + (p.assists || 0) * 0.8 + (p.name === me ? 0.4 : 0) + ((seed >>> (k * 5)) % 7) / 5) / 2)));
    const w = percents.indexOf(Math.max(...percents));
    post('vote', mine, T.vote(tag(rated[w].name), percents[w]), mark(r, endOf(film) + 9, 'after'), { weight: 1.2, importance: 78, poll: { options: rated.map((p) => p.name), percents, votes: 600 + (seed % 4200) } });
  }
  return out;
}
// La fin du match : le coup de sifflet final, ou le dernier tir au but.
const endOf = (film) => film.moments.at(-1).at;

// ---------- Les réactions des supporters, écrites par l'IA ----------
// Rend [{ who: 'fan'|'rival'|'pundit'|'meme', angle, live }] ; live.so_far dit tout ce que le compte sait à cet instant.
function liveSlots({ film, result: r, snapshot: s, handle = null, huge = false }) {
  if (!film || !r) return [];
  const me = s.player.name, him = handle ? `${me} (@${handle})` : me;
  const side = r.venue === 'domicile' ? 'home' : 'away', club = s.club.name, opp = side === 'home' ? r.away : r.home;
  const teams = { home: r.home, away: r.away }, match = `${r.home} – ${r.away}`;
  const lines = filmLines(film, teams);
  const at = (i, shift, k = film.moments[i].k) => {
    const x = film.moments[i];
    const score = x.score && film.timed ? x.score : null;
    return { ...mark(r, x.at + shift, k, { label: x.label, score }), match, moment: x.label || PLACE[x.k], ...(score ? { score_now: `${r.home} ${score[0]}-${score[1]} ${r.away}` } : {}), so_far: lines.slice(0, i + 1) };
  };
  const slots = [];
  const add = (rank, who, angle, live) => slots.push({ rank, who, angle, live });

  // Avant le match : le onze vient de tomber.
  const status = !r.me ? `${him} is not in the squad` : r.me.starter ? `${him} starts` : `${him} is on the bench`;
  const eleven = (r.clubLineup || []).filter((p) => p.starter && p.name).map((p) => p.name);
  const before = (who, angle, shift) => ({ ...mark(r, LINEUP_AT + shift, 'lineup'), match, moment: 'one hour before kick-off, the line-ups are out', so_far: [`starting XI of ${club}: ${eleven.join(', ')}`, status], who, angle });
  if (eleven.length >= 7) {
    const { who, angle, ...live } = before('fan', `the line-up of ${club} for ${match} has just come out: ${status}. His first reaction to the XI (happy, worried or puzzled)`, 3);
    add(1, who, angle, live);
    if (huge) { const { who: w2, angle: a2, ...l2 } = before('rival', `one hour before ${match}, he has just seen the line-ups: confident or mocking, from the ${opp} side`, 6); add(8, w2, a2, l2); }
  }
  const goals = film.moments.map((x, i) => ({ x, i })).filter(({ x }) => x.k === 'goal');
  // Un but : le sien d'abord, sinon le dernier de son club ; puis le dernier de l'adversaire ; tous (ou presque) en énorme.
  const goalSlot = (rank, { x, i }) => {
    const ours = x.side === side;
    add(rank, ours ? 'fan' : 'rival', ours
      ? `LIVE, seconds after this goal: ${lines[i]}. ${x.name === me ? `It is ${him} who scored: ` : x.assist === me ? `${him} gave the assist: ` : ''}pure joy or relief, typed in a hurry`
      : `LIVE, seconds after this goal of ${opp}: ${lines[i]}. A fan of ${opp} enjoys it`, at(i, 1));
  };
  const ours = goals.filter(({ x }) => x.side === side), theirs = goals.filter(({ x }) => x.side !== side);
  const best = ours.find(({ x }) => x.name === me) || ours.find(({ x }) => x.assist === me) || ours.at(-1);
  if (best) goalSlot(2, best);
  if (theirs.length) goalSlot(3, theirs.at(-1));
  if (huge) goals.filter((g) => g !== best && g !== theirs.at(-1)).slice(0, 3).forEach((g, k) => goalSlot(9 + k, g));
  const half = film.moments.findIndex((x) => x.k === 'half');
  if (film.timed && half >= 0) {
    add(4, 'fan', `LIVE at half-time of ${match}: happy or worried about the score at the break, and what he wants after it (the score and so_far only, no action of the match that is not there)`, at(half, 4));
    if (huge) add(7, 'pundit', `LIVE at half-time of ${match}: what this score would change in the table for both clubs, or what he expects of the second half; never how the teams played, which he cannot know`, at(half, 7));
  }
  if (huge) {
    const mine = film.moments.findIndex((x) => x.k === 'sub' && x.me);
    if (mine >= 0) {
      const on = film.moments[mine].in.includes(me);
      add(6, 'fan', `LIVE: ${lines[mine]}. ${him} has just ${on ? 'come on' : 'gone off'}: ${on ? 'what the fans expect from him now' : 'applause, or doubts about the change'}`, at(mine, 1));
    }
    const red = film.moments.findIndex((x) => x.k === 'red');
    if (red >= 0) add(5, 'meme', `LIVE: ${lines[red]}. A joke in the heat of the moment, never cruel`, at(red, 1));
  }
  // Le coup de sifflet final : la première réaction, à chaud.
  const last = film.moments.length - 1;
  const label = `${r.home} ${scoreLabel(r, 'en')} ${r.away}`;
  add(0, 'fan', `LIVE, the final whistle has just gone: ${label}. His very first words, before any analysis`, at(last, 2, 'end'));
  if (huge) add(10, 'rival', `LIVE, the final whistle has just gone: ${label}. The first words of a fan of ${opp}`, at(last, 4, 'end'));
  // Les plus importants d'abord s'il y en a trop, puis dans l'ordre du match.
  return slots.sort((a, b) => a.rank - b.rank).slice(0, huge ? 11 : 5).sort((a, b) => a.live.at - b.live.at).map(({ rank, ...x }) => x);
}
const PLACE = { kickoff: 'kick-off', half: 'half-time', extra: 'before extra time', end: 'the final whistle', pens: 'the end of the penalty shoot-out' };
// Ce que l'IA reçoit d'une place : sans les repères internes.
const liveForAi = (live) => (live ? { match: live.match, moment: live.moment, score_now: live.score_now, so_far: live.so_far } : undefined);
// Ce que le post garde.
const liveOfPost = (live) => (live ? mark({ id: live.m }, live.at, live.k, live) : undefined);

// ---------- Le garde-fou ----------
const SCORE = /(?<![\d-])(\d{1,2})\s?[-–:]\s?(\d{1,2})(?![\d-])/g; // « 2-1 » ; pas « 4-3-3 » ni une date
const MINUTE = /(?<!\d)(\d{1,3})(?:e|è|th|\.|º)?(?:\s?\+\s?(\d+))?\s?(?:['’′](?![\p{L}])|(?:e|è|ème|th|ste|st|nd|rd|de|\.|º|ª|-?я)?\s?(?:minute|minuto|minuut|мин\S*)(?![\p{L}]))/giu;
const word = (list) => new RegExp(`(?<![\\p{L}])(?:${list})(?![\\p{L}])`, 'iu');
const FINAL = word('score final|final score|full[- ]time|resultado final|marcador final|risultato finale|placar final|endstand|endergebnis|итогов\\p{L}+ сч[её]т\\p{L}*|tỷ số chung cuộc|eindstand|einduitslag');
const DRAW = word('(?:match )?nul|draw|empate|empatamos|pareggio|unentschieden|ничь\\p{L}+|hòa|gelijkspel|puntendeling');
// Ce que la sauvegarde ne dit pas d'un match : écrit dans un post, c'est inventé.
const UNSEEN = word('possession|posesión|possesso palla|posse de bola|ballbesitz|владени\\p{L}+ мячом|kiểm soát bóng|balbezit|domin\\p{L}+|доминир\\p{L}+');
const invents = (text) => UNSEEN.test(String(text || ''));
// Pendant le match, les comptes de chiffres et de paris parlent de tout le match (note, cote perdue) : pas sous ces posts.
const quietNow = (type, live) => !!live && !['lineup', 'end', 'after'].includes(live.k) && ['stats', 'betting'].includes(type);
// Vrai si le texte connaît la suite : un score que le match n'a eu qu'après ce moment, ou une minute plus tardive. Avant
// le match, un pronostic est permis (un score), pas une minute précise d'évènement.
function spoils(text, live, film) {
  if (!live || !film || live.k === 'end' || live.k === 'after') return false;
  const t = String(text || '');
  const past = film.moments.filter((x) => x.at <= live.at), later = film.moments.filter((x) => x.at > live.at);
  // La minute comme la frise l'écrit (« 90+2′ »), ou comptée d'un trait (« 92e »).
  const told = (x, n, plus) => x.label === `${n}${plus ? `+${plus}` : ''}′` || (!plus && Number(n) > 90 && x.minute === Number(n));
  for (const [, n, plus] of t.matchAll(MINUTE)) if (later.some((x) => told(x, n, plus)) && !past.some((x) => told(x, n, plus))) return true;
  if (live.k === 'lineup') return false;
  // « Le nul était écrit » sous un but qui donne l'avantage : la fin est déjà connue.
  const now2 = past.filter((x) => x.score).at(-1)?.score, end = film.moments.findLast((x) => x.k === 'end').score;
  if (FINAL.test(t) || (now2 && now2[0] !== now2[1] && end[0] === end[1] && DRAW.test(t))) return true;
  const key = (a, b) => `${a}-${b}`;
  const both = (x) => [key(x.score[0], x.score[1]), key(x.score[1], x.score[0])];
  const seen = new Set(past.filter((x) => x.score).flatMap(both));
  const future = new Set(later.filter((x) => x.score).flatMap(both).filter((k) => !seen.has(k)));
  return [...t.matchAll(SCORE)].some(([, a, b]) => future.has(key(Number(a), Number(b))));
}

// ---------- L'ordre ----------
// Les posts du match dans l'ordre du match, avant tout ce que la même synchro a publié ; les heures d'arrivée
// (createdAt) suivent le nouvel ordre. from : l'heure du début de la synchro.
function orderLive(feed, matchId, from) {
  const isNew = (p) => (p.createdAt || 0) >= from && !p.author?.isMe;
  const fresh = feed.filter(isNew);
  const live = fresh.filter((p) => p.live?.m === matchId);
  if (!live.length) return feed;
  const order = [...live.map((p, i) => [p, i]).sort((a, b) => a[0].live.at - b[0].live.at || a[1] - b[1]).map(([p]) => p), ...fresh.filter((p) => p.live?.m !== matchId)];
  const times = fresh.map((p) => p.createdAt).sort((a, b) => a - b);
  order.forEach((p, i) => { p.createdAt = times[i]; });
  let k = 0;
  return feed.map((p) => (isNew(p) ? null : p)).map((p) => p || order[k++]);
}

module.exports = { livePosts, liveSlots, liveForAi, liveOfPost, spoils, invents, quietNow, orderLive, endOf, mark };
