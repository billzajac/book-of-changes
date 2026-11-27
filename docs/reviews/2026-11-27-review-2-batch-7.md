# Second translation review, batch 7: hexagrams 55–62

Two reviewers read each file against the Chinese. They worked apart. This record calls them A and B. The editor checked each finding before a fix. The checks used `sources/zhouyi.json`, `sources/legge.json`, `sources/shuowen.txt`, `sources/variants.json`, `app/data/lexicon.json`, and the 周易正義 in `sources/zhengyi/`. The editor accepted a finding only when the Chinese supported it. The editor checked each claim about Wang Bi or Kong Yingda against the 正義 text. The editor also read each file and added 16 findings ("own"). Totals: 100 findings, 98 applied (3 of them in part), 2 rejected. All eight files pass `node scripts/check-content.mjs`. `npm run check` passes.

Each entry gives: field, Chinese, problem; source; verdict; change or reason.

## 55 豐 Abundance

1. `lines[0–5].gloss`: 22 characters had no gloss (其, 无, 有, 得, 日, 中, 不). Source: both. Applied. 其 in 闃其无人 has its own gloss as a particle.
2. `lines[5].rendering`, `notes.three-years`, 三歲不覿: "nothing seen" made a person into a thing. The note made two readings certain. Source: both. Applied. Now "Three years, no one seen." The note gives the two readings as a choice, and Wang Bi's choice.
3. `notes.king-arrives`, 王假之，尚大也: "only a king can reach such greatness" is not in the Tuan. Source: both. Applied. The Tuan now has 尚大也. The limit to a king is from Kong Yingda (非有王者之德，不能至之).
4. `judgment.rendering`, 亨: no first-use note. Source: A. Applied. New note `heng`, with Wang Bi's phrase 大而亨者，王之所至.
5. `lines[1].rendering`, 有孚發若: "and it breaks open" made a second clause. Source: A. Applied. Now "There is trust, breaking forth:".
6. `notes.doubt`, `notes.pattern-comes`, `lines[1].comment`, `lines[4].comment`: the notes said that the grammar has no agent. The line does not state an agent; that is a different fact. Source: B. Applied. Each place now says "we read". The Small Image (信以發志) and Wang Bi's reading of 來章 are given.
7. `notes.legge-ruler`: the quotation moved Legge's bracket. Source: both. Applied. Now "If he go (and try to enlighten his ruler …)".
8. `judgment.rendering`, 宜日中: "the sun at midday" gave 日 two times. Source: A. Applied. Now "Right at midday.", as in the lines.
9. `lines[0].rendering`, 往有尚: "its" is not in the Chinese. Source: A. Applied. Now "Going has honor."
10. `notes.curtains`: the Legge quotation moved a bracket. Source: A. Applied. Now "(the small) Mei star".
11. `lines[1].gloss`, 見: the sense "to appear" had no reading. Source: A. Applied. The gloss gives xiàn.
12. `notes.ten-days`: "Wang Bi's reading is reported" was a hedge with no need. Source: own. Applied. The 正義 has 旬，均也. The note now states it.

## 56 旅 The Traveler

