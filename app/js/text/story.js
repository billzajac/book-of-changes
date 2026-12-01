// The About page's story cards: the names, the character 易, when people cast, a timeline beside world
// history, the people who read the book, and a hexagram read as a binary number. Data only, no DOM.

/** The book's names. The first one shows when the page opens. */
export const NAMES = [
  { label: 'I Ching', text: '易經 in Wade–Giles, the spelling of the 1800s. Most English readers know the book by this name.' },
  { label: 'Yijing', text: '易經 in pinyin, the spelling that China has used since the 1950s. Scholars use it now. It is the same book.' },
  { label: 'Zhouyi', zh: '周易', text: '“The Changes of Zhou”: the old core text alone. The names, the judgments, and the line statements, without the Ten Wings.' },
  { label: 'Book of Changes', text: '易 means change. 經 means a classic, a book that generations of readers have taken as a standard.' },
  { label: 'Yi', zh: '易', text: 'Plain “the Changes”, as old texts often say. The Rites of Zhou names three books of changes. Only the Zhouyi came down to us whole.' },
];

/** The character 易, one step per tap. draw: what the figure shows. */
export const YI_STEPS = [
  { draw: 'lizard', title: 'A lizard', text: 'The Shuowen (c. 100 CE), the oldest dictionary of Chinese characters, says the character draws a lizard: 蜥易.' },
  { draw: 'sunmoon', title: 'Sun over moon', text: 'The Shuowen also quotes a second view, from the 祕書: 日月爲易，象陰陽也. Sun and moon make 易, standing for yin and yang.' },
  { draw: 'char', title: 'Three meanings', text: 'Kong Yingda quotes a Han text: 易一名而含三義. The one name holds three meanings: easy (易), change (變易), and not changing (不易). Zheng Xuan read “easy” as 易簡, easy and simple.' },
];

/** When people open the book. */
export const WHEN = [
  { zh: '轉', text: 'At a turning point: a move, a marriage, new work, a loss.' },
  { zh: '疑', text: 'When we can see a reason to take either of two paths.' },
  { zh: '靜', text: 'On an ordinary morning, as a pause before the day.' },
  { zh: '觀', text: 'To see a question whole, from one step back.' },
];

