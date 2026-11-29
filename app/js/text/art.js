// Pictures for the eight trigrams and the Journal page. All public domain or CC0, from Wikimedia Commons;
// each is credited under Sources on the About page (ART_CREDITS). Crops at 4:3; `sm` is the 480 px card size.
// The 說卦 (ch. 11, sources/tenwings/說卦.txt) gives each trigram an animal: 坤為牛, 離為雉.
const tri = (k) => ({ src: `art/lazy/tri-${k}.jpg`, sm: `art/lazy/tri-${k}-sm.jpg`, w: 960, h: 720 });

export const TRIGRAM_ART = {
  乾: { ...tri('qian'), title: 'Nine Dragons (detail)', artist: 'Chen Rong', date: '1244', where: 'Museum of Fine Arts, Boston',
    alt: 'A dragon in ink twists through dark storm clouds beside a whirl of mist.',
    why: 'Sky: in the lines of hexagram 1, a dragon rises from deep water to the open sky.',
    source: 'https://commons.wikimedia.org/wiki/File:Chen_Rong_-_Nine_Dragons_(dragons_only).jpg' },
  坤: { ...tri('kun'), title: 'Five Oxen (detail)', artist: 'Han Huang', date: 'Tang dynasty, 8th century', where: 'Palace Museum, Beijing',
    alt: 'A brown ox stands facing the viewer on plain silk, among red collectors’ seals.',
    why: 'Earth: the Discussion of the Trigrams says 坤為牛, “Kun is the ox”.',
    source: 'https://commons.wikimedia.org/wiki/File:%D0%A5%D0%B0%D0%BD%D1%8C_%D0%A5%D1%83%D0%B0%D0%BD._%D0%9F%D1%8F%D1%82%D1%8C_%D0%B1%D1%8B%D0%BA%D0%BE%D0%B2._%D0%93%D1%83%D0%B3%D1%83%D0%BD,_%D0%9F%D0%B5%D0%BA%D0%B8%D0%BD.1.jpg' },
  震: { ...tri('zhen'), title: 'The Thunder God (from Wind God and Thunder God)', artist: 'Tawaraya Sōtatsu', date: 'Edo period, 17th century', where: 'Kennin-ji, Kyoto',
    alt: 'A pale, grinning thunder god leaps on a dark cloud inside a ring of drums, on gold leaf.',
    why: 'Thunder: the stirring that wakes things in spring.',
    source: 'https://commons.wikimedia.org/wiki/File:Tawaraya_S%C5%8Dtatsu_-_The_Gods_of_Wind_and_Thunder_(left_screen).jpg' },
  巽: { ...tri('xun'), title: 'The Wind God (from Wind God and Thunder God)', artist: 'Tawaraya Sōtatsu', date: 'Edo period, 17th century', where: 'Kennin-ji, Kyoto',
    alt: 'A green wind god runs on a cloud with a long white bag of wind arching over his head, on gold leaf.',
    why: 'Wind: it enters everywhere, gently and without stop.',
    source: 'https://commons.wikimedia.org/wiki/File:Tawaraya_S%C5%8Dtatsu_-_The_Gods_of_Wind_and_Thunder_(right_screen).jpg' },
  坎: { ...tri('kan'), title: 'Waves at Matsushima (detail)', artist: 'Ogata Kōrin', date: 'before 1716', where: null,
    alt: 'Gold-brown waves curl in tight patterns around a steep green rock and a pine-topped islet.',
    why: 'Water: it runs into every hollow and keeps moving.',
    source: 'https://commons.wikimedia.org/wiki/File:K%C3%B4rin_Matsushima.jpg' },
  離: { ...tri('li'), title: 'Golden Pheasant and Cotton Rose (detail)', artist: 'attributed to Emperor Huizong', date: 'Northern Song dynasty, early 12th century', where: 'Palace Museum, Beijing',
    alt: 'A golden pheasant with a striped collar perches on a bending branch of cotton rose, on silk.',
    why: 'Fire, brightness: the Discussion of the Trigrams says 離為雉, “Li is the pheasant”.',
    source: 'https://commons.wikimedia.org/wiki/File:Songhuizong4.jpg' },
  艮: { ...tri('gen'), title: 'Lofty Mount Lu (detail)', artist: 'Shen Zhou', date: 'Ming dynasty, 1467', where: 'National Palace Museum, Taipei',
    alt: 'Crowded ink peaks rise behind a tall rock, with a long inscription in the sky at the right.',
    why: 'Mountain: it stays where it is.',
    source: 'https://commons.wikimedia.org/wiki/File:Lofty_Mt.Lu_by_Shen_Zhou.jpg' },
  兌: { ...tri('dui'), title: 'West Lake (detail)', artist: 'Li Song', date: 'Southern Song dynasty, early 13th century', where: 'Shanghai Museum',
    alt: 'A wide pale lake in ink, with low hills, a wooded spit of land, and one small boat.',
    why: 'Lake: open, still water that gladdens what lives near it.',
    source: 'https://commons.wikimedia.org/wiki/File:%E6%9D%8E%E5%B5%A9_%E8%A5%BF%E6%B9%96%E5%9B%BE%E5%8D%B7.jpg' },
};

export const JOURNAL_ART = {
  src: 'art/lazy/wang-xizhi-geese.jpg', w: 750, h: 1000,
  title: 'Wang Xizhi Watching Geese (detail)', artist: 'Qian Xuan', date: 'Yuan dynasty, c. 1295', where: 'The Metropolitan Museum of Art, New York',
  alt: 'A scholar in white stands in a pavilion by the water with an attendant. Geese swim below, among bamboo and blue rocks.',
  why: 'The calligrapher Wang Xizhi at the water’s edge. Tradition says he found the turn of his brush in the necks of geese.',
  source: 'https://commons.wikimedia.org/wiki/File:%E5%85%83_%E9%8C%A2%E9%81%B8_%E7%8E%8B%E7%BE%B2%E4%B9%8B%E8%A7%80%E9%B5%9D%E5%9C%96_%E5%8D%B7-Wang_Xizhi_watching_geese_MET_DP273822.jpg',
};

/** One line per picture for About › Sources: [label, url]. */
export const ART_CREDITS = [...Object.values(TRIGRAM_ART), JOURNAL_ART].map((a) =>
  [`${a.title}, ${a.artist}, ${a.date}${a.where ? `, ${a.where}` : ''}`, a.source]);
