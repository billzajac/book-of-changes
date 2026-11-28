# Listen: reading decisions for the 64 hexagrams (2026-11-27)

This report covers `scripts/audio-readings.json`. The file tells the Chinese voice how to read each character that has more than one reading.

## Result

- 409 characters need a decision. They occur at 2,956 places. All have a decision now.
- `chars` has 408 entries. Each gives one reading for every place.
- `at` has 36 entries. Each gives a different reading for one place. Six of them come from the second review.
- `extra` has 4 entries. Each gives a reading that the lexicon does not have.
- 8 readings seeded from the Tao Te Ching app were wrong for this text. They are changed.
- No recording was made. No API was called.

## Method

1. `node scripts/list-readings.mjs --all` printed every place with its gloss.
2. For each character, all its places were read against the glosses and the renderings.
3. The characters of a hexagram name follow `name.py` in the hexagram file.
4. When the sense was in doubt, the commentary in `sources/zhengyi/NN.txt` was read (Wang Bi and Kong Yingda).
5. The recording follows the sense that the gloss gives. Then the listener hears the word that the rendering translates.
6. When no source decided the question, the usual modern reading stays. The place is in the list of unsure places below.
7. The image texts and the line labels have no gloss. For those, the usual reading of the phrase was used.

The Zhengyi files in this repository have very few sound notes. The readings of Lu Deming (經典釋文) are not in the repository. Where this report names a "traditional reading" without a source, it is from memory. Check those against a printed edition before the recording.

## Limits of the file format

- An `at` reading must be a syllable that the lexicon has for the character. An `extra` reading applies to every place of the character.
- 說 has only shuō in the lexicon. All six places are tuō here, so one `extra` entry is enough.
- 為 has only wèi in the lexicon. All eight places are wéi here.
- The test `the seeded readings pass the global check` required an empty `extra`. That was true only for the seed. The test now requires a `why` on each `extra` entry.

## Every `at` place

