# Second translation review, batch 6: hexagrams 46–51, 53–54

Two reviewers read each file against the Chinese. They worked apart. This record calls them A and B. The editor checked each finding before a fix. The checks used `sources/zhouyi.json`, `sources/legge.json`, `sources/shuowen.txt`, `sources/variants.json`, `app/data/lexicon.json`, and `sources/zhengyi/NN.txt` (the 周易正義, with the notes of Wang Bi and the sub-commentary of Kong Yingda). The editor accepted a finding only when the Chinese supported it. The editor also read each file against the 周易正義 and added 25 findings ("own"). Totals: 97 findings, 95 applied, 2 rejected. All eight files pass `node scripts/check-content.mjs`. `npm run check` passes.

Each entry gives: field, Chinese, problem; source; verdict; change or reason.

## 46 升 Rising

1. `lines[0].rendering`, `notes.yun`, 允升: "in trust" used the term for 孚. Source: A. Applied. Now "Rising, with assent." The note adds Wang Bi's gloss 當.
2. `lines[5].rendering`, 利于不息之貞: a colon replaced 于. Source: A. Applied. Now "Fitting for a steadiness that does not rest."
3. `notes.pair-wuwang`: "its lines warn against going" is false for hexagram 25 (往吉; 利有攸往). Source: B. Applied. The note gives the four verdicts. The name is now "Nothing False" (A).
4. `notes.yong-jian`, 用見大人: "the Chinese has no 'do'" is not an argument. Source: B. Applied. The note now says that the non-command reading is a choice. It adds Wang Bi's reading.
5. `judgment.rendering`, 用見大人: B proposed "Making use of this occasion to meet". Source: B. Rejected. "This occasion" is an addition. The present line keeps 用 and adds no noun.
6. `notes.wood-earth`, `notes.legge-sheng`: "not a conquest of anything" removed 南征. The seedling was put in the old layer. Source: B. Applied. The seedling is now in the Great Image. The march stays in the judgment.
7. `chars.升`, `notes.yue`: "about a pint" and "all describe it … without large animals" have no source. Source: B. Applied.
8. `lines[1].rendering`, 禴: "the summer offering" did not agree with the gloss, and the season is in dispute. Source: A. Applied. Now "the spare offering", as in hexagram 63.
9. `image.rendering`, 順德: "the grain of" is an addition. Source: A. Applied. Now "goes along with inner power".
10. `lines[1,3,5].gloss`: 3 characters had no gloss (无 ×2, 之). Source: both. Applied.
11. `translators[1].on`: the entry does not speak of 用見大人. Source: A. Applied.
12. Shuowen citations had no radical section; `notes.qishan` called a clause a sentence. Source: both. Applied. Five `src` values name 斗部, 儿部, 丘部, 𨸏部, 冥部.
13. `notes.bu-xi`, `notes.xu-yi`, `notes.nan-zheng`: three readings had no name. They are Wang Bi's. Source: own. Applied.
14. `translators[0]`: the claim about Zhu Xi has no local source. Source: own. Applied. Now "the Song reading that he follows".

## 47 困 Hemmed In

1. `lines[1].rendering`, `lines[4].rendering`, 利用亨祀 / 利用祭祀: "use this for" added an object. Source: A. Applied. Now "Fitting to make offering and sacrifice" and "Fitting to make sacrifice."
2. `image.rendering`, 致命遂志: "itself" is an intensifier, and "to follow" made two verbs one. Source: A. Applied. Now "hands life over / and carries the aim through."
3. `judgment.gloss`, `lines[0–5].gloss`: 21 characters had no gloss. Source: both. Applied.
4. `notes.words`: 聞言不信 is not "the same words" as 有言不信. Source: both. Applied.
5. `lines[0].rendering`, `notes.stump`, 株木 / 不覿: "bare" is an addition. "No one is seen" did not keep both readings. Source: A, B. Applied. Now "a tree stump" and "no meeting". The note gives Wang Bi's reading (hidden, and not seen).
6. `notes.shuo`, `lines[4].gloss`, 說: the readings tuō and yuè were absent. Source: B. Applied. The note adds Kong Yingda's reading (joy).
7. `chars.刖.parts`: 月 is the sound only (月聲). Source: A. Applied.
8. `notes.pair-bi`: hexagram 22 was "Adornment"; its `name.en` is "Adorning". Source: A. Applied.
9. Four Shuowen citations had no radical section. Source: both. Applied (囗部, 木部, 刀部, 艸部).
10. `notes.heng-si`, 征凶无咎: the note gave a reading to "commentators" that is not Wang Bi's. Source: own. Applied. The note quotes Wang Bi (凶誰咎乎) and says that 利用 has no object.
11. `notes.zhi-ming`, `translators[0]`: the heroic reading was "Song". Kong Yingda has it (守道而死). A claim about Legge's notes had no local source. Source: own. Applied.
12. `notes.jin-che`, `notes.wine`: Wang Bi's readings were absent. Source: own. Applied.
13. `translators[1]`: "a man" added gender. Source: own. Applied. Now "a person".

