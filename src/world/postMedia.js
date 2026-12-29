'use strict';
// La photo ou la vidéo qu'il joint à son post sur Kop (2026-12-27, l'idée d'un joueur). La photo est copiée dans le dossier
// de sa carrière ; la vidéo reste où elle est, comme ses ralentis. Rien ne part chez l'IA : elle ne lit que sa description.

const fs = require('fs');
const path = require('path');

const PHOTO = ['jpg', 'jpeg', 'png', 'webp'], VIDEO = ['mp4', 'webm', 'm4v', 'mov'];
const PHOTO_MAX = 25 * 1024 * 1024, NOTE_MAX = 140;

const extOf = (file) => path.extname(String(file || '')).slice(1).toLowerCase();
const kindOf = (file) => (PHOTO.includes(extOf(file)) ? 'photo' : VIDEO.includes(extOf(file)) ? 'video' : null);
const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };
const postsDir = (dataDir, careerId) => path.join(dataDir, 'careers', String(careerId), 'posts');

// Le fichier choisi, prêt pour le post (id : celui du post). Refuse ce que Kop ne sait pas montrer.
function attach({ dataDir, careerId, id, media }) {
  if (!media?.path) return null;
  const kind = kindOf(media.path);
  if (!kind) throw new Error('Choisis une photo (JPG, PNG ou WebP) ou une vidéo (MP4, WebM ou MOV).');
  if (!isFile(media.path)) throw new Error('Ce fichier n’existe plus : choisis-en un autre.');
  const note = String(media.note || '').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
  if (kind === 'video') return { kind, path: media.path, mine: true, ...(note ? { note } : {}) };
  if (fs.statSync(media.path).size > PHOTO_MAX) throw new Error('Cette photo est trop lourde : 25 Mo au plus.');
  const file = `${id}.${extOf(media.path)}`, dir = postsDir(dataDir, careerId);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(media.path, path.join(dir, file));
  return { kind, file, ...(note ? { note } : {}) };
}

// Un post supprimé : la copie de sa photo aussi. Jamais son fichier à lui.
function detach({ dataDir, careerId, media }) {
  if (media?.kind !== 'photo' || !media.file || path.basename(media.file) !== media.file) return;
  try { fs.unlinkSync(path.join(postsDir(dataDir, careerId), media.file)); } catch { /* déjà partie */ }
}

// Ce que l'IA en sait : « [photo jointe : …] » après le texte.
// L'image d'un autre compte (src/world/postCards.js) : ce qu'elle montre, en quelques mots.
const mediaNote = (media) => (media?.kind === 'card' ? (media.note ? ` [picture: ${media.note}]` : '') : media?.kind === 'photo' || media?.mine ? ` [${media.kind} attached${media.note ? `: ${media.note}` : ', content unknown'}]` : '');

module.exports = { attach, detach, mediaNote, kindOf, PHOTO, VIDEO, NOTE_MAX };