1. `notes.fire-mountain`: "Three of them have fire" is false. Source: both. Applied. Two lines burn: line three and line six.
2. `lenses.relating`: the lens gave one Small Image cause for lines three and six. Source: A. Applied. Each line has its own cause (以旅與下; 以旅在上).
3. `lines[0,1,2,3,5].gloss`: 9 characters had no gloss; 瑣瑣 had one gloss for two characters. Source: both. Applied.
4. `lines[1].rendering`, `notes.servant`, 得童僕貞: "a young servant who is steady" made 貞 a quality of character; 懷 lost its verb. Source: A. Applied. Now "holds the means close, / and gains a young servant's steadiness." Wang Bi has 童僕之所正.
5. `notes.lodging-burns`, 旅焚其次: the note said that the verb can be passive. The verb has an object. Source: A. Applied. The open question is now 旅: agent, or the one to whom the fire happens. Wang Bi takes the second.
6. `lines[4].rendering`, 譽命: "mandate" is the word for 天命. Source: A. Applied. Now "praise, and a charge."
7. `notes.one-arrow`: the Legge quotation stopped before "and a (high) charge". Source: both. Applied.
8. `notes.laugh-wail`: "exact reverse" and "four words" were not exact. Source: A. Applied.
9. `lines[5].comment`, 其義焚也: "must burn" added a command. Source: A. Applied. Now "the sense of it is burning".
10. `lines[2].comment`, 貞厲: "To hold steady now is itself a danger" made a cause. Source: B. Applied. The comment now says that the line gives no link.
11. `notes.laugh-wail`: hexagram 13 was "Fellowship"; its `name.en` is "People Together". Source: own. Applied.
12. `notes.one-arrow`, `notes.ox-yi`: "a small cost, and a large result" and "through carelessness" were given as the tradition. Wang Bi says that the pheasant is never caught, and that the ox is lost with no struggle (不在於難). Source: own. Applied.

## 57 巽 Wind Entering

1. `judgment.gloss`, `lines[0–5].gloss`: 40 characters had no gloss; 武 had the sense of 武人. Source: both. Applied.
2. `notes.goods-axe`, `lenses.flow`: hexagram 56 was "the Wanderer"; its `name.en` is "The Traveler". Source: A. Applied.
3. `lines[4].rendering`, 无初有終: "yet" was an addition, and the note says so. Source: A. Applied. Now "No beginning; an end."
4. `image.rendering`: no rendering opened the note `xun-name`. Source: A. Applied.
5. `lines[5].rendering`, 資斧: "goods" here, "means" in 56.4. Source: A. Applied. Now "The means and the axe".
6. `notes.pair-xun-dui`: the title called hexagram 58 "Delight", which is the name of hexagram 16. Source: A. Applied. Now "Open Delight".
7. `lines[4].comment`, 先庚三日，後庚三日: "does not start over", "three days to watch the result", and "what a clean start could not" are not in the line. Source: B. Applied. The comment now gives Wang Bi's reading (申命令謂之庚) as a reading.
8. `lines[3].comment`: "drove the game from three sides" is 三驅 of hexagram 8, not 三品. Source: own. Applied. The comment gives Wang Bi's three uses.
9. `notes.small-flow`: "Small is not lesser here" had no support. Wang Bi reads a small flow. Source: own. Applied.
10. `lines[1].comment`, `lines[5].comment`, `notes.pin`, `notes.geng`: one reading was given as the scene; 頻 "frown" had no name; the Zhu Xi claim had no hedge. Source: own. Applied. Wang Bi is named where the 正義 supports it. The Zhu Xi claim is "as commonly reported".

## 58 兌 Open Delight

1. `notes.legge-pleasure`, `lenses.ground`: 兌 is in five lines, not six. Source: both. Applied.
2. `lines[4].rendering`, `lines[4].comment`, `notes.bo`, 有厲: "There is an edge" is not the term, and reads as an advantage. Source: both. Applied. Now "At the edge." The note keeps the whetstone as the root of the term.
3. `lines[0–5].gloss`: 10 characters had no gloss. Source: both. Applied.
4. `lines[2].comment`: "nothing firm of its own beneath" is false; lines one and two are firm. Source: A. Applied. The comment also gives Wang Bi's reading (來求說者).
5. `notes.trust-delight`: the Shuowen citation had no `src`. Source: A. Applied. `src` is 爪部.
6. `translators[0]`: "how neutral the Chinese is" hid the verdicts. Source: A. Applied. The entry now says that the verdicts rank the directions of delight.
7. `image.rendering`, `judgment.rendering`: no rendering opened `dui-name`; 亨 had no mark. Source: A. Applied.
8. `chars.兌.shuowen`: the source file has markup in this entry. Source: A. Rejected. The quoted string 說也 is exact. The file has no error.
9. `notes.pair-dui-xun`, `questions[1]`: hexagram 52 was "the Mountain"; its `name.en` is "Stilling". Source: A. Applied in title, body, and prompt.
10. `notes.dui-name`, `chars.說`: "three spoken words" omitted shuì. Source: B. Applied. Now "several", with yuè named as the reading in 兌，說也.
11. `notes.friends-practice`: 說 is not in the Great Image. Source: own. Applied. The note now puts 說 in the Tuan.
12. `notes.in-tune`, `notes.bo`, `notes.jie-ji`, `notes.drawn-out`: "some commentators" and "the commentary tradition" had no name. Source: own. Applied. Each note now gives Wang Bi's gloss from the 正義 (無所黨系; 介，隔也; 必見引).

