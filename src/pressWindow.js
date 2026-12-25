'use strict';
// La conférence de presse dans sa propre fenêtre (sa demande du 2026-12-23) : il la déplace, l'étire et la capture seule
// dans OBS. Ici, ce qui ne dépend pas d'Electron : les tailles de départ, la place retenue et les choix acceptés.
// La taille de départ remplit la zone libre de ses cadres OBS (1920 × 1080), en pixels de l'écran.

const DEFAULT_SIZE = { pre: { width: 1200, height: 662 }, post: { width: 1294, height: 724 } };
const MIN = { width: 320, height: 180 };
const KINDS = ['pre', 'post'];

const int = (v) => Number.isFinite(v) && Math.abs(v) < 1e5;
const between = (v, min, max) => Math.min(max, Math.max(min, v));

// Ce que l'interface ou la fenêtre peuvent enregistrer, et rien d'autre.
function cleanPressPrefs(u) {
  const out = {};
  if (!u || typeof u !== 'object') return out;
  if (typeof u.on === 'boolean') out.on = u.on;
  if (typeof u.clean === 'boolean') out.clean = u.clean;
  if (['auto', 'light', 'dark'].includes(u.theme)) out.theme = u.theme;
  if (Number.isFinite(u.text)) out.text = Math.round(between(u.text, 0.6, 1.8) * 10) / 10;
  for (const k of KINDS) {
    const b = u[k];
    if (b && [b.x, b.y, b.width, b.height].every(int)) out[k] = { x: Math.round(b.x), y: Math.round(b.y), width: Math.max(MIN.width, Math.round(b.width)), height: Math.max(MIN.height, Math.round(b.height)) };
  }
  return out;
}

// Où l'ouvrir : la place retenue si elle se voit encore sur un écran (il a pu en débrancher un), sinon au centre.
// displays : [{ workArea, scaleFactor }], l'écran principal en premier.
function pressBounds(prefs, kind, displays) {
  const saved = cleanPressPrefs(prefs)[kind];
  if (saved && displays.some(({ workArea: a }) => Math.min(saved.x + saved.width, a.x + a.width) - Math.max(saved.x, a.x) >= 80 && saved.y >= a.y - 20 && saved.y <= a.y + a.height - 40)) return saved;
  const size = saved || { width: DEFAULT_SIZE[kind].width / displays[0].scaleFactor, height: DEFAULT_SIZE[kind].height / displays[0].scaleFactor };
  const { workArea: a } = displays[0];
  return { width: Math.round(Math.min(size.width, a.width)), height: Math.round(Math.min(size.height, a.height - 32)) };
}

module.exports = { cleanPressPrefs, pressBounds, DEFAULT_SIZE, MIN, KINDS };