/** The book's story beside the rest of the world. year: for order only (BCE negative). photo: shown when the row opens; source: its page on Wikimedia Commons. */
export const TIMELINE = [
  { year: -1250, when: 'c. 1250 BCE', book: 'Shang diviners read cracks in bone and shell for their kings', world: 'Ramesses II rules Egypt',
    more: 'A diviner heated a bone or a turtle shell until it cracked, read the crack as the answer, and carved the question on the bone. These are the oldest Chinese writings we have.',
    photo: { src: 'art/lazy/oracle-bone.jpg', source: 'https://commons.wikimedia.org/wiki/File:Shang_Inscribed_Ox_Scapula_(for_divination).jpg', w: 860, h: 900, alt: 'An ox shoulder blade carved with columns of characters', caption: 'An inscribed ox shoulder blade, c. 1200 BCE. National Museum of China.' } },
  { year: -1046, when: '1046 BCE', book: 'The Zhou conquer the Shang', world: 'Israel’s first kings, by tradition',
    more: 'Tradition says that King Wen, held prisoner by the last Shang king, doubled the eight trigrams into the sixty-four. His son overthrew the Shang.' },
  { year: -800, when: 'probably 9th–8th c. BCE', book: 'The Zhouyi takes shape at the Zhou court', world: 'Homer; the first Olympic Games, 776 BCE',
    more: 'The omens and rhymes of working diviners become one text: the names, judgments, and line statements that you read on this site.' },
  { year: -500, when: 'c. 500 BCE', book: 'Confucius (551–479 BCE)', world: 'The Buddha in India; democracy in Athens',
    more: 'The story says that he read the Changes so often that the leather cords of his bamboo copy broke three times.' },
  { year: -300, when: 'c. 300 BCE', book: 'Part of a bamboo copy, now in the Shanghai Museum', world: 'Alexander the Great dies, 323 BCE',
    more: 'Fifty-eight slips with parts of 34 hexagrams, bought on the antiquities market in 1994. One of the oldest copies known, and already close to the text we read.' },
  { year: -213, when: '213 BCE', book: 'The First Emperor burns the books. The Changes is spared.', world: 'Hannibal crosses the Alps, 218 BCE',
    more: 'The order spared the Changes because people used it for divination.' },
  { year: -168, when: '168 BCE', book: 'A silk copy is buried at Mawangdui', world: 'Rome defeats Macedon at Pydna',
    more: 'Found in 1973. It puts the hexagrams in another order and gives some of them other names.',
    photo: { src: 'art/lazy/mawangdui-silk.jpg', source: 'https://commons.wikimedia.org/wiki/File:Mawangdui_Ancient_Texts_on_Silk_or_Wood_(10113023604).jpg', w: 600, h: 900, alt: 'Fragments of silk written in columns of brush characters', caption: 'A silk manuscript from the Mawangdui tombs: another text from the same find, as shown at the site.' } },
  { year: -136, when: '136 BCE', book: 'The Han make it one of the Five Classics', world: 'Rome destroys Carthage, 146 BCE',
    more: 'From now on it is a jing, a classic. In time it stands first among them.' },
  { year: 240, when: '3rd c. CE', book: 'Wang Bi reads it for its ideas', world: 'The Roman Empire’s third-century crisis',
    more: 'He set aside the Han number codes and read each hexagram as a situation.' },
  { year: 640, when: '7th c.', book: 'Kong Yingda’s commentary becomes the standard', world: 'The rise of Islam',
    more: 'His subcommentary on Wang Bi, the 周易正義, was the text for the imperial examinations.' },
  { year: 1060, when: '11th c.', book: 'Shao Yong draws the sixty-four as a circle', world: 'The Norman conquest of England, 1066',
    more: 'Follow the circle on the Browse page and watch the pattern of firm and open lines change.' },
  { year: 1180, when: '12th c.', book: 'Zhu Xi: a book of divination first', world: 'The Third Crusade, 1189',
    more: 'He read it as a book for casting before a book of philosophy, and wrote down how to cast with yarrow.' },
  { year: 1701, when: '1701', book: 'Bouvet sends Leibniz a diagram of the hexagrams', world: 'Peter the Great founds St Petersburg, 1703',
    more: 'It reached Leibniz, the mathematician who co-invented calculus, in 1703. He saw in it the binary numbers he had worked out: firm = 1, open = 0. Try it under Binary and logic.',
    photo: { src: 'art/lazy/bouvet-leibniz.jpg', source: 'https://commons.wikimedia.org/wiki/File:Diagram_of_I_Ching_hexagrams_owned_by_Gottfried_Wilhelm_Leibniz,_1701.jpg', w: 1000, h: 961, alt: 'The sixty-four hexagrams in a circle around a square, with Arabic numerals added', caption: 'The diagram Bouvet sent, with the numbers Leibniz wrote on it. Leibniz Library, Hannover.' } },
  { year: 1882, when: '1882', book: 'James Legge’s English translation', world: 'Edison’s first power station opens in New York',
    more: 'A Scottish missionary and Oxford’s first professor of Chinese. The notes on this site quote his version.' },
  { year: 1924, when: '1924', book: 'Richard Wilhelm’s German translation', world: 'The first Winter Olympic Games',
    more: 'Wilhelm made it in Qingdao with the scholar Lao Naixuan.' },
  { year: 1950, when: '1950', book: 'The Wilhelm–Baynes English, with a foreword by Jung', world: 'The Korean War begins. South Korea’s flag carries four trigrams.',
    more: 'Jung’s foreword invited readers to bring questions about their inner lives to the book. John Cage used it to choose notes for Music of Changes (1951).' },
  { year: 1962, when: '1962', book: 'Philip K. Dick plots a novel with it', world: 'The Cuban Missile Crisis',
    more: 'In The Man in the High Castle, the characters cast the book too.' },
];

/** People who used the book or were drawn to it. zh: the character on the avatar (a Chinese name for Westerners);
 * face: a small round crop, when a public-domain portrait exists; photo: the whole portrait. */