## 59 渙 Dispersing

1. `notes.support`: "机 is the old form of 几" is the wrong direction. Source: A. Applied. The Shuowen has 几 as the stand and 机 as a tree. `src` added.
2. `judgment.gloss`, `lines[0–5].gloss`: 29 characters had no gloss. Source: both. Applied. 有 before 廟 is a prefix; 所 makes a noun.
3. `notes.line-one-text`: the 悔亡 variant had no source, and "carried down" was the wrong direction. Source: A. Applied in part. The note stays. It now says that the Mawangdui manuscript "is reported" to have the words, and that they may have come from line two.
4. `lines[1].rendering`, 奔其机: "the thing to lean on" removed the furniture. Source: both. Applied. Now "running to its armrest."
5. `lines[0].rendering`, 馬壯: "the strength of a horse" was abstract. Source: A. Applied. Now "For the rescue, a strong horse."
6. `lines[3].rendering`, 匪夷所思: "mind" and "would" were additions. Source: A. Applied. Now "Not what the ordinary think of."
7. `judgment.rendering`, `image.rendering`: 亨 had no first-use note; no rendering opened `huan-name`. Source: A. Applied. New note `heng`.
8. `notes.blood`: "our rule is to keep the text" is pipeline talk. Source: A. Applied. The note now gives Kong Yingda's glosses.
9. `lines[4].comment`: "his" and "he" for 王. Source: A. Applied.
10. `lines[4].rendering`, `notes.king-dwells`, 渙王居: "Dispersing: the king's dwelling" was a fragment that gave neither reading. Source: B. Applied. Now "Dispersing: the king stays in place." The Small Image and Wang Bi (唯王居之) support it. The stores reading is in the note.
11. `notes.herd`, 渙其群: Wang Bi does not read a faction that dissolves. Source: B. Applied. He has 散群之險. The Song reading has its own sentence.
12. `notes.support`: "a guess from the later sense of 机" had no support. Source: B. Applied. The sentence is gone.
13. `notes.di`: "no creation story, no scripture, and no jealousy" and "through the ancestors" went past the evidence. Source: B. Applied. The note now gives the two acts of the Great Image, with Kong Yingda's division.
14. `notes.hill`, `lines[3].comment`: the comment gave the Song reading as fact. Wang Bi reads 匪夷 as "not level". Source: own. Applied.
15. `lines[4].rendering`, `lines[0].comment`, `notes.legge-state`: 其 was absent in 渙汗其大號; "most readers" and "Cheng Yi" had no local source. Source: own. Applied. Now "its great cry", "a common later reading", "the Song reading".

## 60 節 Measure

