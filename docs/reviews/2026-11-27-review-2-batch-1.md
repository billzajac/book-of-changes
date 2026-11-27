# Second translation review, batch 1: hexagrams 3–10

## Method

Two independent reviewers (A and B) read hexagrams 3–10 against the Chinese.
The editor then checked each finding against `sources/zhouyi.json`,
`sources/legge.json`, `sources/shuowen.txt`, `sources/variants.json`, and
`app/data/lexicon.json`. The editor applied a fix only when the Chinese
supported the finding. The editor also read each file and recorded new
findings as "own". All new English was written from the Chinese. Only Legge
is quoted.

Totals: 77 reviewer findings. 73 applied in full. 3 applied in part.
1 rejected. 7 own findings, all applied. All eight files pass
`node scripts/check-content.mjs NN`. `npm run check` passes.

Verdict words: **applied**, **applied in part**, **rejected**.

## Hexagram 3 屯

1. `lines[1].gloss`, 屯如邅如，乘馬班如. The glosses for 如 at offsets 3 and 8 were missing. Source: both. Applied. Both offsets now have a gloss.
2. `notes.zhun-tun`, 屯. The note said "The Unihan data gives". That is pipeline talk. Source: A. Applied. The note now says "In modern Chinese tún is the common reading."
3. `judgment.rendering`, 勿用有攸往. "Do not use this to go somewhere" gave "this" a false antecedent. 用 stands before the verb phrase. Source: A. Applied. New line: "Do not act on having somewhere to go." The note `wuyong-wang` explains the choice.
4. `lines[3].rendering`, 往，吉. The mark on "in accord" opened a note with a line-5 title. Source: A. Applied. The note title is now "吉 and 凶: Accord by Scale". The body names line five.
5. `lines[2].rendering`, 惟入于林中. "Only deeper into the forest" added a comparison and dropped 入. Source: both. Applied. New line: "only entering the middle of the forest."
6. `judgment.rendering`, 元亨. "Source, flowing through." did not match the term table. Source: A. Applied. New line: "Source. Flowing through."
7. `lenses.relating` and `notes.xiaozhen`, 小貞吉，大貞凶. The lens said large matters "cannot" be settled. The note said "Nothing is good or bad in itself." The Chinese gives two verdicts by scale. Source: B. Applied. Both now state the verdict only.
8. `chars.屯.story`. The Shuowen was called "the oldest Chinese dictionary". The Erya is older. Source: B. Applied. Now "the Han dictionary of characters".

## Hexagram 4 蒙

1. `image.rendering`, `notes.guo`, `notes.de`, 君子以果行育德. "Acts as fruit ripens" replaced the sense with the etymology. 果行 is resolute conduct. Source: both. Applied. New lines: "acts with resolve / and nurtures inner power." The fruit picture stays in the note. The note on 德 now names the ethical sense (養正).
2. `lines[2].rendering`, `notes.jinfu`, `notes.bugong`, `lines[2].comment`, `translators[0]`, 勿用取女，見金夫，不有躬. The rendering had a loose "this". The notes said "The danger shown is not a woman." 女 is the natural subject of the next clauses. Source: both. Applied. New line: "Do not act on taking a woman as wife." The notes now say that the woman is the understood subject. The "caught attention" reading is marked as ours.
3. `lines[0].rendering`, 發蒙 … 用說桎梏. "The cover is lifted" was passive and broke the pattern of the five openings. "To use it" added an object. Source: A. Applied. New lines: "Uncovering the unknowing." and "thereby taking the fetters off."
4. `notes.fameng`, `notes.ji-strike`. They said "five verbs". 童 in 童蒙 is not a verb. Source: A. Applied. Now "five openings".
5. `image.rendering`, 育德. The note `de` had no mark in the rendering. Source: A. Applied with finding 1.
6. `lines[5].rendering`, 為寇 / 禦寇. "The raider" and "raiders" did not match. Source: A. Applied. Now "a raider".
7. `lenses.inner`, 再三瀆. The lens gave a motive: "not liking the answer". The Chinese gives none. Source: B. Applied in part. The lens now says the judgment gives no motive. It gives the motive as one possible reading. The note `du` stays; it says only what 瀆則不告 says.
8. `translators[2]`. The entry said the plant reading drops the link between judgment and lines. It replaces the link. Source: B. Applied. The entry now describes the school of reading.
9. `notes.lin`. "The oldest Chinese dictionary". Source: B. Applied. Same fix as hexagram 3.
10. `notes.wo`, 匪我求童蒙童蒙求我. The note said eight characters. There are nine. Source: B. Applied.

