// The I Ching search documents (scripts/build-search.mjs), read from the hexagram files, text.json, and translators.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hexagramDocs } from '../scripts/build-search.mjs';
import { loadModel, loadIndex, rank, knowsAWord } from '../app/js/core/search.js';
import { visibleResults, searchResults } from '../app/js/core/search-view.js';
import { SUGGEST, FILTERS, LABEL, resultHref } from '../app/js/text/search.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const hexagrams = readdirSync(new URL('app/data/hexagrams/', root)).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => read(`app/data/hexagrams/${f}`));
const text = read('app/data/text.json');
const translators = read('app/data/translators.json');
const docs = hexagramDocs({ hexagrams, text, translators });
const find = (type, key) => docs.find((d) => d.type === type && JSON.stringify(d.key) === JSON.stringify(key));

test('one doc per hexagram, line, note, lens, question, reading, profile, and Chinese judgment, image, and line', () => {
  const sum = (f) => hexagrams.reduce((s, r) => s + f(r), 0);
  const want = {
    hexagram: hexagrams.length,
    line: sum((r) => text[r.n - 1].lines.length),
    note: sum((r) => Object.keys(r.notes || {}).length),
    lens: sum((r) => Object.keys(r.lenses || {}).length),
    question: sum((r) => (r.questions || []).length),
    reading: sum((r) => (r.translators || []).length),
    translator: Object.keys(translators.translators).length, // the profiles, not `ours`
    'zh-judgment': text.length, // the Chinese, from text.json: the text the page shows
    'zh-image': text.length,
    'zh-line': text.reduce((s, t) => s + t.lines.length, 0),
  };
  const got = {};
  for (const d of docs) got[d.type] = (got[d.type] || 0) + 1;
  assert.deepEqual(got, want);
  // These do not grow with new notes: 64 hexagrams, 6 lines each plus 用九 and 用六, 15 profiles.
  assert.deepEqual([got.hexagram, got.line, got.translator], [64, 386, 15]);
  assert.deepEqual([got['zh-judgment'], got['zh-image'], got['zh-line']], [64, 64, 386]);
  assert.equal(new Set(docs.map((d) => `${d.type} ${JSON.stringify(d.key)}`)).size, docs.length, 'keys are unique per type');
});

test('every doc has a type, key, title, body, and units of hexagram numbers', () => {
  for (const d of docs) {
    const at = `${d.type} ${JSON.stringify(d.key)}`;
    assert.ok(typeof d.type === 'string' && d.type, at);
    assert.ok(d.key != null, at);
    assert.ok(typeof d.title === 'string' && d.title.trim(), at);
    assert.ok(typeof d.body === 'string' && d.body.trim(), at);
    assert.ok(Array.isArray(d.units) && d.units.every((n) => Number.isInteger(n) && n >= 1 && n <= 64), at);
    if (d.type === 'translator') assert.deepEqual(d.units, [], at);
    else assert.deepEqual(d.units, [Array.isArray(d.key) ? d.key[0] : d.key], at);
  }
});

test('no title, body, or snippet keeps [[markup]]', () => {
  for (const d of docs) {
    for (const f of ['title', 'body', 'snippet']) if (d[f] != null) assert.doesNotMatch(d[f], /\[\[|\]\]|\|/, `${d.type} ${JSON.stringify(d.key)} ${f}`);
  }
});

test('titles and keys name the hexagram, the line, the reflection, and the translator', () => {
  assert.equal(find('hexagram', 1).title, '1 乾 · Sky Moving');
  assert.equal(find('line', [1, 1]).title, '1 乾 · 初九');
  assert.equal(find('line', [1, 5]).title, '1 乾 · 九五');
  assert.equal(find('line', [2, 7]).title, '2 坤 · 用六'); // 用六 is position 7, so #/h/2?l=7 finds it
  assert.equal(find('line', [3, 7]), undefined);
  assert.equal(find('note', [1, 'long']).title, '龍: The Dragon');
  assert.equal(find('lens', [1, 'ground']).title, 'The ground · 1 乾');
  assert.equal(find('question', [1, 'hidden-is-not-less']).title, 'Power that stays hidden until its time is as complete as power in full flight.');
  assert.equal(find('reading', [1, 0]).title, 'Legge on 元亨利貞');
  assert.equal(find('reading', [1, 1]).title, 'Wilhelm on 乾 and 貞'); // "Richard Wilhelm, English by Cary F. Baynes"
  assert.equal(find('reading', [27, 3]).title, 'Ritsema and Karcher on 顛 and 拂');
  assert.equal(find('translator', 'ritsema').title, 'Rudolf Ritsema and Stephen Karcher, 1994');
  assert.equal(find('translator', 'ours'), undefined);
  // The Chinese docs: the section names the page gives (卦辭, 大象), and the line label.
  assert.equal(find('zh-judgment', 1).title, '1 乾 · 卦辭');
  assert.equal(find('zh-image', 48).title, '48 井 · 大象');
  assert.equal(find('zh-line', [1, 1]).title, '1 乾 · 初九');
  assert.equal(find('zh-line', [2, 7]).title, '2 坤 · 用六');
});

