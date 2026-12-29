'use strict';
// Stockage local : réglages (clés chiffrées par Windows) et un dossier par carrière.

const fs = require('fs');
const path = require('path');
const { upgradeLicence } = require('./world/licence');
const { cleanPressPrefs } = require('./pressWindow');

const DEFAULT_SETTINGS = {
  savePath: '',
  gameDir: '',       // dossier du jeu (vide = détection automatique)
  autoSync: false,   // synchroniser dès que le jeu réécrit la sauvegarde
  factCheck: true,   // relire chaque édition face aux faits avant publication (2e requête)
  tribuneThreads: true, // faire discuter les internautes sous les posts après chaque édition (requête de plus)
  kopMatchday: 'normal', // Kop les jours de match : normal, ou huge (le club adverse et plus de réactions)
  coreOnly: false,  // contenu de base seulement : lui, son club, son championnat ; sans le football du reste du monde
  transversaleBrief: false, // « Le brief du matin » de La Transversale dans Mails à chaque édition (abonnement sur le site, sans IA)
  replays: true,     // publier les ralentis sauvegardés dans le jeu
  localRelay: false, // quand l'IA choisie ne peut plus écrire (quota, panne, pas d'internet), Ollama continue sur ce PC
  offerRedirect: false, // réorienter une vraie offre vers un autre club en modifiant la sauvegarde (expérimental)
  influenceWrites: false, // écrire dans la sauvegarde les décisions obtenues par l'influence : formation, transferts (expérimental)
  clipsDir: '',      // dossier des vidéos enregistrées (vide = Vidéos\Captures, captures du jeu seulement)
  provider: 'google',
  model: 'gemini-3.6-flash',
  baseUrl: '',
  language: 'fr',
  fanVulgarity: true, // supporters vulgaires possibles après de très mauvais résultats (décochable)
  lifestyle: true,   // LifeStyle : sa vie hors du terrain (argent, achats, jauges, proches), sans IA à l'étape 1
  paperName: '',      // le nom du quotidien national ; vide : celui de la langue (src/world/paper.js)
  lifestylePace: 'normal', // rythme des événements de LifeStyle : rare, normal, intense
  streamer: false,   // mode streamer : des sources OBS servies sur cet ordinateur seulement (src/stream.js)
  streamerPort: 4891,
  pressWindow: {},   // la conférence dans sa propre fenêtre : ouverte ainsi ou non, sa place, son texte, son fond (src/pressWindow.js)
  theme: 'auto',
  updateNotify: true, // à l'ouverture, prévenir quand une nouvelle version est publiée sur GitHub (décochable)
  updateSkip: '',    // version pour laquelle il a demandé à ne plus être prévenu
  newsSeen: '',      // dernière version dont il a vu les nouveautés (src/news.js)
  slotSince: 0,      // la date de son dernier changement de carrière : un emplacement enregistré avant n'est pas signalé
  slotMuted: [],     // emplacements de sauvegarde (chemins) pour lesquels il ne veut plus être prévenu (src/save/slots.js)
  modelLists: {},    // fournisseur -> { at, models } : ses modèles du moment, demandés avec la clé (src/ai/modelList.js)
  keys: {},          // fournisseur -> clé chiffrée (base64)
};

const MAX_COPIES = 5;

// Un article, un post ou un mail vide (écriture ratée d'une version d'avant) suffisait à rendre toute sa page blanche : il
// est écarté à la lecture, le reste s'affiche (2026-12-22).
const isEntry = (x) => Boolean(x) && typeof x === 'object';
function dropBroken(state) {
  const keep = (o, key, ok = isEntry) => { if (Array.isArray(o?.[key]) && !o[key].every(ok)) o[key] = o[key].filter(ok); };
  keep(state, 'editions');
  for (const e of Array.isArray(state?.editions) ? state.editions : []) { keep(e, 'national'); keep(e, 'local'); }
  keep(state, 'feed', (p) => isEntry(p) && isEntry(p.author));
  keep(state, 'mail');
  return state;
}

class Store {
  constructor(dir, safeStorage) {
    this.dir = dir;
    this.safeStorage = safeStorage;
    fs.mkdirSync(path.join(dir, 'careers'), { recursive: true });
  }

  readJson(file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
  }

