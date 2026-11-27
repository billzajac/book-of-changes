# Second translation review, batch 2: hexagrams 13–20

Two reviewers read each file against the Chinese, and neither saw the other's
report. Review A and Review B are the two reports. The editor then checked
each finding against `sources/zhouyi.json`, `sources/legge.json`,
`sources/shuowen.txt`, `sources/variants.json`, `sources/tenwings/`, and
`app/data/lexicon.json`. A finding was applied only when the Chinese
supported it. The editor also read each file and recorded new findings as
"own". Each entry gives the field, the Chinese, the problem, the source
(A, B, both, own), the verdict, and the change.

Totals: 83 reviewer findings. 79 applied (5 of them in part). 4 rejected.
7 own findings, all applied. 83 missing glosses filled.

## 13 同人

1. `lines[4].rendering`, 大師克相遇. "The great armies get through and meet"
   weakened 克 and made 師 plural. Source: A. Applied. Now "The great army
   overcomes, and there is meeting". The comment and `lenses.ground` match.
2. `lines[2].rendering`, 升其高陵. "its high hill" had no antecedent.
   Source: A. Applied. Now "the high hill".
3. `notes.three-years`, 安行也. The note gave "it goes calmly" as a reading
   and called three characters "two words". Source: A. Applied. The note now
   gives the question reading only.
4. `notes.no-attack`, `lines[3].comment`, 弗克攻. The note said the words
   leave open a choice. 弗克 states failure (compare 不克訟, hexagram 6).
   Source: A. Applied in the note and the comment. The rendering stays.
5. `judgment.gloss`. 大 (9) and 利 (12) had no gloss. Source: both. Applied.
6. `notes.*.src`. Seven Shuowen citations had no radical section.
   Source: both. Applied (𠔼部, 邑部, 里部, 門部, 宀部, 人部, 茻部, 土部, 号部, 口部).
7. `notes.outskirts`. 無悔 for 无悔. Source: A. Applied.
8. `translators[0]`. The Legge quote dropped his parentheses. Source: A.
   Applied.
9. `notes.cry-laugh`, 咷. The Shuowen defines the pair 噭咷, not 咷 alone.
   Source: A. Applied.
10. Spelling "can not". Source: A. Applied in files 13–16.
11. `notes.wilds`, `lenses.inner`, `chars.野`, 野. "Where no clan owns the
    ground" is not in 野 or in the Shuowen (郊外也). Source: B. Applied. The
    lens now marks the inward reading as a reading.
12. `lenses.relating`, `questions[1]`, 先號咷而後笑. The text made crying a
    rule for all meetings. Source: B. Applied. Both now speak of line five.
13. `notes.wilds`, 距國百里爲郊. "Within a hundred li" was wrong. Source: own.
    Applied. Now "a hundred li from the capital".

## 14 大有

1. `translators[0]`, 自天祐之. The entry said that Legge adds a giver. 天 is
   in the line. Source: B. Applied.
2. `lines[1].comment`, `questions[1]`, `notes.pair-have`, 大車以載. "Must be
   borne and moved, or it spoils" made a condition. The Small Image says
   積中不敗. Source: B. Applied.
3. `notes.cart`, 轝. The note called 轝 "a fuller form" of 車. It is a form
   of 輿. Source: B. Applied.
4. `lines[0,1,3,4].gloss`. Five glosses were missing. Source: both. Applied.
5. `notes.*.src`. Seven Shuowen citations had no radical section.
   Source: both. Applied.
6. `notes.heng-xiang.kind`. A term-table exception needs a `gap` note.
   Source: B. Applied.
7. `notes.foul-fine`, 遏, 微止也. "To stop gently" is not a sure sense.
   Source: A. Applied in part. The note now says "to check, to block" and
   gives 微 as "slight" or "hidden". The reviewer's "at the small beginning"
   has no local source.
