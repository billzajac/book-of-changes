// A small stand-in for the browser, so a page built with core/ui.js runs in Node: a document of elements and
// text nodes (attributes, listeners, focus), location.hash, history.replaceState, and timers that run only
// when the test calls tick(ms). No layout, no CSS, no selectors. restore() puts the real globals back.

class FakeNode {
  constructor() { this.parentNode = null; this.childNodes = []; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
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
  addEventListener(type, fn) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
  removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn)); }
  /** ev: a plain object with a type (and key, for a key event); preventDefault() is added. */
  dispatchEvent(ev) {
    const e = { preventDefault() {}, stopPropagation() {}, target: this, ...ev };
    for (const fn of this.listeners.get(e.type) ?? []) fn(e);
    return true;
  }
  click() { this.dispatchEvent({ type: 'click' }); }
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
  const names = ['document', 'Node', 'location', 'history', 'setTimeout', 'clearTimeout'];
  const saved = names.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });

  const document = new FakeDocument();
  const location = { hash };
  set('document', document);
  set('Node', FakeNode);
  set('location', location);
  set('history', { replaceState: (state, title, url) => { location.hash = String(url); } });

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
  return { document, location, tick, restore };
}
