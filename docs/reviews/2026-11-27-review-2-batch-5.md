# Second translation review, batch 5: hexagrams 38–45

Two reviewers read each file against the Chinese. They worked apart. This record calls them A and B. The editor checked each finding before a fix. The checks used `sources/zhouyi.json`, `sources/legge.json`, `sources/shuowen.txt`, `sources/variants.json`, `sources/tenwings/`, `app/data/lexicon.json`, and `sources/zhengyi/NN.txt` (the 周易正義, with the notes of Wang Bi and the sub-commentary of Kong Yingda). The editor accepted a finding only when the Chinese supported it. The editor also read each file against the 周易正義 and added 21 findings ("own"). Totals: 114 findings, 107 applied, 7 rejected. All eight files pass `node scripts/check-content.mjs`. `npm run check` passes.

Each entry gives: field, Chinese, problem; source; verdict; change or reason.

## 38 睽 Diverging

1. `lines[0,2,3,5].gloss`: 19 characters had no gloss (12 in the top line: 匪, 之 ×2, 則, the second 弧, and others). Source: both. Applied. Each offset has a gloss. The second 弧 gives the reported variant 壺.
2. `image.rendering`, 同而異: "is alike, and different" is not correct English for one person. Source: A. Applied. Now "is at one, and different". The note `tong-yi` gives Wang Bi's words 同於通理，異於職事.
3. `lines[4].rendering`, 厥宗噬膚: the possessive 厥 was absent. Source: both. Applied. Now "Their clan bites through soft meat."
4. `lines[2].rendering`, 其人天且劓: "its driver" added a role, and "the nose cut" was too weak for 劓. Source: both. Applied. Now "its person marked on the brow, the nose cut off".
5. `lines[0].comment`, `notes.e-ren`, `notes.small-matters`, `lenses.ground`: 見惡人无咎 became a second command, and 小事吉 became "small undertakings only". Source: both. Applied. The comment has one instruction and one verdict. The limit on large matters is now Kong Yingda's inference.
6. `notes.yuan-fu`: the note said that "first" is the fixed term for 元. The fixed term is "source". Source: A. Applied. The note now gives Kong Yingda's reason for "first".
7. `judgment`, `lines[3]`: 吉 and 厲 had no first-use note. Source: both. Applied. `small-matters` now opens `ji`. New note `li`, with Wang Bi's 雖危無咎.
8. `lines[5].rendering`, 匪寇婚媾: "These are" was an addition. Source: A. Applied. Now "Not raiders: a wedding party."
9. `lines[5].rendering`, 後說之弧: "put down" is weaker than "unstring". Source: A. Rejected. 說 is read 脫, "to put off". The note and the gloss give "to loosen".
10. `notes.e-ren`: the link on "Legge" opened the note about the top line. Source: A. Applied. The link is now in the top-line comment.
11. `notes.name`, `notes.kui-gu`: two Shuowen citations had no radical section. Source: both. Applied. `src` is 目部 and 子部. Character cards have no `src` field, and they did not change.
12. `notes.tian-yi`: "Han commentators" had no source. Source: own. Applied. The note now quotes Kong Yingda: 黥額為天，截鼻為劓.
13. `notes.shi-fu`: hexagram 21 was "Biting Through"; its `name.en` is "Biting Shut". Source: own. Applied.
14. `translators[0]`, `notes.shi-fu`, `notes.ghosts`: a claim about Cheng Yi had no local source, and "the commentary tradition" had no name. Source: own. Applied. The entry now names the Song school. The notes quote Wang Bi.

## 39 蹇 Limping