  // Un fichier absent, abîmé (coupure de courant, disque plein : il est là mais ne se lit plus) ou occupé ne se traitent
  // pas pareil : pris pour absent, un fichier abîmé serait remplacé par une carrière vide (2026-12-22).
  inspect(file) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (err) { return { value: null, missing: err.code === 'ENOENT', error: err }; }
    try {
      const value = JSON.parse(text);
      if (value && typeof value === 'object') return { value };
    } catch { /* abîmé */ }
    return { value: null, damaged: true };
  }

  // Écrit à côté, jusque sur le disque (fsync), puis remplace : une coupure laisse l'ancien fichier entier.
  writeText(file, text) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  }

  writeJson(file, value) {
    this.writeText(file, JSON.stringify(value));
  }

  // Réglages abîmés : la copie de l'enregistrement d'avant (settings.json.bak). Occupés : les derniers lus.
  rawSettings() {
    const file = path.join(this.dir, 'settings.json');
    const r = this.inspect(file);
    if (r.value) { this.lastSettings = r.value; return r.value; }
    if (r.damaged) return this.inspect(`${file}.bak`).value || this.lastSettings || {};
    return r.missing ? {} : this.lastSettings || {};
  }

  getSettings() {
    const s = this.rawSettings();
    return { ...DEFAULT_SETTINGS, ...s, keys: s.keys || {} };
  }

  // Version envoyée à l'interface : jamais les clés, seulement lesquelles existent.
  publicSettings() {
    const { keys, ...rest } = this.getSettings();
    return { ...rest, savedKeys: Object.keys(keys) };
  }

  saveSettings(update) {
    const cur = this.getSettings();
    const next = { ...cur, ...update, keys: { ...cur.keys } };
    if (update.pressWindow) next.pressWindow = { ...cur.pressWindow, ...cleanPressPrefs(update.pressWindow) };
    delete next.apiKey;
    delete next.savedKeys;
    if (update.apiKey) {
      next.keys[next.provider] = this.safeStorage.isEncryptionAvailable()
        ? this.safeStorage.encryptString(update.apiKey).toString('base64')
        : `plain:${update.apiKey}`;
    }
    const file = path.join(this.dir, 'settings.json');
    if (this.inspect(file).value) try { fs.copyFileSync(file, `${file}.bak`); } catch { /* la copie est un plus */ }
    this.writeJson(file, next);
    return this.publicSettings();
  }

  getKey(provider) {
    const enc = this.getSettings().keys[provider];
    if (!enc) return '';
    if (enc.startsWith('plain:')) return enc.slice(6);
    return this.safeStorage.decryptString(Buffer.from(enc, 'base64'));
  }

  careerFile(careerId) {
    return path.join(this.dir, 'careers', careerId, 'state.json');
  }

  loadCareer(careerId) {
    const r = this.inspect(this.careerFile(careerId));
    if (!r.value && !r.damaged && !r.missing) throw Object.assign(new Error('Le fichier de ta carrière est occupé par un autre programme. Réessaie dans un instant.'), { code: r.error?.code, retryable: true });
    const state = dropBroken(r.damaged ? this.repairCareer(careerId) : r.value);
    // La Licence remplie avec sa première version (2026-12-09) : ses réponses converties (src/world/licence.js).
    if (state?.licence?.answers) state.licence.answers = upgradeLicence(state.licence.answers);
    return state;
  }

  // Les carrières déjà suivies (pour relier une nouvelle carrière à une ancienne : src/world/heir.js).
  listCareers() {
    let ids = [];
    try { ids = fs.readdirSync(path.join(this.dir, 'careers'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
    return ids.map((id) => {
      let s = null;
      try { s = this.loadCareer(id); } catch { return null; } // occupée : absente de la liste cette fois
      const name = s?.snapshot?.player?.name || s?.profile?.displayName || id;
      // Un nom illisible (une sauvegarde mal lue par une vieille version) : pas une carrière à proposer.
      if (!s?.snapshot || !/\p{L}/u.test(name)) return null;
      const club = s.snapshot.club?.name || null;
      const crest = Object.values(s.clubPages || {}).find((p) => (!p.kind || p.kind === 'national') && p.name === club)?.emblem || s.crests?.[club] || null;
      let at = 0;
      try { at = fs.statSync(this.careerFile(id)).mtimeMs; } catch { /* l'ordre de la liste seulement */ }
      return { id, name, club, season: s.snapshot.season || null, gameDate: s.snapshot.gameDate || null, crest, savePath: s.savePath || null, at };
    }).filter(Boolean).sort((a, b) => String(b.gameDate).localeCompare(String(a.gameDate)));
  }

  saveCareer(state) {
    this.writeJson(this.careerFile(state.careerId), state);
  }

  // ----- Les copies de la carrière : careers/<id>/copies/<date du fichier>.json, les 5 dernières. Une copie est faite
  // avant chaque nouvelle édition (src/world/world.js) : le joueur peut y revenir (Réglages › Sauvegarde), et LifeLegend
  // s'en sert tout seul si state.json est abîmé.
  copiesDir(careerId) {
    return path.join(this.dir, 'careers', careerId, 'copies');
  }

  copyFiles(careerId) {
    let names = [];
    try { names = fs.readdirSync(this.copiesDir(careerId)).filter((f) => /^\d+\.json$/.test(f)); } catch { return []; }
    return names.sort((a, b) => parseInt(b, 10) - parseInt(a, 10));
  }

  // Copie le fichier tel qu'il est sur le disque ; rien si cette version est déjà copiée ou si le fichier est abîmé.
  // keep : une copie à ne pas effacer (celle à laquelle il revient).
  copyCareer(careerId, { keep = null } = {}) {
    const file = this.careerFile(careerId);
    if (!this.inspect(file).value) return null;
    const name = `${Math.round(fs.statSync(file).mtimeMs)}.json`;
    if (!this.copyFiles(careerId).includes(name)) this.writeText(path.join(this.copiesDir(careerId), name), fs.readFileSync(file));
    for (const f of this.copyFiles(careerId).filter((x) => x !== keep).slice(MAX_COPIES)) fs.rmSync(path.join(this.copiesDir(careerId), f), { force: true });
    return name;
  }

  // Ce que l'interface montre de chaque copie, la plus récente d'abord.
  listCopies(careerId) {
    return this.copyFiles(careerId).map((name) => {
      const s = this.inspect(path.join(this.copiesDir(careerId), name)).value;
      return s?.snapshot ? { name, savedAt: parseInt(name, 10), gameDate: s.snapshot.gameDate || null, club: s.snapshot.club?.name || null, editions: s.editions?.length || 0 } : null;
    }).filter(Boolean);
  }

  // Remet une copie à la place de la carrière. Le fichier garde la date de la copie : la même version n'est pas copiée deux fois.
  putCopy(careerId, name) {
    const from = path.join(this.copiesDir(careerId), name), file = this.careerFile(careerId);
    this.writeText(file, fs.readFileSync(from));
    const when = new Date(parseInt(name, 10));
    try { fs.utimesSync(file, when, when); } catch { /* la date est un plus */ }
  }

  // Retour demandé par le joueur : la version du moment est copiée d'abord, il peut donc revenir en arrière.
  restoreCopy(careerId, name) {
    if (!this.copyFiles(careerId).includes(name) || !this.inspect(path.join(this.copiesDir(careerId), name)).value) throw new Error('Cette copie de ta carrière est introuvable.');
    this.copyCareer(careerId, { keep: name });
    this.putCopy(careerId, name);
    return this.loadCareer(careerId);
  }

  // state.json abîmé : il est mis de côté (jamais effacé), et la copie la plus récente prend sa place. L'interface le dit
  // une fois (this.recovery). Sans copie : null, comme une carrière jamais synchronisée, mais le fichier abîmé reste là.
  repairCareer(careerId) {
    const file = this.careerFile(careerId);
    const aside = file.replace(/state\.json$/, `state.abime-${Date.now()}.json`);
    const good = this.listCopies(careerId)[0];
    if (good) { fs.copyFileSync(file, aside); this.putCopy(careerId, good.name); } else fs.renameSync(file, aside);
    this.recovery = { careerId, restored: good || null, aside: path.basename(aside) };
    return good ? this.inspect(file).value : null;
  }

  takeRecovery() {
    const r = this.recovery || null;
    this.recovery = null;
    return r;
  }

  loadAux(careerId, name) {
    return this.readJson(path.join(this.dir, 'careers', careerId, `${name}.json`), null);
  }

  saveAux(careerId, name, value) {
    this.writeJson(path.join(this.dir, 'careers', careerId, `${name}.json`), value);
  }

  // reading : une ancienne carrière ouverte pour la relire, alors que LifeLegend suit la sauvegarde d'une autre.
  setActiveCareer(careerId, { reading = false } = {}) {
    this.writeJson(path.join(this.dir, 'active.json'), { careerId, ...(reading ? { reading: true } : {}) });
  }

  isReading() {
    return this.inspect(path.join(this.dir, 'active.json')).value?.reading === true;
  }

  // La carrière affichée ; active.json abîmé : celle enregistrée en dernier.
  activeId() {
    const r = this.inspect(path.join(this.dir, 'active.json'));
    if (r.value?.careerId) return r.value.careerId;
    if (!r.damaged && !r.value) return null;
    let ids = [];
    try { ids = fs.readdirSync(path.join(this.dir, 'careers')); } catch { return null; }
    const at = (id) => { try { return fs.statSync(this.careerFile(id)).mtimeMs; } catch { return 0; } };
    return ids.filter(at).sort((a, b) => at(b) - at(a))[0] || null;
  }

  activeCareer() {
    const id = this.activeId();
    return id ? this.loadCareer(id) : null;
  }
}

module.exports = { Store };
