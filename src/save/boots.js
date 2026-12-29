'use strict';
// Crampons du jeu, lus dans les fichiers déjà installés sur ce PC (rien n'est téléchargé, rien n'est modifié, rien n'est livré
// avec la mod) : la table common/etc/pesdb/Boots.bin (numéro, marque ou modèle entier) et les images common/render/thumbnail/spike/k<numéro>_t.dds
// (la paire) et k<numéro>_l.dds (le logo de la marque).

const fs = require('fs');
const path = require('path');
const { listCpk, readCpkEntry, unwrapWesys } = require('./cpk');
const { loadDbTable, siderRoots } = require('./gameDb');
const { decodeDds } = require('./dds');
const { rgbaToPng } = require('./emblems');

const RECORD = 304, ID_AT = 0, BRAND_AT = 204, BRAND_LEN = 100;
const THUMB_DIR = 'common/render/thumbnail/spike';
const THUMB_RE = /(?:^|\/)common\/render\/thumbnail\/spike\/(k\d+_[tl])\.dds$/i;
const BRAND_FIX = { 'New Balace': 'New Balance' }; // une faute de frappe de la table

// La table du jeu ne donne que la marque ; celle de certains packs de crampons donne le modèle entier (« Nike Mercurial
// Vapor 16 Prism ») : chaque modèle passait alors pour une marque (2026-12-27). Les marques de football connues d'abord,
// pour les couper au bon endroit ; sinon ce que les noms d'une même marque ont en commun.
const BRANDS = ['Adidas', 'Nike', 'Puma', 'New Balance', 'Under Armour', 'Mizuno', 'Skechers', 'Lotto', 'Kelme', 'Joma', 'Umbro', 'Diadora', 'Asics', 'Hummel', 'Kappa', 'Reebok', 'Le Coq Sportif', 'Pantofola d’Oro', 'Pantofola d\'Oro', 'Concave', 'Penalty', 'Topper', 'Olympikus', 'Munich', 'Warrior', 'Li-Ning', 'Peak', 'Patrick', 'Uhlsport', 'Macron', 'Jordan', 'Sokito', 'Capelli', 'Legea', 'Givova', 'Erima', 'Jako', 'Fila', 'Errea', 'Erreà'];
const startsWithBrand = (name, brand) => name.length >= brand.length && name.slice(0, brand.length).toLowerCase() === brand.toLowerCase() && (name.length === brand.length || name[brand.length] === ' ');
// names : tous les noms de la table, pour les marques qui ne sont pas dans la liste. Rend { brand, model } (model null
// quand la table ne donne que la marque).
function splitBrand(name, names = []) {
  const s = String(name || '').replace(/\s+/g, ' ').trim();
  const known = BRANDS.find((b) => startsWithBrand(s, b));
  if (known) return { brand: known, model: s.slice(known.length).trim() || null };
  const words = s.split(' ');
  const others = names.map((n) => String(n).replace(/\s+/g, ' ').trim()).filter((n) => n !== s && n.split(' ')[0].toLowerCase() === words[0].toLowerCase());
  if (!others.length || words.length < 2) return { brand: s, model: null };
  let n = 1;
  while (n < words.length - 1 && others.every((o) => o.split(' ').slice(0, n + 1).join(' ').toLowerCase() === words.slice(0, n + 1).join(' ').toLowerCase())) n++;
  return { brand: words.slice(0, n).join(' '), model: words.slice(n).join(' ') };
}

// Le catalogue : [{ id, brand, model }] (model seulement si la table le donne). Une table d'une autre forme (un autre patch) ne donne rien plutôt que des marques fausses.
function parseBoots(data) {
  if (!data || !data.length || data.length % RECORD) return [];
  const out = [];
  for (let o = 0; o + RECORD <= data.length; o += RECORD) {
    const id = data.readUInt16LE(o + ID_AT);
    const raw = data.subarray(o + BRAND_AT, o + BRAND_AT + BRAND_LEN);
    const end = raw.indexOf(0);
    const brand = raw.subarray(0, end < 0 ? raw.length : end).toString('utf8').trim();
    if (id && brand) out.push({ id, brand: BRAND_FIX[brand] || brand });
  }
  const names = [...new Set(out.map((b) => b.brand))];
  return out.map((b) => { const { brand, model } = splitBrand(b.brand, names); return model ? { id: b.id, brand, model } : { id: b.id, brand }; });
}
function bootCatalog(gameDir) {
  try { return parseBoots(loadDbTable(gameDir, 'Boots.bin')?.data); } catch { return []; }
}

// Index des images des archives, dans l'ordre de chargement du jeu (download/ récent d'abord, puis Data/).
let cached = null;
function thumbIndex(gameDir) {
  if (cached?.gameDir === gameDir) return cached.map;
  const map = new Map();
  for (const sub of ['download', 'Data']) {
    let files = [];
    try { files = fs.readdirSync(path.join(gameDir, sub)).filter((f) => f.toLowerCase().endsWith('.cpk')).sort().reverse(); } catch { continue; }
    for (const f of files) {
      const full = path.join(gameDir, sub, f);
      let list = [];
      try { list = listCpk(full); } catch { continue; }
      for (const e of list) {
        const m = THUMB_RE.exec(e.name);
        if (m && !map.has(m[1].toLowerCase())) map.set(m[1].toLowerCase(), { file: full, entry: e });
      }
    }
  }
  cached = { gameDir, map };
  return map;
}
const bootCode = (id) => `k${String(id).padStart(4, '0')}`;

function readThumb(gameDir, roots, name) {
  // Sider passe avant les archives, comme dans le jeu.
  for (const root of roots) {
    try { return unwrapWesys(fs.readFileSync(path.join(root, THUMB_DIR, `${name}.dds`))); } catch { /* pas dans ce dossier */ }
  }
  const e = thumbIndex(gameDir).get(name);
  return e ? unwrapWesys(readCpkEntry(e.file, e.entry)) : null;
}

// Les images d'une paire, écrites une fois dans outDir. Rend { photo, logo } : un fichier, ou null s'il manque.
function ensureBootImages({ gameDir, id, outDir }) {
  const out = { photo: null, logo: null };
  if (!gameDir) return out;
  fs.mkdirSync(outDir, { recursive: true });
  const roots = siderRoots(gameDir);
  for (const [key, suffix] of [['photo', 't'], ['logo', 'l']]) {
    const base = `${bootCode(id)}_${suffix}`, name = `${base}.png`, file = path.join(outDir, name);
    if (fs.existsSync(file)) { out[key] = name; continue; }
    try {
      const d = decodeDds(readThumb(gameDir, roots, base));
      if (!d) continue;
      fs.writeFileSync(file, rgbaToPng(d.width, d.height, d.rgba));
      out[key] = name;
    } catch { /* image illisible : le nom de la marque reste */ }
  }
  return out;
}

module.exports = { parseBoots, splitBrand, bootCatalog, ensureBootImages, bootCode };
