// A small stand-in for the browser, so a page built with core/ui.js runs in Node: a document of elements and
// text nodes (attributes, classList, listeners, focus, replaceWith), location.hash, history.replaceState, and
// timers that run only when the test calls tick(ms). No layout and no CSS: getBoundingClientRect() returns an
// element's `rect` (a test sets it; all zeros by default), and scrollBy() only records its call in `scrolls`.
// querySelector and closest take simple selectors only (tag, .class, [attr], [attr="v"], one :not(), comma lists).
// restore() puts the real globals back.

class FakeNode {
  constructor() { this.parentNode = null; this.childNodes = []; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get children() { return this.childNodes.filter((c) => c instanceof FakeElement); }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  insertBefore(n, ref) {
    n.remove();
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, n);
    n.parentNode = this;
    return n;
  }
  replaceChildren(...nodes) { for (const c of [...this.childNodes]) c.remove(); this.append(...nodes); }
  get isConnected() {
    let n = this;
    while (n.parentNode) n = n.parentNode;
    return n instanceof FakeDocument;
  }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) {
    for (const c of [...this.childNodes]) c.remove();
    if (v !== '') this.append(String(v));
  }
  append(...nodes) {
    for (const n of nodes) {
      const c = typeof n === 'string' ? new FakeText(n) : n;
      c.remove();
      c.parentNode = this;
      this.childNodes.push(c);
    }
  }
  remove() {
    if (!this.parentNode) return;
    const kids = this.parentNode.childNodes;
    kids.splice(kids.indexOf(this), 1);
    this.parentNode = null;
  }
  /** As in the DOM: a node with no parent does nothing. */
  replaceWith(...nodes) {
    const parent = this.parentNode;
    if (!parent) return;
    const list = nodes.map((n) => (typeof n === 'string' ? new FakeText(n) : n));
    for (const n of list) n.remove();
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1, ...list);
    for (const n of list) n.parentNode = parent;
    this.parentNode = null;
  }
}

/** True when el matches one of the simple selectors in a comma list: tag, .class, [attr], [attr="v"], and one :not(...) of those. */
function matches(el, selector) {
  return selector.split(',').some((part) => {
    const not = /^(.*):not\((.*)\)\s*$/.exec(part);
    if (not) return matches(el, not[1]) && !matches(el, not[2]);
    const m = /^\s*([a-z][\w-]*)?((?:\.[\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)\s*$/i.exec(part);
    if (!m) throw new Error(`fake-browser: selector not supported: ${part}`);
    const [, tag, classes, attrs] = m;
    if (tag && el.tagName !== tag.toUpperCase()) return false;
    const have = (el.getAttribute('class') || '').split(/\s+/);
    if (classes.split('.').filter(Boolean).some((c) => !have.includes(c))) return false;
    for (const [, k, v] of attrs.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      const a = el.getAttribute(k);
      if (a === null || (v !== undefined && a !== v)) return false;
    }
    return true;
  });
}

class FakeText extends FakeNode {
  constructor(data) { super(); this.data = data; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}

class FakeElement extends FakeNode {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.listeners = new Map();
    this.hidden = false;
    this.value = '';
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.get(k) ?? null; }
  removeAttribute(k) { this.attributes.delete(k); }
  /** data-* attributes by their camelCase name, as in the DOM. */
  get dataset() {
    const attr = (k) => `data-${String(k).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    return new Proxy({}, {
      get: (_, k) => this.getAttribute(attr(k)) ?? undefined,
      set: (_, k, v) => { this.setAttribute(attr(k), v); return true; },
    });
  }
  get classList() {
    const list = () => (this.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    return {
      add: (...c) => this.setAttribute('class', [...new Set([...list(), ...c])].join(' ')),
      remove: (...c) => this.setAttribute('class', list().filter((x) => !c.includes(x)).join(' ')),
      contains: (c) => list().includes(c),
      toggle: (c, on = !list().includes(c)) => { if (on) this.classList.add(c); else this.classList.remove(c); return on; },
    };
  }
  querySelectorAll(selector) { return elements(this).slice(1).filter((e) => matches(e, selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector) { for (let n = this; n instanceof FakeElement; n = n.parentNode) if (matches(n, selector)) return n; return null; }
  addEventListener(type, fn) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
  removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn)); }
  /** ev: a plain object with a type (and key, for a key event); preventDefault() is added. */
  dispatchEvent(ev) {
    const e = { preventDefault() {}, stopPropagation() {}, target: this, ...ev };
    for (const fn of this.listeners.get(e.type) ?? []) fn(e);
    return true;
  }
  click() { this.dispatchEvent({ type: 'click' }); }
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, ...this.rect }; }
  focus() { this.ownerDocument().activeElement = this; }
  blur() { const d = this.ownerDocument(); if (d.activeElement === this) d.activeElement = null; }
  ownerDocument() { let n = this; while (n.parentNode) n = n.parentNode; return n instanceof FakeDocument ? n : {}; }
}

class FakeDocument extends FakeNode {
  constructor() {
    super();
    this.activeElement = null;
    this.body = new FakeElement('body');
    this.append(this.body);
  }
  createElement(tag) { return new FakeElement(tag); }
  getElementById(id) { return elements(this).find((e) => e.getAttribute('id') === id) ?? null; }
  querySelectorAll(selector) { return elements(this).filter((e) => matches(e, selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  createElementNS(ns, tag) { return new FakeElement(tag); }
  createTextNode(s) { return new FakeText(String(s)); }
}

/** Every element under root (root included), in document order. */
export function elements(root) {
  const out = [];
  const walk = (n) => { if (n instanceof FakeElement) out.push(n); n.childNodes.forEach(walk); };
  walk(root);
  return out;
}

export function fakeBrowser({ hash = '#/' } = {}) {
  const names = ['document', 'Node', 'Element', 'location', 'history', 'setTimeout', 'clearTimeout', 'matchMedia', 'scrollBy'];
  const saved = names.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });

  const document = new FakeDocument();
  const location = { hash };
  set('document', document);
  set('Node', FakeNode);
  set('Element', FakeElement);
  set('location', location);
  set('history', { state: null, replaceState(state, title, url) { this.state = state; if (url !== undefined) location.hash = String(url); } });
  const scrolls = [];
  set('matchMedia', () => ({ matches: false }));
  set('scrollBy', (o) => { scrolls.push(o); });

  // Timers: a callback runs only inside tick(ms), at its due time, in due order.
  let now = 0;
  let seq = 0;
  const timers = new Map();
  set('setTimeout', (fn, ms = 0, ...args) => { timers.set(++seq, { at: now + Math.max(0, Number(ms) || 0), fn, args }); return seq; });
  set('clearTimeout', (id) => { timers.delete(id); });
  function tick(ms) {
    const end = now + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn(...due[1].args);
    }
    now = end;
  }

  function restore() {
    for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
  return { document, location, tick, restore, scrolls };
}
