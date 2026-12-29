'use strict';
// Contrats d'équipementier, sans IA : quand ses matchs le justifient, une marque du jeu (src/save/boots.js) lui écrit dans Mails,
// directement ou par son agent. Il accepte, refuse, ou demande à son agent de négocier une fois. Parfois deux marques écrivent en
// même temps (offer et rival) : il peut faire jouer la concurrence, une fois par marque. Un contrat à la fois ; les primes se
// comptent d'après ses matchs. Objectifs, fidélité, prolongation : src/world/sponsorLife.js. Sous contrat, il choisit sa paire
// parmi les modèles de la marque, et peut la faire mettre dans le jeu (src/save/playerBoots.js).

const { LOCALES } = require('./postTexts');
const { sponsorTexts } = require('./sponsorTexts');
const { splitBrand } = require('../save/boots');
const { dealTexts } = require('./sponsorDealTexts');
const { makeGoals, countGoals, loyaltyTick, renewTime, deserves, brandAccount, bigMatch } = require('./sponsorLife');

const OFFER_DAYS = 30, COOLDOWN_DAYS = 60, BRAND_PAUSE_DAYS = 365;
const MIN_APPS = 3, MIN_RATING = 6, MIN_INVOLVED = 2;
const RISING = 100000, STAR = 1000000; // abonnés sur Kop
const RATES = { starter: [0.04, 0.08], rising: [0.08, 0.14], star: [0.12, 0.2] };
const MIN_FEE = 5000;
const DUEL = { starter: 45, rising: 70, star: 90 }; // chances sur 100 qu'une deuxième marque écrive en même temps
const SHORT_DAYS = 120; // une saison presque finie ne compte pas : le contrat va jusqu'à la suivante
// Les interlocuteurs sont inventés : ils ne parlent qu'au nom de ce contrat de fiction.
const PEOPLE = ['Clara Weiss', 'Marco Ferri', 'Elena Duarte', 'Tom Hartley', 'Inès Moreau', 'Jonas Keller', 'Sofia Marin', 'Daniel Reyes'];

const days = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function hash(str) { let h = 7; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
const round = (n, step) => Math.max(step, Math.round(n / step) * step);

function ensureSponsor(state) {
  if (!state.sponsor) state.sponsor = { offer: null, deal: null, history: [], news: null, closedOn: null };
  return state.sponsor;
}
// Ses offres ouvertes : une, ou deux marques en concurrence. next : la prolongation signée, qui attend la fin du contrat.
const openOffers = (sp) => [sp.offer, sp.rival].filter(Boolean);

// Ses matchs attirent-ils une marque ?
function eligible(snapshot) {
  const t = snapshot.stats?.total;
  return Boolean(t && t.apps >= MIN_APPS && (t.avgRating >= MIN_RATING || (t.goals || 0) + (t.assists || 0) >= MIN_INVOLVED));
}
const tierOf = (followers) => (followers >= STAR ? 'star' : followers >= RISING ? 'rising' : 'starter');

// Les marques à sa portée. Pas de liste de marques ici : c'est la table du jeu qui les donne, les plus représentées étant les plus
// grandes. Une marque qu'il a refusée, ou qui n'a pas voulu prolonger, attend un an.
function brandPool(catalog, tier, history, today) {
  const count = new Map();
  for (const b of catalog) count.set(b.brand, (count.get(b.brand) || 0) + 1);
  const ranked = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a.localeCompare(b));
  const pause = new Set(history.filter((h) => (h.status === 'declined' || h.left) && days(h.on, today) < BRAND_PAUSE_DAYS).map((h) => h.brand));
  const open = ranked.filter((b) => !pause.has(b));
  const pool = (tier === 'star' ? ranked.slice(0, 3) : tier === 'rising' ? ranked.slice(1, 5) : ranked.slice(2)).filter((b) => !pause.has(b));
  return pool.length ? pool : open;
}

// Fin de contrat : le 30 juin de la dernière saison.
function seasonEnd(today, seasons) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  return `${(m >= 7 ? y + 1 : y) + seasons - 1}-06-30`;
}

