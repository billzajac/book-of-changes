# Second translation review, batch 4: hexagrams 30–37

Two reviewers read each file against the Chinese. They worked apart. This record calls them A and B. The editor checked each finding before a fix. The checks used `sources/zhouyi.json`, `sources/legge.json`, `sources/shuowen.txt`, `sources/variants.json`, `app/data/lexicon.json`, and `sources/zhengyi/NN.txt` (the 周易正義, with Wang Bi's notes and Kong Yingda's sub-commentary). The editor accepted a finding only when the Chinese supported it. The editor also read each file and compared each claim about Wang Bi or Kong Yingda with the 正義. That read added 24 findings ("own"). Totals: 94 findings, 88 applied, 6 rejected. All eight files pass `node scripts/check-content.mjs`. `npm run check` passes.

Each entry gives: field, Chinese, problem; source; verdict; change or reason.

## 30 離 Light That Holds

1. `lines[0,2,3,4,5].gloss`: 15 characters had no gloss (之, 无, 不, 而, 其, 如 ×4, 若, 有). Source: both. Applied. Each 之 has its own sense.
2. `lines[5].rendering`, 獲匪其醜: "not of the crowd" dropped 其. Source: A. Applied. Now "Those taken are not of that kind." The note `chou` gives the reading of Wang Bi and Kong Yingda (非類).
3. `lines[2].rendering`, 不鼓缶而歌: "No beating the clay pot, no song" made two negatives from one 不. Source: A. Applied. Now "Not beating the clay pot and singing:".
4. `notes.steps`, 錯: "lines of gold set crosswise into bronze" is not the Shuowen sense (金涂也), and the note said that Legge hears an error. Source: both. Applied. The note translates 金涂也 as "to coat with metal". The note adds Wang Bi's reading of 錯然: 警慎之貌.
5. `lines[0,1].comment`, `notes.ji-ming`, `notes.sunset`, `lenses.ground`, `lenses.flow`, `translators[2]`: dawn and noon were facts of lines 1 and 2. Only line 3 names an hour. Source: B. Applied. Each place now says "one reading". The lens adds that Kong Yingda reads line 3 as dusk and line 4 as the next dawn. The `moment` sentence stays; it is our summary.
6. `lenses.flow`: "the fire of the sky" is in neither 30 nor 31. Source: A. Applied. Now "where the book turns to feeling between two people".
7. `notes.tuan`: the Tuan does not end with 乃化成天下. Source: B. Applied. Now "It goes on".
8. `notes.cast-off.src`: "entry 棄" is not a radical section. Source: both. Applied. Now 𠦒部.
9. `lines[0].rendering`, 敬之: "Meeting them with care" adds a verb. Source: A. Rejected. 敬 is a transitive verb here. "Meeting" carries the object 之 and adds no sense.
10. `notes.order`, `notes.cow`, `notes.tears`: three "traditional" explanations did not agree with Wang Bi. Source: own. Applied. Each note now gives Wang Bi's words: 必貞而後乃亨; the cow as open within and strong without; the open fifth line that rides a firm line and is helped by the many.
11. `notes.cow`: hexagram 2 was "Earth"; its `name.en` is "Earth Yielding". Source: own. Applied.

## 31 咸 Mutual Feeling

1. `lines[1,2,4,5].gloss`: 6 characters had no gloss (其 ×5, 无). Source: both. Applied.
2. `lenses.inner`, `lenses.relating`, `notes.xian-name`: "neither side does the influencing" and "the plain content of the missing heart" removed the agency that the Tuan keeps (聖人感人心). Source: B. Applied. The relating lens quotes both Tuan phrases. The inner lens calls its reading an application.
3. `chars.咸.senses`: "(modern) salty" hid the fact that 鹹 is a different character. Source: B. Applied.
4. `notes.tuan`, 柔上而剛下: "the yielding" for 柔. Source: both. Applied. Now "the open".
5. `notes.accord`: 凶，居吉 has three characters, not six. Source: B. Applied.
6. `notes.empty.src`: "entry 受". Source: both. Applied. Now 𠬪部.
7. `notes.calf`: hexagram 52 was "the Mountain"; its `name.en` is "Stilling". Source: own. Applied.
8. `lines[3].comment`: "it is the heart" was a fact. It is Wang Bi's reading (心神始感). Source: own. Applied.

## 32 恆 Lasting