1. `judgment.gloss`, `lines[1].gloss`: 3 characters had no gloss (利 ×2, the second 蹇). Source: both. Applied.
2. `judgment.rendering`, 貞吉: 貞 had no note. Source: both. Applied. New note `zhen`, with the 彖 phrase 當位貞吉 and Wang Bi's 難由正濟.
3. `image.rendering`, 修德: "tends the power within" was said to remove the ethical sense. Source: B. Rejected. "The power within" is the term for 德 in the Great Images of this book (4, 9, 18, 26, 29). The note `xiu-de` states the ethical sense and now quotes Wang Bi.
4. `image.rendering`, 反身: "the self" was said to be too psychological. Source: A. Rejected. Kong Yingda glosses 反求諸身, "to seek it in oneself". The note gives "the body, one's own person".
5. `lines[1].comment`, `lines[4].comment`, `lenses.ground`, `lenses.relating`, `questions[2]`: "no choice", "cannot go, cannot come back", and help for one who "does not run" are not in the lines. Line two is also not the only line with no "going". Source: B (A for the count). Applied. The comments give Wang Bi's reading under his name. The claim is now "Companions can arrive in the middle of a great difficulty."
6. `notes.ji`, `questions[0].prompts[2]`: "to go early is in accord" omitted the condition of hexagram 40. Source: B. Applied. Both now say "when there is somewhere to go".
7. `lines[5].comment`, `lenses.flow`, `chars.碩`: the four things that come were ranked by size. Source: B. Applied. The lens lists them as different results.
8. `notes.shuo`: the Shuowen citation had no section. Source: B. Applied. `src` is 頁部.
9. `lines[3].comment`, `notes.lian`, 來連: the note called "a joining" the main tradition. Wang Bi reads 往來皆難, and Kong Yingda quotes Ma Rong (連亦難也) and Zheng Xuan. Source: own. Applied. The rendering keeps the plain sense. The comment and the note give the older reading first.
10. `notes.yu`, `notes.daren`: 无咎 was "no blame", and the great person was the fifth line with no attribution. Source: own. Applied.

## 40 解 Release

1. `lines[4]`, 君子維有解: 維 had no gloss, no rendering, and no note. Source: A (B in the gloss list). Applied. Now "The cultivated one: indeed there is release." New note `wei`, with Kong Yingda's 維，辭也 and the reported variant 惟.
2. `lines[4].rendering`, `notes.xiaoren`, 有孚于小人: "even" came from Legge. Source: both. Applied. Now "There is trust in the small person."
3. `judgment.gloss`, `lines[4,5].gloss`: 10 characters had no gloss. Source: both. Applied.
4. `notes.name`: the note did not say that xiè is the old reading of the hexagram name. Source: both. Applied. The note cites the two readings in Kong Yingda and marks the rest "commonly reported".
5. `lines[3].rendering`: "Loose" is an old form. Source: A. Applied. Now "Loosen your thumb."
6. `lines[2].rendering`, 負且乘，致寇至: 負 was a noun and 至 was absent. Source: A. Applied. Now "Carrying a load, and riding in a carriage: this causes raiders to arrive." The words agree with hexagram 5 line three.
7. `lines[1].rendering`, 得黃矢: "is got" was said to be poor English. Source: A. Rejected. "Got" is plain English and agrees with the gloss of 得.
8. `lines[0].comment`, `notes.wu-jiu`: "nothing is owed" made a pardon of 无咎. Source: B. Applied. The pardon is now Wang Bi's link (將赦罪厄), under his name.
9. `lenses.ground`: "The lines are mostly a hunt." Two lines are hunts. Source: B. Applied.
10. `notes.foxes`: the Shuowen citation had no section. Source: B. Applied. `src` is 犬部.
11. `lines[0].comment`, `notes.wu-jiu`: the text implied that this is the one shortest line. Four other lines also have two characters (12.3, 32.2, 34.2, 58.6). Source: own. Applied.
12. `notes.mu`, 拇: Kong Yingda says 足大指, "big toe". The note did not say so. Source: own. Applied. The rendering keeps "thumb", and the note gives the two senses.
13. `notes.su`, `notes.tuan`: Wang Bi glosses 夙 by 速, and his text of the 彖 has no 義. Source: own. Applied.

## 41 損 Decrease