| Character | Hexagram: segment | Context | Reading | Why |
|---|---|---|---|---|
| 見 | 1: line 2 | 見龍在田， | xiàn | The gloss and the rendering give "appear" (xiàn), not "see". |
| 見 | 1: line 7 | 見羣龍无首 | xiàn | The gloss and the rendering give "appear" (xiàn), not "see". |
| 乘 | 3: line 2 | 如，乘馬班 | shèng | The gloss and the rendering give "a team of horses" (shèng), not "to ride" (chéng). |
| 乘 | 3: line 4 | 乘馬班如， | shèng | The gloss and the rendering give "a team of horses" (shèng), not "to ride" (chéng). |
| 屯 | 3: line 5 | 屯其膏；小 | tún | The gloss and the note give "to hoard, to hold back" (tún). The name is zhūn. |
| 乘 | 3: line 6 | 乘馬班如， | shèng | The gloss and the rendering give "a team of horses" (shèng), not "to ride" (chéng). |
| 否 | 7: line 1 | 律，否臧， | fǒu | The gloss and the rendering give "not" (fǒu). Wang Bi's sound note at 33 does not prove fǒu: see "Second review", finding 8. |
| 相 | 11: image | ，輔相天地 | xiàng | Image text, no gloss. 輔相 and 勸相: "to help" is xiàng. |
| 亨 | 14: line 3 | 公用亨于天 | xiǎng | The gloss reads 亨 as 享, "to make an offering" (xiǎng). |
| 樂 | 16: image | 以作樂崇德 | yuè | Image text, no gloss. 作樂: "to make music" is yuè. |
| 亨 | 17: line 6 | 王用亨于西 | xiǎng | The gloss reads 亨 as 享, "to make an offering" (xiǎng). |
| 觀 | 20: line 1 | 童觀，小人无 | guàn | Second review. Kong Yingda at 20: 此童「觀」、闚「觀」，皆讀為去聲也. The note `two-tones` says the same. |
| 觀 | 20: line 2 | 窺觀，利女貞 | guàn | Second review. The same note of Kong Yingda covers this line. |
| 乾 | 21: line 4 | 噬乾胏，得 | gān | The gloss gives "dry" (gān): dried meat. In hexagram 1 the word is qián. |
| 乾 | 21: line 5 | 噬乾肉，得 | gān | The gloss gives "dry" (gān): dried meat. In hexagram 1 the word is qián. |
| 何 | 21: line 6 | 何校滅耳， | hè | The gloss reads 何 as 荷, "to carry on the shoulder" (hè). |
| 何 | 26: line 6 | 何天之衢， | hè | The gloss reads 何 as 荷, "to carry on the shoulder" (hè). |
| 遠 | 33: image | 子以遠小人 | yuàn | Image text, no gloss. 遠小人: "to keep at a distance" (a verb) is yuàn. |
| 惡 | 33: image | 小人，不惡而嚴。 | wù | Second review. The rendering says "without hatred". The note `no-hatred` says: read wù. |
| 勝 | 33: line 2 | 革，莫之勝說。 | shēng | Second review. The gloss says: classical reading shēng, "to be equal to". |
| 好 | 33: line 4 | 好遯君子吉 | hào | The gloss and the rendering give "to like" ("a fond withdrawing"): hào. |
| 否 | 33: line 4 | ，小人否。 | fǒu | The gloss and the rendering give "not" (fǒu). Wang Bi's sound note at 33 does not prove fǒu: see "Second review", finding 8. |
| 莫 | 43: line 2 | 號，莫夜有 | mù | The gloss reads 莫 as 暮, "dusk" (mù). |
| 次 | 43: line 4 | 其行次且。 | zī | The gloss says: read zī. 次且 is one sound word, "halting". |
| 且 | 43: line 4 | 行次且。牽 | jū | The gloss says: read jū. 次且 is one sound word, "halting". |
| 次 | 44: line 3 | 其行次且， | zī | The gloss says: read zī. 次且 is one sound word, "halting". |
| 且 | 44: line 3 | 行次且，厲 | jū | The gloss says: read jū. 次且 is one sound word, "halting". |
| 亨 | 46: line 4 | 王用亨于岐 | xiǎng | The gloss reads 亨 as 享, "to make an offering" (xiǎng). |
| 亨 | 47: line 2 | 利用亨祀， | xiǎng | The gloss reads 亨 as 享, "to make an offering" (xiǎng). |
| 相 | 48: image | 勞民勸相。 | xiàng | Image text, no gloss. 輔相 and 勸相: "to help" is xiàng. |
| 勞 | 48: image | ；君子以勞民勸相。 | lào | Second review. The rendering says "comforts the people". The note `lao-min` says the rendering follows lào. |
| 泥 | 51: line 4 | 震遂泥。 | nì | Second review. The note `mud` says the rendering gives 泥 its verb, "to be mired". Kong Yingda: 滯溺. |
| 處 | 56: line 4 | 旅于處，得 | chù | The gloss gives a noun, "a place to stop" (chù). The verb "to stay" is chǔ. |
| 號 | 59: line 5 | 其大號，渙 | hào | The gloss gives "a call, a proclamation"; Kong Yingda reads 號令. That noun is hào. |
| 和 | 61: line 2 | 其子和之， | hè | The gloss says: hè, "to answer in song". |
| 喪 | 62: image | 恭，喪過乎 | sāng | Image text, no gloss. 喪過乎哀: "mourning" is sāng. The other places are "to lose" (sàng). |
The usual readings of these characters (in `chars`) are: 見 jiàn, 亨 hēng, 乾 qián, 屯 zhūn, 乘 chéng, 否 pǐ, 次 cì, 且 qiě, 何 hé, 相 xiāng, 樂 lè, 喪 sàng, 處 chǔ, 號 háo, 好 hǎo, 莫 mò, 遠 yuǎn, 和 hé, 觀 guān, 惡 è, 勞 láo, 泥 ní. 勝 has one lexicon reading (shèng) and no `chars` entry.

否 is pǐ in all six places of hexagram 12 and in 50 line 1 (利出否, "the stale dregs").

## Every `extra` entry