## Hexagram 5 需

1. `notes.river`, 利涉大川. The note said ten hexagrams. The count is nine (5, 13, 18, 26, 27, 42, 59, 61, 64). Hexagram 6 negates the phrase. Source: A. Applied.
2. `notes.legge-note`. The note said Legge begins each line with "shows its subject waiting". Four of six lines do. Source: both. Applied.
3. `notes.xue-blood`. The Legge quote dropped his bracket. Source: A. Applied. Now '(the place of) blood'.
4. `notes.guangheng`. "The text given here reads" is pipeline talk. Source: A. Applied. Now "The usual punctuation reads".
5. `lines[2].rendering`, 致寇至. "This brings the raiders on" added a subject and lost 至. Source: A. Applied. New line: "causing raiders to arrive."
6. `translators[2]`. The entry said Kunst and Rutt both read 需 as "wet". Source: B. Applied. The entry now describes the school and says that not every reader gives up "waiting".
7. `notes.yanle`, 樂. The note called music and joy one word. The lexicon gives two readings. Source: B. Applied. Now "joy, read lè here, and music, read yuè".

## Hexagram 6 訟

1. `notes.river`, 不利涉大川. Ten hexagrams became nine. Source: A. Applied.
2. `lines[3].rendering`, `notes.ming-yu`, 復即命渝. "The mandate" pointed to 天命. In a hearing 命 is a command or ruling. Source: A. Applied. New line: "Turning back, taking up the command, changing."
3. `lines[3].rendering`, 安貞吉. "Settled and steady" left the term table. Source: both. Applied. Now "Settled, holding steady: in accord."
4. `image.rendering`, 作事謀始. "In any work" dropped 作. Source: A. Applied. Now "starting a work,".
5. `notes.sanchi.src`. The note quotes 拕 from 手部 but named only 衣部. Source: A. Applied.
6. `notes.fu-zhi`. "The text given here" is pipeline talk. Source: A. Applied.
7. `notes.yuanji`, `lines[4].comment`, 訟，元吉. The note said both readings mean "no side is taken". A contender takes a side. Source: B. Applied. The two readings now stand apart.
8. `translators[1]`. The entry said the other lines are parties. Wang Bi's comment on the 彖 also gives line two a part in hearing cases. Source: B. Applied.
9. `notes.legge-note`, 命. The note said Legge brings in "a Christian Heaven and a book of law". The quote does not show that. Source: B. Applied. The note now says what Legge adds.
10. `lenses.practice`, `notes.river`. The lens gave a flat order for "this week". The note said a ford "is crossed together" as a fact. Source: B. Applied in part. The lens now calls it an exercise. The note marks the ford comparison as one way to hear the line.
11. `notes.fu-zhi`, `translators[0]`. Wrong counts: 有孚窒惕 is four characters, and the full phrase is eight. Source: B. Applied.
12. Own. `lines[2].gloss`, `notes.jiude`, 舊德. 德 was "capacity" here and "inner power" in other files. Applied. Now "inner power".

## Hexagram 7 師

1. `lines[4].gloss`, `notes.zhiyan`, 執言. The note gave "to question" for 言 but did not name 執訊. Source: A. Applied. The note names 執訊 and the reading of 言 as 訊.
2. `lines[5].rendering`, `notes.dajun`, 大君有命. "Has the mandate" pointed to 天命. Source: A. Applied. New line: "The great lord has a command:".
3. `lines[4].comment`, `notes.sons`, `notes.zhenxiong`, `notes.xiong`, `lenses.flow`, `lenses.relating`, 長子帥師，弟子輿尸. The rendering has corpses. The commentary explained the line as divided command and said the line does not rank. The small image ranks the two appointments (以中行也 / 使不當也). Source: B. Applied. The texts now give the contrast first. Divided command is named as a later reading.
4. `notes.wujiu`, `questions[1]`, 貞丈人吉 / 在師中吉. The note said the text gives only "no fault". The judgment and line two both say 吉. Source: B. Applied. The note and the claim now include 吉.
5. `lines[0].comment`, 師出以律. "At the start or not at all" is not in the line. Source: B. Applied.
6. `translators[0]`. "The only hexagram about war" is false (63.3, 64.4). Source: B. Applied. Now "the hexagram named for the army".
7. `notes.ji`. The judgment has six characters, not seven. Source: B. Applied.
8. Own. `notes.pair`. The note named hexagram 8 "Alliance". Its name is "Side by Side". Applied.