8. `chars.載.shuowenEn`, 乘也. "To load" was added. Source: A. Applied.
9. `image.rendering`, 休命. A asked for "fine" in place of "good".
   Source: A. Rejected. "Good" is a plain sense of 休. "Fine" already
   renders 善 in the same sentence, and two different words need two terms.
10. Spelling "can not". Source: A. Applied.

## 15 謙

1. `judgment.rendering`, `lines[2].rendering`, 有終. "Carries it to the end"
   added an object. Source: A. Applied. Now "comes to completion". The note
   `end` matches.
2. `lines[0,4].gloss`. Four glosses were missing. Source: both. Applied.
3. `notes.*.src`. Six Shuowen citations had no radical section. `notes.end`
   had no `src`. Source: both. Applied.
4. `lines[4].rendering`, 以其鄰. A asked for "its neighbors". Source: A.
   Rejected. "The neighbors" carries 其. "Its" adds an owner with no
   antecedent. Hexagram 9 has the same wording.
5. `notes.not-rich`. "The text given here" is pipeline talk. Source: A.
   Applied.
6. Spelling "can not". Source: A. Applied.
7. `lines[4].comment`, `notes.strike`, `questions[1]`, `lenses.inner`,
   利用侵伐. "Because it does not act for itself" and "without heat" gave
   a motive. The line and 征不服也 give none. Source: B. Applied.
8. `lines[4].comment`, `notes.not-rich`, `lenses.ground`, `lenses.relating`,
   不富. "Without wealth" and "nothing to pay with" are stronger than "not
   rich". Source: B. Applied.
9. `notes.march`, `translators[0]`, 征邑國. The note gave the Song
   commentators a motive. Source: B. Applied. The note now gives the reason
   by position and marks Zhu Xi as "commonly cited".
10. `notes.toil`, 德言盛，禮言恭. "Speak of fullness" made two commands.
    Source: B. Applied.
11. `notes.use-cross`. "The lowest hexagram" has no basis. Source: own.
    Applied.

## 16 豫

1. `image.rendering`, `notes.thunder`, 雷出地奮. The rendering split 出地 and
   made the earth the subject of 奮. Source: both. Applied. Now "Thunder
   comes out of the earth, surging".
2. `lines[4].rendering`, 貞疾，恆不死. "It lasts, and does not die" made
   the illness the thing that lives. Source: both. Applied. Now "Steady in
   illness: going on, not dying".
3. `notes.pair-delight`. Lines 1 and 3 are open lines in firm places.
   Source: both. Applied.
4. `lines[1].rendering`, `notes.stone`, 介于石. "Edged in stone" reads as
   trim. Source: A. Applied. Now "Edged like stone", after the Xici 介如石.
5. `lines[2,5].gloss`. Two glosses were missing. Source: both. Applied.
6. `notes.*.src`. Ten Shuowen citations had no radical section.
   Source: both. Applied.
7. `notes.pair-delight`, 謙輕而豫怠. "Four words" for five characters.
   Source: A. Applied.
8. `lines[3].rendering`, 朋盍簪. A found "as hair in a clasp" too long.
   Source: A. Rejected. The simile is a traditional reading of 簪, and the
   note names the other readings.
9. Spelling "can not". Source: A. Applied.
10. `notes.change`, `lines[5].comment`, 成有渝. The note called the phrase a
    law of "all finished things" and denied the conditional reading.
    Source: B. Applied in part. The note now gives the conditional reading
    (Wang Bi, Legge). The rendering stays as the plain statement.
11. `notes.source`, 由豫 and 猶豫. "Turned round" was false. The order is
    the same. Source: B. Applied.
12. `lines[4].comment`. "The ruler is chronic" is not English. Source: own.
    Applied.

## 17 隨

1. `lines[1,2].rendering`, 係小子，失丈夫. "Tied to X, Y is lost" made a
   dangling phrase. Source: A. Applied. Now "Tied to the small child:
   losing the grown man", and the mirror in line three.