| Character | Reading | Lexicon has | Places | Why |
|---|---|---|---|---|
| 說 | tuō | shuō | 4 line 1; 9 line 3; 26 line 2; 33 line 2; 38 line 6; 47 line 5 | Each gloss reads 說 as 脫, "to take off, to come loose". In 47 the gloss gives "release" first and "joy" (yuè) second. The rendering says "release". |
| 為 | wéi | wèi | 4 line 6; 10 line 3; 42 lines 1 and 4; 43 line 1; 45 line 1; 48 line 3; 53 line 6 | Each place is the verb "to make, to act as, to be". At 48 line 3 Wang Bi says 為，猶使也. |
| 臘 | xī | là, liè | 21 line 3 | The gloss says: read xī, as 腊, dried meat. |
| 洟 | yí | tì | 45 line 6 | 洟 is mucus from the nose. Kong Yingda: 自目出曰涕，自鼻出曰洟. With tì the voice says the word for tears twice. |

## Seeded Tao readings that were changed

| Character | Seed | Now | Why |
|---|---|---|---|
| 喪 | sāng | sàng | Eleven places mean "to lose". One place (62 image) means "mourning" and has an `at` entry. |
| 夫 | fú | fū | Every place is "man, husband". The Tao app uses the particle fú. |
| 長 | cháng | zhǎng | The one place is 長子, "the eldest son" (7 line 5). |
| 惡 | wù | è | 遏惡 (14 image) and 惡人 (38 line 1) are "bad", not "to hate". 不惡而嚴 (33 image) is "to hate" and has an `at` entry (wù) from the second review. |
| 好 | hào | hǎo | 好爵 is "a fine cup" (61 line 2). 好遯 (33 line 4) keeps hào with an `at` entry. |
| 難 | nán | nàn | The one place is 辟難, "to keep away from trouble" (12 image). |
| 數 | shǔ | shù | The one place is 制數度, "numbers and measures" (60 image). |
| 衣 | yì | yī | The one place is 衣袽, "clothes, rags" (63 line 4). |

The other 170 seeds were checked and kept. Twelve of them also have `at` entries for single places: 見, 乘, 次, 且, 何, 相, 樂, 處, 號, 莫, 遠, 和.

## Hexagram names

The name characters follow `name.py`. Four names have a different traditional reading. The decision follows `name.py`, as the plan's rule 1 says.

| Name | Reading used | Other reading | Note |
|---|---|---|---|
| 小畜, 大畜 (9, 26) | xù | chù | 畜 is xù in every place, also 畜牝牛 (30) and 畜臣妾 (33). |
| 解 (40) | jiě | xiè | Kong Yingda says the name has two readings and that earlier scholars read the second. The lines 解而拇 and 有解 are jiě in both traditions. |
| 觀 (20) | guān | guàn | Lines 3 to 6 and the image are the verb, guān. Kong Yingda reads 童觀 and 窺觀 (lines 1 and 2) as guàn. Those two places have `at` entries from the second review. |
| 比 (8) | bǐ | bì | All seven places are in hexagram 8. |

If Billy wants the traditional name readings, change `name.py` and these `chars` entries together.

## Places I was unsure of

Each line gives the place, the reading used, and the other candidate.

