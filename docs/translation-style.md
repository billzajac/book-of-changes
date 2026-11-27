# Translation Style Guide

This guide governs every file in `app/data/hexagrams/`. Read all of it before you write.

## 1. Purpose

The reader does not read Chinese. The app lets the reader feel the Changes as
a reader of classical Chinese feels it: the images, the open grammar, the
sound and rhyme, the two layers of the book, and the places where English
must choose. The rendering stays clean. The depth sits one tap away.

This translation has one more task. Most English versions carry a frame that
is not in the Chinese: a moral contest of good and evil, a self that stands
apart from the world, a fixed fate, a God who rewards. This translation
removes that frame where the characters do not hold it. It reads each
hexagram as a moment in a process, in which the person and the situation are
one field.

## 2. Hard rules

1. Work from the Chinese first (`sources/zhouyi.json`), character by
   character. Legge (`sources/legge.json`) is a check and an object of
   discussion, not a base.
2. Never use the wording of a modern copyrighted translation: Wilhelm/Baynes,
   Blofeld, Kunst, Whincup, Lynn, Ritsema & Karcher, Shaughnessy, Rutt,
   Huang, Cleary, Minford, Hinton, Redmond, Field, or any other. Do not
   write from memory of their lines. Write each line new from the
   characters. You may describe what a translator does, in your own words
   (see §8). You may quote Legge (1882, public domain).
3. The `zh` text in each section must equal the source text exactly
   (`check-content` verifies this). Do not "fix" the text. Put other
   readings (Mawangdui silk, Shanghai Museum bamboo, Fuyang) in `variant`
   notes, and mark each one "reported" unless you are certain of it.
4. No invented scholarship. An etymology needs a source you can name: the
   Shuowen (quote it only when the line is in `sources/shuowen.txt`, copied
   exactly with its radical section), the shape of the modern components, or
   a widely documented reading ("commonly explained as"). If scholars
   disagree, say so. Do not describe an oracle-bone form you have not seen.
5. Pinyin from `app/data/lexicon.json` (built from Unihan). Mark a classical
   reading that differs.

## 3. The two layers

The book has two layers. Keep them apart, and say which layer a claim is about.

- **The Zhouyi** (周易): the hexagram names, the judgments (卦辭), and the line
  statements (爻辭). A Western Zhou divination text, commonly dated to the
  9th–8th centuries BCE. Its language is terse, full of omens, rites,
  journeys, hunts, marriages, and war. Many lines rhyme.
- **The Ten Wings** (十翼): later commentaries, commonly dated to the Warring
  States and early Han. Tradition gives them to Confucius; modern scholars do
  not. The 彖 (Tuan), 象 (Xiang, "Image"), and 文言 read the old text as
  cosmology and ethics. Our `image` section renders the Great Image (大象)
  from this layer.

Do not read a Ten Wings idea back into the Zhouyi line as if it were the
line's only meaning. Do not dismiss the Wings either. They are how China read
the book for two thousand years. Show both.

## 4. The non-dual frame (binding)

1. **Moments, not things.** A hexagram is a time (時): a configuration of
   forces that is already turning into the next one. Prefer verbs and
   process words. Do not freeze a hexagram into a state or a character type.
2. **One field.** Do not add a subject that the Chinese lacks ("you", "we",
   "the seeker", "a man"). The Chinese line often has no subject. It shows a
   scene or a movement, and the reader is inside it. If English forces a
   subject, name the choice in a note.
3. **No moral contest.** Yin and yang lines are not weak and strong, bad and
   good, female and male in rank. Call them **open lines** (陰, written 六)
   and **firm lines** (陽, written 九). Paired opposites are related, not
   ranked: each side arises with the other and turns into the other. Where
   the text does favor one side, say what the preference is for, in that
   moment, and that it also turns.
4. **Accord, not reward.** 吉 and 凶 are not good luck and bad luck, or reward
   and punishment. They say whether an action moves with the time or against
   it. Use the term table in §5.
5. **No fate.** The book shows a tendency, not a sentence. Changing lines
   show the hinge where the moment turns. Do not write "will" where the
   Chinese only shows a direction.