export const PEOPLE = [
  { id: 'fuxi', zh: '伏', name: 'Fu Xi', dates: 'legend', story: 'A culture hero of the first age. He looked up at the sky and down at the land, and drew the eight trigrams. The painting on the Cast page shows him.', face: 'art/lazy/fuxi-face.jpg',
    photo: { src: 'art/fuxi-guo-xu.jpg', source: 'https://commons.wikimedia.org/wiki/File:Guo_Xu_album_dated_1503_(1).jpg', w: 960, h: 578, alt: 'Fu Xi crouching with a brush beside a sheet with a trigram', caption: 'Fuxi, the maker of men, by Guo Xu, 1503. Shanghai Museum.' } },
  { id: 'kingwen', zh: '文', name: 'King Wen', dates: 'c. 1100–1050 BCE', story: 'Tradition says the last Shang king held King Wen prisoner. During that time, the story goes, King Wen paired the eight trigrams to form the sixty-four hexagrams.', face: 'art/lazy/king-wen-face.jpg',
    photo: { src: 'art/lazy/king-wen.jpg', source: 'https://commons.wikimedia.org/wiki/File:Portraits_of_Famous_Men_-_King_Wen_of_Zhou.jpg', w: 429, h: 640, alt: 'Painted portrait of King Wen in a tall ornate hat', caption: 'An imagined portrait, 19th century. Philadelphia Museum of Art.' } },
  { id: 'confucius', zh: '孔', name: 'Confucius', dates: '551–479 BCE', story: 'A story says that he read his bamboo copy so often that the leather cords holding it together broke three times. Tradition gives him the Ten Wings; modern scholars do not.', face: 'art/lazy/confucius-face.jpg',
    photo: { src: 'art/lazy/confucius.jpg', source: 'https://commons.wikimedia.org/wiki/File:至聖先賢半身像_冊-001-孔子.jpg', w: 455, h: 640, alt: 'Painted portrait of Confucius in a grey cap and white robe', caption: 'From an album of sages’ portraits. National Palace Museum, Taipei.' } },
  { id: 'wangbi', zh: '弼', name: 'Wang Bi', dates: '226–249', story: 'He set aside the number codes and read each hexagram as a situation. He died at 23, and his commentary was read for centuries.' },
  { id: 'shaoyong', zh: '邵', name: 'Shao Yong', dates: '1011–1077', story: 'He arranged the sixty-four hexagrams in a circle and a square. Follow the lines around the circle to see where firm lines give way to open ones. His diagram reached Leibniz six centuries later.', face: 'art/lazy/shao-yong-face.jpg',
    photo: { src: 'art/lazy/shao-yong.jpg', source: 'https://commons.wikimedia.org/wiki/File:至聖先賢半身像_冊-114-邵雍.jpg', w: 455, h: 640, alt: 'Painted portrait of Shao Yong in a tall black hat', caption: 'From the same album. National Palace Museum, Taipei.' } },
  { id: 'zhuxi', zh: '熹', name: 'Zhu Xi', dates: '1130–1200', story: 'This Neo-Confucian scholar wrote down how to cast with yarrow stalks. He saw divination as the starting point for reading the Changes.', face: 'art/lazy/zhu-xi-face.jpg',
    photo: { src: 'art/lazy/zhu-xi.jpg', source: 'https://commons.wikimedia.org/wiki/File:至聖先賢半身像_冊-117-朱熹.jpg', w: 455, h: 640, alt: 'Painted portrait of Zhu Xi in a black cap', caption: 'From the same album. National Palace Museum, Taipei.' } },
  { id: 'leibniz', zh: '萊', name: 'Leibniz', dates: '1646–1716', story: 'A German polymath: philosopher, logician, and diplomat, best known as a mathematician and, with Isaac Newton, a co-inventor of calculus. He saw his binary numbers in Shao Yong’s diagram: firm = 1, open = 0.', face: 'art/lazy/leibniz-face.jpg',
    photo: { src: 'art/lazy/leibniz.jpg', source: 'https://commons.wikimedia.org/wiki/File:Christoph_Bernhard_Francke_-_Bildnis_des_Philosophen_Leibniz_(ca._1695).jpg', w: 518, h: 640, alt: 'Oil portrait of Leibniz in a long dark wig', caption: 'By Christoph Bernhard Francke, c. 1695. Herzog Anton Ulrich Museum.' } },
  { id: 'legge', zh: '理', name: 'James Legge', dates: '1815–1897', story: 'A Scottish missionary and Oxford’s first professor of Chinese. His 1882 version is the one this site quotes.', face: 'art/lazy/legge-face.jpg',
    photo: { src: 'art/lazy/legge.jpg', source: 'https://commons.wikimedia.org/wiki/File:James_Elder_Christie_-_Portrait_of_Professor_James_Legge_(1815-97).jpg', w: 700, h: 561, alt: 'Oil portrait of James Legge, seated, holding papers', caption: 'By James Elder Christie, before 1897.' } },
  { id: 'wilhelm', zh: '衛', name: 'Richard Wilhelm', dates: '1873–1930', story: 'A German missionary in Qingdao. He translated the book into German with the scholar Lao Naixuan. Cary F. Baynes put his version into English in 1950.' },
  { id: 'jung', zh: '榮', name: 'C. G. Jung', dates: '1875–1961', story: 'The Swiss psychiatrist. He wrote the foreword to the English Wilhelm and read the book as a mirror of the mind.' },
  { id: 'cage', zh: '凱', name: 'John Cage', dates: '1912–1992', story: 'The composer cast it with coins to choose the notes of Music of Changes (1951).' },
  { id: 'dick', zh: '狄', name: 'Philip K. Dick', dates: '1928–1982', story: 'He cast it to plot The Man in the High Castle (1962), and his characters cast it too.' },
];

