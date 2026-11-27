# Second translation review: summary

## What was reviewed

The second review read 56 hexagram files in 7 batches of 8. These are all files except 1, 2, 11, 12, 29, 52, 63, and 64, which the first review covered (`2026-11-27-translation-review.md`). Two reviewers read each file against the Chinese. The reviewers worked apart. One editor checked every finding against the Chinese and the local sources. The editor applied a fix only when the Chinese supported the finding. One writer made all fixes. All new English was written from the Chinese. Only Legge is quoted.

A final pass then read all 64 files as one book. This document records the batch totals and that final pass.

## Totals per batch

"Findings" includes the editor's own findings. "Applied" includes findings applied in part.

| Batch | Hexagrams | Findings | Applied | Rejected | Own | Glosses filled |
|---|---|---|---|---|---|---|
| 1 | 3–10 | 84 | 83 | 1 | 7 | not totaled (at least 10) |
| 2 | 13–20 | 90 | 86 | 4 | 7 | 83 |
| 3 | 21–28 | 84 | 79 | 5 | 4 | 111 |
| 4 | 30–37 | 94 | 88 | 6 | 24 | 94 |
| 5 | 38–45 | 114 | 107 | 7 | 21 | 138 |
| 6 | 46–51, 53–54 | 97 | 95 | 2 | 25 | 146 |
| 7 | 55–62 | 100 | 98 | 2 | 16 | 198 |
| All | 56 files | 663 | 636 | 27 | 104 | 770 and more |

## Whole-book decisions

- **18 蠱.** `name.en` is now "Decay". 蠱 alone is decay. "Setting right" is 幹蠱, and it stays in the lines where 幹 is.
- **眚** is "blight" in every rendering (6.2, 24.6, 25 judgment, 25.6, 51.3, 62.6). The eye is the root of the word. The eye stays in the notes.
- **禴** is "the spare offering" (45.2, 46.2, 63.5). No rendering names a season.
- **壯** is "vigor" (34, 43, 44). 用拯馬壯 is now "For the rescue, a horse in full vigor" in 36.2 and in 59.1.
- **拇** is "big toe" in 31.1 and in 40.4. Kong Yingda says 足大指 in both places. The Shuowen says 將指也, which is the thumb on the hand and the big toe on the foot. The note in 40 gives both.
- **德** is "inner power" in every Great Image and in the lines 9.6, 32.3, 32.5, and 42.5. 6.3 keeps "the old store" for 舊德, and its `gap` note says why.
- **元亨** is "Source. Flowing through." in every judgment that has it.
- **无不利** is "Nothing that is not fitting." **无攸利** is "Nowhere is it fitting."
- **貞吉** is "Holding steady: in accord." One marked phrase in 12.1 keeps "Holding steady is in accord".
- A claim about Zhu Xi or Cheng Yi has a hedge ("commonly cited"), or it names the Song school and not the person.

## What the final pass changed

1. **Commentary claims.** The pass covered 32 files: 1–29, 52, 63, and 64. It checked 38 passages that name Wang Bi or Kong Yingda against `sources/zhengyi/`. It changed 23 of them. The 周易正義 did not support 9 claims (2 `second-place`; 7 `translators[1]`; 22 `beard`; 23 `translators[1]`; 25 `plough` and line two; 27 `hill`, `pos-split`, and line two; 63 `legge-brackets`). The other 14 were correct but loose, and they now quote the Chinese. The claims that batch 1 and batch 3 named (6, 8.5, 28) agree with the 周易正義. The pass also read 70 passages about Song and Han readers. It gave a hedge to 14 claims about Zhu Xi or Cheng Yi.
2. **Cross-file names.** A script compared each reference to another hexagram with that hexagram's `name.en`. Three names were wrong (in 44, 52, and 58). The script found no other mismatch.
3. **18 蠱.** Only file 18 had "Setting Decay Right". The two references in 17 already said "Decay".
4. **Terms.** 眚: 5 places in file 6. 禴: 2 places in 63. 壯: 4 places in 36 and 59. 拇: 12 places in 40. 德: 28 places in 8 files (2, 26, 29, 32, 35, 39, 42, 53). Stock formulas: 16 places in 12 files. The sweep of the term table found no other rendering that departs without a note.
5. **Glosses.** 93 characters had no gloss, all in the 8 first-review files. All are now present. Every Han character in every judgment and line of all 64 files has a gloss at its own offset.
6. **Lengths.** Four practice lenses were shorter than 60 words (11, 13, 14, 15). Three comments were longer than 90 words (61.3, 63.5, 64.4). All are now inside the limits.

`npm run check`, `npm run build`, and `npm test` pass.

## Recurring patterns across the book

- The notes are weaker than the renderings. Most findings are in notes, lenses, and translator entries.
- Glosses were missing for small words (无, 有, 之, 其, 于, 不) and for the second character of a compound or a doubled word.
- The frame removed what the Chinese says. Notes said "the text does not rank" or "no agent" where the Chinese ranks or gives a verdict.
- One reading became a rule or a fact. A contemplative reading stood as the content of the line.
- Etymology replaced sense: 眚 as an eye, 果 as fruit, 錯 as inlay.
- Preverbal 用 became "use this", and the English pointed at nothing.
- The Image's 以 had no word in several Great Images.
- Small words were dropped (於, 其, 厥, 維), and small words were added ("will", "yet", "its", "even").
- "The commentary tradition" had no name. Often the reading was Wang Bi's. Often Wang Bi reads the opposite, and the reading is from the Song.
- Counts and positions came from memory and were wrong.
- Notes named other hexagrams by names that are not their `name.en`.
- Reader text held editor talk ("the text given here", "our term table").
- Shuowen citations had no radical section.
- Legge quotations moved a bracket or stopped early.

## Still open

- Legge's text from OCR has gaps and splices. `docs/TODO.md` lists them.
- Wang Bi's general essay on the Changes (略例) is not in `sources/`. Two notes (7 and 8) cite its rule of the few and the many with a hedge.
- Claims about Zhu Xi, Cheng Yi, Zheng Xuan, Kunst, and Rutt have no local source. Each has a hedge or names a school.
- The final pass did not check phrases such as "the traditional reading" in files 30–62 again. Batches 4–7 checked those files against the 周易正義.
- Four renderings depart from the term table with a note that is not of kind `gap`: 亨 as "makes offering" (14.3, 17.6, 46.4, 47.2) and 孚 as "truly" (44.1). Each note explains the choice.
- 35.2 于其王母 has no English word for 其. The gloss gives it.
- 14 `cart`: 轝 as a form of 輿 rests on a dictionary that is not in `sources/`.
- The checker does not test gloss coverage, word limits, or cross-file names. The scripts for this pass are not in the repository.
- `scripts/subset-fonts.sh` was not run after these content changes.