## Hexagram 8 比

1. `lines[4].rendering`, `notes.sanqu`, 王用三驅. "Beaters on three sides" added beaters and fixed one reading. Source: A. Applied. New line: "The king uses three drives". The comment marks the three-sided hunt as the common explanation.
2. `judgment.rendering`, 元永貞; lines 1, 2, 4, 6, 比之. "Steady" left the term table. The renderings drop 之. Source: A. Applied in part. Now "holding steady". The renderings still leave 之 unsaid, because 之 names no one. The note `bi-name` now says so.
3. `notes.qin`. The Legge quote was wrong. Legge has "to their princes". Source: A. Applied.
4. `notes.fu.src`. The Shuowen section was missing. Source: both. Applied. Now 爪部.
5. `notes.bi-name`. The classical reading bì was only in `name.literal`. Source: A. Applied.
6. `chars.缶.shuowen`, `lines[2].gloss`. The Shuowen quote began in the middle of the entry. 匪 was glossed "wrong". Source: A. Applied. The quote now starts at 瓦器. 匪 is "is not".
7. `translators[3]`, `notes.shiqin`, 失前禽. The entry gave Wang Bi the "does not chase those who go" reading. Wang Bi says the opposite: game that comes is spared, game that runs is shot. Source: B. Applied. Both texts now give his reading and set ours apart.
8. `notes.feiren`, `lines[2].comment`, 不亦傷乎. The note said the small image "does not judge". Its question does weigh the act. Source: B. Applied.
9. Own. `lines[2].rendering`, 比之匪人. "The wrong people" lost the negative copula. Applied. New line: "Standing beside those who are not the right people."
10. Own. `notes.pair` named hexagram 7 and 8 "Alliance and Army". `lenses.flow` used "discord" for 凶. Applied. Now the names and the term match.

## Hexagram 9 小畜

1. `lines[0,3,4].gloss`. 其 (offset 5), 无 (offset 8), 其 (offset 7) had no gloss. Source: both. Applied.
2. Six notes cited "Shuowen Jiezi" with no section. Source: both. Applied. 田部, 邑部, 車部, 爪部, 手部, 邑部.
3. `notes.led`, 牽. The note quoted "the lexicon" and gave a nose ring with no source. Source: A. Applied. The note now quotes the Shuowen (引前也, 牛部).
4. No note for 吉, 凶, 君子. Source: both. Applied. New notes `accord` and `junzi`, with three new marks.
5. `title`, `judgment.gloss`, 密雲不雨. The title and gloss said "yet". The note says the Chinese has no "yet". Source: A. Applied. Title: "Dense Clouds, No Rain". Gloss: "not".
6. `lenses.ground`, 輿說輻. "Loses its wheel" did not match the rendering. Source: A. Applied.
7. `lines[2].rendering`, 反目. A said "turn their eyes away" is too soft. Source: A. Rejected. 反 is "to turn". The note gives both senses. B also keeps it.
8. `notes.blood.kind`. The note names no manuscript. Source: both. Applied. Now `gap`.
9. `lines[5].gloss`, 君子. The gloss for 子 carried the compound. Source: A. Applied.
10. "can not" twice. Source: A. Applied.
11. `image.rendering`, 風行天上; cross-quotes in `notes.blood` and `notes.neighbors`. "Across the sky" lost 上. Two quotes lacked the source commas. Source: A. Applied. Now "Wind moves above the sky".
12. `notes.edge`, `lines[5].comment`, 婦貞厲. The explanation replaced the wife with a general rule about holding. Source: B. Applied. The note now keeps the wife and marks the other reading as a reading.
13. `lines[4].rendering`, `notes.luan`, 有孚攣如. "Tied hand to hand" took a scene from a character part. Source: B. Applied. New line: "There is trust, bound together."
14. `notes.moon`, 月幾望. The note said an almost full moon is at its greatest light. Source: B. Applied.
15. Own. `lines[5].rendering`, 既雨既處. "Rain now, rest now" lost 既, "already". Applied. New line: "Already rain, already rest."
16. Own. `notes.name-xu` named hexagram 26 "the great holding". Its name is "Great Rearing". `notes.pair-cloud-rain` now names hexagram 16 "Delight". Applied.