2. `judgment.gloss`, `lines[0,2,3,5].gloss`. 26 glosses were missing.
   Source: both. Applied.
3. `notes.legge-follow`. The quoted Legge lines have no brackets.
   Source: A. Applied.
4. `lines[3].rendering`, 以明. "By its light" added an owner. Source: A.
   Applied. Now "and by this, clear".
5. `notes.tuan-time`. "Where ours reads". Source: A. Applied.
6. `chars.渝.story`. 渝安貞 cut across the punctuation of 6.4. Source: A.
   Applied. Now 復即命渝.
7. `notes.sought`. "The text given here". Source: A. Applied.
8. `notes.catch`, `lines[3].comment`, `lenses.relating`, 貞凶. The note
   merged the divining reading and the ethical reading. Source: B. Applied.
   The positional cause is now given to the commentators.
9. `lines[5].rendering`, `notes.bound-fast`, 拘係之，乃從維之. "Then
   followed" made 從 passive and hid both 之. Source: B. Applied in part.
   Now "then, following on, bound fast". The note names 之 and both
   readings of 從. The passive stays, because the Chinese does not name
   the object.
10. `notes.catch`, `notes.offering`. "Our term table" is pipeline talk, and
    `offering` needs kind `gap`. Source: B. Applied.
11. `chars.渝`. No radical section. Source: B. Applied (水部).
12. `notes.four-words.title`. "This line" for the judgment. Source: own.
    Applied.

## 18 蠱

1. `judgment.gloss`, all `lines[*].gloss`. 27 glosses were missing. The two
   senses of 事 sat on one character. Source: both. Applied.
2. `image.rendering`, `notes.de`, 育德. "The power in them" gave 德 an
   owner. Source: A. Applied. Now "inner power".
3. `lenses.ground`, `notes.legge-son`. "Five times" for four. Line four has
   裕. Source: both. Applied.
4. `notes.not-steady`. "Four words" for 不可貞, and "our term table".
   Source: both. Applied.
5. `name.en` and `image.rendering`. The name is "Setting Decay Right" and
   the image says "Decay". Source: A. Rejected here. A name change touches
   the index and other files. The editor must decide.
6. `notes.pair-sui`. "Six words" for eight characters. Source: A. Applied.
7. `lines[5].rendering`, `questions[2]`, 高尚其事. "Higher" added a
   comparison. Source: A. Applied. Now "Holding one's own work high".
8. `notes.kao`. "The text given here". Source: A. Applied.
9. `lines[1].rendering`, `notes.not-steady`, 不可貞. "Not to be held
   steady" made the mother's matter an object. Source: B. Applied. Now
   "Holding steady is not possible".
10. `notes.praise`, `lenses.relating`, 用譽. The note said the rendering
    keeps two readings. It chooses one. "The strongest method" was a
    ranking. Source: B. Applied.
11. `notes.qin-fox`. "Our Zhouyi". Source: own. Applied. Now "the received
    Zhouyi".

## 19 臨

1. `notes.four-words-19`. 元亨利貞 is in six judgments and opens five, not
   seven. Source: both. Applied.
2. `judgment.gloss`, `lines[1,2,4].gloss`. Ten glosses were missing.
   Source: both. Applied.
3. `lenses.ground`. "Six kinds" for five. Source: A. Applied.
4. `notes.grief`. Legge wrote "If he become". Source: A. Applied.
5. `notes.arrive`. No `src` for the Shuowen. Source: A. Applied (至部).
6. `judgment.rendering`, 有凶. "There is being out of accord" is not
   English. Source: A. Applied. Now "there is something out of accord", as
   in hexagram 43.
7. `notes.you-xiong`, `translators[0]`, 至于八月有凶. The note said that no
   tense means no look ahead. The month phrase and the 彖 look ahead.
   Source: B. Applied.
