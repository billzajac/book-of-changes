import { h, s, fill } from '../core/ui.js';
import { exampleLine, exampleCast } from '../text/cast-examples.js';
import { coinFace } from '../text/coin.js';
import { castFigure, hexFigure } from '../text/figure.js';

const LINE = {
  6: 'old open, turning firm', 7: 'young firm, staying firm',
  8: 'young open, staying open', 9: 'old firm, turning open',
};

// The How page plays a finite sequence of still frames. Manual controls share the same cursor.
export function walkthroughPlayback({ render, connected, schedule = setTimeout, cancel = clearTimeout }) {
  let steps = [];
  let index = 0;
  let timer = null;
  let version = 0;
  const last = () => index >= steps.length - 1;
  const show = () => render(steps[index], index, timer !== null, steps.length);

  function stop() {
    version++;
    if (timer !== null) cancel(timer);
    timer = null;
  }

  function queue(delay) {
    const turn = ++version;
    timer = schedule(() => {
      if (turn !== version) return;
      timer = null;
      if (!connected()) return;
      index++;
      if (!last()) queue(2500);
      show();
    }, delay);
  }

  return {
    play() {
      if (timer !== null || last()) return;
      queue(1000);
      show();
    },
    pause() { stop(); show(); },
    next() {
      if (last()) return;
      stop();
      index++;
      show();
    },
    restart(newSteps = steps) {
      stop();
      steps = newSteps;
      index = 0;
      show();
    },
  };
}

// A counted heap has a gap after each group of four and lifts its final remainder.
export function heap(label, count, kept = null) {
  const strokes = [];
  let x = 3;
  for (let i = 0; i < count; i++) {
    const remainder = kept !== null && i >= count - kept;
    if (i > 0 && kept !== null && i % 4 === 0) x += remainder ? 5 : 3;
    const y = remainder ? 2 : 9;
    strokes.push(s('line', { class: remainder ? 'kept' : null, x1: x + 2, x2: x, y1: y, y2: y + 29 }));
    x += 5;
  }
  return h('div', { class: 'demo-heap' },
    h('span', { text: `${label} · ${count}` }),
    s('svg', { width: x + 1, height: 42, viewBox: `0 0 ${x + 1} 42`, 'aria-hidden': 'true' }, strokes),
    kept === null ? null : h('small', { text: `${count - kept} counted · ${kept} kept` }));
}

function stalks(...items) {
  return h('div', { class: 'demo-stalks' },
    h('div', { class: 'demo-witness', text: 'Fiftieth stalk · set aside' }),
    h('div', { class: 'demo-heaps' }, items));
}

function result(line, arithmetic) {
  const sums = [arithmetic].flat();
  return h('div', { class: 'demo-result' },
    ...sums.map((text) => h('span', { class: 'demo-sum', text })),
    castFigure([line.value], { size: 88, label: `Line ${line.value}, ${LINE[line.value]}` }),
    h('span', { text: LINE[line.value] }));
}

// A set-aside of 5 (first change) or 4 (later change) is small and counts 3; 9 or 8 is large and counts 2.
const small = (ch) => ch.aside <= 5;

function yarrowSteps(line) {
  const start = line.changes[0].left + line.changes[0].right;
  const steps = [{
    caption: `Lay one of the fifty stalks aside for the whole cast. The other ${start} make the first line.`,
    draw: () => stalks(heap('Working stalks', start)),
  }];
  line.changes.forEach((ch, i) => {
    const change = `Change ${i + 1} of 3.`;
    const right = ch.right - ch.hung;
    const held = () => h('div', { class: 'demo-held', text: `${ch.hung} held between the fingers` });
    steps.push(
      { caption: `${change} Divide ${ch.left + ch.right} stalks into two heaps, with ${ch.left} on the left and ${ch.right} on the right.`,
        draw: () => stalks(heap('Left heap', ch.left), heap('Right heap', ch.right)) },
      { caption: `${change} Take one stalk from the right heap and hold it between the fingers. The right heap now has ${right}.`,
        draw: () => stalks(heap('Left heap', ch.left), heap('Right heap', right), held()) },
      { caption: `${change} Count each heap in fours, keeping its last group of one to four. Keep ${ch.remL} from the left and ${ch.remR} from the right.`,
        draw: () => stalks(heap('Left heap', ch.left, ch.remL), heap('Right heap', right, ch.remR), held()) },
      { caption: `${change} Set aside ${ch.hung} + ${ch.remL} + ${ch.remR} = ${ch.aside} stalks: a ${small(ch) ? 'small' : 'large'} set-aside, counted as ${small(ch) ? 3 : 2}. ${ch.rest} remain${i < 2 ? ' for the next change' : ' after the third change'}.`,
        draw: () => stalks(heap('Set aside this change', ch.aside), heap('Remaining stalks', ch.rest)) },
    );
  });
  const sum = `${line.changes.at(-1).rest} ÷ 4 = ${line.value}`;
  const shortcut = `${line.changes.map((ch) => (small(ch) ? 3 : 2)).join(' + ')} = ${line.value}`;
  steps.push({ caption: `Divide the remaining stalks by four. ${sum}. Or add the three counts: ${shortcut}. Both give ${line.value}. The line is ${LINE[line.value]}.`,
    draw: () => result(line, [sum, shortcut]) });
  return steps;
}