1. 44 line 1, 見凶: jiàn. The rendering says "comes into view", which could be xiàn. The note says "is seen".
2. 3 line 5, 屯其膏: tún. The note says 屯 means "to hoard" here. Many readers keep zhūn, the name reading, in this line.
3. 3 lines 2, 4, 6, 乘馬班如: shèng. The rendering says "the horse team". Kong Yingda reads "to ride" (chéng). Most modern recitations say chéng.
4. 24 line 1, 无祇悔: qí. The rendering says "no great regret". Another old reading is zhī.
5. 11 line 3, 无平不陂: pō ("slope"). Other candidates are bēi and bì.
6. 14 line 4, 匪其彭: péng. Wang Bi reads 彭 as 旁 (páng). The rendering follows the drum sense.
7. 61 line 2, 吾與爾靡之: mí ("to share, to scatter"; Kong Yingda: 靡，散也). Many modern recitations say mǐ.
8. 48 judgment, 繘: yù, the lexicon reading. A traditional reading is jú. The lexicon does not have it.
9. 45 line 6, 洟: yí (`extra`). The lexicon reading is tì.
10. 48 line 3, 為我心惻: wéi, after Wang Bi and the gloss. A traditional reading is wèi.
11. 19 line 5, 知臨: zhī. The gloss also gives 智 (zhì).
12. 43 judgment, lines 2 and 6, 號: háo ("to call out"). Kong Yingda reads 號令 in the judgment, which is hào. 59 line 5 大號 is hào.
13. 7 line 1 否臧 and 33 line 4 小人否: fǒu. Some readers say pǐ in both.
14. 39 line 4, 來連: lián. An old reading is liǎn.
15. 51 line 4, 震遂泥: now nì (second review). It was ní.
16. 8 line 1, 28 line 4, 61 line 1, 有它: tā. An old reading is tuō.
17. 中行 (11, 24, 42, 43): xíng. The glosses give "to walk; a road". Some scholars read háng.
18. 行 as "conduct" in the images (4, 26, 29, 37, 60, 62): xíng. The old reading is xìng.
19. 26 image, 多識: shí. An old reading is zhì ("to remember").
20. 21 lines 1 and 6, 校: jiào ("stocks"). Another candidate is xiào.
21. 63 line 4, 繻: rú. The gloss says the word is commonly read as 濡, "wet". As "fine silk" it is xū.
22. 錫 (6, 7, 35): xī. The word is 賜, but the character keeps its own reading.
23. 40 line 4, 解而拇: 而 is ér. The gloss says the word is 爾, "your".
24. 50 line 2, 我仇: qiú ("counterpart"). "Enemy" is chóu.
25. 55 lines 2 and 4, 日中見斗: jiàn. The gloss of line 2 also offers xiàn.
26. 4 judgment, 告: gào. An old reading is gù.
27. 28 棟橈: náo. 29 line 3 枕: zhěn. An older reading exists for each. 48 image 勞民 is now lào (second review). It was láo.
28. 33 line 2, 勝: now shēng with an `at` entry (second review). The check compares the syllable without its tone, so the entry is valid.

## Not decided here

Characters with one lexicon reading have no entry, except the four in `extra`. The voice reads them by its own rule. `engine` stays 一 and 不.

## Checks

- `node --test tests/listen-pack.test.js`: 11 pass.
- `npm test`: 382 pass.
- `npm run check`: exit 0.
- `node scripts/list-readings.mjs`: 0 places with no decision.

The plan asks for a second review of the `--all` listing against the glosses before any recording (Task 10, Step 6). The section below gives the result of that review.

## Second review

A second reviewer read every place independently. The reviewer reported 13 findings: 3 critical, 5 major, 5 minor. Each finding was checked against the gloss, the notes and the rendering in `app/data/hexagrams/NN.json`, against `name.py`, against `sources/zhengyi/NN.txt`, and against `app/data/lexicon.json`. The reviewer also cites 經典釋文 and modern dictionaries. Those books are not in the repository, so those citations are reported, not proven.

Result: 5 findings applied, 1 finding applied in the report only, 4 findings rejected, 3 findings asked for no change. Six `at` entries are new.