test('bodies hold the renderings and the commentary; snippets come from the plan', () => {
  const h1 = find('hexagram', 1);
  for (const part of ['Dragon Hidden, Dragon Flying', hexagrams[0].moment, 'Source. Flowing through.', 'The sky moves, unflagging.']) assert.ok(h1.body.includes(part), part);
  const l1 = find('line', [1, 1]);
  assert.ok(l1.body.startsWith('Dragon under water. / Do not use.'), l1.body.slice(0, 60));
  assert.ok(l1.body.includes('The first firm line lies at the bottom'));
  const q = find('question', [1, 'hidden-is-not-less']);
  const firstPrompt = hexagrams[0].questions.find((question) => question.id === 'hidden-is-not-less').prompts[0];
  assert.equal(q.snippet, firstPrompt);
  assert.ok(q.body.startsWith(`${q.title} ${firstPrompt}`));
  const legge = find('translator', 'legge');
  assert.equal(legge.snippet, translators.translators.legge.frame);
  const profile = translators.translators.legge;
  for (const part of ['Sacred Books of the East', 'The commentary tradition', 'Cheng Yi and Zhu Xi', 'Red Sea', profile.sees, profile.hides]) assert.ok(legge.body.includes(part), part);
  // A Chinese doc is the Chinese text alone, as the page shows it; its snippet comes from it too.
  assert.equal(find('zh-judgment', 1).body, '元亨。利貞。');
  assert.equal(find('zh-image', 1).body, '天行健，君子以自強不息。');
  assert.equal(find('zh-line', [1, 1]).body, '潛龍勿用。');
  assert.equal(find('zh-line', [48, 1]).body, text[47].lines[0].zh);
  for (const d of docs.filter((x) => x.type.startsWith('zh-'))) assert.equal(d.snippet, undefined, d.title);
});

test('names: the Chinese and English name of each hexagram, and the surnames of each translator', () => {
  assert.deepEqual(find('hexagram', 48).names, ['井', 'The Well', 'Well']); // "well" alone, too
  assert.deepEqual(find('hexagram', 18).names, ['蠱', 'Decay']);
  assert.deepEqual(find('translator', 'legge').names, ['Legge', 'James Legge']);
  assert.deepEqual(find('translator', 'wilhelm').names, ['Wilhelm', 'Baynes', 'Richard Wilhelm', 'Cary F. Baynes']); // "Richard Wilhelm, English by Cary F. Baynes"
  assert.deepEqual(find('translator', 'ritsema').names, ['Ritsema and Karcher', 'Ritsema', 'Karcher', 'Rudolf Ritsema', 'Stephen Karcher']);
  for (const d of docs) if (d.type !== 'hexagram' && d.type !== 'translator') assert.equal(d.names, undefined, `${d.type} ${d.title}`);
});

test('a Chinese doc leads where its rendering leads; "The text" filter and a label cover each type', () => {
  assert.equal(resultHref(find('zh-line', [1, 1])), '#/h/1?l=1');
  assert.equal(resultHref(find('zh-line', [2, 7])), '#/h/2?l=7');
  assert.equal(resultHref(find('line', [2, 7])), '#/h/2?l=7');
  assert.equal(resultHref(find('zh-judgment', 48)), '#/h/48');
  assert.equal(resultHref(find('zh-image', 48)), '#/h/48');
  assert.equal(resultHref(find('hexagram', 48)), '#/h/48');
  const textFilter = FILTERS.find(([k]) => k === 'text')[2];
  for (const type of new Set(docs.map((d) => d.type))) assert.ok(LABEL[type], type);
  for (const type of ['hexagram', 'line', 'zh-judgment', 'zh-image', 'zh-line']) assert.ok(textFilter.includes(type), type);
});