function coinField(values) {
  return h('div', { class: 'demo-coins' }, values.map((v) => h('figure', {},
    s('svg', { viewBox: '-42 -42 84 84', 'aria-hidden': 'true' }, coinFace(v)),
    v === null ? null : h('figcaption', { text: v === 3 ? 'Face · 3' : 'Back · 2' }))));
}

function coinSteps(line) {
  const sum = `${line.coins.join(' + ')} = ${line.value}`;
  return [
    { caption: 'Toss three coins together. Four characters mark the face, worth 3. A crescent marks the back, worth 2.',
      draw: () => coinField([null, null, null]) },
    { caption: `The coins land ${line.coins.map((v) => v === 3 ? 'face (3)' : 'back (2)').join(', ')}.`,
      draw: () => coinField(line.coins) },
    { caption: `Add the three coins. ${sum}. The line is ${LINE[line.value]}.`,
      draw: () => result(line, sum) },
  ];
}

function growingFigure(lines, count) {
  const values = lines.slice(0, count).map((line) => line.value);
  const label = count ? `Line values from the bottom up, ${values.join(', ')}` : 'Six empty line positions';
  return castFigure([...values, ...Array(6 - count).fill(8)], { size: 85, ghostFrom: count, label });
}

function fullSteps(method) {
  const { lines, reading } = exampleCast(method);
  const steps = [{
    caption: 'Six lines make a hexagram. Place the first at the bottom and each new line above it.' +
      (method === 'yarrow' ? ' Start each line with all 49 working stalks.' : ''),
    draw: () => growingFigure(lines, 0),
  }];
  lines.forEach((line, i) => {
    const balance = method === 'coins' ? `${line.coins.join(' + ')} = ${line.value}` :
      line.changes.map((ch) => ch.rest).join(' → ');
    const count = method === 'coins' ? `The coins give ${balance}.` :
      `The three changes leave ${line.changes.map((ch) => ch.rest).join(', then ')} stalks. Divide the last count by four to get ${line.value}.`;
    steps.push({
      caption: `Line ${i + 1}${i === 0 ? ' (bottom)' : i === 5 ? ' (top)' : ''}. ${count} This line is ${LINE[line.value]}.`,
      draw: () => h('div', { class: 'demo-build' }, growingFigure(lines, i + 1),
        h('div', {}, h('small', { text: method === 'coins' ? 'Coin total' : 'Stalks remaining' }),
          h('span', { class: 'demo-sum', text: balance }), h('span', { text: `Line value · ${line.value}` }))),
    });
  });
  const link = (n, moving) => h('a', { href: `#/h/${n}` },
    hexFigure(n, { size: 72, moving, label: `Hexagram ${n}` }), h('span', { text: `Read ${n}` }));
  steps.push({
    caption: `Hexagram ${reading.primary} becomes hexagram ${reading.relating} when lines ${reading.moving.join(' and ')} turn.`,
    draw: () => h('div', { class: 'demo-turn' }, link(reading.primary, reading.moving),
      h('span', { 'aria-hidden': 'true', text: '→' }), link(reading.relating, [])),
  });
  return steps;
}

export function howDemo() {
  const route = location.hash;
  const selected = { method: 'yarrow', mode: 'line', value: 6 };
  const root = h('section', { class: 'how-demo', 'aria-label': 'Guided walkthrough' });
  const field = h('div', { class: 'demo-field' });
  const status = h('p', { class: 'demo-status', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const play = h('button', { class: 'btn primary', type: 'button' });
  const next = h('button', { class: 'btn quiet', type: 'button', text: 'Next step' });
  const restart = h('button', { class: 'link-btn', type: 'button', text: 'Restart' });
  let shown;
  const control = walkthroughPlayback({
    connected: () => root.isConnected && location.hash === route,
    render(step, index, playing, total) {
      play.textContent = playing ? 'Pause' : 'Play';
      play.onclick = playing ? control.pause : control.play;
      const ended = String(index === total - 1);
      play.setAttribute('aria-disabled', ended);
      next.setAttribute('aria-disabled', ended);
      if (step === shown) return;
      shown = step;
      fill(status, h('span', { class: 'demo-step', text: `Step ${index + 1} of ${total}` }), ' ', step.caption);
      fill(field, step.draw());
    },
  });
  next.onclick = control.next;
  restart.onclick = () => control.restart();

  function choices(key, label, options) {
    const group = h('div', { class: 'demo-choices', role: 'group', 'aria-label': label });
    if (key === 'value') group.append(h('span', { class: 'demo-label', text: 'Line value' }));
    for (const [value, name] of options) {
      const button = h('button', { type: 'button', text: name, 'aria-pressed': String(value === selected[key]),
        onclick: () => {
          if (selected[key] === value) return;
          group.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          selected[key] = value;
          load();
        } });
      group.append(button);
    }
    return group;
  }

  const methods = choices('method', 'Method', [['yarrow', 'Yarrow stalks'], ['coins', 'Three coins']]);
  const modes = choices('mode', 'Walkthrough', [['line', 'One line up close'], ['full', 'A full hexagram']]);
  const values = choices('value', 'Line value', [6, 7, 8, 9].map((v) => [v, String(v)]));
  function load() {
    values.hidden = selected.mode !== 'line';
    if (selected.mode === 'full') control.restart(fullSteps(selected.method));
    else {
      const line = exampleLine(selected.method, selected.value);
      control.restart(selected.method === 'coins' ? coinSteps(line) : yarrowSteps(line));
    }
  }

  root.append(methods, modes, values, h('div', { class: 'demo-controls' }, play, next, restart), status, field);
  load();
  return root;
}