// second : l'offre d'une première marque, le même jour ; une autre marque, un autre interlocuteur.
function makeOffer(state, snapshot, catalog, newId, hasAgent, second = null) {
  const today = snapshot.gameDate, sp = state.sponsor;
  const tier = tierOf(state.profile?.followers || 0);
  const pool = brandPool(catalog, tier, sp.history, today).filter((b) => b !== second?.brand);
  if (!pool.length) return null;
  const key = `${state.careerId || snapshot.player?.id}|${today}${second ? '|2' : ''}`;
  const people = PEOPLE.filter((p) => p !== second?.person);
  const brand = pool[hash(`${key}|marque`) % pool.length];
  // Parmi ses modèles les plus récents (les plus grands numéros).
  const own = catalog.filter((b) => b.brand === brand);
  const models = own.map((b) => b.id).sort((a, b) => a - b);
  const recent = models.slice(Math.floor(models.length / 2));
  const bootId = recent[hash(`${key}|modèle`) % recent.length];
  const [lo, hi] = RATES[tier];
  const rate = lo + ((hash(`${key}|montant`) % 100) / 100) * (hi - lo);
  const salary = snapshot.player?.salary || 0;
  const fee = round(Math.max(MIN_FEE, salary * rate), 500);
  const seasons = tier === 'starter' ? 1 + (hash(`${key}|durée`) % 2) : 2 + (hash(`${key}|durée`) % 2);
  const until = seasonEnd(today, seasons + (days(today, seasonEnd(today, 1)) < SHORT_DAYS ? 1 : 0));
  // Les grandes marques passent par l'agent ; les autres, parfois.
  const viaAgent = hasAgent && (tier !== 'starter' || hash(`${key}|voie`) % 3 === 0);
  return {
    id: newId(), brand, bootId, model: own.find((b) => b.id === bootId)?.model || null, photo: null, logo: null, person: people[hash(`${key}|contact`) % people.length], via: viaAgent ? 'agent' : 'direct',
    tier, fee, bonus: round(fee * 0.03, 50), seasons, until, on: today, expires: addDays(today, OFFER_DAYS), status: 'open', negotiated: false, threadId: null,
    goals: makeGoals(snapshot, fee, today, goalsEnd(today, until)),
  };
}
// Les objectifs vont jusqu'à la fin de la saison ; signés à la toute fin, jusqu'à la suivante.
function goalsEnd(today, until) {
  const by = seasonEnd(today, 1);
  const end = days(today, by) < SHORT_DAYS ? seasonEnd(today, 2) : by;
  return end < until ? end : until;
}
// La marque monte : ses primes et ses objectifs suivent.
function raiseTo(offer, fee) {
  for (const i of offer.goals?.items || []) i.prize = round((i.prize * fee) / offer.fee, 100);
  offer.fee = fee;
  offer.bonus = round(fee * 0.03, 50);
}