1. `lines[3].rendering`, 使遄有喜: "Let it be quick" made a command. Source: A. Applied. Now "making it quick: there is gladness."
2. `judgment.gloss`, `lines[0–5].gloss`: 34 of 88 characters had no gloss. Source: both. Applied. 之 in 曷之用 has its own function gloss.
3. `notes.zheng`: "our term table" is pipeline talk, and "'marching out' in every hexagram" is false. Source: both. Applied.
4. `judgment.rendering`, 曷之用: "is there" was an addition. Source: A. Applied. Now "What to use?" The note gives Wang Bi's reading, 何以豐為.
5. `lines[2].rendering`, 則損一人 / 則得其友: "they are fewer" added a subject and lost the verb. Source: A. Applied. Now "then lessened by one" and "then finding one's friend".
6. `image.rendering`, 欲: "craving" is a Buddhist term. Source: A. Applied. Now "desire", as in the note.
7. `judgment.rendering`, 可貞: "It can be held steady" added "It". Source: A. Applied. Now "Holding steady is possible", as in hexagram 25.
8. `chars.簋`: the Shuowen says "square" and the note says "round". Source: A. Applied. One clause explains the difference.
9. `lines[4].rendering`, `notes.ten-peng`, 十朋: the gloss says "double string" and the rendering said "ten strings". Source: B. Applied. Now "ten double strings of cowries".
10. `notes.pair-sun-yi`, `lenses.inner`, `lenses.relating`, `lines[2].comment`: "every decrease is an increase somewhere" and the rule of pairs were general laws. Source: B. Applied. Each is now a reading, with its source.
11. `notes.zhuo`, `chars.酌`: the step from "ladle" to "weigh" was given as fact. Source: B. Applied. The note quotes the Shuowen and marks the step "likely".
12. `notes.three-rhyme`: the objects of the two halves also change. Source: B. Applied.
13. `notes.zhuo`: the Shuowen citation had no section. Source: B. Applied. `src` is 酉部.
14. `lines[0].rendering`, `notes.yi-shi`, 已事: "set down" took the reading "stop". Wang Bi and Kong Yingda read "finished", and Kong calls it a fault to drop the task. Source: own. Applied. Now "The task ended". The note gives the two readings and the Shuowen quotation of the line.
15. `notes.ten-peng`: the note gave only the cowrie reading. Wang Bi reads 朋，黨也, and Kong Yingda reports ten kinds of turtle. Source: own. Applied.
16. `notes.legge-sun`, `notes.from-tai`, `notes.with-time`: "the Song commentators" and "a Ten Wings and Han idea" had no support, and hexagram 31 had no capital letters. Source: own. Applied.

## 42 益 Increase

1. `judgment.gloss`, `lines[0,1,2,4,5].gloss`: 21 characters had no gloss, with 弗 and 克 among them. Source: both. Applied.
2. `lines[3].rendering`, 利用為依遷國: "the support" took one direction for 依. Source: A. Applied. Now "for reliance in moving the state". The note gives Legge's direction and Kong Yingda's.
3. `image.rendering`, 有過則改: "fault" is the term for 咎. Source: A. Applied. Now "has an error and mends it", as in hexagram 40.
4. `image`, `lines[0,1,2,5]`: 君子, 元吉, 无咎, 貞, 孚, 凶 had no notes. Source: both. Applied. Five new notes: `yuanji`, `wu-jiu`, `zhen`, `fu`, `junzi`.
5. `lines[2].rendering`, 益之用凶事: 之 was absent. Source: both. Applied. Now "Adding to it by way of grievous events".
6. `lines[0].rendering`, 利用為大作: "this" is an addition. Source: A. Rejected. English needs an object for 用, and hexagram 47 has the same pattern.
7. `lines[4].rendering`, 我德: "own" was an addition. Source: A. Applied. Now "my power".
8. `notes.di`: "one of the few places" was not exact. Source: A. Applied. 帝 is in three lines, and only here does 帝 stand alone.
9. `notes.pair-sun-yi`: "one transfer from its two ends" is wrong; the two transfers go in opposite directions. Source: B. Applied. The note adds Kong Yingda's remark that the two names are given from the side of those below.
10. `lines[1].rendering`, `lines[1].comment`, `notes.ten-peng`: "ten strings", and "the same first sentence" with a different verdict. Source: B. Applied.
11. `lines[5].comment`, `lenses.flow`, `lenses.relating`, `questions[0]`: "the hexagram's law" and "costs everything" made one reading a rule. Source: B. Applied. The reading is now Wang Bi's, under his name.
12. `translators[0]`: 帝 "at the head of a line of ancestors" was given as fact. Source: B. Applied.
13. `chars.圭.shuowenEn`: 瑞 is a token of good faith, not "good omen". Source: B. Applied.
14. `lines[4].comment`, `lenses.inner`: the text said that giving and receiving are one event. Source: B. Applied. The timing is now "not stated".
15. `notes.gui`: the Shuowen citation had no section. Source: B. Applied. `src` is 土部.
16. `notes.from-pi`: hexagram 12 was "Blocked"; its `name.en` is "No Passage". The derivation was "a Ten Wings and Han way". Source: own. Applied. Wang Bi applies 自上下下 to the fifth line.
17. `notes.ten-peng`, `notes.li-xin`, `translators[2]`: old readings were absent or had no name. Source: own. Applied. `li-xin` quotes Kong Yingda: 勿猶無也.

## 43 夬 Cutting Through

