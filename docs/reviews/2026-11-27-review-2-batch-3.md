# Second translation review, batch 3: hexagrams 21–28

Two reviewers read each file against the Chinese. They worked apart. This record calls them A and B. The editor checked each finding before a fix. The checks used `sources/zhouyi.json`, `sources/legge.json`, `sources/shuowen.txt`, `sources/variants.json`, and `app/data/lexicon.json`. The editor accepted a finding only when the Chinese supported it. The editor also read each file and added four findings ("own"). Totals: 84 findings, 79 applied, 5 rejected. All eight files pass `node scripts/check-content.mjs`. `npm run check` passes.

Each entry gives: field, Chinese, problem; source; verdict; change or reason.

## 21 噬嗑 Biting Shut

1. `lines[0–4].gloss`: 12 characters had no gloss (无, 小, 咎, 得, 利, 吉, 貞). The gloss of 臘 did not give the reading xī. Source: both. Applied. All 12 offsets have a gloss. The 臘 gloss now gives xī first.
2. `judgment.rendering`, 利用獄: "the court of law" sounds like a modern institution. Source: A. Rejected. The note `court` gives "the court that hears it" as a sense of 獄. The rendering stays inside that sense.
3. `lines[2].comment`, `lenses.inner`, 遇毒 / 得金矢: one event became a general rule, and the arrow became a "reward". Source: both. Applied. The comment now speaks of this line only. The lens says that the arrow "comes to light where the bite does not stop".
4. `notes.legge-shihe`: "The image is older than its use in law" has no support. Source: B. Applied. The note now says that the first relation of the eating lines to the court is not known.
5. `judgment.rendering`, 亨: the first use had no marked note (style guide §5). Source: B. Applied. New note `heng`, with the 彖 phrase 噬嗑而亨.
6. `notes.penalties`, 罰: "a knife and speech" omits the net (罒). Source: A. Applied. Now "a net, speech, and a knife".
7. `notes.dried-meat`: two Shuowen citations had no `src`. Source: A. Applied. `src` now names 肉部 and 日部.
8. `chars.嗑.story`: 嗑瓜子 has the reading kè, not hé. Source: A. Applied. One sentence added.
9. `lines[0].rendering`, 屨校: "Feet" is an addition. Source: A. Rejected. 屨 is footwear; the feet are in the word.

## 22 賁 Adorning

1. `lines[4].rendering`, 賁於丘園: the rendering dropped 於 and made the garden the object. Source: both. Applied. Now "Adorning in the hill garden."
2. `notes.pair-shihe`: "The same two trigrams are in both hexagrams" is false (21 is 震/離; 22 is 離/艮). Source: B. Applied. The note now says that only fire is in both.
3. `lines[0,2,3,4].gloss`: 6 characters had no gloss (而, 如 ×4, 吉). Source: both. Applied.
4. `judgment.rendering`, 亨: no first-use note. Source: B. Applied. New note `heng`, with the 彖 phrase 柔來而文剛，故亨.
5. `notes.legge-bi`, `translators[0]`: line four has 12 characters, not 14, and three 如 phrases, not four. Source: B. Applied.
6. `notes.thin-silk`: the Shuowen citation had no `src`. Source: A. Applied. `src` is 戈部.
7. `notes.ru-rhyme`: no rendering pointed to the note. Source: A. Applied. "Adorned" in line four now opens the note.
8. `notes.ru-rhyme`: hexagram 3 line two does not end with 匪寇婚媾; the line continues. Source: own. Applied. "ends with" is now "has".

## 23 剝 Stripping Away

1. `lines[4].rendering`, 以宮人寵: "by way of" makes the women a tool for another person. Source: A. Applied. Now "With the palace women, favor." The note `palace` matches.
2. `image.rendering`, 安宅: the rendering made 宅 a subject and dropped the verb 安. Source: A. Applied. Now "and settle the dwelling." The note `thick-below` states the grammar.
3. `notes.thick-below`: the list of Great Image subjects omitted 大人 (hexagram 30). Source: both. Applied.
4. `notes.pair-guai`: hexagram 43 was "Parting"; its `name.en` is "Cutting Through". Source: A. Applied in title and body.
5. `notes.pair-guai`: "The book does not take [a side]" removes a preference that the 彖 states (小人長也). Source: B. Applied. The note now names the preference and its layer, then the cycle.
6. `notes.cart-missing`, 德車: "the cultivated one's power is a cart" is an invented reading. Source: B. Applied. The variant is now "reported", and the sense "gets a cart" stays.
7. `notes.mie-zhen`, 蔑貞凶: the last sentence reversed the chosen reading with no parse. Source: B. Applied. The sentence now gives the parse (貞凶 as in other lines).
8. `lines[1,4,5].gloss`: 6 characters had no gloss (以, 无, 不, 不, 小, 人). Source: both. Applied.
9. `notes.not-fitting-go`: "The text given here divides them" is pipeline talk. Source: A. Applied. Now "A stop stands after the first two words".
10. `lines[3].rendering`, 剝牀以膚: "down to the skin" goes against the upward order. Source: A. Applied. Now "at the skin", parallel to "at the legs" and "at the frame".
11. `lines[4].rendering`, 貫魚: "Fish on a string" drops the verb. Source: A. Rejected. 貫魚 also parses as "strung fish". The gloss gives the verb.