## Hexagram 10 履

1. `lines[0–3].gloss`. 无, 坦, 能, 履, 愬 had no gloss. Source: both. Applied.
2. Eleven notes cited "Shuowen Jiezi" with no section. Source: both. Applied. 夬 is under 又部.
3. No notes for 亨, 君子, 无咎, 吉, 凶, 貞, 厲. Source: both. Applied. Five new notes (`heng`, `junzi`, `no-fault`, `accord`, `edge`) and six new marks. The file now has 20 marks.
4. `lines[3].gloss`, `notes.susu`, 愬愬. The note did not give the classical reading. Source: A. Applied. The note and gloss now give sè.
5. `notes.eye-leg`. The note said both phrases are "in accord" in hexagram 54. Only 54.1 has 吉. Source: both. Applied.
6. `lines[5].rendering`, 其旋元吉. "Where it comes full circle" added a condition. Source: A. Applied. New line: "Its turning round:".
7. `lines[2].gloss`, 武人. The gloss for 人 carried the compound. Source: A. Applied.
8. `image.rendering`, 辨上下. "High from low" lost the echo of 上天下澤. Source: A. Applied. Now "tells above from below".
9. `lenses.practice` had 55 words. `chars.履.parts` lacked 舟. Source: A. Applied.
10. `notes.high-low`, 辨上下. The note gave the ranking to "Legge's century" and put a dance in its place. The 序卦 ranks in its own words (有上下然後禮儀有所錯). Source: B. Applied. The note now says the Wings rank, and says what the ranking is for. The dance is marked as our comparison.
11. `notes.soldier`, 武人為于大君. The note found a case where a half-sighted step "is of use". The Chinese does not say this. Source: B. Applied.
12. `notes.pair-bite`. 履虎尾咥人 is five characters, not four. Source: B. Applied.
13. Own. `notes.signs.kind` was `variant` with no named witness. Applied. Now `gap`. The gloss for 亨 in hexagrams 9 and 10 now matches the term table.

## Recurring patterns

- The notes are weaker than the renderings. Most findings are in notes, lenses, and translator entries.
- Preverbal 用 became "use this" or "use it" (3 judgment, 4.1, 4.3). The English then pointed at nothing.
- The frame removed what the Chinese says: the woman in 4.3, the wife in 9.6, the ranking in 7.5 and in the Image of 10, the resolve in the Image of 4.
- A character part became a scene: fruit (果), a hand (攣), a nose ring (牽).
- 命 became "the mandate" where the context is a ruling or a charge (6.4, 7.6).
- Counts were wrong: characters in a phrase, hexagrams that hold a phrase. A plain search for 利涉大川 also counts 不利涉大川.
- Translator entries gave one reading to two people, or reversed a reading (Wang Bi in 8.5).
- Repeated characters and function words had no gloss (如, 其, 无, 能, doubled words). The checker does not test for missing glosses.
- Files 9 and 10 had no Shuowen sections and no notes for the main terms.
- Notes named other hexagrams by names that are not their `name.en`.

## Best and worst file

Best: hexagram 5 (需). The renderings and glosses were sound. All seven fixes were in notes, except one small line change.

Worst before the fixes: hexagram 4 (蒙) for translation. The Image and line three both lost what the Chinese says. Hexagram 10 (履) was the worst for missing parts: five glosses, eleven Shuowen sections, and all term notes.

## Not resolved

- The claims about Rutt and Kunst cannot be checked against their books here. The entries now describe the school of reading.
- 果決其行 (hexagram 4, `notes.guo`) is cited from the Tang subcommentary from memory. It is not in a local source file.
- Wang Bi's comments (6 and 8.5) are also cited without a local source file.
