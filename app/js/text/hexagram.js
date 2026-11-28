// Hexagram structure: trigrams, King Wen numbers, and the relations between figures.
// Lines run bottom → top. A bit is 1 for a firm line (yang), 0 for an open line (yin).

export const TRIGRAM_LINES = {
  乾: [1, 1, 1], 兌: [1, 1, 0], 離: [1, 0, 1], 震: [1, 0, 0],
  巽: [0, 1, 1], 坎: [0, 1, 0], 艮: [0, 0, 1], 坤: [0, 0, 0],
};

// The eight trigrams. Attributes from the 說卦 (Shuo Gua): 乾健也，坤順也，震動也，巽入也，坎陷也，離麗也，艮止也，兌說也.
export const TRIGRAMS = {
  乾: { py: 'qián', image: '天', imageEn: 'sky', attr: '健', attrEn: 'strong-moving', family: 'father', later: 'NW', earlier: 'S', season: 'late autumn' },
  兌: { py: 'duì', image: '澤', imageEn: 'lake', attr: '說', attrEn: 'opening, glad', family: 'youngest daughter', later: 'W', earlier: 'SE', season: 'autumn' },
  離: { py: 'lí', image: '火', imageEn: 'fire', attr: '麗', attrEn: 'clinging, bright', family: 'middle daughter', later: 'S', earlier: 'E', season: 'summer' },
  震: { py: 'zhèn', image: '雷', imageEn: 'thunder', attr: '動', attrEn: 'stirring', family: 'eldest son', later: 'E', earlier: 'NE', season: 'spring' },
  巽: { py: 'xùn', image: '風', imageEn: 'wind, wood', attr: '入', attrEn: 'entering', family: 'eldest daughter', later: 'SE', earlier: 'SW', season: 'late spring' },
  坎: { py: 'kǎn', image: '水', imageEn: 'water', attr: '陷', attrEn: 'sinking in, the pit', family: 'middle son', later: 'N', earlier: 'W', season: 'winter' },
  艮: { py: 'gèn', image: '山', imageEn: 'mountain', attr: '止', attrEn: 'stopping', family: 'youngest son', later: 'NE', earlier: 'NW', season: 'late winter' },
  坤: { py: 'kūn', image: '地', imageEn: 'earth', attr: '順', attrEn: 'yielding, following', family: 'mother', later: 'SW', earlier: 'N', season: 'late summer' },
};
export const TRIGRAM_ORDER = ['乾', '兌', '離', '震', '巽', '坎', '艮', '坤']; // Fuxi order

// 說卦 ch. 10, quoted from sources/tenwings/說卦.txt, with a new English rendering.
export const FAMILY_CLAUSES = {
  parents: { zh: '乾，天也，故稱乎父；坤，地也，故稱乎母', en: '乾 is sky, so it is called father. 坤 is earth, so it is called mother.' },
  震: { zh: '震一索而得男，故謂之長男', en: '震: the first seeking gains a son, so it is called the eldest son.' },
  巽: { zh: '巽一索而得女，故謂之長女', en: '巽: the first seeking gains a daughter, so it is called the eldest daughter.' },
  坎: { zh: '坎再索而得男，故謂之中男', en: '坎: the second seeking gains a son, so it is called the middle son.' },
  離: { zh: '離再索而得女，故謂之中女', en: '離: the second seeking gains a daughter, so it is called the middle daughter.' },
  艮: { zh: '艮三索而得男，故謂之少男', en: '艮: the third seeking gains a son, so it is called the youngest son.' },
  兌: { zh: '兌三索而得女，故謂之少女', en: '兌: the third seeking gains a daughter, so it is called the youngest daughter.' },
};

/**
 * The one line that makes a child trigram (說卦 ch. 10). A son has one firm line among open lines;
 * a daughter has one open line among firm lines. Returns { parent, pos }: the parent whose kind
 * that one line is (乾 firm, 坤 open), and its place, 1 bottom to 3 top. Null for 乾 and 坤.
 */
