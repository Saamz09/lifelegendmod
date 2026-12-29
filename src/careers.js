'use strict';
// Changer de carrière sans passer par les réglages (sa demande du 2026-12-28) : chaque carrière suivie par LifeLegend,
// avec la sauvegarde du jeu où elle se trouve. Une carrière dont la sauvegarde n'existe plus se lit encore.
// Tous les joueurs créés portent le même numéro dans le jeu : c'est le nom qui les distingue.

const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// careerId : « <numéro>-<nom> » (careerIdOf, src/world/world.js).
const holds = (slot, id) => !slot.error && slot.fileType === 'BL' && (slug(slot.player) || 'joueur') === String(id).slice(String(id).indexOf('-') + 1);

// careers : store.listCareers() ; slots : [{ path, modified, fileType, player, club, date } ou { path, modified, error }].
// Rend { careers: [{ …, save: { path, modified, date } | null, ahead, current }], fresh: [emplacements jamais suivis] }.
function careersView({ careers, slots, active = null, followed = null, same = (a, b) => a === b }) {
  const at = (p) => (s) => Boolean(p) && same(s.path, p);
  const list = careers.map((c) => {
    const mine = slots.filter((s) => holds(s, c.id)).sort((a, b) => b.modified - a.modified);
    // La sauvegarde suivie, sinon celle de sa dernière synchro, sinon la plus récente. Occupée par le jeu : on ne sait
    // pas qui est dedans, mais c'est la sienne si c'était déjà le cas.
    const known = (c.id === active && slots.find((s) => s.error && at(followed)(s))) || slots.find((s) => s.error && at(c.savePath)(s));
    const s = (c.id === active && mine.find(at(followed))) || mine.find(at(c.savePath)) || mine[0] || known || null;
    const save = s ? { path: s.path, modified: s.modified, date: s.date || null } : null;
    return { ...c, save, ahead: Boolean(save?.date && c.gameDate && save.date > c.gameDate), current: c.id === active && (!save || same(save.path, followed || '')) };
  });
  const rank = (c) => (c.current ? 2 : c.save ? 1 : 0);
  list.sort((a, b) => rank(b) - rank(a) || (b.save?.modified || b.at || 0) - (a.save?.modified || a.at || 0));
  const fresh = slots.filter((s) => !s.error && s.fileType === 'BL' && s.player && !careers.some((c) => holds(s, c.id)))
    .map((s) => ({ path: s.path, player: s.player, club: s.club || null, date: s.date || null, modified: s.modified }));
  return { careers: list, fresh };
}

module.exports = { careersView, holds };