1. `lines[2].rendering`, `lines[4].rendering`, `notes.guai-guai`, `lenses.ground`, 君子夬夬: "cut and cut again" made the cultivated one the object, and the lens counted two cuts. Source: both. Applied. Now "The cultivated one cuts and cuts through" and "Pokeweed: cutting and cutting through."
2. `judgment.gloss`, `lines[0–5].gloss`: 24 characters had no gloss, and 陸 had the wrong sense. Source: both. Applied.
3. `image.rendering`, 施祿及下，居德則忌: 德 was absent, and "bounty" was too general for 祿. Source: both. Applied. Now "spreads the stipend down to those below; to dwell on inner power is what to shun."
4. `notes.guai-name`: the Shuowen does not say "through an opening". Source: A. Applied. The note quotes 行流也.
5. `image`, `lines[2,3]`: 君子, 凶, 无咎, 悔亡 had no notes. Source: A. Applied. Four new notes.
6. `notes.pair-bo`, `notes.tuan-he`: "The book does not [take sides]" removed a preference that the Wings state. Source: B. Applied. The notes quote Wang Bi (夬與剝反者也) and the 雜卦 (君子道長，小人道消也).
7. `lenses.body`: the order of the body images was wrong. Source: B. Applied.
8. `chars.牽`: the story made the open line the one that pulls. Source: B. Applied.
9. `notes.ziju`, `lines[3].gloss`: the reading zī jū was absent. Source: B. Applied.
10. `notes.yang`, `chars.號`, `notes.fu-hao`, `notes.qian-yang`: "daylight" is not in the text, the three senses of 號 were overstated, and Shuowen sections were absent. Source: B. Applied.
11. `moment`, `lines[3].comment`: "must be opened" and "will not be taken". Source: A. Applied.
12. `judgment.rendering`, 有厲: "it stands" was an addition. Source: A. Applied. Now "At the edge.", as in 26 and 58.
13. `lines[2].rendering`, 有凶: "there is something" was said to be an addition. Source: A. Rejected. 有 is in the Chinese, and hexagram 19 has the same words. The top line now agrees with line three.
14. `judgment.rendering`, `notes.gao-yi`, 告自邑: "comes from the home city" joined two readings, and the claim about Legge has no support in the damaged Legge text. Source: own. Applied. Now "A report from the city." The note quotes Wang Bi.
15. `lines[0,2].rendering`, `notes.zhuang`, 壯: hexagram 34 was "Great Strength"; its `name.en` is "Great Vigor". The lines said "Force". Source: own. Applied. Now "Vigor in the front toes" and "Vigor in the cheekbones".
16. `notes.ju-de`, `lines[2,4].comment`, `notes.xian-lu`, `notes.legge-guai`, `translators[0]`: claims about "old commentators", Cheng Yi, and Zhu Xi had no support, and two comments went against Wang Bi. Source: own. Applied. The notes give Wang Bi's 忌 as "to forbid", his reason for line five, and Kong Yingda's list of plant readings.

## 44 姤 Meeting

1. `judgment.rendering`, `notes.qu-nv`, `notes.tuan-two`, `lenses.relating`, 女壯，勿用取女: "use this" added an object, "a wife" lost the repeated 女, and the notes said that the Chinese "gives a timing". Source: B. Applied. Now "Do not act on taking the woman as wife", as in hexagram 4 line three. The notes say that the gendered reading is in Wang Bi.
2. `lines[0].comment`, 柔道牽也: "the way of the open draws" reversed the sense. Source: B. Applied. Now "the way of the open is to be held".
3. `notes.gou-name`, `chars.遘`: 遘 was "the older form" with no evidence. Source: B. Applied.
4. `notes.jin-ni`: "金 is not gold" was too strong. Source: B. Applied. The note quotes Wang Bi and gives Kong Yingda's two reports on 柅.
5. `lines[0,1,2,5].gloss`: 8 characters had no gloss. Source: both. Applied.
6. `chars.后`: the Shuowen quotation stopped in the middle of a clause, 厂 was absent, and the English had "He". Source: A. Applied.
7. `lines[0].rendering`, 孚: "sure to" made a prediction. Source: A. Applied. Now "truly pacing and stamping".
8. `lines[0,1,2,5]`: 貞, 吉, 无咎, 厲, 吝 had no notes. Source: A. Applied. Four new notes.
9. `lines[4].rendering`, 以杞包瓜: the passive form did not agree with the next phrase. Source: A. Applied. Now "With willow, wrapping a melon."
10. `notes.qi-gua`: Legge does not write "tall tree". Source: A. Applied.
11. `notes.yun`: the Shuowen quotation was not exact, and five citations had no section. Source: B. Applied.
12. `notes.ziju`, `lines[2].gloss`: the reading zī jū was absent. Source: B. Applied.
13. `judgment.rendering`, `notes.nv-zhuang`, 壯: hexagram 34 was "Great Strength", and the line said "in her strength". Source: own. Applied. Now "The woman is in full vigor."
14. `lines[1,2,4].comment`, `notes.bao-fish`, `notes.bin`, `notes.qi`, `notes.legge-gou`, `translators[0]`: "Our fixed term" is pipeline talk; claims about Song readers had no source; the comment on line five went against Wang Bi. Source: own. Applied.

