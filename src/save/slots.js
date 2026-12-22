'use strict';
// L'emplacement où il joue vraiment : LifeLegend suit un seul fichier BL0000000x, et le jeu en a plusieurs.

const MARGIN = 60000; // une minute : deux emplacements écrits dans la foulée ne comptent pas

// slots : [{ path, modified }]. Rend le plus récent des autres emplacements enregistrés après celui qu'on suit, sinon null.
function pickNewerSlot(slots, { followed, followedAt = 0, muted = [], same = (a, b) => a === b }) {
  return slots
    .filter((s) => s.modified > followedAt + MARGIN && !same(s.path, followed) && !muted.some((m) => same(m, s.path)))
    .sort((a, b) => b.modified - a.modified)[0] || null;
}

module.exports = { pickNewerSlot, MARGIN };