6. **No added commands.** The Zhouyi has a few direct instructions (勿用 "do
   not use"). Keep those as they are. Do not add "should" or "must".
7. **Keep the images.** Dragon, frost, fox, well, cauldron, wild goose,
   yellow lower garment. Do not turn an image into an abstraction when the
   image works. 龍 is not a Western dragon: it rises from water, brings rain,
   and is a power of change, not a monster.
8. **The frame never overrides the grammar** (binding, from the first
   translation review). The non-dual frame removes what English adds; it must
   not remove what the Chinese says.
   - A comparison stays a comparison: 不如 is "does not match / is not as
     good as", not "is not like".
   - A concrete verb stays concrete: 獲 is "catch, find, obtain", not the
     Buddhist "grasp". Put the contemplative reading in a note or a lens.
   - A stative line stays stative (繫于苞桑 "tied to the bushy mulberry"); a
     command stays a command (勿用). Do not add or remove either.
   - Respect the syntax: 利 takes its complement (利西南 "fitting in the
     southwest"); 匪 is a negative copula ("is not"), never "for"; a noun
     phrase like 君子貞 stays a noun phrase ("the cultivated one's steadiness").
   - History stays history: Western Zhou 天 grants and withdraws the mandate,
     judges, and is angered. The naturalized 天 is a later development; say
     which period a claim is about.
   - Where the text ranks, say so, and say in a note what the ranking is for.
9. **Gloss each character at its own offset.** A compound (鬼方, 勿用, 終日)
   gets a sense on each character, not the whole compound on the first one.
   Never leave the pipeline showing: a reader note does not say "in our
   source" or "the scan". Report source problems to the editor instead.
10. **Frames to avoid** unless you name them in a note: God, sin, evil,
   virtue (as moral merit), fate, destiny, "the superior man", "good
   fortune / misfortune", "perseverance furthers", "the Creative / the
   Receptive" as archetypes, "the Self" with a capital S.

## 5. Term table (binding: one term per concept)

Use these terms in renderings. Every first use in a hexagram gets a marked
note (`[[...|id]]`) unless the term is very frequent and a note in the same
file already covers it.

| Chinese | Our term | Notes to give at least once in the book |
|---|---|---|
| 元 | source / at the source | "great", "first", "head" |
| 亨 | flowing through | 亨 and 享 (to offer, to be received) were one word; the offering goes through |
| 利 | fitting | grain + blade: the harvest cut at the right time |
| 貞 | holding steady (also: a steady divining) | in Shang oracle bones 貞 means "to divine, to test"; Legge "firm and correct" |
| 元亨利貞 | "Source. Flowing through. Fitting to hold steady." | the four-word formula; Ten Wings read four virtues, early texts two phrases |
| 吉 | in accord | not luck: the act moves with the time |
| 元吉 | in accord at the source |  |
| 凶 | out of accord | not evil, not punishment |
| 悔 | regret |  |
| 悔亡 | regret falls away |  |
| 吝 | a narrowing | stinginess, a tight place, shame |
| 厲 | at the edge | danger, grinding, a whetstone |
| 无咎 | no fault | 咎 is blame that comes back; 无咎 says the act carries no fault |
| 孚 | trust | Bronze Age readings: captives, or a pledge; both are bonds |
| 君子 | the cultivated one | a ruler's son, then a person of cultivation; not "superior man", not gendered |
| 大人 | the great person |  |
| 小人 | the small person | commoners, and also the narrow view in anyone |
| 天 | sky (in compounds: sky and earth) | Heaven as a power, not a god or a place; note it |
| 往 / 來 | going / coming |  |
| 涉大川 | crossing the great river | a real ford, and a threshold |
| 有攸往 | somewhere to go |  |
| 王 | the king |  |
| 初 / 二…五 / 上 | beginning / second…fifth / top | line positions, bottom to top |
| 九 / 六 | firm (nine) / open (six) | the numbers of moving yang and yin |

If a line needs a different word, use it and write a `gap` note that says why.

## 6. The rendering

- Short lines. Plain, living English. No archaism ("thee", "doth"), no New-Age
  fog, no business jargon.
- Keep the terse rhythm. A four-character line wants a short English line.
- Keep the open grammar where English allows. When a line has two real
  readings, render one and put the other in a `gap` note.
- Rhyme in the Chinese (many line statements rhyme) gets a `wordplay` note.
- Mark tappable phrases: `[[visible text|noteId]]`. Each hexagram marks 10–22
  phrases across its sections. Mark the phrase where the English hides a choice.
- Gender: the Chinese is not gendered. Do not add "he" or "she". In 歸妹 and
  other marriage lines, the women and men are in the text; keep them.

## 7. Note kinds

Each note: `{ "kind", "title", "body", "src"?: [..] }`. `body` may chain with
`[[text|otherNoteId]]` and may contain Chinese characters (each becomes
tappable). 40–180 words. One idea per note.

- `etymology`: the parts of a character and what they picture; a Shuowen line.
- `gap`: where the Chinese maps badly to English; what the English word
  drags in (Greek, Christian, Enlightenment, Jungian frames) and what it drops.
- `history`: Western Zhou rites, the Shang–Zhou conquest, King Wen and the
  Duke of Zhou in legend and in fact, how the text was compiled and used.
- `wordplay`: rhyme, repetition, pun, the same character in two senses.
- `variant`: what excavated manuscripts are reported to read, and why it matters.
- `wings`: what a Ten Wings commentary (彖, 象, 文言, 繫辭, 序卦, 雜卦) makes of
  the passage. Quote the Chinese (public domain), translate it freshly.
- `legge`: where Legge's Victorian and Song Neo-Confucian frame bends a line.
- `translators`: how modern translators split on a word or line (§8).
- `position`: the line's place: lower or upper trigram, correct or incorrect
  place (firm in odd places, open in even places), the center (2 and 5), the
  resonance between 1–4, 2–5, 3–6.
- `image`: the trigram images and how they meet in this figure.
- `pair`: paired opposites (§9).
- `practice`: something to try in the body or the day.

## 8. Translator comparisons (`translators`)

Each hexagram has 2–4 entries in `translators`:
`{ "who": <id>, "on": "<the term or line>", "body": "<40–120 words>" }`.

Ids: `legge`, `wilhelm`, `blofeld`, `kunst`, `whincup`, `lynn`, `ritsema`,
`shaughnessy`, `rutt`, `huang`, `cleary`, `minford`, `hinton`, `redmond`,
`field`. See `app/data/translators.json` for each translator's frame.

- Describe the choice and the thinking behind it, in your own words: what
  tradition the translator follows, what the choice shows, what it hides.
- Quote Legge freely (short quotes). Never quote a modern translator's
  sentence. You may name a single term choice only when it is widely cited
  (e.g. Wilhelm's "perseverance" for 貞), and then say "commonly cited".
- Be fair. Every frame sees something. Say what each one sees.
- When unsure what a translator wrote, describe the school of reading, not
  the person ("Bronze Age readings, such as Kunst's and Rutt's, take …").

## 9. Paired opposites (binding)

The Changes thinks in pairs at every scale: firm/open lines, the two
trigrams, the hexagram and its inverse (綜), its opposite (錯), and named pairs
(泰/否, 損/益, 既濟/未濟, 剝/復). For every hexagram:

1. Find each pair. Check that the rendering does not moralize one side or
   freeze a cycle into a rule.
2. Add at least one `pair` note. Show how the two sides depend on and become
   each other, and what a one-sided reading misses.

## 10. Lenses (`lenses`)

Each 60–160 words, our own voice. Use at least four.
- `ground`: what the characters literally say; the picture; the Bronze Age scene.
- `flow`: the moment as a process: where it comes from, what it turns into.
- `inner`: the contemplative reading; non-dual, without mystic fog.
- `relating`: families, teams, influence, conflict.
- `body`: movement, timing, breath, yielding, posture.
- `practice`: one small, concrete thing to try today.

## 11. Questions to sit with (`questions`)

2–3 per hexagram. Same form as the Tao app:

```json
{ "id": "kebab-id", "claim": "8–25 words: an idea the hexagram holds, stated fairly.",
  "prompts": ["agree or disagree?", "where does the view come from: your past, your shadow?",
              "hold the opposite view for a minute: what arises?", "why is it worth knowing which side you favor?"] }
```

Use the hexagram's own pair for the opposite view.

## 12. Names and titles

- `name.en`: our own short name for the hexagram, 1–3 words, from the Chinese
  sense (e.g. 井 "The Well"). Avoid a famous translation's name when ours can
  be as good; when the plain sense is the same word everyone uses ("The
  Well"), use it.
- `title`: 2–6 words from an image in the text (e.g. "Frost Underfoot, Ice to
  Come"). Never another book's chapter title.
- `moment`: one sentence, 12–30 words: the time this hexagram names, as a process.