1. `judgment.gloss`, `lines[0,2,4].gloss`: 7 characters had no gloss (无 ×2, 利, 有, 其 ×2, 之). Source: both. Applied.
2. `lines[4].gloss`, 子 in 夫子: "child, son; master" is a dictionary list. Source: B. Applied. The gloss now gives the sense in the compound.
3. `lenses.inner`: the lens said that the Great Image calls continuous awareness "a direction". Source: B. Applied. The lens now marks the application and says what the Image states.
4. `notes.de`, 德: "a stored charge" and "not a rule of conduct" excluded conduct. Source: B. Applied. The note quotes Wang Bi (德行無恆) and calls "the power within" our image.
5. `notes.stand`: "his ground", "his method". Source: A. Applied. Now "one's". The note adds Kong Yingda's gloss 方猶道也.
6. `notes.heng-char`, 如月之恆: the old reading gèng was absent. Source: A. Applied.
7. `lenses.flow`: hexagram 33 was "Withdrawal"; its `name.en` is "Withdrawing". Source: own. Applied.

## 33 遯 Withdrawing

1. `lines[0].rendering`, `notes.you-wang`, 勿用有攸往: "Do not use this to go somewhere" made 用 an instrument and added "this". Source: A. Applied. Now "Do not act on having somewhere to go", as in hexagram 3. The note has a new title.
2. `lines[0,1,2,3].gloss`: 10 characters had no gloss (用 ×2, 有 ×2, 之 ×3, 遯 ×2, 人). Source: both. Applied.
3. `image.rendering`, 君子以: 以 had no English. Source: B. Applied. Now "in this way".
4. `lines[3].rendering`, 好遯: "glad" is not a sense of 好. Source: A. Applied. Now "A fond withdrawing." The notes `hao` and `climb`, one comment, and one translator entry agree.
5. `lines[2].rendering`, 臣妾: "servants and bondwomen" kept the gender of one word only. Source: A. Applied. Now "bondmen and bondwomen".
6. `lines[1].rendering`, 莫之勝說: "nothing" for 莫; no reading for 勝. Source: A. Applied in part. Now "none can work it loose". The gloss of 勝 gives shēng.
7. `notes.dun.src`, `notes.jia.src`: no radical section. Source: both. Applied. Now 辵部 and 壴部.
8. `chars.尾`, `chars.肥`: no radical section. Source: B. Rejected. A `chars` entry has no `src` field in the file shape.
9. `notes.tied`, `lines[2].comment`: Wang Bi does not speak of "those two lines". He says 在內近二. The third line is above the open lines, not "next to" both. Source: own. Applied.
10. `notes.li`: line 1 is an open line; it is not "closest to" the open lines. Source: own. Applied.
11. `notes.fei`: "nothing lacking" is not Wang Bi. Source: own. Applied. The note gives Wang Bi (no answering line, no doubt) and the gloss that Kong Yingda quotes (饒裕).
12. `notes.small-fitting`, `notes.pi`: Wang Bi's reading was absent in both. Source: own. Applied. For 小利貞 he reads a small fitness that remains. For 否 he gives the reading of 臧否.
13. `translators[0]`: "He follows Cheng Yi and Zhu Xi" has no local source; the reading is already in Wang Bi. Source: own. Applied.
14. `notes.pair`: hexagram 19 was "Approaching"; its `name.en` is "Drawing Near". Source: own. Applied.

## 34 大壯 Great Vigor

1. `lines[0,2,3,5].gloss`: 19 characters had no gloss (君, 子, 貞, 羊 ×2, 不 ×3, 能 ×2, and others). Source: both. Applied. 羝 and 羊 each have a sense.
2. `lines[5].comment`, `lenses.inner`, `notes.jian`, 艱則吉: the file said that the horns come free when the difficulty is known, and that effort does not help. The line names no act. Source: B. Applied. The comment and the note give Wang Bi and Kong Yingda (固志; 艱固其志). The lens marks the practice as a practice.
3. `image.rendering`, `notes.fei-li`, 非禮弗履: "where the rites are not" made the object a place; the note made 弗 a command. Source: both. Applied. Now "does not tread / what is not of the rites".
4. `notes.wang`, `lenses.relating`, 用罔: the note said that the rendering does not decide, but "the net" decides. The lens gave strategy as the line's advice. Source: both. Applied. The note also gives Wang Bi's words more exactly (羅己).
5. `notes.name.src`: no radical section. Source: both. Applied. Now 士部.
6. `lines[5].rendering`, 无攸利: "Nothing here is fitting" adds "here". Source: A. Applied. Now "Nowhere is it fitting", as in 32.1.
7. `chars.羝`, `chars.藩`: no radical section. Source: B. Rejected. Same reason as 33 item 8.
8. `notes.fu`, `notes.ram`, `notes.lei`: "Some read", "which Zhu Xi records", and "from the Han onward" had no support. Source: own. Applied. The notes cite Wang Bi and Kong Yingda where the 正義 has the reading, and hedge the Zhu Xi claim.
9. `notes.tuan`, 剛以動 and 正大: "firm, and so it moves" misread 以; "be straight and great" added a command. Source: own. Applied.
10. `notes.pair`: hexagram 20 was "Viewing"; its `name.en` is "Beholding". Source: own. Applied.
11. `image.rendering`, 君子以: 以 had no English. Source: own. Applied.

