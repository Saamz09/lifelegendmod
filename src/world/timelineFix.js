'use strict';
// Les minutes de but mal lues jusqu'à la 1.4.6 (vu par lui le 2026-12-26 : égalisation à la 97e, affichée à la 53e). Quand
// tous les buts de la 2e mi-temps d'un match tombaient dans le temps additionnel, LifeLegend oubliait d'ajouter les 45
// minutes de la 1re (src/save/blReader.js, corrigé). La chronologie est déjà archivée et le jeu a effacé son journal : ne
// sont réparés que les matchs où la feuille prouve l'erreur, un buteur ou un passeur « décisif » avant d'être entré.

const { minuteLabel } = require('./matchFilm');

const second = (g) => (Number.isInteger(g.period) ? g.period === 1 : g.minute > 45);
const labelOf = (g) => minuteLabel(g.minute, Number.isInteger(g.period) ? Math.min(g.period, 3) : g.minute <= 45 ? 0 : 1);

// Vrai si la chronologie de ce match a été lue sans la 1re mi-temps. m : le match de la sauvegarde.
function misread(goals, m, nameOf) {
  const late = goals.filter(second);
  if (!late.length || !late.every((g) => g.minute >= 45 && g.minute <= 60)) return false;
  const lineups = { home: m.homeLineup || [], away: m.awayLineup || [] };
  if (Math.max(0, ...[...lineups.home, ...lineups.away].map((e) => e.minutes || 0)) !== 90) return false;
  return late.some((g) => [g.scorer, g.assist].filter(Boolean).some((name) => {
    const side = lineups[g.side] || [], found = side.filter((e) => nameOf(e.playerId) === name);
    const e = found.length === 1 ? found[0] : null;
    if (!e || e.starter || !(e.minutes > 0) || (e.card && e.card !== 'yellow')) return false;
    const entry = 90 - e.minutes;
    // Sorti à cette minute-là : quelqu'un lui a laissé sa place, l'heure de son entrée est sûre (matchFilm.js, movesOf).
    return g.minute < entry && side.some((x) => x.starter && x.minutes === entry);
  }));
}

// Répare les chronologies archivées. Rend Map(match → Map(ancienne minute affichée → la bonne)).
function repairTimelines(state, matches, { idOf, sameMatch, nameOf }) {
  const out = new Map();
  for (const [id, goals] of Object.entries(state.timelines || {})) {
    if (!Array.isArray(goals)) continue;
    const m = matches.find((x) => x.played && (idOf(x) === id || sameMatch(idOf(x), id)));
    if (!m || !misread(goals, m, nameOf)) continue;
    const labels = new Map();
    state.timelines[id] = goals.map((g) => {
      if (!second(g)) return g;
      const fixed = { ...g, minute: g.minute + 45, period: 1 };
      labels.set(labelOf(g), labelOf(fixed));
      return fixed;
    });
    out.set(id, labels);
  }
  return out;
}

const momentOf = (film, live, label = live.label) => (['end', 'after'].includes(live.k) ? film.moments.at(-1)
  : film.moments.find((x) => x.k === live.k && x.label === label && (live.k !== 'goal' || !live.score || !x.score || String(x.score) === String(live.score))) || null);
const touched = (p) => p.likedByMe || p.repostedByMe || (p.replies || []).some((r) => r.author?.isMe);

// Les posts de Kop de ce match : la bonne minute sur ceux des clubs, et chacun à sa place dans le déroulé. Une réaction de
// supporter qui donne l'ancienne minute est retirée, sauf si le joueur y a répondu, l'a aimée ou repostée : la minute y est
// alors corrigée. before, after : le film d'avant et le bon.
function repairLivePosts(feed, id, labels, before, after) {
  if (!Array.isArray(feed) || !before || !after) return feed;
  const drop = new Set();
  for (const p of feed) {
    if (p?.live?.m !== id) continue;
    const old = momentOf(before, p.live), moved = p.live.k === 'goal' ? labels.get(p.live.label) : null;
    const now = old && momentOf(after, p.live, moved || p.live.label);
    if (!now) continue;
    if (moved) {
      const minute = p.live.label.replace(/\D.*$/, ''), said = new RegExp(`(?<!\\d)${minute}(?!\\d)`);
      if (p.official) p.text = p.text.replace(p.live.label, moved);
      else if (said.test(p.text)) { if (touched(p)) p.text = p.text.replace(said, moved.replace('′', '')); else drop.add(p); }
    }
    p.live = { ...p.live, at: now.at + (p.live.at - old.at), ...(moved ? { label: moved } : {}), ...(p.live.score && now.score ? { score: [...now.score] } : {}) };
  }
  const kept = feed.filter((p) => !drop.has(p));
  const spots = kept.map((p, i) => (p?.live?.m === id ? i : -1)).filter((i) => i >= 0);
  const posts = spots.map((i) => kept[i]), times = posts.map((p) => p.createdAt).sort((a, b) => a - b);
  posts.map((p, i) => [p, i]).sort((a, b) => a[0].live.at - b[0].live.at || a[1] - b[1]).forEach(([p], k) => { p.createdAt = times[k]; kept[spots[k]] = p; });
  return kept;
}