## 48 井 The Well

1. `image.rendering`, `notes.lao-min`, `lenses.relating`, 勞民: "works with the people" changed the grammar. 民 is the object. Source: both. Applied. Now "comforts the people in their toil and urges mutual help". The note gives lào and láo, Kong Yingda's gloss 勞賚, and Wang Bi's gloss of 相.
2. `notes.wu-sang`, `notes.jing-name`, `lenses.ground`, `lenses.relating`: "a well's level does not change" and "no one owns it" were given as facts. Source: B. Applied. The steady supply is now Kong Yingda's reading.
3. `notes.pair-shihe`: "this one removes nothing" denies 井渫. Hexagram 21 was "Biting Through". Source: B, A. Applied.
4. `notes.shou`: "the two words that began the book of 損". Source: A. Applied. Now "the two phrases that open the judgment of 損 (41)".
5. `judgment.gloss`, `lines[2].gloss`: 8 characters had no gloss. The verb sense of 井 was on the wrong character, and 繘 had no verb sense. Source: both. Applied.
6. `lines[2].rendering`, 可用汲: "could" weakens 可. Source: A. Applied. Now "It can be drawn from."
7. `lines[4].comment`, `notes.zhou`: two wrong character counts. Source: B. Applied (five; two).
8. `notes.jing-ge`, `lenses.flow`: hexagram 49 was "Radical Change". Source: A. Applied. Now "Shedding the Hide".
9. Seven Shuowen citations had no radical section. Source: both. Applied.
10. `notes.she-fu`, 井谷射鮒: Wang Bi's reading (the water pours down) was absent. Legge has no fish. Source: own. Applied.
11. `notes.ce`, `notes.lei`, `notes.jingjing`: "the grammar allows" is Wang Bi's gloss 為猶使. "Commentators give all three" had no name. Source: own. Applied.

## 49 革 Shedding the Hide

1. `notes.march`: "The term table has no entry" is editor talk. Source: both. Applied.
2. `translators[2]`: 孚 stands in the judgment and three lines, not four. The sacrifice day is a separate proposal. Source: both. Applied.
3. `notes.legge-brackets`: "no subject" is false for 大人虎變. Source: B. Applied. The note now separates the line from the judgment.
4. `notes.fire-lake`, 水火相息: "give each other breath" was given as a lexical reading. Source: B. Applied. The note gives Wang Bi (水火相戰，而後生變).
5. `notes.before-divining`, `lines[4].comment`, 未占: "divination is not needed" goes past 未. Source: B. Applied. The strong sense is now Kong Yingda's (不勞占決).
6. `chars.變.story`: the sharp 變/化 contrast was given to the Ten Wings. Source: B. Applied.
7. `notes.three-uses`: the title says three, and the body listed four. Source: A. Applied. The body now groups noun, verb, and modifier.
8. `judgment.gloss`, `lines[0–5].gloss`: 18 characters had no gloss, with all of 元亨利貞. Source: both. Applied.
9. `notes.done-day`: "The text given here prints" is pipeline talk. Source: own. Applied. The note adds Wang Bi (即日不孚，已日乃孚).
10. `notes.three-rounds`: "the commentary tradition" is the Song reading. Wang Bi reads three lines. Source: own. Applied.
11. `notes.leopard`, `notes.face`: "not of worth" and "the Chinese has no only" hid Kong Yingda, who ranks the two and adds 但. Source: own. Applied.
12. `notes.line-two-place`, `notes.tiger`: the Small Image has no position reading. The seasonal coat is not in Kong Yingda. Source: own. Applied.
13. `notes.pair-cauldron`, `lenses.flow`: "a well must be cleaned out in time" is not the 序卦. Source: own. Applied. The note quotes 井道不可不革.

