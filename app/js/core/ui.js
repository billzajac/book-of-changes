// Small DOM helpers. Text always goes in via textContent — never innerHTML. (Core: no text-specific code.)

export function h(tag, attrs = {}, ...children) {
  const el = tag === 'svg' || attrs.svg
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false || k === 'svg') continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

export function s(tag, attrs = {}, ...children) {
  return h(tag, { ...attrs, svg: true }, ...children);
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Replace an element's children, skipping null and false (native replaceChildren() prints "null"). */
export function fill(el, ...children) {
  clear(el);
  append(el, children);
  return el;
}

export function clear(el) { while (el.firstChild) el.firstChild.remove(); return el; }

/** A persistent "Update ready" banner that other toasts cannot replace. */
export function showUpdate(onRefresh) {
  let el = document.getElementById('update');
  if (!el) { el = h('div', { id: 'update', role: 'status' }); document.body.append(el); }
  fill(el, 'Update ready. ', h('button', { type: 'button', text: 'Refresh', onclick: () => { el.remove(); onRefresh(); } }));
}

let toastTimer;
export function toast(msg, { action, onAction, warn = false, ms = 3500 } = {}) {
  const t = document.getElementById('toast');
  clear(t);
  t.className = warn ? 'warn' : '';
  t.append(document.createTextNode(msg));
  if (action) t.append(h('button', { type: 'button', text: action, onclick: () => { t.hidden = true; onAction?.(); } }));
  t.hidden = false;
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

export const pad2 = (n) => String(n).padStart(2, '0');

export function fmtDate(iso) {
  return new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Keep a text box above the phone keyboard while the reader types (page boxes only). */
export function keepAboveKeyboard(el) {
  const vv = window.visualViewport;
  if (!vv) return el;
  let queued = false;
  const fit = () => {
    queued = false;
    if (!el.isConnected || document.activeElement !== el) return;
    const r = el.getBoundingClientRect();
    const top = Math.max(vv.offsetTop, document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0) + 12;
    const bottom = vv.offsetTop + vv.height - 12;
    if (r.height > bottom - top) return;
    const d = r.bottom > bottom ? r.bottom - bottom : r.top < top ? r.top - top : 0;
    if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'auto' });
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(fit); } };
  el.addEventListener('focus', () => { vv.addEventListener('resize', later); later(); setTimeout(later, 350); });
  el.addEventListener('blur', () => vv.removeEventListener('resize', later));
  return el;
}
