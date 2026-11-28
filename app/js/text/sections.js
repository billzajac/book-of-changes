// The sections of a hexagram page, with no DOM: the page (views/hexagram.js) and the build scripts read them.

/** The reflection lenses, in page order: key in the hexagram file → heading. */
export const LENS = { ground: 'The ground', flow: 'The flow', inner: 'Inner', relating: 'With others', body: 'The body', practice: 'Practice' };

/**
 * The Chinese that a Listen recording reads, in order: the judgment, the image, then each line's label and text
 * (初九, 潛龍勿用。), as the text is recited. Segment seg 2 + 2i is the label of line i, 3 + 2i its text.
 * The hexagram name is not read first: some judgments start with it (12: 否之匪人).
 */
export const listenSegments = (t) => [t.judgment, t.image, ...t.lines.flatMap((l) => [l.label, l.zh])];

/** The pause (ms) after Chinese segment seg: 700 after the judgment, the image, and a line text; 250 after a label. */
export const zhPauseAfter = (seg) => (seg < 2 || seg % 2 === 1 ? 700 : 250);