## 35 晉 Advancing

1. `lines[5].rendering`, 維用伐邑: "Use this only to strike the town" added a command and "this". Source: both. Applied. Now "Used only to strike the town."
2. `image.rendering`, `notes.ming-de`, `lenses.inner`, 自昭明德: "unaided" is wrong for reflexive 自. Source: both. Applied. Now "brings one's own bright power to light". The note quotes Kong Yingda (自顯明其德).
3. `lines[0,1,4,5].gloss`: 12 characters had no gloss (如 ×3, 无 ×3, 不, 貞, 吉, 于, 其 ×2). Source: both. Applied.
4. `lines[4].rendering`, 勿恤: "no worrying" weakened a command. Source: A. Applied. Now "do not worry".
5. `lines[0].rendering`, 罔孚: "yet" comes from the Small Image. Source: both. Applied. Now "No trust".
6. `judgment.rendering`, 用錫馬: 用 had no English. Source: B. Applied. Now "is thereby granted horses".
7. `notes.jie-fu`, `lines[1].comment`, `lines[4].comment`, `lenses.ground`: the blessing came "from the dead" as a fact, but 王母 can be a living woman. Source: B. Applied.
8. `notes.fa-yi`: hexagram 43 is not a parallel; it warns against arms (不利即戎). Source: B. Applied. 15 stays as the parallel and 43 is the contrast.
9. `notes.tuan`, 柔進而上行: "the yielding" for 柔 in title and body. Source: both. Applied. Now "the open".
10. `notes.legge`: "on that account" is not in Legge's brackets. Source: B. Applied.
11. `notes.name.src`: no radical section. Source: both. Applied. Now 日部.
12. `judgment.gloss`, 錫: "read 賜" implied the reading cì for the character. Source: A. Applied.
13. `lines[5].rendering`, 晉其角: "with the horns" dropped 其. Source: A. Applied. Now "Advancing its horns."
14. `lines[5].comment`, `notes.fa-yi`, `lenses.relating`: "one's own town" was a fact. Wang Bi names no home town. Source: own. Applied. The note gives both readings.
15. `lines[3].comment`, `notes.kang-hou`: "it fears the daylight" was the text's picture; it is a later reading. Wang Bi's gloss of 康 (美之名) was absent. Source: own. Applied.

## 36 明夷 Brightness Wounded

1. `lines[0,1,2,3,5].gloss`: 23 characters had no gloss (明 ×2, 夷 ×2, 于 ×8, 君, 子, 不, 主人, and others). Source: both. Applied. The 于 of 于飛 and 于行 has the song-formula sense. The 于 of 于出門庭 is marked uncertain.
2. `lines[2].rendering`, 不可疾貞: "Not to be made steady in haste" is a strained causative. Source: A. Rejected. The rendering keeps the term "steady", and the note `ji-zhen` states the commentary sense. The note now quotes Wang Bi (不可速正).
3. `notes.jizi-variant`: the Mawangdui reading had no hedge. Source: both. Applied. Now "are reported to have".
4. `notes.mingyi.src`, `notes.south-hunt.src`: no radical section. Source: both. Applied. Now 大部 and 犬部.
5. `lines[5].rendering`, 初登于天，後入于地: "it" was an added subject. Source: both. Applied. Now "First climbing to the sky; / afterward entering the earth."
6. `image.rendering`, `notes.li-zhong`, 君子以蒞眾: "coming before the many" lost the sense "to oversee", and 以 had no English. Source: B. Applied. Now "in this way, oversees the many".
7. `notes.pheasant.kind`: a loan proposal is not a manuscript variant. Source: B. Applied. Now `gap`.
8. `chars.箕.story`: the Shuowen gloss 簸也 is a verb, not a tool. Source: A. Applied.
9. `translators[3]`: the claim about differing characters was too general. Source: A. Applied. Now "is also reported to show".
10. `chars.晦`, `chars.箕`: no radical section. Source: B. Rejected. Same reason as 33 item 8.
11. `notes.left-thigh`, `notes.left-belly`, `lines[3].comment`: three claims about "the commentary tradition" did not agree with the 正義. Source: own. Applied. Left is the slight wound (an older reader in Kong Yingda) and compliance (Wang Bi). In Wang Bi the fourth line is near without danger; "knows to go" is later.
12. `lines[1].comment`, `notes.ji`: "the rescue is quick" is not in 用拯馬壯. Kong Yingda reads a slow rescue. Source: own. Applied.
13. `notes.legge`, `translators[0]`: the dark ruler is not a Song addition; Kong Yingda already reads it. Source: own. Applied.
14. `notes.hui-ming`, `notes.tuan`, `notes.three-days`: 用晦而明 was a command in the note; the way to lead had no attribution; 柔順 was "soft"; Wang Bi's reading of 三日不食 was absent. Source: own. Applied.

