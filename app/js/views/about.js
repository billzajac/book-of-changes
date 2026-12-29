// About, in seven chapters with a contents list at the top:
//   1 The big picture (about-map.js) · 2 The story (story cards in about-story.js, why read, origins, history,
//   why use this site) · 3 How a cast works · 4 Binary and logic (about-binary.js) · 5 The trigrams ·
//   6 The translation (frame, terms, two books, translators) · 7 Sources and your data.
// Names of people and works link to Wikipedia (first mention on the page), hexagram references and page names
// link in the app. The story cards link their own (see about-story.js).
import { h, scrollSoon } from '../core/ui.js';
import { focusOn, placeOn, reveal } from '../text/page-place.js';
import { getTranslators, getIndex } from '../text/data.js';
import { storyCards } from './about-story.js';
import { bigPictureSection, chapterKicker, sectionLink } from './about-map.js';
import { binarySection } from './about-binary.js';
import { mapStrip } from './map-strip.js';
import { linkNamesIn, linkRefsIn, namesReady } from '../text/refs.js';
import { whyLink } from '../text/explain.js';
import { CREDITS } from '../text/story.js';
import { openTranslator } from './hexagram.js';
import { castingWalkthrough } from './how.js';
import { trigramsContent } from './trigrams.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';
import { ART_CREDITS } from '../text/art.js';

const ext = (text, href) => h('a', { href, text, target: '_blank', rel: 'noopener noreferrer' });

const TERMS = [
  ['吉', 'in accord', 'good fortune', 'The act fits the moment. What fits can change as the situation changes.'],
  ['凶', 'out of accord', 'misfortune, evil', 'The act runs against what the moment calls for. It can carry a warning about going on.'],
  ['貞', 'holding steady', 'firm and correct; perseverance', 'In the oldest inscriptions the word means “to divine, to test”. Later it became a virtue.'],
  ['亨', 'flowing through', 'success, penetrating', '亨 and 享 (“to offer, to be received”) were one word. The offering goes through.'],
  ['君子', 'the cultivated one', 'the superior man', 'The term once meant a lord’s son. Later it came to describe anyone who took care with how they lived.'],
  ['陽 / 陰 lines', 'firm / open', 'strong / weak; male / female', 'An open line can turn firm, and a firm line can open. The place of the line helps us read what each can do.'],
];

const CHAPTERS = [
  ['big-picture', 'The big picture'], ['story', 'The story'], ['cast', 'How a cast works'], ['binary', 'Binary and logic'],
  ['trigrams', 'The trigrams'], ['translation', 'The translation'], ['data', 'Sources and your data'],
];

