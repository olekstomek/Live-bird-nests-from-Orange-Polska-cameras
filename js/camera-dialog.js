// The "Cameras" dialog: pick cameras and set their order (checkboxes, arrow buttons, mouse drag and drop).
// It also marks the cameras that are not streaming at the moment.
import { tr, camName } from './i18n.js';
import { el, closeOnBackdrop } from './dom.js';
import { checkStream } from './camera-status.js';
import { camById, sel, setSel, defaultSelection, normalize, selectedCount, isDefault, moveCam } from './selection.js';

/** app.js sets applySelection: syncs the grid with the selection and saves it. */
export const dialogHooks = { applySelection: () => {} };

export const $dlg = document.getElementById('camDialog');
export const $camsBtn = document.getElementById('camsBtn');
const $camList = document.getElementById('camList');

// Results of checkStream() by camera id. The tiles can't tell: one that is not selected, paused or off screen has not
// asked the server, so the dialog checks every camera itself each time it opens.
const camStatus = new Map();
let checkRun = 0; // number of the newest check
/** Marks only a camera known to be off. "No answer" shows nothing: it is probably our network. */
function renderStatus(li) {
  const status = camStatus.get(li.dataset.id) ?? 'live';
  const badge = li.querySelector('.status');
  badge.hidden = status === 'live';
  badge.textContent = badge.hidden ? '' : tr('notStreaming');
  badge.title = badge.hidden ? '' : status === 'ended' ? tr('notStreamingEnded') : tr('noSignalCode', status);
}
const camRow = id => $camList.querySelector(`li[data-id="${CSS.escape(id)}"]`);
function checkCameras() {
  const run = ++checkRun;
  for (const id of camById.keys()) {
    checkStream(id).then(status => {
      if (run !== checkRun) return; // the dialog was opened again: only the newest check counts
      camStatus.set(id, status);
      // Only the badge: rendering the whole list again would drop the focus or a drag in progress
      const li = camRow(id);
      if (li) renderStatus(li);
    });
  }
}

export function renderCamList() {
  const last = selectedCount() - 1;
  const row = (id, i) => {
    const cam = camById.get(id), on = i <= last;
    const li = el('li', { draggable: on, className: on ? '' : 'off' },
      el('span', { className: 'pos', textContent: on ? `${i + 1}.` : '' }),
      el('span', { className: 'handle', textContent: on ? '⠿' : '', title: on ? tr('dragTitle') : '' }),
      el('label', {}, el('input', { type: 'checkbox', checked: on }), el('span', { className: 'cam-text' },
        // The status is in the label, so a screen reader reads it with the camera name
        el('span', { className: 'cam-name', textContent: camName(cam) }), ' ', el('span', { className: 'status' }))),
      el('button', { type: 'button', textContent: '↑', disabled: !on || i === 0, hidden: !on, title: tr('up') }),
      el('button', { type: 'button', textContent: '↓', disabled: !on || i === last, hidden: !on, title: tr('down') }));
    li.dataset.id = id;
    renderStatus(li);
    li.querySelector('.handle').setAttribute('aria-hidden', 'true');
    const [up, down] = li.querySelectorAll('button');
    up.dataset.act = 'up'; up.setAttribute('aria-label', tr('upAria', camName(cam)));
    down.dataset.act = 'down'; down.setAttribute('aria-label', tr('downAria', camName(cam)));
    return li;
  };
  const rows = sel.order.map(row);
  // Two real lists with headings instead of a separator row, so screen readers count only cameras
  const list = (tag, titleId, items) => { const l = el(tag, {}, ...items); l.setAttribute('aria-labelledby', titleId); return l; };
  const parts = [el('h3', { id: 'camOnTitle', textContent: tr('onTitle') }),
    last >= 0 ? list('ol', 'camOnTitle', rows.slice(0, last + 1)) : el('p', { className: 'none', textContent: tr('noneSel') })];
  if (last < rows.length - 1) {
    parts.push(el('h3', { id: 'camOffTitle', textContent: tr('offTitle') }),
      list('ul', 'camOffTitle', rows.slice(last + 1)));
  }
  $camList.replaceChildren(...parts);
}

const $camLive = document.getElementById('camLive');
/** Screen reader announcement; the same text twice in a row would not be read again, so clear it first. */
function announce(text) {
  $camLive.textContent = '';
  requestAnimationFrame(() => { $camLive.textContent = text; });
}
const posText = id => tr('pos', camName(camById.get(id)), sel.order.indexOf(id) + 1, selectedCount());

