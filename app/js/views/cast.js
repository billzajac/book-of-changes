// The cast: yarrow stalks (49, three changes a line) or three coins. Six lines, then the turn.
import { h, s, fill, fmtDate, reducedMotion } from '../core/ui.js';
import { openSheet } from '../core/sheet.js';
import { castHexagram } from '../text/cast.js';
import { coinFace } from '../text/coin.js';
import { readCast, bitsOf, trigramsOf, TRIGRAMS } from '../text/hexagram.js';
import { figure, castFigure, hexFigure, picto } from '../text/figure.js';
import { getText, getIndex } from '../text/data.js';
import { journalStore } from '../text/pack.js';
import { track } from '../core/track.js';
import { state, syncer, syncUi } from '../app.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';
import { whyLink } from '../text/explain.js';
import { mapStrip } from './map-strip.js';

const METHOD_KEY = 'changes.method';
const VALUE_WORD = { 6: 'old open (six): moving', 7: 'young firm (seven)', 8: 'young open (eight)', 9: 'old firm (nine): moving' };
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'top'];
let activeRun = 0;

const getMethod = () => { try { return localStorage.getItem(METHOD_KEY) === 'coins' ? 'coins' : 'yarrow'; } catch { return 'yarrow'; } };
const setMethod = (m) => { try { localStorage.setItem(METHOD_KEY, m); } catch { /* fine */ } };

export async function castView() {
  activeRun++;
  const [text, idx] = await Promise.all([getText(), getIndex()]);
  const root = h('section', { class: 'cast' });
  let method = getMethod();
  const tabs = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Method' });
  const drawTabs = () => fill(tabs, ['yarrow', 'coins'].map((m) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(m === method), class: m === method ? 'on' : null,
    tabindex: m === method ? '0' : '-1',
    onclick: () => { method = m; setMethod(m); drawTabs(); },
    onkeydown: (e) => { // a radio group moves with the arrow keys
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      method = method === 'yarrow' ? 'coins' : 'yarrow'; setMethod(method); drawTabs();
      tabs.querySelector('[aria-checked="true"]')?.focus();
    },
  }, m === 'yarrow' ? 'Yarrow stalks' : 'Three coins')));
  drawTabs();

  const recent = h('div', { class: 'recent-box' }, recentList(text, idx));
  fill(root,
    h('header', { class: 'home-head' },
      h('h1', {}, 'Yi Jing ', h('span', { class: 'zh', lang: 'zh-Hant', text: '易經' })),
      h('p', { class: 'subtitle', text: 'Book of Changes' }),
      h('p', { class: 'intro' }, 'Cast a hexagram and read how its moving lines change it. ',
        h('a', { href: '#/about', text: 'About the book' }))),
    homeArt(),
    h('p', { class: 'lede', text: 'Settle. Bring a question or an idea, or only the day.' }),
    tabs,
    h('div', { class: 'row actions' }, h('button', { class: 'btn primary', type: 'button', text: 'Cast', onclick: () => run(root, method, text) })),
    h('p', { class: 'small how-link' }, h('a', { href: '#/how', class: 'muted', text: 'How does a cast work?' })),
    h('p', { class: 'small how-link' }, 'New here? ', h('a', { href: '#/about?s=big-picture', class: 'ref', text: 'The book in one picture' })),
    h('p', { class: 'small muted how-link' }, 'One book in ', h('a', { href: 'https://library.tensor.group/', class: 'muted', rel: 'noopener noreferrer', text: 'the Tensor Group Library' }), '.'),
    brushMark(PAGE_BRUSH.cast, { cls: 'center' }),
    recent,
  );
  // A sync can bring casts from another device: refresh the list in place.
  syncUi.onSyncNews(root, () => fill(recent, recentList(text, idx)), { onlyWhenChanged: true });
  return root;
}

function homeArt() {
  const title = 'Fu Xi contemplating a trigram';
  const image = () => h('img', {
    src: 'art/fuxi-guo-xu.jpg', alt: 'A seated figure in an animal-skin garment studies a trigram on a sheet beside a small pot.',
    width: 960, height: 578, loading: 'eager', decoding: 'async',
  });
  return h('figure', { class: 'home-art' },
    h('button', {
      type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `Enlarge ${title}`,
      onclick: () => openSheet({
        title,
        build: () => h('figure', { class: 'sheet-art' }, image(), h('figcaption', { text: 'Guo Xu, 1503 · Shanghai Museum' })),
      }),
    }, image()),
    h('figcaption', { text: `${title} · Guo Xu, 1503` }));
}

function nameOf(text, idx, n) { return `${n} ${text[n - 1].name}${idx[n]?.en ? ` · ${idx[n].en}` : ''}`; }

