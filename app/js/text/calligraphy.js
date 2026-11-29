// The characters this app writes with a brush at the top of its pages (core/brush.js brushMark).
// Chosen to differ from the Tao app's, except 易, the book's own name. No DOM: scripts/build-strokes.mjs reads it too.
export const PAGE_BRUSH = {
  cast: [{ c: '筮', py: 'shì', en: 'to divine with yarrow stalks' }],
  how: [{ c: '蓍', py: 'shī', en: 'yarrow, the plant of the stalks' }],
  browse: [{ c: '變', py: 'biàn', en: 'to change; a change' }],
  trigrams: [{ c: '卦', py: 'guà', en: 'a figure of lines' }],
  journal: [{ c: '記', py: 'jì', en: 'to note down; to keep in mind' }],
  about: [{ c: '易', py: 'yì', en: 'change; easy' }, { c: '卜', py: 'bǔ', en: 'to read the cracks in bone' }],
};
