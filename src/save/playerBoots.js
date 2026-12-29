'use strict';
// Les crampons de son joueur, dans sa fiche d'apparence : le bloc où l'id du joueur est répété (id + 0xF78, voir
// preferredPositions.js). Le mot qui suit l'id : 4 bits de réglages, 14 bits pour le numéro de la paire (table Boots.bin,
// boots.js), 10 bits pour les gants. Trouvé le 2026-12-27 dans dix sauvegardes de quatre joueurs créés : l'un d'eux passe
// de 3056 (Puma) à 2304 (Nike) entre deux copies, comme il l'a changé dans le jeu. Le 4e bit de réglages est
// présent chez tous ceux qui ont choisi une paire, et 0 partout chez celui qui n'en a jamais choisi : il est donc posé
// en même temps que la paire.

const ID_AGAIN = 0xF78, WORD = 0xF7C;
const CHOSEN = 0x8, SHIFT = 4, MASK = 0x3fff;

const validId = (id) => Number.isInteger(id) && id > 0 && id <= MASK;

// at : la place de l'id du joueur. Rend le numéro de sa paire, 0 s'il n'en a jamais choisi, null si le bloc n'y est pas.
function readBoots(d, at) {
  if (at == null || at < 0 || at + WORD + 4 > d.length) return null;
  if (d.readUInt32LE(at + ID_AGAIN) !== d.readUInt32LE(at)) return null;
  const w = d.readUInt32LE(at + WORD);
  return w & CHOSEN ? (w >>> SHIFT) & MASK : 0;
}

// Rend la copie modifiée, avant / après. Rien d'autre que la paire ne change dans le mot.
function bootsInData(source, { playerId, at, bootId }) {
  if (!validId(bootId)) throw new Error('Crampons inconnus : rien n’a été modifié.');
  const d = Buffer.from(source);
  if (at == null || at + 4 > d.length || d.readUInt32LE(at) !== playerId) throw new Error('Ce n’est pas la sauvegarde de ton joueur : rien n’a été modifié.');
  const before = readBoots(d, at);
  if (before === null) throw new Error('Les crampons de ton joueur sont introuvables dans ta sauvegarde : rien n’a été modifié.');
  const w = d.readUInt32LE(at + WORD);
  d.writeUInt32LE(((w & ~(MASK << SHIFT)) | (bootId << SHIFT) | CHOSEN) >>> 0, at + WORD);
  return { data: d, before, after: bootId, changes: before === bootId ? ['rien à changer'] : [`crampons : ${before} → ${bootId}`] };
}

function applyBoots({ savePath, backupDir, playerId, bootId }) {
  // Chargés ici : blReader lit ce module, et influenceWrite mène à blReader (offerRedirect).
  const { writeInSave } = require('./influenceWrite');
  const { peekSave } = require('./blReader');
  let at = null;
  return writeInSave({
    savePath,
    backupDir,
    tag: 'crampons',
    enlarged: true, // même bloc que « Poste préféré », déjà écrit sur ces sauvegardes
    playerName: peekSave(savePath).player,
    edit: (data, places) => { at = places.player; return bootsInData(data, { playerId, at, bootId }); },
    check: (d) => d.readUInt32LE(at) === playerId && readBoots(d, at) === bootId,
  });
}

module.exports = { readBoots, bootsInData, applyBoots };