| # | Place | Reviewer's reading | Verdict | Change or reason |
|---|---|---|---|---|
| 1 | 33 image, 不惡而嚴 | wù | Applied | è → wù (`at` 33:1:15). The rendering says "without hatred". The note `no-hatred` says: read wù. The first decision was wrong. |
| 2 | 48 image, 勞民勸相 | lào | Applied | láo → lào (`at` 48:1:10). The rendering says "comforts the people". The note `lao-min` says the rendering follows lào. Kong Yingda: 勞謂勞賚. |
| 3 | 21 lines 1 and 6, 屨校, 何校 | xiào | Rejected | jiào stays. No file in the repository gives the sound of 校 as "stocks". The lexicon has both readings and does not tie a sense to either. The reviewer's evidence is external only. From memory, large modern dictionaries put "stocks" under jiào, which disagrees with the reviewer. Check a printed edition before the recording of hexagram 21. |
| 4 | 19 line 5, 知臨 | zhì | Rejected | zhī stays. The gloss gives "to know" first. The rendering says "with knowing". The note `knowing` says 知 is "to know". The reading zhì fits the second sense of the gloss (智), which the rendering does not use. |
| 5 | 51 line 4, 震遂泥 | nì | Applied | ní → nì (`at` 51:9:2). The gloss has "to be mired". The note `mud` says the rendering gives 泥 its verb. Kong Yingda: 滯溺. 5 line 3 and 48 line 1 are the noun and stay ní. |
| 6 | 26 image, 多識 | zhì | Rejected | shí stays. The rendering says "learns much of". The note `image-sky` says "to know much". Kong Yingda's 記識 supports zhì, but the recording follows the rendering. |
| 7 | 20 lines 1 and 2, 童觀, 窺觀 | guàn | Applied | guān → guàn (`at` 20:3:1 and 20:5:1). Kong Yingda: 此童「觀」、闚「觀」，皆讀為去聲也. The note `two-tones` quotes this sentence. The first report said that the lines are guān in both traditions. That sentence was wrong and is corrected. The name and the other lines stay guān. |
| 8 | 7 line 1 否臧; 33 line 4 小人否 | fǒu stays; correct the citation | Applied in the report only | No reading changed. The gloss and the rendering give "not" at both places. The first report used Wang Bi's note 音臧否之否 as evidence for fǒu. That was not safe. The reviewer reports that 臧否 is read pǐ. Kong Yingda says only that the note prevents the reading 圯. So the note does not prove fǒu. The two table rows are corrected. |
| 9 | 44 line 1, 見凶 | xiàn or jiàn | Rejected | jiàn stays. The gloss gives "to see" first. The note `zhen-ji` says "is seen". Wang Bi: 唯凶是見. The reviewer accepts both readings. |
| 10 | 33 line 2, 莫之勝說 | shēng | Applied | voice default (shèng) → shēng (`at` 33:5:10). The gloss says: classical reading shēng. The first report said that the file format could not force this reading. That was wrong: the check compares the syllable without its tone. |
| 11 | 43 judgment, 孚號 | háo stays | No change | The reviewer accepts háo. The rendering says "a call". |
| 12 | 47 line 5, 有說 | tuō stays | No change | The reviewer accepts tuō. The note `shuo` says: read tuō. |
| 13 | 3 line 5, 屯其膏 | tún stays | No change | The reviewer accepts tún. The gloss and two notes say tún. |

The reviewer also found that item 18 of the unsure places did not list 37 image (行有恆) and 62 image (行過乎恭). Both are "conduct" and both are xíng. Item 18 is corrected.

The reviewer made three remarks about register. They need no change. 中行 stays xíng at all five places. 比 and 解 follow `name.py`. 遠 (33 image) keeps yuàn.

### For the editor

No gloss is wrong. Two glosses do not show the reading that the recording now uses:

- 20 line 1 (童觀) and line 2 (窺觀): the gloss of 觀 is "to look at, to behold". The note `two-tones` says that the word is guàn here. Add "(here read guàn)" to the two glosses.
- 51 line 4 (震遂泥): the gloss of 泥 is "mud; to be mired". Add "(as a verb, nì)" to the gloss.

Three places stay open for a decision by Billy, because the gloss or the rendering can change:

- 19 line 5, 知臨: if the rendering changes to "wise oversight", change the reading to zhì.
- 26 image, 多識: if the rendering changes to "keeps in mind", change the reading to zhì.
- 21 lines 1 and 6, 校: check a printed edition for jiào or xiào.

### Recordings that these changes touch

Hexagrams 20, 33, 48 and 51. Hexagrams 1 and 2 have no change.

### Checks after the second review

- `node --test tests/listen-pack.test.js`: 16 pass.
- `npm test`: 394 pass.
- `npm run check`: exit 0.
- `node scripts/list-readings.mjs`: 0 places with no decision.
