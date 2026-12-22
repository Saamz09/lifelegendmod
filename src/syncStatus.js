'use strict';
// « Dernière synchro » (demandé par un joueur le 2026-12-22 : « last sync time, what changed, and what failed with the
// reason ») : l'heure, ce que la synchro a apporté, ce qui a échoué et pourquoi. Gardé dans data/sync-status.json, car un
// échec ne touche pas à la carrière. L'interface l'affiche dans la barre du haut et dans Réglages › Sauvegarde.

const FILE = 'sync-status.json';
// Les parties d'une synchro qui peuvent échouer sans l'arrêter (state.lastSync.report.problems, src/world/world.js).
const PROBLEMS = ['national', 'factcheck', 'threads', 'quota'];

const num = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

// Synchro finie : ce que la carrière en dit (state.lastSync).
function synced(state, at) {
  const l = state?.lastSync || {}, r = l.report || {};
  return {
    ok: true, at, careerId: state?.careerId || null, gameDate: l.gameDate || null,
    kind: l.published ? 'edition' : l.backup ? 'backup' : l.agentMail ? 'mail' : 'nothing',
    matches: num(r.matches), articles: num(r.articles), posts: num(r.posts), mails: num(r.mails),
    problems: (r.problems || []).filter((p) => PROBLEMS.includes(p?.kind)).map((p) => ({ kind: p.kind, detail: String(p.detail || '').slice(0, 300) })),
  };
}

// Synchro arrêtée : la raison (en français, traduite à l'affichage), le genre d'erreur, et la dernière qui a réussi.
function failed(prev, err, hint, at) {
  const lastOk = prev?.ok ? { at: prev.at, gameDate: prev.gameDate } : prev?.lastOk || null;
  return { ok: false, at, error: String(err?.message || err || '').slice(0, 500), hint: hint || null, lastOk };
}

module.exports = { FILE, PROBLEMS, synced, failed };