## 37 家人 The Household

1. `lines[1].rendering`, `notes.zhong-kui`, `translators[0]`, `lenses.ground`, `notes.women`, 在中饋: "At the center: the food offerings" made an activity into objects and chose the ritual sense. Source: B. Applied. Now "At the serving of food within." The note quotes Kong Yingda (饋食供祭).
2. `judgment.rendering`, 利女貞: "for" made the noun phrase a beneficiary. Source: A. Applied. Now "Fitting: the woman's steadiness", parallel to hexagrams 2 and 12. The note adds Wang Bi's comment.
3. `lines[2].rendering`, `notes.li`, 厲: "the edge" is not the term. Source: both. Applied. Now "at the edge".
4. `image.rendering`, 君子以: 以 had no English. Source: B. Applied.
5. `lines[2].gloss`: the second 嗃 and the second 嘻 had no gloss. Source: both. Applied.
6. `lenses.relating`: "it does not frighten" removed 威. Source: B. Applied. The lens says that the text keeps the awe.
7. `translators[0]`: 无攸遂，在中饋 has six characters, not seven. Source: B. Applied.
8. `notes.xian.src`, `notes.fu-jia.src`, `notes.wei.src`: no radical section. Source: both. Applied. Now 門部, 宀部, 女部.
9. `lines[0].rendering`, 閑有家: "the gate" comes from the graph, not from the line. Source: A. Applied. Now "Barring the house." The gate stays in the note.
10. `lines[5].rendering`, 威如: "a grave bearing" is weak for 威. Source: A. Applied. Now "awe in the bearing", near the rendering of 14.5.
11. `chars.饋`: no radical section. Source: B. Rejected. Same reason as 33 item 8.
12. `notes.fu-jia`: "the one who manages the stores ... the wife" is not in the 正義. Wang Bi and Kong Yingda read an officer near the ruler. Source: own. Applied.
13. `notes.fu`, `notes.wang-ge`, `lines[4].comment`: the note gave "without trust, a stern look is only fear" to the tradition; Wang Bi stresses awe. Wang Bi reads 假 as 至 and reads no visit. Source: own. Applied.
14. `translators[0]`, `notes.women`, `notes.legge`: three claims named Cheng Yi or "the Song commentaries" with no local source; the readings are already in Wang Bi. Source: own. Applied.

## Recurring patterns

- Missing glosses. 94 characters had no gloss. In 30–32 the gaps were particles. In 33–36 the gaps included 不, 无, 貞, 吉, and the second character of compounds (勿用, 小人, 羝羊, 主人). All are now present.
- 用 before a verb. Two lines read it as "use this" (33.1, 35.6). One judgment dropped it (35).
- The Image's 以. Four Great Images had no word for it (33, 34, 36, 37).
- Mood changes. Two statements became commands (35.6; the note on 非禮弗履). One command became a gerund (35.5 勿恤).
- Application as fact. Lenses and comments gave a contemplative reading as the content of the text (31, 32, 34, 37).
- Claims about the commentary. "The tradition says" often did not agree with the 正義 (30, 33, 34, 35, 36, 37). Several readings were given to "Song" readers when Wang Bi or Kong Yingda already has them.
- Etymology or graph in place of sense: 錯 (30), 閑 (37).
- 柔 as "the yielding" or "soft" in three Tuan notes (31, 35, 36).
- Shuowen `src` with no radical section in 33–37.
- Cross-file names. Five notes used a name that differs from the target `name.en` (2, 52, 33, 19, 20).

## Best and worst file

Best: 32. Its renderings needed no change. Its problems were seven glosses and four notes. 31 is close.

Worst: 35. It had an added command, a wrong sense for 自, a weakened command, a word from the Small Image in a line, and a parallel that is a contrast. 36 had the most missing glosses (23) and the most unsupported claims about the commentary.

## Open points

- `sources/legge.json` has no text for the first lines of 32, 34, and 35. The note `xiong` in 34 says that Legge writes "evil" for 凶. The editor checked this against his other lines only.
- 35.2 于其王母: the rendering "from the king's mother" has no word for 其. The gloss gives it. No short English keeps it without a false owner.
- Claims about Zhu Xi and Cheng Yi have no local source. They now have a hedge, or they name the earlier reader that the 正義 confirms.