## 50 鼎 The Cauldron

1. `lines[1].rendering`, `lines[1].gloss`, 鼎有實: "something real" made food abstract. Source: both. Applied. Now "The cauldron has food in it."
2. `notes.dregs`: hexagram 12 was "Standstill"; its `name.en` is "No Passage". Source: A. Applied.
3. `notes.second-wife`: the Small Image puts 以從貴 under 利出否. Source: A. Applied.
4. `notes.figure-picture`: the Tuan says only 鼎，象也. Source: B. Applied. Wang Bi glosses 法象. The six-line drawing is a later reading.
5. `notes.legge-shame`: "gives" is not future tense. Source: B. Applied.
6. `chars.鉉.story`: the Shuowen names the Changes, not the hexagram. Source: B. Applied.
7. `lines[0].rendering`, 利出否: a comma cut 利 from its complement. Source: A. Applied.
8. `lines[0–5].gloss`: 24 characters had no gloss. Source: both. Applied. 我 is "my" at 4 and "me" at 10.
9. `notes.second-wife`: "the commentary tradition" reading is not Kong Yingda's (母以子貴). Source: own. Applied.
10. `notes.counterpart`, `notes.ears-changed`, `notes.drenched`, `notes.yuanji`, `notes.settle-mandate`, `notes.legge-shame`: five readings of Wang Bi were absent, and a Song claim had no hedge. Source: own. Applied.

## 51 震 Thunder

1. `notes.blight`: "The term table has no entry" is editor talk. Source: both. Applied.
2. `chars.鬯.parts`, `chars.鬯.shuowen`: the vessel is the upper part, and the Shuowen writes 𠙴. The quote omitted the definition. Source: both. Applied.
3. `lines[3]`, `notes.mud`, 震遂泥: "and then the mud" lost the verb. Source: B. Applied. Now "Thunder, / then mired in the mud." Wang Bi and Kong Yingda are in the note.
4. `lines[2]`, `notes.dazed`, 蘇蘇: "revive" came from the single character. Source: B. Applied. Now "shaken, shaken". Kong Yingda: 畏懼不安之貌.
5. `notes.cowries`: "the size of the loss is not in doubt" denied two readings in the same note. Source: B. Applied. Wang Bi: 億，辭也.
6. `notes.sound-words`, glosses, 啞啞: the reading è was absent. Source: both. Applied. The note cites the Shuowen (口部).
7. `lines[4].rendering`, 有事: "work to do" did not agree with the note. Source: A. Applied. Now "There is service."
8. `judgment.gloss`, `lines[0–5].gloss`: 29 characters had no gloss. Each doubled word had one gloss. Source: both. Applied.
9. `judgment.rendering`, `title`, 不喪匕鬯: "dropped" for 喪, which is "lost" in lines two and five. Source: own. Applied. Now "are not lost" and "The Ladle Is Not Lost". Kong Yingda: 守而不失.
10. `notes.line-four-place`: "no room to rise" is not Wang Bi. Source: own. Applied. He says that the line leads the four open lines.
11. `notes.seven-days`, `notes.yi-word`, `lines[1].comment`: the reading of Wang Bi and Kong Yingda was absent, and the comment gave one reading as fact. Source: own. Applied.
12. `lines[2].comment`, `notes.blight`: "the eye stays clouded" used the root of 眚 as its sense. Source: own. Applied.
13. `lenses.inner`: "Contemplative readers used this hexagram" has no source. Source: own. Applied.

## 53 漸 Gradual Advance