1. `judgment.gloss`, `lines[0–5].gloss`: 16 characters had no gloss. Source: both. Applied.
2. `notes.pair-jie-huan`: hexagram 56 was "the Wanderer". Source: A. Applied in title and body.
3. `judgment.rendering`, `notes.bitter-measure`, 不可貞: "cannot" reads as impossible. Source: A. Applied. Now "is not to be held steady."
4. `notes.sweet-bitter`: the Shuowen citation had no `src`. Source: A. Applied. `src` is 艸部.
5. `judgment.rendering`, `image.rendering`: 亨 had no first-use note; no rendering opened `jie-name`. Source: A. Applied. New note `heng`.
6. `notes.bitter-top`: "rarely stand together". Source: A. Applied. 凶 and 悔亡 stand together only here.
7. `lines[0–1].rendering`, 戶庭 / 門庭: the rendering has two nouns. Source: A. Rejected. Both parses are possible, and the rendering is clear.
8. `notes.sweet-bitter`, `notes.sweet`, `chars.苦`, `lenses.relating`, `lenses.practice`: "a pair, not a ranking" denied the verdicts (吉; 貞凶). The medicine reading was given as the text. Source: B. Applied. The pair note now states the ranking and what it is for. The medicine comparison is marked as ours.
9. `lines[2].comment`, `lines[5].comment`: "The sigh is already the turn" and "when it is no longer kept" made causes. Source: both. Applied. The comments give Wang Bi's links as readings.
10. `image.rendering`, `notes.de`, 議德行: "inner power" is narrow for this Ten Wings phrase. Source: B. Applied in part. The rendering stays, because 德 is "inner power" in every Great Image of the book. The note now says that 德行 here is close to "character and conduct", with Kong Yingda's gloss.
11. `lines[4].rendering`, 往有尚: "meets with esteem" here, "has honor" in 29 and 55. Source: own. Applied. Now "Going has honor."
12. `notes.one-step-on`, `notes.bitter-top`, `lines[4].comment`: "from habit" was invented; two readings had the wrong owner. Source: own. Applied. Each now gives Wang Bi's words from the 正義.

## 61 中孚 Inner Trust

1. `judgment.gloss`, `lines[0–5].gloss`: 27 characters had no gloss, with 我, 吾, 爾 among them. Source: both. Applied.
2. `chars.翰`: "brushes were once made of feathers" has no source. Source: both. Applied. The sentence now says only that 翰 came to name the brush.
3. `lines[1].rendering`, 吾與爾靡之: "will" is an addition. Source: A. Applied. Now "with you I share it."
4. `lines[0].rendering`, 有它: "in view" is an addition. Source: A. Applied. Now "With another, no ease."
5. `lines[3].gloss`, `notes.moon`, 幾: the reading jī was absent. Source: A. Applied.
6. `image.rendering`: no rendering opened `fu-name`. Source: A. Applied.
7. `image.rendering`, 緩死: "holds back" is not 緩. Source: A. Applied. Now "delays the sentence of death."
8. `lines[2].gloss`, 罷: the second reading was absent. Source: A. Applied.
9. `lenses.ground`, 豚魚吉: "An offering … is accepted" was a fact. Source: B. Applied. Now "perhaps as an offering".
10. `chars.孚`, `notes.fu-name`: the hen that hatches "on the day" is not in the Shuowen. Source: B. Applied. It is now "a common later explanation".
11. `notes.crane`, `notes.moon`: the crane had a species; 既 was "just past full". Source: B. Applied. Each is now a common reading.
12. `notes.legge-sincerity`: "sincerity" was called a Song choice. Wang Bi uses 誠 for this hexagram. Source: own. Applied.
13. `notes.yu`, `notes.moon`, `notes.cock`, `notes.piglets-fish`, `lines[5].comment`: claims about "the commentary tradition" did not agree with the 正義. Source: own. Applied. Wang Bi has 虞猶專也; the moon is the open line at its own fullness; 翰 is "to fly high", with no fowl.

## 62 小過 Small Passing