function recentList(text, idx) {
  const draws = [...state.journal.draws].reverse().slice(0, 8);
  if (!draws.length) return null;
  return h('div', { class: 'recent' }, h('h2', { text: 'Recent casts' }), h('ul', {},
    draws.map((d) => h('li', {}, h('a', { href: `#/h/${d.unit}?d=${d.id}` },
      d.values ? castFigure(d.values, { size: 26 }) : hexFigure(d.unit, { size: 26 }),
      h('span', {}, h('b', { lang: 'zh-Hant', text: nameOf(text, idx, d.unit) }), d.relating ? h('span', { class: 'muted' }, ' → ', h('span', { lang: 'zh-Hant', text: `${d.relating} ${text[d.relating - 1].name}` })) : null),
      h('span', { class: 'muted small', text: fmtDate(d.at) }))))));
}

// ---- The stage ----

const STALKS = 50;
const VB_W = 360, VB_H = 190;

async function run(root, method, text) {
  const myRun = ++activeRun;
  const stamp = syncer.stamp(); // the cast belongs to the account it began under (guardWrite)
  const cast = castHexagram(method);
  let skip = reducedMotion();
  const wait = (ms) => (skip ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));
  const alive = () => myRun === activeRun && root.isConnected;

  const field = s('svg', { class: method === 'coins' ? 'coins' : 'stalks', viewBox: `0 0 ${VB_W} ${VB_H}`, role: 'img', 'aria-label': method === 'coins' ? 'Three coins' : 'Fifty yarrow stalks' });
  const status = h('p', { class: 'cast-state', 'aria-live': 'polite' });
  const build = h('div', { class: 'build' }, figure([0, 0, 0, 0, 0, 0], { size: 120, ghostFrom: 0 }));
  const tally = h('ol', { class: 'tally', 'aria-label': 'Lines so far' });
  const skipBtn = h('button', { class: 'btn quiet', type: 'button', text: 'Skip', onclick: () => { skip = true; } });
  const strip = h('div', { class: 'strip-box' }, mapStrip('cast'));
  const stage = h('div', { class: 'stage' }, h('div', { class: 'stage-grid' }, field, h('div', { class: 'stage-side' }, build, tally)), status, strip, h('div', { class: 'row actions' }, skipBtn));
  fill(root, stage);

  const values = [];
  const stalks = method === 'yarrow' ? makeStalks(field) : null;
  const coins = method === 'coins' ? makeCoins(field) : null;

  for (let i = 0; i < 6; i++) {
    if (!alive()) return;
    const line = cast.lines[i];
    if (method === 'yarrow') await animateYarrow(stalks, line, i, status, wait);
    else await animateCoins(coins, line, i, status, wait);
    values.push(line.value);
    fill(build, castFigure([...values, ...Array(6 - values.length).fill(8)], { size: 120, ghostFrom: values.length }));
    tally.prepend(h('li', { class: line.value === 6 || line.value === 9 ? 'moving' : null }, h('span', { class: 'v', text: String(line.value) }), ` ${ORD[i]}: ${VALUE_WORD[line.value]}`));
    status.textContent = `The ${ORD[i]} line: ${line.value}, ${VALUE_WORD[line.value]}.`;
    await wait(700);
  }
  if (!alive()) return;

  const r = readCast(values);
  // The cast is made now (its id goes into the page's links); its save may wait while another tab removes the
  // journal, and then it lands on the journal as it is.
  const d = journalStore.recordDraw({ draws: [] }, { unit: r.primary, values, method, relating: r.relating, moving: r.moving });
  state.change((j) => { j.draws.push(d); }, stamp);
  track('cast', `${method} ${r.primary}`);
  skipBtn.remove();
  await reveal(stage, field, build, status, r, values, text, d, wait);
}

function makeStalks(svg) {
  // The 50th stalk is laid aside before every cast and never counted (大衍之數五十，其用四十有九).
  svg.append(s('line', { class: 'stalk witness', x1: VB_W / 2 - 40, y1: 30, x2: VB_W / 2 + 40, y2: 30 }),
    s('text', { class: 'stalk-note', x: VB_W / 2, y: 18, 'text-anchor': 'middle', text: 'the fiftieth stalk, set aside: it watches' }));
  const els = [];
  const n = STALKS - 1;
  for (let i = 0; i < n; i++) {
    const x = 20 + i * ((VB_W - 40) / (n - 1));
    const el = s('line', { class: 'stalk', x1: x, y1: 50, x2: x + (i % 3) - 1, y2: 178 });
    els.push(el); svg.append(el);
  }
  return els;
}

