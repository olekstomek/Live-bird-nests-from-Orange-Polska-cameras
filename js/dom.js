// Small DOM helper: builds elements without innerHTML.

/** el('a', { href, textContent }, ...children) */
export function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/**
 * A click on the backdrop closes the dialog. Both press and release must be on it, so that a text selection
 * dragged out of the dialog doesn't close it (the form fills the whole dialog, so only the backdrop targets the dialog).
 */
export function closeOnBackdrop(dialog) {
  let pressedOnBackdrop = false;
  dialog.addEventListener('pointerdown', e => { pressedOnBackdrop = e.target === dialog; });
  dialog.addEventListener('click', e => { if (pressedOnBackdrop && e.target === dialog) dialog.close(); });
}
