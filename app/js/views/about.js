// About: the translation's approach, the two layers of the book, the term table, the translators.
import { h } from '../core/ui.js';
import { getTranslators } from '../text/data.js';
import { openTranslator } from './hexagram.js';
import { castingWalkthrough } from './how.js';
import { trigramsContent } from './trigrams.js';

const ext = (text, href) => h('a', { href, text, target: '_blank', rel: 'noopener noreferrer' });

const TERMS = [
  ['吉', 'in accord', 'good fortune', 'Whether an act moves with the time. Not luck, not reward.'],
  ['凶', 'out of accord', 'misfortune, evil', 'The act goes against the grain of the moment. Not sin, not punishment.'],
  ['貞', 'holding steady', 'firm and correct; perseverance', 'In the oldest inscriptions the word means “to divine, to test”. Later it became a virtue.'],
  ['亨', 'flowing through', 'success, penetrating', '亨 and 享 (“to offer, to be received”) were one word. The offering goes through.'],
  ['君子', 'the cultivated one', 'the superior man', 'Once a lord’s son; then a person of cultivation. Not gendered, not a rank of souls.'],
  ['陽 / 陰 lines', 'firm / open', 'strong / weak; male / female', 'Two ways of moving, each turning into the other. Neither is better.'],
];

export async function aboutView(sectionId) {
  const tr = await getTranslators();
  const root = h('article', { class: 'about' },
    h('h1', { text: 'About this translation' }),
    h('p', { class: 'lede', text: 'The Book of Changes is a book of moments. Each hexagram names a time, a configuration of forces already turning into the next. This rendering tries to keep it that way.' }),
    h('section', {}, ...castingWalkthrough('h2'),
      h('p', {}, h('a', { href: '#/how', text: 'Read the full casting instructions and odds' }))),
    h('section', { id: 'trigrams', class: 'trigrams' }, ...trigramsContent('h2')),
    h('section', {}, h('h2', { text: 'The frame we leave out' }),
      h('p', { text: 'Most English versions were made inside a frame that is not in the Chinese: a moral contest of good and evil, a soul that stands apart from the world and is judged, a fate that is fixed, a God who rewards. Legge was a Victorian missionary and a careful scholar. Wilhelm wove the book into Song-dynasty moral philosophy, and Jung read it as a mirror of the psyche. Each frame sees something real. Each also adds words that the Chinese does not have.' }),
      h('p', { text: 'Here, the person and the situation are one field. The lines often have no subject, so we add none. Firm and open lines are not ranked. The words for “in accord” and “out of accord” say whether an act moves with the time. Where English forces a choice, a note says so.' })),
    h('section', {}, h('h2', { text: 'Six words, two ways' }),
      h('div', { class: 'scroll-x' }, h('table', { class: 'terms' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Chinese' }), h('th', { text: 'Here' }), h('th', { text: 'Often' }), h('th', { text: 'Why' }))),
        h('tbody', {}, TERMS.map(([z, ours, often, why]) => h('tr', {}, h('td', { lang: 'zh-Hant', text: z }), h('td', {}, h('b', { text: ours })), h('td', { class: 'muted', text: often }), h('td', { text: why }))))))),
    h('section', {}, h('h2', { text: 'Two books in one' }),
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
        h('span', { class: 'chip', text: tr.schools[p.school]?.name || '' }))))),
    h('section', {}, h('h2', { text: 'Sources' }),
      h('ul', { class: 'small' },
        h('li', { text: 'Chinese text: the received Zhouyi with the Ten Wings, from Wikisource (周易). The classical text is in the public domain.' }),
        h('li', { text: 'Legge: The Yî King, Sacred Books of the East vol. 16 (Oxford, 1882). Hexagrams 1–31 from the Wikisource transcription; 32–64 from an OCR scan on archive.org, lightly cleaned.' }),
        h('li', { text: 'Character data: Unicode Unihan; the Shuowen Jiezi (c. 100 CE).' }),
        h('li', {}, h('i', { text: 'Fuxi, the maker of men' }), ' by Guo Xu, 1503, Shanghai Museum. ',
          h('a', { href: 'https://commons.wikimedia.org/wiki/File:Guo_Xu_album_dated_1503_(1).jpg', text: 'Public-domain reproduction on Wikimedia Commons' }), '.'),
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
      h('p', { text: 'To learn which parts of the site people use, the site counts page visits and a few actions (a cast, a search, a Listen play, sync turned on), with a random ID kept in your browser and the route you came from. It does not record your journal, the words you search for, your IP address, or anything that names you. If your browser sends “Do Not Track” or Global Privacy Control, nothing is counted.' })),
  );
  if (sectionId) queueMicrotask(() => root.querySelector(`#${CSS.escape(sectionId)}`)?.scrollIntoView());
  return root;
}