8. `notes.near-two-ways`, `lenses.flow`, 剛浸而長. 浸 is "little by
   little" here, not "soaks in". Source: B. Applied.
9. `notes.knowing`. The fifth place is a firm place. Source: B. Applied.
10. `lines[1].rendering`, `notes.twice`, 无不利. "Does not fit" left the
    term "fitting". Source: B. Applied.
11. `lines[2].rendering`, 无攸利. "Nowhere is it fitting" added "it".
    Source: own. Applied. Now "Nowhere fitting."

## 20 觀

1. `lenses.ground`. Only lines one and two put a word before 觀.
   Source: both. Applied.
2. `judgment.rendering`, `notes.trust-face`, 顒若. "A face lifted in awe"
   added a face and awe. Source: A. Applied. Now "There is trust, tall and
   solemn."
3. `judgment.gloss`, `lines[0,3,4,5].gloss`. Seven glosses were missing.
   Source: both. Applied.
4. `notes.legge-guan`. "Four words" for five characters. Source: A. Applied.
5. `image.rendering`, 先王. Files 16 and 20 used two terms. Source: A.
   Applied. Other files use "early kings", so file 16 changed. "Their" came
   out of 設教.
6. `notes.guan-name`, 雚. The early form was stated as fact. Source: A.
   Applied. Now "commonly explained".
7. `notes.wash`, `notes.not-offered`, 盥而不薦. "Nothing has been given
   yet" is false on the pouring reading. Wang Bi does not stop the rite.
   Source: B. Applied in part. The notes changed. The question claim stays,
   because Wang Bi does rank the washing above the dishes.
8. `notes.two-tones`, 童觀, 窺觀. "In the six lines the word is the verb"
   was too simple. Source: B. Applied. The Kong Yingda reading is marked
   "reported", because no local source holds it.
9. `notes.light-realm`. 672 BCE is the date of the entry, not of the
   divination. Source: B. Applied.
10. `chars.盥.parts`. The Shuowen component is 𦥑 (two hands), not 臼.
    Source: B. Applied. The quote is now 澡手也。从𦥑水臨皿。
11. `notes.wash`. "The line" for the judgment. Source: own. Applied.

## Recurring patterns

- Missing glosses. The checker tests only the keys that exist. Files 17 and
  18 had 26 and 27 holes. Most holes were small words: 之, 有, 无, 于.
- Counts written from memory. "Seven hexagrams", "five times", "four
  words", "six kinds", and "in an open place" were all wrong.
- English without a subject can break. A dangling phrase (17.2, 17.3), a
  wrong "it" (16.5, 15 judgment), and a wrong "its" (13.3, 17.4) came from
  the rule against added subjects.
- Notes turn one scene into a rule. Examples: crying before every meeting
  (13), plenty that must move (14), force without self (15), all finished
  things (16).
- A missing marker is not a missing meaning. No tense in 有凶 and no "if"
  in 成有渝 do not rule out the future or the condition.
- Motives given to old commentators. The Song reading of 15.6 argues from
  position, not from discomfort.
- Pipeline talk. "The text given here", "ours reads", "our term table".
- Files 13–16 had no Shuowen radical sections and wrote "can not". Files
  17–20 had both right and had most of the gloss holes.

## Best and worst file

Best: 14 大有. No rendering changed, except glosses. Its errors were in one
translator entry and in notes.

Worst: 16 豫. Two renderings broke the grammar (雷出地奮, 恆不死), and one
note made a general law from 成有渝. File 18 had the weakest glosses.

## Open points for the editor

- 18: `name.en` "Setting Decay Right" against "Decay" in the image and in
  file 17.
- 20 `two-tones` (Kong Yingda) and 15 `march` (Zhu Xi) rest on sources that
  are not in `sources/`. Both are hedged.
- 14 `cart`: 轝 as a form of 輿 comes from a dictionary outside `sources/`.