/** After re-rendering the list, restores focus to the same row control (so the arrows can keep moving it). */
function refreshList(id, act) {
  dialogHooks.applySelection();
  renderCamList();
  if (!id) return;
  const li = camRow(id);
  let target = li?.querySelector(act === 'toggle' ? 'input' : `[data-act="${act}"]`);
  if (target?.disabled) target = li.querySelector('button:not(:disabled)');
  target?.focus();
  li?.scrollIntoView({ block: 'nearest' });
}

$camList.addEventListener('change', e => {
  const id = e.target.closest('li')?.dataset.id;
  if (!id || e.target.type !== 'checkbox') return;
  if (e.target.checked) {
    // A newly selected camera goes to the end of the selected ones, so the order of ticking is the tile order
    sel.off.delete(id);
    const othersSelected = selectedCount() - 1; // they occupy indices 0..othersSelected-1 (normalized)
    sel.order.splice(sel.order.indexOf(id), 1);
    sel.order.splice(othersSelected, 0, id);
  } else {
    sel.off.add(id);
  }
  normalize(sel);
  refreshList(id, 'toggle');
  announce(e.target.checked
    ? tr('selected', posText(id))
    : tr('unselected', camName(camById.get(id)), selectedCount(), camById.size));
});
$camList.addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('li').dataset.id;
  if (moveCam(id, sel.order.indexOf(id) + (btn.dataset.act === 'up' ? -1 : 1))) {
    refreshList(id, btn.dataset.act);
    announce(posText(id));
  }
});
document.querySelector('.cam-tools').addEventListener('click', e => {
  const act = e.target.closest('button')?.dataset.act;
  let msg;
  if (act === 'all') { sel.off.clear(); msg = tr('allMsg', camById.size); }
  else if (act === 'none') { sel.off = new Set(sel.order); msg = tr('noneMsg'); } // order is kept, so "select all" restores it
  else if (act === 'reset') {
    // The custom order is lost for good (it applies, and is saved, right away), so ask first
    if (isDefault() || !confirm(tr('resetConfirm'))) return;
    setSel(defaultSelection());
    msg = tr('resetMsg');
  }
  else return;
  refreshList();
  announce(msg);
});

// Row drag and drop (mouse). On touch and keyboard, the arrow buttons do the job.
let dragId = null;
const clearDropMarks = () => $camList.querySelectorAll('.drop-before, .drop-after')
  .forEach(li => li.classList.remove('drop-before', 'drop-after'));
const dropAfter = (li, e) => { const r = li.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
/** The row under the pointer, if our own drag can be dropped there (another selected camera); otherwise null. */
const dropTarget = e => {
  const li = e.target.closest?.('li[data-id]');
  if (!dragId || !li || li.dataset.id === dragId || sel.off.has(li.dataset.id) || sel.off.has(dragId)) return null;
  return li;
};
$camList.addEventListener('dragstart', e => {
  const li = e.target.closest?.('li[data-id]');
  if (!li || sel.off.has(li.dataset.id)) return;
  dragId = li.dataset.id;
  li.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
});
$camList.addEventListener('dragover', e => {
  if (!dragId) return; // foreign drags (text, links, files) are not accepted
  clearDropMarks();
  const li = dropTarget(e);
  if (!li) return;     // no preventDefault: the cursor shows "can't drop here"
  e.preventDefault();
  li.classList.add(dropAfter(li, e) ? 'drop-after' : 'drop-before');
});
$camList.addEventListener('dragleave', e => { if (!$camList.contains(e.relatedTarget)) clearDropMarks(); });
$camList.addEventListener('drop', e => {
  const li = dropTarget(e);
  const id = dragId;
  // Reset here: renderCamList() below replaces the source <li>, so its dragend never reaches $camList
  dragId = null;
  clearDropMarks();
  if (!li) return;
  e.preventDefault();
  const targetId = li.dataset.id, after = dropAfter(li, e);
  sel.order.splice(sel.order.indexOf(id), 1);
  sel.order.splice(sel.order.indexOf(targetId) + (after ? 1 : 0), 0, id);
  normalize(sel);
  refreshList();
  announce(posText(id));
});
$camList.addEventListener('dragend', () => {
  dragId = null;
  clearDropMarks();
  $camList.querySelector('.dragging')?.classList.remove('dragging');
});

$camsBtn.addEventListener('click', () => {
  renderCamList();
  checkCameras();
  $dlg.showModal();
  $camList.querySelector('input')?.focus(); // start on the list, not on "Zaznacz wszystkie"
});
$dlg.addEventListener('close', () => $camsBtn.focus());
closeOnBackdrop($dlg);