/** Where each picture comes from: Wikimedia Commons, public domain (CC0 or old works). */
export const CREDITS = [
  ['An inscribed ox shoulder blade (Shang), National Museum of China; photo by Gary Lee Todd, CC0', 'https://commons.wikimedia.org/wiki/File:Shang_Inscribed_Ox_Scapula_(for_divination).jpg'],
  ['A Mawangdui silk manuscript; photo by Gary Lee Todd, CC0', 'https://commons.wikimedia.org/wiki/File:Mawangdui_Ancient_Texts_on_Silk_or_Wood_(10113023604).jpg'],
  ['Bouvet’s hexagram diagram, 1701, Leibniz Library, Hannover', 'https://commons.wikimedia.org/wiki/File:Diagram_of_I_Ching_hexagrams_owned_by_Gottfried_Wilhelm_Leibniz,_1701.jpg'],
  ['King Wen, Philadelphia Museum of Art', 'https://commons.wikimedia.org/wiki/File:Portraits_of_Famous_Men_-_King_Wen_of_Zhou.jpg'],
  ['Confucius, from 至聖先賢半身像, National Palace Museum', 'https://commons.wikimedia.org/wiki/File:至聖先賢半身像_冊-001-孔子.jpg'],
  ['Shao Yong, from the same album', 'https://commons.wikimedia.org/wiki/File:至聖先賢半身像_冊-114-邵雍.jpg'],
  ['Zhu Xi, from the same album', 'https://commons.wikimedia.org/wiki/File:至聖先賢半身像_冊-117-朱熹.jpg'],
  ['Leibniz by Christoph Bernhard Francke', 'https://commons.wikimedia.org/wiki/File:Christoph_Bernhard_Francke_-_Bildnis_des_Philosophen_Leibniz_(ca._1695).jpg'],
  ['James Legge by James Elder Christie', 'https://commons.wikimedia.org/wiki/File:James_Elder_Christie_-_Portrait_of_Professor_James_Legge_(1815-97).jpg'],
];

/** Six lines (bottom → top) read as Leibniz read Shao Yong's order: firm = 1, open = 0, the bottom line the highest place.
 * So 坤 = 0, 剝 (only the top line firm) = 1, 復 (only the bottom line firm) = 32, 乾 = 63, as in fuxiAngle (figure.js). */
export function binaryOf(bits) {
  return { bits: bits.join(''), value: bits.reduce((v, b) => v * 2 + b, 0) };
}

// The relations as operations on six bits (bottom → top). The page shows these; tests/binary.test.js checks
// each one against opposite, inverse, nuclear, and readCast in hexagram.js for all 64 figures.
/** binaryOf's value → six bits (bottom → top): 0 → 坤, 63 → 乾. */
export const bitsOfValue = (v) => [5, 4, 3, 2, 1, 0].map((k) => (v >> k) & 1);
/** 錯 opposite: NOT every bit. */
export const notBits = (bits) => bits.map((b) => 1 - b);
/** 綜 inverse: the six bits in reverse order. */
export const reverseBits = (bits) => [...bits].reverse();
/** 之 becomes: XOR with the moving-line mask (1 = the line moves). */
export const xorBits = (bits, mask) => bits.map((b, i) => b ^ mask[i]);
/** 互 nuclear: bits 2, 3, 4 below and 3, 4, 5 above (two windows of three that overlap). */
export const nuclearBits = (bits) => [...bits.slice(1, 4), ...bits.slice(2, 5)];
/** Bits and a moving mask → cast values 6–9 (a moving firm line is 9, a moving open line 6). */
export const castValues = (bits, mask) => bits.map((b, i) => (mask[i] ? (b ? 9 : 6) : (b ? 7 : 8)));

/** The big picture, one step per tap: lines → kinds of figure (繫辭上 第十一章: 兩儀 → 四象 → 八卦; then two trigrams stacked). */
export const GROW_STEPS = [
  { lines: 1, zh: '兩儀', title: 'One line: two forms', text: 'A line is firm or open. Write firm as 1 and open as 0.' },
  { lines: 2, zh: '四象', title: 'Two lines: four images', text: 'Put a second line on top. Each line is still firm or open, so there are 2 × 2 = 4 figures.' },
  { lines: 3, zh: '八卦', title: 'Three lines: eight trigrams', text: 'A third line gives 2 × 2 × 2 = 8 figures: the trigrams. Each has a name and an image, such as sky, earth, thunder, and wind.' },
  { lines: 6, zh: '六十四卦', title: 'Two trigrams: sixty-four hexagrams', text: 'Put one trigram on top of another: 8 × 8 = 64 hexagrams. That is the same as six lines: 2⁶ = 64. Each one names a kind of time.' },
];

/** Every figure of k lines (bottom → top), in binary order from all open to all firm. */
export function allFigures(k) {
  return Array.from({ length: 2 ** k }, (_, v) => Array.from({ length: k }, (_, i) => (v >> (k - 1 - i)) & 1));
}
