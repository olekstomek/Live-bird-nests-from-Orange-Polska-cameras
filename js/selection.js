// Camera selection and order (which tiles are in the grid, and in what order).
// Cameras are keyed by stream id; unknown ids (e.g. a camera removed from CAMERAS) are dropped,
// and cameras new to the configuration are appended at the end, enabled.
import { CAMERAS } from './config.js';

export const camById = new Map(CAMERAS.map(c => [c.id, c]));
if (camById.size !== CAMERAS.length) console.warn('CAMERAS: duplicate stream ids, only the first of each is used');

export const defaultSelection = () => ({ order: [...camById.keys()], off: new Set() });

/** p: the saved preferences ({ order, off }), possibly missing or malformed */
export function loadSelection(p) {
  const known = v => typeof v === 'string' && camById.has(v);
  const order = [...new Set(Array.isArray(p?.order) ? p.order.filter(known) : [])];
  for (const id of camById.keys()) if (!order.includes(id)) order.push(id);
  return normalize({ order, off: new Set(Array.isArray(p?.off) ? p.off.filter(known) : []) });
}

/** Selected cameras always come first (in grid order), unselected ones after them */
export function normalize(s) {
  s.order = [...s.order.filter(id => !s.off.has(id)), ...s.order.filter(id => s.off.has(id))];
  return s;
}

/** The current selection. An ES module live binding: importers always see the current value. */
export let sel = defaultSelection();
export function setSel(value) { sel = value; }

export const selectedCount = () => sel.order.length - sel.off.size;
export const isDefault = () => selectedCount() === camById.size && sel.order.every((id, i) => id === CAMERAS[i].id);

/** Moves a selected camera to index `to` (clamped to the selected ones). Returns false if nothing moved. */
export function moveCam(id, to) {
  const from = sel.order.indexOf(id);
  to = Math.max(0, Math.min(selectedCount() - 1, to));
  if (from < 0 || sel.off.has(id) || from === to) return false;
  sel.order.splice(from, 1);
  sel.order.splice(to, 0, id);
  return true;
}