## 24 復 Return

1. `judgment.gloss`, `lines[0,2,5].gloss`: 26 characters had no gloss. Source: both. Applied. 以 in 以其國君 has the gloss "reaching to, together with".
2. `lines[5].rendering`, 有災眚: "from outside" is a commentary gloss on 災, and 有 was absent. Source: A. Applied. See item 3.
3. `lines[5]`, `notes.zai-sheng`, `chars.眚`: "a film on the eye" is the etymology of 眚, not its sense in the line. Source: B. Applied. Now "There is calamity and blight." "Blight" agrees with hexagram 51. The eye stays in the note.
4. `judgment.rendering`, 反復其道，七日來復: 其 was absent; "On the seventh day" did not agree with the note. Source: A. Applied. Now "along its way" and "In seven days, return comes."
5. `lenses.flow`: hexagram 25 was "Without Falsehood"; its `name.en` is "Nothing False". Source: A. Applied.
6. `notes.out-in`: the Shuowen citation had no `src`. Source: A. Applied. `src` is 疒部.
7. `translators[0,2]`: 天行 is in the 彖, not the judgment; the solstice rite is in the Great Image, not Han. Source: B. Applied. Each layer has its own clause.
8. `notes.legge-fu`: Legge did not add "friends" (朋). He added "to him". Source: B. Applied.
9. `notes.six-returns`, `lines[1].comment`: "five ways of returning as sound" hides 厲 in line three; "no force of its own" makes an open line weak. Source: B. Applied.
10. `judgment.rendering`, 亨: no first-use note. Source: B. Applied. New note `heng`, with the 彖 words 復亨 and 剛反.

## 25 无妄 Nothing False

1. `lines[1]`, `notes.plough`, 不耕穫，不菑畬: "for" put the Song reading into the line, and the comment denied a reading that the file gives elsewhere. Source: A (B in part). Applied. Now "No ploughing, reaping; / no first-year field, third-year field". The comment and the note give all three readings.
2. `judgment`, `lines[5]`, `notes.sheng`, `chars.眚`: "the eye films over" for 眚. Source: B. Applied. Now "there is blight". The note keeps the eye as the root of the word.
3. `lines[4].comment`, `lenses.practice`, 勿藥有喜: the comment promised recovery and gave a general rule. Source: B. Applied. The comment quotes the Small Image. The practice excludes matters of health.
4. `notes.tuan`, 天命不佑: the note made 天 impersonal and omitted 不佑. Source: B. Applied. The note translates 天命不佑，行矣哉 and marks the natural reading as a reading.
5. `image.rendering`, 茂對時: "flourished" made the kings flourish. Source: both. Applied. Now "answered the seasons in full".
6. `notes.plough`, `notes.legge-sincerity`: the notes misstated Legge. Source: B. Applied. His brackets add a motive in line two, and an accusation and an arrest in line three.
7. `lines[1].comment`, `notes.zi-yu`, `lenses.ground`: "a three-year wait" does not agree with 三歲治田. Source: B. Applied. Now "worked into a third year".
8. `notes.formula`: "seven hexagrams". Source: A; B said it was not an error. Applied. The four characters stand in six judgments (1, 3, 17, 19, 25, 49). Hexagram 2 breaks the formula.
9. `lines[2].rendering`, 邑人: "townsman" adds gender. Source: both. Applied. Now "the townspeople's disaster".
10. `judgment.gloss`, `lines[1–5].gloss`: 23 characters had no gloss. Source: both. Applied. Each 之 has its own sense.
11. `notes.zi-yu`: the readings zī and yú were absent. Source: B. Applied.
12. `notes.rhyme`, `chars.眚`: 災 does not open the line; the judgment and top line do not end in 眚. Source: B. Applied.
13. `notes.pair-daxu`: "the young bull is yoked" is wrong for 牿. Source: own. Applied. Now "wears a horn-board".

## 26 大畜 Great Rearing

1. `notes.axle`: "can be undone again" reverses the sense. Source: A. Applied. Now "can be tied again".
2. `notes.pos-held`, `notes.stop`, `translators[2]`: "each" firm line is held, but line three runs. Source: both. Applied in three places.
3. `notes.daxu`: hexagram 9 was "Small Rearing"; its `name.en` is "Small Holding". Source: A. Applied.
4. `judgment.gloss`, `lines[0,2,3,4,5].gloss`: 13 characters had no gloss; 豶 had the sense of the compound. Source: both. Applied.
5. `notes.daily`: "The text given here prints" is pipeline talk; "It" was unclear. Source: A. Applied. The note also says that Legge has no word for 吉.
6. `lines[1].gloss`, `lines[5].gloss`, notes: 說 (tuō) and 何 (hè) had no reading. Source: B. Applied.
7. `lines[4].comment`, `chars.豶`: "do no harm" was a fact; it is a reading. Source: B. Applied. Now "In the usual reading".
8. `judgment`, `image`, `lines[5]`: 利貞, 君子, 亨 had no first-use notes. Source: B. Applied. Three new notes: `li-zhen`, `junzi`, `heng`.
9. `chars.衢`: 衢 is not the last word of the line. Source: B. Applied. Now "the last image".
10. `notes.daxu`: "the yoked bull" is wrong for 牿. Source: own. Applied.