async function animateYarrow(stalks, line, i, status, wait) {
  let pool = stalks.slice();
  pool.forEach((el) => { el.setAttribute('class', 'stalk'); el.style.transform = ''; });
  for (let c = 0; c < 3; c++) {
    const ch = line.changes[c];
    const active = pool.slice(0, ch.left + ch.right);
    const left = active.slice(0, ch.left);
    const right = active.slice(ch.left);
    status.textContent = `Line ${i + 1}, change ${c + 1} of 3: ${active.length} stalks divide, ${ch.left} and ${ch.right}.`;
    left.forEach((el) => { el.style.transform = 'translateX(-14px)'; });
    right.forEach((el) => { el.style.transform = 'translateX(14px)'; });
    await wait(c === 0 ? 520 : 380);
    const hung = right[0];
    hung.classList.add('hung');
    hung.style.transform = 'translate(14px, -30px) rotate(-12deg)';
    await wait(260);
    const restL = left.slice(left.length - ch.remL);
    const restR = right.slice(1).slice(right.length - 1 - ch.remR);
    for (const el of [...left.slice(0, left.length - ch.remL), ...right.slice(1, right.length - ch.remR)]) el.classList.add('counted');
    status.textContent = `Counting each heap by fours… ${ch.remL} and ${ch.remR} remain; with the hung stalk, ${ch.aside} set aside.`;
    await wait(420);
    for (const el of [...restL, ...restR]) { el.classList.add('aside'); el.style.transform += ' translateY(-30px)'; }
    await wait(380);
    const asideSet = new Set([hung, ...restL, ...restR]);
    pool = active.filter((el) => !asideSet.has(el));
    asideSet.forEach((el) => { el.classList.add('gone'); });
    pool.forEach((el) => { el.setAttribute('class', 'stalk'); el.style.transform = ''; });
    await wait(260);
  }
  status.textContent = `${pool.length} stalks remain. ${pool.length} ÷ 4 = ${line.value}.`;
  await wait(420);
}

function makeCoins(svg) {
  return [0, 1, 2].map((k) => {
    const body = s('g', { class: 'coin' });
    const label = s('text', { class: 'face', y: 65, 'text-anchor': 'middle' });
    svg.append(s('g', { transform: `translate(${80 + k * 100} 95)` }, body, label));
    return { body, label };
  });
}

async function animateCoins(coins, line, i, status, wait) {
  status.textContent = `Line ${i + 1}: three coins in the air.`;
  coins.forEach(({ body, label }) => {
    label.textContent = '';
    fill(body, coinFace(null));
    body.classList.add('spin');
  });
  await wait(650);
  line.coins.forEach((v, k) => {
    const { body, label } = coins[k];
    body.classList.remove('spin');
    fill(body, coinFace(v));
    label.textContent = v === 3 ? 'face · 3' : 'back · 2';
  });
  status.textContent = `${line.coins.map((v) => v === 3 ? 'face 3' : 'back 2').join(' + ')} = ${line.value}.`;
  await wait(500);
}

async function reveal(stage, field, build, status, r, values, text, d, wait) {
  const tri = trigramsOf(r.primary);
  const name = (n) => `${n} ${text[n - 1].name}`;
  field.remove();
  const primaryFig = castFigure(values, { size: 120, label: `Hexagram ${name(r.primary)}` });
  const card = (n, fig, cap) => h('a', { class: 'turn-card', href: `#/h/${n}?d=${d.id}` },
    fig, h('span', { class: 'turn-num', text: String(n) }), h('span', { class: 'turn-name', lang: 'zh-Hant', text: text[n - 1].name }), h('span', { class: 'muted small', text: cap }));
  const turn = h('div', { class: 'turn' }, card(r.primary, primaryFig, 'the moment'));
  fill(build, turn);
  status.replaceChildren(
    picto(tri.upper, { size: 22 }), ` ${TRIGRAMS[tri.upper].imageEn} above, `, picto(tri.lower, { size: 22 }), ` ${TRIGRAMS[tri.lower].imageEn} below. `,
    r.moving.length ? `${r.moving.length} moving line${r.moving.length > 1 ? 's' : ''}: the moment is turning. ` : 'No line moves: the moment stands as it is. ',
    r.moving.length ? whyLink('becomes', 'what it becomes?') : whyLink('moving', 'why do lines move?'));
  fill(stage.querySelector('.strip-box'), mapStrip(r.relating ? 'becomes' : 'moment', { from: r.primary, to: r.relating }));
  if (r.relating) {
    await wait(900);
    turn.append(h('span', { class: 'turn-arrow', 'aria-hidden': 'true', text: '→' }));
    const relFig = figure(bitsOf(r.relating), { size: 120, label: `Becomes ${name(r.relating)}` });
    relFig.classList.add('arriving');
    const a = card(r.relating, relFig, 'what it becomes');
    a.href = `#/h/${r.relating}?d=${d.id}`; // with the draw: that page knows it is what the cast became
    turn.append(a);
  }
  stage.querySelector('.stage-grid').classList.add('done');
  stage.append(h('div', { class: 'row actions' },
    h('a', { class: 'btn primary', href: `#/h/${r.primary}?d=${d.id}`, text: `Read ${name(r.primary)}` }),
    h('button', { class: 'btn quiet', type: 'button', text: 'Cast again', onclick: () => { location.hash = '#/'; dispatchEvent(new HashChangeEvent('hashchange')); } })));
  const offer = syncUi.syncCard(); // the sync card, until the reader turns sync on or says "Not now"
  if (offer) stage.append(offer);
}