// The built index (npm run build) and the model, as the page loads them.
const meta = read('app/model/potion-r29k-256-q4.json');
const bin = readFileSync(new URL('app/model/potion-r29k-256-q4.bin', root));
const model = loadModel(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const ix = read('app/data/search/index.json');
const vb = readFileSync(new URL('app/data/search/vecs.bin', root));
const index = loadIndex(ix, vb.buffer.slice(vb.byteOffset, vb.byteOffset + vb.byteLength)); // as the page loads it
const shown = (q) => searchResults(model, q, index).map(([d]) => ix.docs[d]); // as the page does

test('every suggestion finds at least one result', () => {
  assert.ok(SUGGEST.length >= 6 && SUGGEST.length <= 8, `${SUGGEST.length} suggestions`);
  for (const s of SUGGEST) assert.ok(shown(s).length > 0, s);
});

test('a Chinese name finds its hexagram among many exact matches', () => {
  const well = shown('井');
  assert.ok(well.length > 10, `${well.length} results for 井`);
  assert.ok(well.slice(0, 3).some((d) => d.type === 'hexagram' && d.key === 48), well.slice(0, 3).map((d) => d.title).join(' | '));
  assert.ok(well.every((d) => `${d.title} ${ix.text[ix.docs.indexOf(d)]}`.includes('井')));
  assert.equal(shown('乾')[0].key, 1);
});

test('the dragon lines lead a search for "dragon"', () => {
  const top = shown('dragon').slice(0, 5);
  assert.equal(top.length, 5);
  for (const d of top) assert.ok([1, 2].includes(d.units[0]), d.title);
});

test('a Han character finds the Chinese lines that hold it', () => {
  const holds = (ch) => ix.docs.filter((d, i) => d.type === 'zh-line' && ix.text[i].includes(ch)).map((d) => JSON.stringify(d.key));
  assert.deepEqual(holds('龍'), ['[1,1]', '[1,2]', '[1,5]', '[1,6]', '[1,7]', '[2,6]']); // 潛龍, 見龍, 飛龍, 亢龍, 羣龍, 龍戰
  assert.deepEqual(shown('龍').filter((d) => d.type === 'zh-line').map((d) => JSON.stringify(d.key)).sort(), holds('龍').sort());
  const well = shown('井').filter((d) => d.type.startsWith('zh-') && d.units[0] === 48);
  assert.equal(well.length, 8, well.map((d) => d.title).join(' | ')); // 卦辭, 大象, and the six lines of hexagram 48
});

test('English words do not bring up the Chinese docs', () => {
  // The Chinese docs hold no English word: their titles use the page's Chinese section names, because a
  // short doc titled "The judgment" would sit closest to the query "judgment" in meaning.
  for (const q of ['judgment', 'image', 'the image', 'dragon', 'well', ...SUGGEST]) {
    assert.deepEqual(shown(q).filter((d) => d.type.startsWith('zh-')).map((d) => d.title), [], q);
  }
});

test('a name finds its doc first: each hexagram name, in Chinese and English, and each translator name and surname', () => {
  const firstOf = (q) => { const d = shown(q)[0]; return d && [d.type, d.key]; };
  for (const r of hexagrams) for (const q of [text[r.n - 1].name, r.name.en]) assert.deepEqual(firstOf(q), ['hexagram', r.n], q);
  for (const id of Object.keys(translators.translators)) for (const q of find('translator', id).names) assert.deepEqual(firstOf(q), ['translator', id], q);
  // "Legge" puts the profile over 64 "Legge on …" readings and 56 notes with Legge in the title.
  assert.ok(shown('Legge').length >= 30, 'the readings and notes are still shown');
});

test('made-up words find nothing, so the page says "Nothing close"; real queries keep their results', () => {
  for (const q of ['zzqxv', 'asdf qwer', 'xyz', 'qqq', 'lorem ipsum', 'blorp']) assert.deepEqual(shown(q).map((d) => d.title), [], q);
  // Searches by idea with no word of the query in any text still find the nearest ideas.
  assert.equal(shown('loneliness')[0]?.title, '睽孤: Diverging, Alone');
  assert.ok(shown('my mother died').some((d) => d.title === 'The King\'s Mother'));
  for (const [q, n] of [['dragon', 10], ['well', 15], ['the cultivated one', 15], ['Legge', 30], ['龍', 9], ['井', 30], ['yellow skirt', 8], ['crossing the great river', 10]]) {
    assert.ok(shown(q).length >= n, `${q}: ${shown(q).length} results, want ${n}+`);
  }
  assert.equal(shown('yellow skirt')[0].title, '黃裳: The Yellow Lower Garment');
  assert.ok(shown('crossing the great river').slice(0, 2).every((d) => /crossing the great river/i.test(d.title)));
  assert.equal(shown('the cultivated one')[0].title, '君子: the cultivated one');
});

test('an idea with no word in the book still finds ideas, after every word match', () => {
  for (const q of ['gratitude', 'thankfulness', 'contentment', 'jealousy']) assert.ok(shown(q).length >= 3, `${q}: ${shown(q).length}`);
  for (const q of ['gratitude', 'peace', 'serenity', 'courage', 'water', 'the dragon', ...SUGGEST]) {
    const flags = searchResults(model, q, index).map(([, , exact]) => exact);
    const firstIdea = flags.indexOf(false);
    assert.ok(firstIdea === -1 || flags.slice(firstIdea).every((e) => !e), `${q}: a word match after an idea match`);
  }
});

test('an exact word past rank 40 still shows: the page filters before it caps', () => {
  // Each word is in one note only, and 40 or more docs are closer in meaning. Capped first, the note was cut
  // and the page said "Nothing close".
  for (const [q, title] of [['canopy', '維心亨'], ['attests', 'The Lord of Kang']]) {
    const isIt = (d) => ix.docs[d].type === 'note' && ix.docs[d].title.includes(title);
    const old = visibleResults(rank(model, q, index, { limit: 40 }), { meaning: knowsAWord(model, q) });
    assert.ok(!old.some(([d]) => isIt(d)), `${q}: hidden when the cap comes first`);
    const got = shown(q);
    assert.ok(got.some((d) => d.type === 'note' && d.title.includes(title)), `${q}: ${got.map((d) => d.title).join(' | ')}`);
  }
  for (const q of ['water', 'Legge', 'the', '井']) assert.ok(shown(q).length <= 40, `${q}: at most 40 are shown`);
});