export function familyLine(name) {
  const bits = TRIGRAM_LINES[name];
  const firm = bits.filter(Boolean).length;
  if (firm === 3 || firm === 0) return null;
  const odd = firm === 1 ? 1 : 0;
  return { parent: odd ? '乾' : '坤', pos: bits.indexOf(odd) + 1 };
}

// King Wen number from [lower][upper] trigram (rows lower, columns upper; TRIGRAM_ORDER).
const KW = [
  [1, 43, 14, 34, 9, 5, 26, 11],
  [10, 58, 38, 54, 61, 60, 41, 19],
  [13, 49, 30, 55, 37, 63, 22, 36],
  [25, 17, 21, 51, 42, 3, 27, 24],
  [44, 28, 50, 32, 57, 48, 18, 46],
  [6, 47, 64, 40, 59, 29, 4, 7],
  [33, 31, 56, 62, 53, 39, 52, 15],
  [12, 45, 35, 16, 20, 8, 23, 2],
];

const triName = (bits3) => TRIGRAM_ORDER.find((t) => TRIGRAM_LINES[t].every((b, i) => b === bits3[i]));

/** Six bits (bottom → top) → King Wen number 1–64. */
export function numberOf(bits) {
  if (bits.length !== 6) throw new RangeError('six lines');
  const lo = TRIGRAM_ORDER.indexOf(triName(bits.slice(0, 3)));
  const up = TRIGRAM_ORDER.indexOf(triName(bits.slice(3)));
  return KW[lo][up];
}

/** King Wen number → six bits, bottom → top. */
export function bitsOf(n) {
  for (let lo = 0; lo < 8; lo++) {
    const up = KW[lo].indexOf(n);
    if (up >= 0) return [...TRIGRAM_LINES[TRIGRAM_ORDER[lo]], ...TRIGRAM_LINES[TRIGRAM_ORDER[up]]];
  }
  throw new RangeError(`no hexagram ${n}`);
}

export const trigramsOf = (n) => { const b = bitsOf(n); return { lower: triName(b.slice(0, 3)), upper: triName(b.slice(3)) }; };

/** 錯 opposite: every line turned. */
export const opposite = (n) => numberOf(bitsOf(n).map((b) => 1 - b));
/** 綜 inverse: the figure upside down (seen from the other side). */
export const inverse = (n) => numberOf([...bitsOf(n)].reverse());
/** 互 nuclear: lines 2-3-4 below, 3-4-5 above. */
export const nuclear = (n) => { const b = bitsOf(n); return numberOf([b[1], b[2], b[3], b[2], b[3], b[4]]); };

/** Line values 6 7 8 9 (bottom → top) → { primary, relating|null, moving: [positions 1–6] }. */
export function readCast(values) {
  if (values.length !== 6 || values.some((v) => ![6, 7, 8, 9].includes(v))) throw new RangeError('six values of 6–9');
  const primaryBits = values.map((v) => (v === 7 || v === 9 ? 1 : 0));
  const moving = values.flatMap((v, i) => (v === 6 || v === 9 ? [i + 1] : []));
  const relatingBits = values.map((v, i) => (v === 6 ? 1 : v === 9 ? 0 : primaryBits[i]));
  return { primary: numberOf(primaryBits), relating: moving.length ? numberOf(relatingBits) : null, moving };
}

export const POSITION = ['beginning', 'second', 'third', 'fourth', 'fifth', 'top'];
/** "初九" → { pos: 1, firm: true }; "用九" → { pos: 7, firm: true }. */
export function parseLabel(label) {
  const firm = label.includes('九');
  const map = { 初: 1, 二: 2, 三: 3, 四: 4, 五: 5, 上: 6, 用: 7 };
  const ch = [...label].find((c) => c in map);
  return { pos: map[ch], firm };
}