## 45 萃 Gathering

1. `notes.yue`, 禴: "vegetables or grain, when the stores were low" has no source. Source: both. Applied. The note quotes the Shuowen (夏祭也) and Wang Bi (四時祭之省者也).
2. `judgment.gloss`, `lines[0,1,2,4].gloss`: 19 characters had no gloss. Source: both. Applied.
3. `notes.jia-miao`: "the text used here" is pipeline talk. Source: A. Applied. The note says that Wang Bi's text has a first 亨.
4. `lines[0].rendering`, `lines[0].gloss`, `notes.yi-wo`, 若號一握為笑: 若 was "and then", after the cry. Source: both. Applied. Now "If there is a cry, one clasp of the hand makes laughter." The note gives Wang Bi's reading and no longer says "the most common".
5. `judgment.rendering`, 大牲: "victims" is not clear in modern English. Source: A. Applied. Now "the great sacrificial animals".
6. `judgment`, `image`, `lines[0,2]`: 亨, 貞, 吉, 无咎, 吝, 君子 had no notes. Source: A. Applied. Six new notes. 无咎 is in each of the six lines.
7. `lines[1].rendering`, 孚乃利用禴: 乃 was absent. Source: A. Rejected. Hexagram 46 line two has the same sentence, and the two must agree. The gloss gives "then".
8. `lines[2].rendering`, 无攸利: "Nothing is fitting" did not agree with the gloss. Source: A. Applied. Now "Nowhere is it fitting."
9. `notes.fei-fu`: "prescribes duration". Source: A. Applied.
10. `lines[2].comment`, 往无咎: the comment sent the line to the fourth. Wang Bi sends it to the top line. Source: B. Applied.
11. `notes.cui-name`, `notes.yin`, `notes.ti-yi`, `notes.jia-miao`, `notes.da-sheng`: Shuowen citations had no section. Source: B. Applied.
12. `notes.lake-earth`, `notes.fei-fu`, `notes.pair-daxu`: hexagram 8 was "Holding Together" (`name.en`: "Side by Side"), and 26 was "Great Storing" ("Great Rearing"). Source: own. Applied.
13. `notes.legge-cui`, `translators[0]`, `notes.da-ren`, `lines[1,3,4,5].comment`: the condition in line four was given to Zhu Xi, and it is in Wang Bi; one Legge quotation was from the damaged part of his text. Source: own. Applied.
14. `lines[1].rendering`, 禴: the term for the whole book is "the spare offering" (46 and 63 use it). Source: own (decision of the editor of the book). Applied. The season stays in the note.

## Recurring patterns

- Missing glosses. 138 of 615 characters had no gloss. Common words (无, 有, 之, 其, 于, 不) were the usual gaps. All are now present.
- Commentary with no name. Many notes said "the commentary tradition" or "Song readers". The 周易正義 showed that the reading was Wang Bi's (40.1, 43, 44, 45.4), or that Wang Bi reads the opposite (39.4, 41.1, 43.5, 44.5, 45.3).
- The frame over the text. Notes said that the text does not rank (43), gives only a timing (44), or shows one event (41, 42). The Chinese, or the Wings, say more.
- One reading made a rule. Examples: "every decrease is an increase" (41), "Increase lasts only while it is passed on" (42), "has no choice" (39).
- Dropped small words. 維 (40.5), 厥 (38.5), 之 (42.3), 若 (45.1), 德 (43 Image).
- Additions from Legge or from English. "even" (40.5), "driver" (38.3), "is there" (41), "use this" (44).
- Cross-file names. Six notes used a name that differs from the target `name.en` (21, 34 ×2, 12, 8, 26).
- First-use notes. Files 42–45 had no notes for 吉, 无咎, 貞, 凶, 君子.
- Shuowen citations with no radical section, in each of the eight files.

## Best and worst file

Best: 39. Its line renderings needed no change of sense. Its problems were in comments, and in one note that went against the old commentaries.

Worst: 43. It made the cultivated one the object of the cut, lost 德 in the Image, denied a preference that the Wings state, and had 24 missing glosses. 41 is close: 34 missing glosses, an added command, and a false claim about the whole book.