1. `lines[5].rendering`, `lines[5].gloss`, `notes.zai-sheng`, `chars.眚`, 災眚: "harm from without and harm from within" was a commentary gloss in the line. Source: A, and the book-wide term decision. Applied. Now "calamity and blight".
2. `judgment.gloss`, `lines[1–5].gloss`: 45 characters had no gloss. Source: both. Applied. 勿 and 用 each have a gloss.
3. `notes.zai-sheng`: the pair does not end hexagram 24; it stands early in the top line. Source: A. Applied.
4. `chars.遇`: "nearly always a good sign" and the example from hexagram 43 were wrong. Source: both. Applied. The examples are now 38.2, 38.6, and 21.3.
5. `notes.clouds`, `notes.pair-xiaoguo-zhongfu`, `questions[0]`: hexagram 9 was "Small Taming" and hexagram 28 was "Great Passing". Source: A. Applied. Now "Small Holding" and "Great Exceeding".
6. `image.rendering`, 過乎: "a little" is not in the clause. Source: A. Applied. Now "goes past".
7. `lines[2].rendering`, 從或戕之: 之 was absent. Source: A. Applied. Now "someone may strike it down."
8. `judgment.rendering`, `image.rendering`: 亨 and 利貞 had no first-use note; no rendering opened `guo-name`. Source: A. Applied. New note `heng`, with the Tuan.
9. `notes.clouds`: the words are the end of the judgment of hexagram 9, not all of it; "borrowed" states a direction. Source: both. Applied.
10. `lines[4].comment`: "He" for 公. Source: A. Applied.
11. `lines[2]`, `notes.line-three`, 弗過防之: the note, the rendering, and the comment did not agree, and the comment said that the guard fails. Source: B. Applied in part. The rendering stays; it is parallel to 弗過遇之 in line four. The note agrees with it. The comment gives Wang Bi's one-phrase reading and removes the story.
12. `lines[1].comment`, 臣不可過也: "the minister is not to be passed" had no reading named. Source: B. Applied. Kong Yingda has 臣不可自過其位也.
13. `judgment.rendering`, 可小事，不可大事: "can / cannot" reads as impossible, as in 60. Source: own. Applied. Now "may be done … may not."
14. `notes.guo-yu`, `notes.up-down`, `notes.thunder-mountain`, `notes.small-great`, `notes.ancestress`, `notes.corded-arrow`: 過 and 遇 are not close in sound; 宜 "of a rite" had no source; the thunder account is Kong Yingda's, not the Great Image's; "not a ranking" hid the Tuan; two readings had no owner. Source: own. Applied.

## Recurring patterns

- Missing glosses. 198 of 502 characters had no gloss. Common words (其, 无, 有, 不, 之, 吉) were the usual gaps. All are now present.
- The frame over the text. Notes said "no agent" (55), "not a ranking" (60, 62), "neutral" (58), and "no fault" as a pardon (60). The Chinese gives verdicts, and the notes now state them.
- A cause where the line has none. 貞厲, 貞凶, and 悔亡 became results of a stated act in five comments (56, 57, 60, 61).
- Claims about "the commentary tradition". The 正義 did not support about twelve of them. The usual error gave a Song reading to Wang Bi, or to the Tuan.
- Abstraction and commentary in the line. Examples: "the thing to lean on" for 机, "the strength of a horse", "harm from without and harm from within" for 災眚.
- Small additions. "will" (61), "yet" (57), "its" (55), "a little" (62), "in view" (61), "mind … would" (59).
- Counts and positions from memory. Examples: fire in three lines (56), 兌 in six lines (58), 災眚 at the end of 24.6 (62).
- Cross-file names. Eight places used a name that differs from the target `name.en` (56 three times, 58, 13, 9, 28, 52).
- Legge quotations. Three quotations moved a bracket or stopped early (55, 56).
- First-use notes. 亨 had no note in four files. Six name notes had no link from a rendering.

## Best and worst file

Best: 56. Its renderings keep the scenes and needed three small changes. Its errors were in notes.

Worst: 62. It had 45 missing glosses, a commentary gloss in the top line, two wrong hexagram names, and three wrong cross-references. 59 is close: two renderings lost the image or the grammar, and three notes gave a reading to the wrong owner.