1. `lines[4].rendering`, 婦三歲不孕: "without a child" lost 孕. Source: both. Applied. Now "three years not with child".
2. `chars.歸.shuowen`: the quote stopped at a comma. Source: both. Applied. It now ends 𠂤聲。
3. `chars.歸.story`, `lines[5].comment`, `notes.feathers`: 歸 is not in the top line. "Only its feathers come back down" is not in the text. Source: both. Applied.
4. `notes.young-one`, `lines[0].comment`, `translators[0]`, 小子: the young goose was given as a sense of the word. Source: B. Applied. Wang Bi's reading (small people) is in the note.
5. `notes.jian-name`, `name.literal`, `chars.漸`: jiān (to soak) and jiàn (by degrees) were one reading. Source: B. Applied.
6. `notes.song-form`: 鴻漸于 has three characters, and 陸 comes twice. Source: B. Applied.
7. `notes.pair-maiden`: line five of hexagram 54 is the royal bride. Source: A. Applied.
8. `lines[5].rendering`, `notes.heights-again`, `notes.six-places`, 陸: "heights" hid the repeat of line three. Source: A. Applied. Now "high dry land" in both lines. Kong Yingda explains the repeat.
9. `lenses.inner`, `lines[4].comment`: "nothing arrives" against "reaches its end". Source: A. Applied.
10. `lines[0–5].gloss`: 26 characters had no gloss. Source: both. Applied. 之 in 莫之勝 is "it".
11. `notes.flat-branch`, `lines[3].comment`: the webbed foot was given to "old commentators". Wang Bi says the reverse (得其宜也). Source: own. Applied.
12. `lines[5].rendering`, `notes.feathers`, 可用為儀: "for the rite" dropped 為, and the reading of 儀 as a model was absent. Source: own. Applied. Now "as a form for the rite".
13. `notes.three-years`, `notes.right-places`, `notes.dwell-worth`, `notes.at-ease`: three claims about "the commentary tradition" had no name, and one guess had no hedge. Source: own. Applied.

## 54 歸妹 Marrying the Maiden

1. `lines[2]`, `notes.wait-or-maid`, 歸妹以須: "is married, and waits" made a first marriage. Source: both. Applied. Now "The maiden's marriage waits." The comment gives Wang Bi.
2. `translators[0]`: the two 吉 are not both for the secondary wife. Source: both. Applied.
3. `chars.眇.story`: "does not mean blind" is false. Source: B. Applied.
4. `notes.empty-rite`: "an offering without blood is not an offering" is a general rule. Source: B. Applied.
5. `notes.hard-judgment`: five characters, not six. Source: B. Applied.
6. `lines[1–5].gloss`: 17 characters had no gloss. Source: both. Applied.
7. `moment`, `notes.wait-or-maid`: "must be seen" is a command, and a Shuowen citation had no `src`. Source: A. Applied.
8. `notes.co-wife`: A proposed a sentence on a second parse of 以娣. Source: A. Rejected. The gloss of 以 gives both senses. The note has one idea.
9. `notes.sleeves`: the modesty reading is Song, not Wang Bi. Source: own. Applied.
10. `notes.empty-rite`, `notes.legge-ancillary`: two claims about Legge's notes have no local source. Source: own. Applied. They are removed.

## Recurring patterns

- Missing glosses. 146 characters had no gloss. The gaps were repeated openings (鼎, 震, 鴻漸于), function words, and the second half of each doubled word. All are now present.
- "The commentary tradition" with no name. More than ten notes gave one reading as the reading of all commentators. In six of them Wang Bi or Kong Yingda says something different (47 `heng-si`, 49 `three-rounds`, 50 `second-wife`, 51 `line-four-place`, 53 `flat-branch`, 54 `sleeves`).
- The frame over the text. Examples: 勞民 as "works with" (48), "not of worth" for the tiger and the leopard (49), "no one owns it" (48), "not a conquest" (46).
- Abstraction of a concrete word. Examples: 實 as "something real" (50), 泥 with no verb (51), 孕 as "a child" (53).
- Etymology in place of sense. 蘇蘇 as "reviving" and 眚 as a clouded eye (51).
- Editor talk in reader text. "The term table" stood in two notes, and "the text given here" in one.
- Cross-file names. Five notes used a name that differs from the target `name.en` (12, 21, 22, 25, 49).
- Counts from memory. Six notes had a wrong count of characters or lines.

## Best and worst file

Best: 46. Its renderings needed four small changes, and it had three missing glosses.

Worst: 51. It had 29 missing glosses, editor talk, a wrong account of 鬯, two renderings from etymology or without a verb, and a false claim about Wang Bi.

## For the editor

- `app/data/index.json` and `app/data/lexicon.json` are built files. They still hold the old title of 51 and the short Shuowen quote for 歸. Run `npm run build`.
- Hexagram 45 line two has the same sentence as 46 line two (孚乃利用禴). 45 still reads "the summer offering".
- `sources/legge.json` is damaged at 46 (judgment), 47 (line five), 50 (line one), and 54 (line one). No reader text quotes the damaged parts.