// ---------- Les textes déjà parus ----------
// « Juste après la pause » dans la phrase d'un but du temps additionnel : faux lui aussi, dans chaque langue.
const AFTER_BREAK = [
  [/(?:juste|peu|tout de suite|immédiatement|dès)\s+après\s+la\s+(?:pause|mi-temps|reprise)|dès\s+(?:la\s+reprise|le\s+retour\s+des\s+vestiaires)|au\s+retour\s+des\s+vestiaires/iu, 'dans le temps additionnel'],
  [/(?:just|right|straight|shortly|soon|immediately)\s+after\s+(?:the\s+)?(?:half[- ]?time|break|interval|restart)/iu, 'in stoppage time'],
  [/(?:justo|poco|nada\s+más)\s+(?:después\s+del|tras\s+el)\s+descanso/iu, 'en el tiempo añadido'],
  [/(?:subito|poco|appena)\s+dopo\s+(?:l[’']intervallo|la\s+pausa)/iu, 'nel recupero'],
  [/logo\s+(?:após|depois\s+d)o\s+intervalo/iu, 'nos acréscimos'],
  [/(?:kurz|direkt|gleich|unmittelbar)\s+nach\s+(?:der\s+(?:Pause|Halbzeit)|dem\s+(?:Seitenwechsel|Wiederanpfiff))/iu, 'in der Nachspielzeit'],
  [/(?:сразу|вскоре)\s+после\s+перерыва/iu, 'в компенсированное время'],
  [/ngay\s+sau\s+(?:giờ\s+nghỉ|hiệp\s+một)/iu, 'trong thời gian bù giờ'],
  [/(?:vlak|net|kort|direct|meteen|onmiddellijk)\s+na\s+(?:de\s+)?(?:rust|pauze|hervatting)/iu, 'in blessuretijd'],
];
const ordinal = (n) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const family = (n) => plain(n).split(/\s+/).at(-1);

// La phrase d'un but, avec sa vraie minute (47e → 92e). goals : [{ from, to, names }]. Rend le texte, changé ou non.
function rightMinutes(text, goals) {
  return String(text).replace(/[^.!?\n]+(?:\.(?=\s*(?:Minute|minute|perc))[^.!?\n]+)*[.!?]*/gu, (phrase) => {
    let out = phrase;
    for (const g of goals) {
      if (!g.names.some((n) => plain(phrase).includes(n))) continue;
      const at = new RegExp(`(?<![\\d+-])${g.from}(?=(?:e|è|ème|ste|de)(?![\\p{L}])|(?:th|st|nd|rd)(?![\\p{L}])|['’′]|[ºª]|-?[яйюе]|\\.\\s*Minute|\\s+min)|(?<=(?:minute|minuto|minuta|minuut|phút(?:\\s+thứ)?|минут\\p{L})\\s)${g.from}(?!\\d)`, 'giu');
      const next = out.replace(at, String(g.to)).replace(new RegExp(`(?<!\\d)${g.to}(?:th|st|nd|rd)(?![\\p{L}])`, 'gu'), `${g.to}${ordinal(g.to)}`);
      if (next === out) continue;
      out = next;
      for (const [said, right] of AFTER_BREAK) out = out.replace(said, right);
    }
    return out;
  });
}

// Les articles et les questions de presse écrits avec l'ancienne minute d'un but du temps additionnel. Reconnus sans
// risque : la phrase cite le buteur ou le passeur, et rien ne s'est passé dans ce match à la minute écrite. Rend le nombre
// de textes corrigés. Une seule passe par carrière (state.minuteTexts), avant l'édition du jour : les textes écrits depuis
// ont la vraie minute, et « buteur à la 47e contre Lens » peut y être vrai.
function repairTexts(state, { until }) {
  if (state.minuteTexts) return 0;
  state.minuteTexts = true;
  let n = 0;
  for (const [id, goals] of Object.entries(state.timelines || {})) {
    if (!Array.isArray(goals)) continue;
    const taken = new Set([...goals.map((g) => g.minute), ...(state.films?.[id]?.moments || []).map((x) => x.minute)]);
    const late = goals.filter((g) => g.period === 1 && g.minute > 90 && !taken.has(g.minute - 45))
      .map((g) => ({ from: g.minute - 45, to: g.minute, names: [g.scorer, g.assist].filter(Boolean).map(family).filter((x) => x.length > 2) }));
    if (!late.length) continue;
    const date = id.slice(0, 10), end = until(date);
    const near = (d) => !d || (d >= date && d <= end);
    const fix = (o, k) => { if (typeof o?.[k] !== 'string') return; const v = rightMinutes(o[k], late); if (v !== o[k]) { o[k] = v; n++; } };
    for (const e of state.editions || []) if (near(e.gameDate)) for (const a of [...(e.national || []), ...(e.local || [])]) for (const k of ['headline', 'dek', 'body']) fix(a, k);
    if (state.press && near(state.press.gameDate)) for (const q of state.press.questions || []) fix(q, 'question');
    for (const q of state.onRecord || []) if (near(q.gameDate || q.date)) fix(q, 'question');
  }
  return n;
}

module.exports = { misread, repairTimelines, repairLivePosts, rightMinutes, repairTexts };