## 27 頤 The Jaws

1. `judgment.rendering`, 自求口實: the rendering made 口 the seeker and split 口實. Source: both. Applied. Now "seeking for oneself what fills the mouth." The note states the grammar.
2. `notes.accord`, `notes.pos-split`: line three does not end in 凶. Source: both. Applied. Now "carry".
3. `notes.legge-nourish`: 觀頤，自求口實 has six characters, not seven. Source: both. Applied.
4. `lines[4].rendering`, 不可涉大川: "cannot be crossed" reads as impossible. Source: A. Applied. Now "is not to be crossed". One note, one comment, and one lens agree.
5. `lines[2].rendering`, 拂頤: "Jaws against the grain" dropped the verb of lines two and five. Source: A. Applied. Now "Brushing against the jaws."
6. `lines[1–5].gloss`: 12 characters had no gloss. Source: both. Applied.
7. `notes.accord`, `notes.tiger`, `lines[3].comment`: the giving and taking scheme had no attribution. Source: both. Applied. Each place now says "the traditional reading".
8. `notes.ten-years`, 十年勿用: "not a count" and "however long" removed the stated term. Source: B. Applied.
9. `lenses.ground`: a feeding order for the Western Zhou had no source. Source: B. Applied. The lens now makes a general statement and marks the reading.
10. `translators[0]`, `lenses.flow`: 觀頤 can be a command; "fills completely" is wrong for hexagram 28. Source: B. Applied.
11. `lines[0].rendering`, 朵頤: "at work" weakens 朵. Source: A. Rejected. The note gives the old gloss "to move". The rendering follows it.
12. `image.rendering`: "the Jaws" has a small "t". Source: A. Rejected. The article is not at the start of the sentence.
13. `lenses.ground`: "They show" had no clear noun. Source: own. Applied. Now "The lines show".

## 28 大過 Great Exceeding

1. `lines[2].comment`: line three does not rest on line one; its partner is the top line. Source: A. Applied.
2. `lenses.relating`, `notes.two-marriages`: "declines to judge" hides the two verdicts (无不利; 无咎无譽). Source: B. Applied. The Zhouyi ranks by verdict. The Small Image adds shame.
3. `translators[2]`: the explanation was not Wang Bi's. Source: B. Applied. The entry now gives his contrast: firm in an open place, firm in a firm place. Wang Bi is not in `sources/`; the editor checked this from the received commentary.
4. `judgment.gloss`, `lines[0,1,3,4,5].gloss`: 13 characters had no gloss. Source: both. Applied.
5. `lines[0].rendering`, 藉用白茅: 用 was absent. Source: both. Applied. Now "A mat laid under, using white grass."
6. `moment`, `lenses.inner`: "must move, and soon" and "It says go" go past 利有攸往. Source: both. Applied.
7. `notes.poplar`, `lines[4].comment`: "wrong season" and "last sap" are not in the text. Source: B. Applied.
8. `notes.legge-weak`: "the beam is not weak" excluded the 彖 with no evidence. Source: B. Applied. The note now puts the weakness at the two ends (本末).
9. `notes.parallel`, `chars.藉`: 无咎无譽 is not a double negative; the middle lines have no bronzes. Source: B. Applied.
10. `lines[5].rendering`, 滅頂: "the water" was an addition and "the crown" was unclear. Source: A. Applied. Now "the crown of the head goes under".

## Recurring patterns

- Missing glosses. 111 of 456 characters had no gloss. Common words (无, 有, 利, 之) were the usual gaps. All are now present.
- Etymology in place of sense. 眚 was "a film on the eye" in three lines. The root of a word belongs in a note.
- Commentary inside the line. Examples: "from outside" for 災, "for" in 不耕穫, the giving and taking scheme in 27.
- The frame over the text. Three notes said that the text does not rank (23, 28) or that the work does not stop (25). The Chinese ranks, or leaves the question open.
- Dropped small words. 於 (22.5), 其 (24), 用 (28.1), 安 (23 Image), 自 (27).
- Counts and positions from memory. Character counts, "ends in", and line partners were wrong in six notes.
- Cross-file names. Three notes used a name that differs from the target `name.en` (43, 25, 9).
- First-use notes. 亨 had no note in four files.

## Best and worst file

Best: 21. Its renderings needed one new mark and no change of sense. 28 is close; its problems were in notes.

Worst: 25. It had a frame reading in line two, the 眚 rendering in two places, a syntax error in the Image, and 23 missing glosses.