// Ce que les mails ont besoin de savoir, mis en forme dans la langue du joueur.
function vars(offer, snapshot, state, language, more = {}) {
  const locale = LOCALES[language] || LOCALES.fr;
  const money = (n) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n)} €`;
  const date = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/\s*г\.$/, '');
  const unit = dealTexts(language).unit, items = offer.goals?.items || [];
  return {
    first: String(state.profile?.displayName || snapshot.player?.name || '').trim().split(/\s+/)[0], club: snapshot.club?.name || '', brand: offer.brand, person: offer.person,
    agent: state.agent?.name || '', fee: money(offer.fee), bonus: money(offer.bonus), until: date(offer.until), deadline: date(offer.expires || offer.until),
    name: String(state.profile?.displayName || snapshot.player?.name || '').trim(), handle: String(state.profile?.handle || '').replace(/^@/, ''),
    list: items.map((i) => `• ${unit[i.kind](i.target)}${language === 'fr' ? ' ' : ''}: ${money(i.prize)}`).join('\n'),
    ...(more.by ? { by: date(more.by) } : offer.goals ? { by: date(offer.goals.by) } : {}), ...(more.other ? { other: more.other } : {}),
    ...(more.reached ? { goal: more.reached.map((i) => unit[i.kind](i.target)).join(' + '), prize: money(more.reached.reduce((n, i) => n + i.prize, 0)) } : {}),
  };
}
const threadOf = (state, id) => (state.mail || []).find((m) => m.id === id);
function say(state, offer, text, gameDate, unread = false) {
  const t = threadOf(state, offer.threadId);
  if (!t) return;
  t.messages.push({ who: 'them', body: text, gameDate });
  if (unread) t.unread = true;
}
// Une offre se ferme ; s'il en reste une autre, elle devient la seule.
function closeOffer(sp, offer, status, on) {
  sp.history.push({ id: offer.id, brand: offer.brand, model: offer.model || null, status, on, bootId: offer.bootId, fee: offer.fee, person: offer.person, photo: offer.photo, logo: offer.logo, threadId: offer.threadId, bonus: offer.bonus, until: offer.until, via: offer.via, seasons: offer.seasons, expires: offer.expires, tier: offer.tier, negotiated: offer.negotiated, ...(offer.kind ? { kind: offer.kind } : {}) });
  const left = openOffers(sp).filter((o) => o !== offer);
  sp.offer = left[0] || null;
  sp.rival = left[1] || null;
  sp.closedOn = on;
}
// Un mail de la marque, dans un nouveau fil, signé de son interlocuteur.
const brandMail = (deal, snapshot, newId, text, v) => ({ id: newId(), from: deal.person, role: 'sponsor', org: deal.brand, club: snapshot.club?.name, subject: text.subject(v), unread: true, closed: false, messages: [{ who: 'them', body: text.body(v), gameDate: snapshot.gameDate }] });

// Les carrières commencées avant le 2026-12-27 ont pu garder un modèle entier à la place de la marque (splitBrand,
// src/save/boots.js) : le contrat, l'historique, leurs mails et l'argent de LifeStyle retrouvent la marque. Rend le nombre
// de contrats réparés.
function repairBrands(state, catalog = []) {
  const sp = state.sponsor;
  if (!sp) return 0;
  const names = catalog.map((b) => (b.model ? `${b.brand} ${b.model}` : b.brand));
  const renamed = new Map();
  let n = 0;
  for (const o of [...openOffers(sp), sp.deal, sp.next, ...(sp.history || [])].filter(Boolean)) {
    const old = o.brand, { brand, model } = splitBrand(old, names);
    // La marque seule : son modèle, si la table le connaît maintenant.
    if (!model) { const known = catalog.find((b) => b.id === o.bootId && b.brand === old); if (known?.model && !o.model) o.model = known.model; continue; }
    renamed.set(old, brand);
    Object.assign(o, { brand, model });
    const mail = threadOf(state, o.threadId);
    if (mail) {
      const fix = (text) => String(text ?? '').split(old).join(brand);
      if (mail.org) mail.org = fix(mail.org);
      mail.subject = fix(mail.subject);
      for (const m of mail.messages || []) if (m.who === 'them') m.body = fix(m.body);
    }
    n++;
  }
  if (!n) return 0;
  if (sp.news && renamed.has(sp.news.brand)) sp.news.brand = renamed.get(sp.news.brand);
  const line = (l) => { if (l && renamed.has(l.brand)) l.brand = renamed.get(l.brand); };
  const ls = state.lifestyle;
  if (ls) {
    (ls.ledger || []).forEach(line);
    for (const s of ls.seasons || []) [...(s.money?.income || []), ...(s.money?.spent || [])].forEach(line);
    for (const [key, b] of Object.entries(ls.season?.by || {})) {
      if (!renamed.has(b.brand)) continue;
      line(b);
      const to = `${b.kind}:${b.brand}`, there = ls.season.by[to];
      delete ls.season.by[key];
      ls.season.by[to] = there ? { ...there, amount: there.amount + b.amount } : b;
    }
  }
  return n;
}

// Sous contrat, sa paire : un modèle de sa marque, et d'elle seule. Rend le contrat.
function chooseBoots(state, bootId, catalog) {
  const deal = state?.sponsor?.deal;
  if (!deal) throw new Error('Tu n’as pas de contrat d’équipementier en cours.');
  const boot = catalog.find((b) => b.id === bootId && b.brand === deal.brand);
  if (!boot) throw new Error('Cette paire n’est pas de ta marque.');
  Object.assign(deal, { bootId: boot.id, model: boot.model || null });
  return deal;
}

// La paire lue dans sa sauvegarde, avec sa marque quand la table la connaît ; null si elle est introuvable.
function wornBoots(snapshot, catalog) {
  const id = snapshot?.player?.boots;
  if (id == null) return null;
  const b = catalog.find((x) => x.id === id);
  return { id, brand: b?.brand || null, model: b?.model || null };
}
const playedIds = (snapshot, from) => (snapshot.fixtures || []).filter((f) => f.played && f.date >= from).map((f) => f.id);

// Un contrat en cours : sa fidélité, ses primes, ses objectifs, puis la prolongation quand la fin approche. Les mails vont
// dans out.mails, les posts de la marque sur Kop dans out.posts.
function dealTick(state, snapshot, { language, newId, worn, results, out }) {
  const sp = state.sponsor, deal = sp.deal, today = snapshot.gameDate, D = dealTexts(language);
  const mail = (text, more) => { const m = brandMail(deal, snapshot, newId, text, vars(deal, snapshot, state, language, more)); out.mails.push(m); return m; };
  const post = (kind, more, weight, importance) => out.posts.push({ author: brandAccount(deal.brand), text: D.post[kind](vars(deal, snapshot, state, language, more)), weight, importance });
  const change = loyaltyTick(deal, worn, snapshot);
  // Ce qu'il a joué avant que la marque bloque compte encore.
  const blocked = deal.loyalty.state === 'blocked' && change?.kind !== 'blocked';
  for (const f of snapshot.fixtures || []) {
    const n = f.played && f.me ? (f.me.goals || 0) + (f.me.assists || 0) : 0;
    if (n > 0 && f.date >= deal.since && f.date <= deal.until && !deal.counted.includes(f.id)) { deal.counted.push(f.id); if (!blocked) deal.contributions += n; }
  }
  const reached = countGoals(deal, snapshot, blocked);
  if (reached.length) {
    mail(D.done, { reached });
    post('done', { reached }, 2, 88);
    sp.news = { kind: 'objective_reached', brand: deal.brand, objective: reached.map((i) => dealTexts('en').unit[i.kind](i.target)).join(' and ') };
  }
  if (change?.kind === 'warn') deal.loyalty.threadId = mail(D.warn, { other: change.other, by: change.by }).id;
  else if (change) say(state, { threadId: change.threadId }, D[change.kind](vars(deal, snapshot, state, language, { other: change.other })), today, true);
  const big = !blocked && bigMatch((results || []).filter((r) => r.date >= deal.since));
  if (big) post(big, {}, big === 'big' ? 1.5 : 2.5, 80);
  if (today >= deal.until) return;
  if (!deal.goals || today > deal.goals.by) {
    const goals = makeGoals(snapshot, deal.fee, today, goalsEnd(today, deal.until));
    if (goals) { deal.goals = { ...goals, counted: playedIds(snapshot, today) }; mail(D.fresh); }
  }
  if (!deal.asked && !sp.next && !openOffers(sp).length && renewTime(deal, today)) {
    deal.asked = today;
    if (!deserves(deal, snapshot)) { deal.left = true; mail(D.leaving); return; }
    sp.offer = makeRenewal(state, snapshot, deal, newId);
    const m = brandMail(sp.offer, snapshot, newId, D.renewal, vars(sp.offer, snapshot, state, language));
    m.sponsorOffer = sp.offer.id;
    sp.offer.threadId = m.id;
    out.mails.push(m);
  }
}

// La marque veut continuer : au moins 10 % de plus, davantage si son salaire et sa notoriété ont grandi depuis.
function makeRenewal(state, snapshot, deal, newId) {
  const today = snapshot.gameDate, tier = tierOf(state.profile?.followers || 0), id = newId();
  const [lo, hi] = RATES[tier];
  const market = (snapshot.player?.salary || 0) * ((lo + hi) / 2);
  const fee = round(Math.min(Math.max(deal.fee * 1.1, market), deal.fee * 2.5), 500);
  const seasons = tier === 'starter' ? 1 : 2, last = addDays(deal.until, -1), month = addDays(today, OFFER_DAYS);
  return {
    id, kind: 'renewal', brand: deal.brand, bootId: deal.bootId, model: deal.model || null, photo: deal.photo, logo: deal.logo, person: deal.person, via: 'direct', tier, fee, bonus: round(fee * 0.03, 50),
    seasons, until: seasonEnd(addDays(deal.until, 1), seasons), on: today, expires: month < last ? month : last, status: 'open', negotiated: false, threadId: null, goals: null,
  };
}

// À chaque synchro : la vie du contrat, sa fin, et une ou deux offres si le moment s'y prête. results : ses nouveaux matchs.
// Rend { mail, offer, rival, mails, posts } : l'offre et son mail (rival : ceux de la deuxième marque), dont il reste à
// préparer les images ; les autres mails ; les posts de la marque.
function sponsorTick(state, snapshot, { language = 'fr', newId, catalog = [], results = [] }) {
  const out = { mail: null, offer: null, rival: null, mails: [], posts: [] };
  const sp = ensureSponsor(state), today = snapshot.gameDate, L = sponsorTexts(language);
  const life = { language, newId, worn: wornBoots(snapshot, catalog), results, out };
  if (sp.deal) dealTick(state, snapshot, life);
  out.posts = out.posts.slice(0, 1); // la marque ne publie qu'une fois par synchro
  for (const o of openOffers(sp)) {
    if (today < o.expires) continue;
    say(state, o, L.lapsed[o.via](vars(o, snapshot, state, language)), today, true);
    closeOffer(sp, o, 'lapsed', today);
  }
  const deal = sp.deal;
  if (deal && today >= deal.until) {
    if (sp.next) {
      // Prolongé : le nouveau contrat prend la suite le jour même, avec la paire qu'il a choisie.
      sp.history.push({ ...deal, status: 'ended', renewed: true, on: deal.until });
      sp.deal = { ...sp.next, bootId: deal.bootId, model: deal.model, photo: deal.photo, logo: deal.logo, status: 'signed', since: deal.until, contributions: 0, counted: [...deal.counted], prizes: 0, loyalty: deal.loyalty, goals: null };
      sp.next = null;
      dealTick(state, snapshot, { ...life, results: [] });
    } else {
      say(state, deal, L.ended[deal.via](vars(deal, snapshot, state, language)), today, true);
      sp.history.push({ ...deal, status: 'ended', on: today });
      sp.deal = null;
      sp.closedOn = today;
      sp.news = { kind: 'ended', brand: deal.brand };
    }
  }
  if (sp.deal || sp.offer || !catalog.length || !eligible(snapshot) || (sp.closedOn && days(sp.closedOn, today) < COOLDOWN_DAYS)) return out;
  const hasAgent = Boolean(state.agent?.name);
  const offer = makeOffer(state, snapshot, catalog, newId, hasAgent);
  if (!offer) return out;
  const duel = hash(`${offer.brand}|${today}|duel`) % 100 < DUEL[offer.tier];
  const rival = duel ? makeOffer(state, snapshot, catalog, newId, hasAgent, offer) : null;
  sp.offer = offer;
  sp.rival = rival;
  out.offer = offer;
  out.mail = offerMail(state, snapshot, offer, rival, { language, newId });
  if (rival) out.rival = { offer: rival, mail: offerMail(state, snapshot, rival, offer, { language, newId }) };
  return out;
}

// Le mail d'une offre : les conditions, puis ses objectifs, puis l'autre marque s'il y en a une.
function offerMail(state, snapshot, offer, other, { language, newId }) {
  const L = sponsorTexts(language), D = dealTexts(language), v = vars(offer, snapshot, state, language, other ? { other: other.brand } : {});
  const via = offer.via === 'agent';
  const parts = L[offer.via](v).split('\n\n');
  parts.splice(3, 0, ...[offer.goals && D.goals(v), other && D.rival[offer.via](v)].filter(Boolean));
  const mail = { id: newId(), from: via ? state.agent.name : offer.person, role: via ? 'agent' : 'sponsor', org: offer.brand, club: snapshot.club?.name, subject: L.subject(v), unread: true, closed: false,
    sponsorOffer: offer.id, messages: [{ who: 'them', body: parts.join('\n\n'), gameDate: snapshot.gameDate }] };
  offer.threadId = mail.id;
  return mail;
}

// Sa réponse dans Mails. Ses boutons ne lui font rien dire : c'est l'autre qui répond. id : l'offre visée quand il y en a deux.
function answerSponsor(state, choice, { language = 'fr', gameDate, id = null }) {
  const sp = ensureSponsor(state), offer = id ? openOffers(sp).find((o) => o.id === id) : sp.offer;
  if (!offer || offer.status !== 'open') throw new Error('Cette offre n’attend plus de réponse.');
  if (!['accept', 'decline', 'negotiate', 'raise'].includes(choice)) throw new Error('Réponse inconnue.');
  const L = sponsorTexts(language), D = dealTexts(language), snapshot = state.snapshot || {};
  const other = openOffers(sp).find((o) => o !== offer) || null;
  if (choice === 'negotiate') {
    if (offer.negotiated) throw new Error('Ton agent a déjà négocié cette offre.');
    if (!state.agent?.name) throw new Error('Tu n’as pas d’agent pour négocier.');
    offer.negotiated = true;
    // Une fois sur deux ou un peu plus, la marque monte de 10 à 20 %.
    const up = hash(`${offer.id}|négo`) % 100 < 60;
    if (up) raiseTo(offer, round(offer.fee * (1.1 + ((hash(`${offer.id}|gain`) % 11) / 100)), 500));
    say(state, offer, L[up ? 'up' : 'no'][offer.via](vars(offer, snapshot, state, language)), gameDate);
    return offer;
  }
  if (choice === 'raise') {
    if (!other) throw new Error('Il n’y a pas d’autre marque en concurrence.');
    if (offer.raised) throw new Error('Tu as déjà fait jouer la concurrence avec cette marque.');
    offer.raised = true;
    // La marque monte (6 fois sur 10), reste sur son offre, ou se retire (environ 1 fois sur 7).
    const luck = hash(`${offer.id}|enchère`) % 100, answer = luck < 60 ? 'up' : luck < 86 ? 'no' : 'left';
    if (answer === 'up') raiseTo(offer, Math.max(offer.fee + 500, round(Math.min(Math.max(offer.fee * 1.1, other.fee * 1.05), offer.fee * 1.4), 500)));
    say(state, offer, D.raised[answer][offer.via](vars(offer, snapshot, state, language, { other: other.brand })), gameDate);
    if (answer === 'left') closeOffer(sp, offer, 'withdrawn', gameDate);
    return answer === 'left' ? null : offer;
  }
  if (choice === 'decline') {
    say(state, offer, L.declined[offer.via](vars(offer, snapshot, state, language)), gameDate);
    closeOffer(sp, offer, 'declined', gameDate);
    return null;
  }
  if (offer.kind === 'renewal') {
    if (!sp.deal) throw new Error('Cette offre n’attend plus de réponse.');
    say(state, offer, D.renewed(vars(offer, snapshot, state, language)), gameDate);
    sp.next = { ...offer, status: 'signed' };
    sp.offer = null;
    sp.news = { kind: 'renewed', brand: offer.brand, until: offer.until };
    return sp.next;
  }
  say(state, offer, L.accepted[offer.via](vars(offer, snapshot, state, language)), gameDate);
  if (other) {
    say(state, other, D.lost[other.via](vars(other, snapshot, state, language, { other: offer.brand })), gameDate, true);
    closeOffer(sp, other, 'passed', gameDate);
  }
  // Les matchs déjà joués ce jour-là l'ont été avant la signature.
  const before = playedIds(snapshot, gameDate);
  sp.deal = { ...offer, status: 'signed', since: gameDate, contributions: 0, counted: before, prizes: 0, loyalty: { state: 'ok', on: gameDate }, goals: offer.goals ? { ...offer.goals, from: gameDate, counted: [...before] } : null };
  sp.offer = null;
  sp.news = { kind: 'signed', brand: offer.brand, until: offer.until };
  return sp.deal;
}

// Ce que la marque publie sur Kop quand il vient de signer (deal) ou de prolonger (deal.kind) : la paire en photo.
function signingPost(state, deal, language) {
  const v = vars(deal, state.snapshot || {}, state, language);
  return { author: brandAccount(deal.brand), text: dealTexts(language).post[deal.kind === 'renewal' ? 'renewed' : 'signed'](v), weight: 2.5, importance: 92, ...(deal.photo ? { media: { kind: 'boots', file: deal.photo } } : {}) };
}

// Pour les rédactions : un fait de plus, sans requête de plus.
function sponsorFacts(state) {
  const deal = state?.sponsor?.deal;
  return deal ? { brand: deal.brand, ...(deal.model ? { boots: deal.model } : {}), since: deal.since, until: deal.until } : undefined;
}

// Pour son contact chez la marque (Mails) : les conditions et où en sont ses objectifs, pour qu'il ne les invente pas.
function contactFacts(state) {
  const deal = state?.sponsor?.deal;
  if (!deal) return undefined;
  const unit = dealTexts('en').unit, g = deal.goals;
  return { ...sponsorFacts(state), fee_per_season_eur: deal.fee, bonus_per_goal_or_assist_eur: deal.bonus,
    ...(g ? { targets: g.items.map((i) => ({ target: unit[i.kind](i.target), so_far: i.n, prize_eur: i.prize, by: g.by, reached_on: i.done || undefined })) } : {}),
    ...(deal.loyalty?.state === 'warned' ? { warning: `seen playing in ${deal.loyalty.brand} boots` } : deal.loyalty?.state === 'blocked' ? { bonuses: `frozen: still playing in ${deal.loyalty.brand} boots` } : {}),
    ...(state.sponsor.next ? { extended_until: state.sponsor.next.until } : deal.left ? { extension: 'the brand decided not to extend' } : {}) };
}

module.exports = { contactFacts, openOffers, wornBoots, signingPost, repairBrands, chooseBoots, sponsorTick, answerSponsor, sponsorFacts, ensureSponsor, eligible, tierOf, brandPool, seasonEnd };