export async function aboutView(sectionId, { live = () => true } = {}) {
  const [tr, index] = await Promise.all([getTranslators(), getIndex(), namesReady]);
  if (!live()) return null;
  // The story cards link their own names (about-story.js); the page's prose shares one first-mention set.
  const cards = h('div', { class: 'story' }, ...storyCards());
  const cardsSlot = h('div');
  const root = h('article', { class: 'about' },
    h('h1', { text: 'About the Yi Jing' }),
    h('p', { class: 'subtitle', text: 'Book of Changes · 易經' }),
    brushMark(PAGE_BRUSH.about),
    h('p', { class: 'intro', text: 'This is a book of moments. Underfoot there is frost, and hard ice is on its way. A town may move and its well still stands. Each hexagram asks us to notice what is happening and what may come next.' }),
    h('section', { id: 'library' }, h('h2', { text: 'Part of the Library' }),
      h('p', {}, 'This app is one book in ', ext('the Library', 'https://library.windupworkshop.com/'),
        ': old texts, read slowly. Each text gets a small app of its own, built the same way: the source language first, a new English translation made from it, and the depth one tap away. Each one is a website, with nothing to install and no account.'),
      h('p', {}, 'The ', ext('Daodejing', 'https://dao.windupworkshop.com/'), ' (also spelled Tao Te Ching) is open beside this one. ', ext('Meditations', 'https://meditations.windupworkshop.com/'), ' by Marcus Aurelius is open too. ',
        ext('The Atlas', 'https://library.windupworkshop.com/atlas/?text=yi'), ' shows how and why the books were written as they are: a map, the powers of each age, the characters from the oldest carved forms to the brush, the readers, and the art.')),
    h('nav', { class: 'about-toc', 'aria-label': 'Contents' }, h('p', { class: 'toc-k', text: 'Contents' }),
      h('ol', {}, CHAPTERS.map(([id, title]) => h('li', {}, sectionLink(id, title))))),
    bigPictureSection(),
    h('section', { id: 'story', class: 'chapter' }, chapterKicker(2, 'The story'),
    cardsSlot,
    h('section', { id: 'why' }, h('h2', { text: 'Why read it' }),
      h('p', { text: 'For about three thousand years, people have opened this book at a turning point: a marriage, a war, a journey, a hard choice, or an ordinary morning. This app uses the book to help you think about a question. Each hexagram describes a situation and how it may change.' }),
      h('p', { text: 'Kings asked it about battles. Scholars made it the head of the classics. Poets, doctors, mathematicians, composers, and novelists have all taken something from it. Read slowly, it is a mirror for your own question and a store of plain, practical wisdom about timing: when to push, when to wait, when to yield.' })),
    h('section', { id: 'origins' }, h('h2', { text: 'Where it came from' }),
      h('h3', { text: 'The story tradition tells' }),
      h('p', { text: 'Tradition calls it the work of three sages. Fu Xi, a culture hero of the first age, looked up at the patterns in the sky and down at the shapes of the land, and drew the eight trigrams. The painting on the Cast page shows him with one. King Wen of Zhou, held prisoner by the last Shang king, put one trigram above another. Any of the eight can go above any of the eight, so there are 64 pairs: the sixty-four hexagrams. Later tradition gives the line statements to his son, the Duke of Zhou. Confucius, it is said, read the book so often in old age that the leather cords binding its bamboo slips broke three times, and he wrote the commentaries called the Ten Wings.' }),
      h('h3', { text: 'What the record shows' }),
      h('p', { text: 'The history is longer and has no single author. Shang kings (c. 1600–1046 BCE) put their questions to oracle bones: they read the cracks in heated bone and turtle shell. Most of the bones come from Yinxu, the ruins of the last Shang capital, near today’s Anyang. Groups of six numbers carved on bones, pots, and bronzes of the late Shang and early Zhou are reported to be early records of casts. The Zhou came from the west. They lived on the plain below Mount Qi, in the Wei River valley; the plain is called Zhouyuan. Hexagram 46 tells of a king who makes an offering at Mount Qi. The core text, the Zhouyi, took shape at the Zhou court, probably in the 9th–8th centuries BCE, from the omens and rhymes of working diviners. The Ten Wings were written centuries later.' }),
      h('p', { text: 'The Shanghai Museum bought a bamboo copy from about 300 BCE on the antiquities market. A silk copy lay in a tomb at Mawangdui, sealed in 168 BCE. Both copies are close to the text we read today. The silk copy puts the hexagrams in another order and gives some of them other names.' }),
      h('p', {}, 'The ', ext('Atlas', 'https://library.windupworkshop.com/atlas/?text=yi#where'), ' maps these places, and sets the layers of this book beside the layers of the Daodejing, whose silk copies lay in the same tomb.')),
    h('section', { id: 'history' }, h('h2', { text: 'How it has been read' }),
      h('p', { text: 'In the burning of the books under the First Emperor, in 213 BCE, the Changes was spared as a manual of divination. Under the Han it became one of the Five Classics, and it came to stand first among them. Han scholars read it as a code of the cosmos: numbers, seasons, the five phases. Wang Bi (226–249) set the codes aside and read it for its ideas. His commentary, with Kong Yingda’s subcommentary of the 7th century, became the standard text for the imperial examinations.' }),
      h('p', { text: 'In the 11th century Shao Yong drew the sixty-four as a circle of waxing and waning (see the Browse page). Zhu Xi (1130–1200) insisted that it was a book of divination before it was a book of philosophy. Its trigrams name a martial art, Baguazhang, set the compass of feng shui, and stand on the flag of South Korea.' }),
      h('p', {}, 'Jesuit missionaries brought it to Europe. In 1701 the Jesuit missionary Joachim Bouvet sent a diagram of the hexagrams to Gottfried Wilhelm Leibniz. Leibniz was a German polymath, best known for his mathematics: he and Isaac Newton each developed calculus. He saw in the diagram his own binary numbers (see ', sectionLink('binary', 'Binary and logic'), '). James Legge translated it in 1882. Richard Wilhelm’s German version (1924), put into English by Cary F. Baynes in 1950 with a foreword by Carl Jung, made it a book for the inner life. John Cage composed music by casting it. Philip K. Dick cast it to plot The Man in the High Castle, whose characters cast it too.'),
      h('p', { text: 'Today historians read it as a Bronze Age document, philosophers as a book about change, and many people still cast it: a way to step back from a question and see it whole.' }),
      h('p', {}, 'The ', ext('Atlas', 'https://library.windupworkshop.com/atlas/#when'), ' sets this history beside the Daodejing’s, age by age, with what happened elsewhere in the world.')),
    h('section', { id: 'this-tool' }, h('h2', { text: 'Why use this site' }),
      h('ul', {},
        h('li', { text: 'Follow the traditional cast one step at a time with 49 yarrow stalks, or try the quicker three-coin method.' }),
        h('li', { text: 'Read an English rendering written from the Chinese. Tap a marked phrase to explore the image or read about a translation choice.' }),
        h('li', { text: 'See which lines move and what the moment becomes.' }),
        h('li', { text: 'Hear the Chinese and the English read aloud, and open any character for its meaning and sound.' }),
        h('li', { text: `See how ${Object.keys(tr.translators).length} translators, from Legge to today, read selected words and lines in each hexagram.` }),
        h('li', { text: 'Answer questions about your cast and keep a journal that stays in your browser. No account is needed.' })))),
    h('section', { id: 'cast', class: 'chapter' }, chapterKicker(3, 'How a cast works'),
      mapStrip(null),
      ...castingWalkthrough('h2'),
      h('p', {}, 'Why the stalks give 6, 7, 8, or 9, and why not with even odds: ', whyLink('yarrow-why', 'the numbers'), ' ', whyLink('odds', 'the odds'), '.'),
      h('ul', { class: 'small' },
        h('li', {}, h('a', { href: '#/how?s=numbers', text: 'Where the numbers come from' }), ', step by step'),
        h('li', {}, h('a', { href: '#/how?s=moment', text: 'The moment and what it becomes' })),
        h('li', {}, h('a', { href: '#/how', text: 'The full casting instructions and odds' })))),
    binarySection(index),
    h('section', { id: 'trigrams', class: 'chapter trigrams' }, chapterKicker(5, 'The trigrams'), ...trigramsContent('h2'),
      h('p', {}, 'Why a father, a mother, and six children? ', whyLink('family'))),
    h('section', { id: 'translation', class: 'chapter' }, chapterKicker(6, 'The translation'),
    h('section', {}, h('h2', { text: 'How we read a line' }),
      h('p', { text: 'Legge, a Victorian missionary and scholar, often asks what duty a person has. Wilhelm draws on Song-dynasty moral philosophy. Jung asks what a reader might recognize in their own mind. Each brings a different question to the same lines.' }),
      h('p', { text: 'When the Chinese leaves open who acts, we keep that room in the English where we can. We call the lines firm and open. An action can be “in accord” at one moment and “out of accord” at another. Tap a marked phrase to see what else the Chinese might mean.' })),
    h('section', {}, h('h2', { text: 'Six words, two ways' }),
      h('div', { class: 'scroll-x' }, h('table', { class: 'terms' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Chinese' }), h('th', { text: 'Here' }), h('th', { text: 'Often' }), h('th', { text: 'Why' }))),
        h('tbody', {}, TERMS.map(([z, ours, often, why]) => h('tr', {}, h('td', { lang: 'zh-Hant', text: z }), h('td', {}, h('b', { text: ours })), h('td', { class: 'muted', text: often }), h('td', { text: why }))))))),
    h('section', { id: 'two-books' }, h('h2', { text: 'Two books in one' }),
      h('div', { class: 'layers' },
        h('div', { class: 'layer-card' }, h('h3', {}, 'The Zhouyi ', h('span', { lang: 'zh-Hant', text: '周易' })), h('p', { class: 'muted small', text: 'Western Zhou, commonly dated 9th–8th c. BCE' }),
          h('p', { text: 'The names, the judgments, the line statements. A diviner’s book: omens, sacrifices, journeys, hunts, marriages, war, many lines in rhyme.' })),
        h('div', { class: 'layer-card' }, h('h3', {}, 'The Ten Wings ', h('span', { lang: 'zh-Hant', text: '十翼' })), h('p', { class: 'muted small', text: 'Warring States to early Han' }),
          h('p', { text: 'Commentaries that read the old text as cosmology and ethics. Tradition gives them to Confucius; modern scholars do not. The Great Image on each page comes from here.' }))),
      h('p', { class: 'muted small', text: 'Each page marks which layer you are reading. Notes of kind “The Ten Wings” show what the commentary makes of a line; notes of kind “History” show the Bronze Age scene.' })),
    h('section', { id: 'translators' }, h('h2', { text: 'The translators' }),
      h('p', { text: 'Every note marked “Translators” compares a choice. We quote Legge (1882, public domain). Translators still in copyright are described in our own words, never quoted.' }),
      h('ul', { class: 'tr-list' }, Object.entries(tr.translators).sort((a, b) => a[1].year - b[1].year).map(([id, p]) => h('li', {},
        h('button', { type: 'button', class: 'tr-who', onclick: () => openTranslator(id, tr) }, h('span', { class: 'yr', text: String(p.year) }), ` ${p.name}`),
        h('span', { class: 'chip', text: tr.schools[p.school]?.name || '' })))))),
    h('section', { id: 'data', class: 'chapter' }, chapterKicker(7, 'Sources and your data'),
    h('section', { id: 'sources' }, h('h2', { text: 'Sources' }),
      h('ul', { class: 'small' },
        h('li', { text: 'Chinese text: the received Zhouyi with the Ten Wings, from Wikisource (周易). The classical text is in the public domain.' }),
        h('li', { text: 'Legge: The Yî King, Sacred Books of the East vol. 16 (Oxford, 1882). Hexagrams 1–31 from the Wikisource transcription; 32–64 from an OCR scan on archive.org, lightly cleaned.' }),
        h('li', { text: 'Character data: Unicode Unihan; the Shuowen Jiezi (c. 100 CE).' }),
        h('li', {}, h('span', { class: 'work-title', text: '“Fuxi, the maker of men”' }), ' by Guo Xu, 1503, Shanghai Museum. ',
          h('a', { href: 'https://commons.wikimedia.org/wiki/File:Guo_Xu_album_dated_1503_(1).jpg', text: 'Public-domain reproduction on Wikimedia Commons' }), '.'),
        h('li', {}, 'The other pictures on this page, all public domain, from Wikimedia Commons: ',
          CREDITS.map(([what, url], i) => [i ? '; ' : '', ext(what, url)]), '.'),
        h('li', {}, 'The paintings of the trigrams and on the Journal page, public domain or CC0, from Wikimedia Commons: ',
          ART_CREDITS.map(([what, url], i) => [i ? '; ' : '', ext(what, url)]), '.'),
        h('li', {}, 'Brushwork: the stroke data that writes each character comes from ', ext('Make Me a Hanzi', 'https://github.com/skishore/makemeahanzi'),
          ', derived from the Arphic PL KaitiM and UKai fonts (Arphic Public License; ', ext('license', 'data/strokes/ARPHICPL.TXT'), ').'),
        h('li', {}, 'The coin drawings take their design from the Tang dynasty’s Kaiyuan Tongbao. The face bears four characters around a square hole. Some reverses have a crescent. See François Louis, ',
          ext('“Chinese Coins”', 'https://www.iseas.edu.sg/wp-content/uploads/2016/05/11_louis3_224to227.pdf'), '.'),
        h('li', { text: 'Search: a trimmed copy of the Model2Vec potion-retrieval-32M static embedding model by MinishLab (MIT License), distilled from BAAI’s bge-base-en-v1.5 (MIT License). It runs entirely in your browser; nothing you type is sent anywhere.' }),
        h('li', {}, 'Pronunciation: Mandarin syllable recordings by Chen Wang, from the ', ext('audio-cmn', 'https://github.com/hugolpz/audio-cmn'),
          ' collection (', ext('CC BY-SA', 'https://creativecommons.org/licenses/by-sa/4.0/'), '), played from this site; readings with no recording use your device’s own Chinese voice.'),
        h('li', { text: 'Listen: the recordings were made once with Google Cloud Text-to-Speech (a Mandarin WaveNet voice and an English Chirp 3 HD voice). The times of the English words come from Google Speech-to-Text. The recordings play from this site; listening sends nothing to Google.' }),
        h('li', { text: 'The English renderings, notes, and commentary are new (2026).' }))),
    h('section', {}, h('h2', { text: 'Your journal lives in this browser' }),
      h('p', { text: 'Entries are stored on this device, in this browser. Unless you turn on sync, nothing is sent anywhere. Browsers can delete site data: Brave Shields with “forget me when I close this site,” clearing site data, Safari’s 7-day rule for sites you do not visit, or removing a home-screen app. Export from the Journal page now and then, and after anything you would hate to lose. Import merges files, so old and new backups can be combined.' })),
    h('section', {}, h('h2', { text: 'Sync with a passkey (optional)' }),
      h('p', { text: 'On the Journal page you can turn on sync with a passkey: no email, no password. Then your phone and computer share one journal, including the cast history. When sync is on, your journal is stored on our server so your other devices can get it. It is not end-to-end encrypted. “Delete synced copy” removes it; database backups expire within 30 days. Export still works and keeps a copy that does not depend on the server.' })),
    h('section', {}, h('h2', { text: 'What this site counts' }),
      h('p', { text: 'To learn which parts of the site people use, the site counts page visits and a few actions (a cast, a search, a Listen play, a share, Add to Home Screen, sync turned on), with a random ID kept in your browser and the route you came from. It does not record your journal, the words you search for, your IP address, or anything that names you. If your browser sends “Do Not Track” or Global Privacy Control, nothing is counted.' }))),
  );
  const seen = new Set();
  linkNamesIn(root, seen);
  linkRefsIn(root);
  cardsSlot.replaceWith(cards);
  // After the router put the page in and scrolled to the top; reader input first cancels it.
  if (sectionId) {
    reveal(placeOn(root, sectionId));
    scrollSoon(() => (root.isConnected ? focusOn(placeOn(root, sectionId)) : null));
  }
  return root;
}
