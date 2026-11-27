### Ranked Findings

#### Critical

1. **Stale/false "missing text" notes, omitted rendering, and unglossed characters after `sources/zhouyi.json` was repaired**
   - **Files & fields**:
     - [29.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L12-L26), [`notes.xi-kan`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L163-L170), [`lines[3]`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L96-L108), [`notes.wine-window`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L233-L240), [`lines[4]`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L112-L127), [`notes.level`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L257-L264)
     - [52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L79-L93), [`notes.spine`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L202-L206), [`notes.smoke-heart`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L207-L211), [`lines[4]`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L109-L124), [`notes.jaws`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L217-L224)
     - [64.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/64.json#L88-L102), [`notes.da-guo`](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/64.json#L213-L217)
   - **Problem (verified against `sources/zhouyi.json`)**: All seven notes falsely claim "our source file/text lacks" characters that are **present** in both `sources/zhouyi.json` and each file's `zh` field (`習坎` in 29.J; `樽酒簋貳，用缶，納約自牖` in 29.4; `祗` in 29.5; `列` and `薰` in 52.3; `序` in 52.5; `國` in 64.4). Consequences:
     - `29.json` `judgment.rendering` **drops `習坎`** entirely (starts at `"There is trust."`) and leaves `0:習`, `1:坎` unglossed.
     - `29.json` `lines[3].gloss` leaves 13 of 16 characters unglossed (only indices `13–15` exist).
     - `29.json` `lines[4].rendering` and `gloss` omit `祗` (index `4`), and `notes.level` titles the line `坎不盈，既平`.
     - `52.json` leaves `4:列`, `9:薰` (line 3) and `6:序` (line 5) unglossed; `64.json` leaves `18:國` (line 4) unglossed.
   - **Proposed fix**: Remove the false source-gap claims from all 7 notes; add `"[[Pit upon Pit|xi-kan]]."` to `29.json` `judgment.rendering`; render `祗` in `29.json` line 5 (e.g., `"just now level"` / `"reaches level"`, noting the `祗`/`禔`/`抵` reading debate); populate the missing `gloss` entries in `29.json`, `52.json`, and `64.json`.

---

#### Major

2. **Wrong pronunciation for hexagram 52 `艮`: `"gěn"` instead of `"gèn"`**
   - **File & field**: [52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L3-L8), `name.py`
   - **Problem (verified against `app/data/lexicon.json`)**: `"py": "gěn"` (3rd tone, colloquial Northern adjective "tough/blunt") was copied from the first element of Unihan's `['gěn', 'gèn', 'hén']`. The hexagram and trigram name `艮` is universally **gèn** (4th tone, 去聲). Violates [translation-style.md §2.5](file:///Users/billyz/code/book-of-changes/docs/translation-style.md#L39-L40).
   - **Proposed fix**: Change `"py"` to `"gèn"`.

3. **Grammatically impossible rendering of `維心亨` in Hexagram 29**
   - **File & field**: [29.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L12-L25), `judgment.rendering` & `notes.wei-xin` (L176–183)
   - **Problem**: `維心亨` is rendered `"[[Tied to the heart|wei-xin]]: flowing through."` In Western Zhou Chinese, clause-initial `維` (= 惟) before a noun is the copula/focus particle (*"it is the heart [that] flows through"* / *"only in the heart, flowing through"*). Even if forced into its verbal etymon "to tie/bind", `維心` is verb–object (*"binding the heart"*), **not** passive-locative *"tied to the heart"* (which would require `維于心`).
   - **Proposed fix**: Render `"[[Only the heart|wei-xin]] flows through."` or `"[[In the heart alone|wei-xin]]: flowing through."` and keep the `維` = chariot-canopy cord etymology in `notes.wei-xin`.

4. **Non-dual/Buddhist frame distorts `不獲其身` and `不見其人` in Hexagram 52**
   - **File & field**: [52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L12-L32), `judgment.rendering`, `moment` (L10), `notes.no-body` (L154–158), `notes.no-person` (L159–163)
   - **Problem**:
     - `不獲其身` is rendered `"the body is not grasped"`. `獲` is a hunting/acquisition verb ("catch, obtain, find", as the file's own gloss L18 states). `"grasped"` imports Buddhist/Advaita *upādāna* ("grasping a self", echoed in `moment` L10 `"the grasping of a self loosens"` and `lenses.inner` L259 `"not grasped as mine"`).
     - `行其庭，不見其人` is rendered `"Walking in the courtyard: the people are not seen."` Pluralizing `其人` to `"the people"` breaks the strict parallelism with `其背` / `其身` / `其庭` (`其人` = "its person / the person [there] / the owner") to set up the modern mindfulness exercise in `lenses.practice` (L262: walking through a busy street/office).
   - **Proposed fix**: Render `"Stilling at the back: / the body is not caught [or: found]. / Walking in the courtyard: / the person is not seen."` Put the Song/Buddhist "forgetting self" reading strictly in `notes` and `lenses.inner`.

5. **Non-dual reluctance to rank distorts `不如` in Hexagram 63 line 5**
   - **File & field**: [63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L105-L121), `lines[4].rendering`
   - **Problem**: `東鄰殺牛，不如西鄰之禴祭，實受其福` is rendered `"This is not like the neighbor to the west, with the spare offering, who truly receives the blessing."` In Classical Chinese `X 不如 Y` is an explicit comparative ranking (**"X does not match / is not as good as Y"**), not mere dissimilarity (`"not like"`). Softening it flattens the text's direct contrast.
   - **Proposed fix**: `"The neighbor to the east kills an ox; / it does not match the western neighbor's spare offering, / which truly receives the blessing."`

6. **Syntax break on `利` in Hexagram 2 Judgment**
   - **File & field**: [02.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/02.json#L12-L49), `judgment.rendering` (L45–46)
   - **Problem**: `利西南得朋，東北喪朋。` is rendered `"Fitting. Southwest: companions gained. / Northeast: companions lost."` Setting `"Fitting."` as a standalone one-word sentence violates Classical Chinese syntax (`利` requires a complement — here `西南得朋`). Even on the variant punctuation `先迷後得主利。` (mentioned in `notes.xian-hou`), `zh` punctuates `主。利西南得朋`, so `利` governs `西南得朋`.
   - **Proposed fix**: `"Fitting in the southwest: companions gained. / Northeast: companions lost."`

7. **Mistranslation of `否之匪人` and non-dual distortion of `不利君子貞` in Hexagram 12**
   - **File & field**: [12.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/12.json#L12-L32), `judgment.rendering` (L29–30), `lenses.inner` (L273)
   - **Problem**:
     - `否之匪人` is rendered `"No Passage: not for people."` `匪` (= `非`) is a negative copula ("not / non-"), never a beneficiary preposition `"for"`. None of the three philological readings cited in `notes.feiren` (L167) yields `"not for people"`.
     - `不利君子貞` is rendered `"Not fitting for the cultivated one to hold steady."` Structurally `君子貞` is a noun phrase parallel to `牝馬之貞` (02.J) and `女貞` (37.J): "the noble's divination" / "the cultivated one's steadiness". Making `貞` an infinitive creates a forced contradiction with line 1 (`貞吉`) and leads `lenses.inner` (L273) to invent a psychological rule (*"push harder, to hold steady in the old way. The judgment says that this does not fit"*) that the Chinese lacks.
   - **Proposed fix**: Render `"No Passage—not the right people."` (or `"not of human making"`, matching `notes.feiren`) and `"Not fitting: the cultivated one's steadiness."`

8. **Added imperative and unsupported `"trunk"` in `繫于苞桑` (Hexagram 12 line 5)**
   - **File & field**: [12.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/12.json#L116-L134), `lines[4].rendering` (L133) & `gloss` (L117–128)
   - **Problem**: `繫于苞桑` is stative/passive ("tied/anchored to the bushy mulberry"), not an imperative `"Tie it to the mulberry trunk."` This violates [translation-style.md §4.6](file:///Users/billyz/code/book-of-changes/docs/translation-style.md#L81-L82) ("No added commands") and §4.2 (adds object `"it"`). Also `苞` (index `14`, meaning "bushy / clustered clump") is omitted from `gloss` and silently replaced by `"trunk"`.
   - **Proposed fix**: `"Tied to the bushy mulberry."` and add `"14": "bushy, clustered; (also) sprout"` to `gloss`.

9. **Hybridized/contradictory translation of `包荒。用馮河` and `得尚于中行` (Hexagram 11 line 2)**
   - **File & field**: [11.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/11.json#L60-L83), `lines[1].rendering` (L78–82)
   - **Problem**: Line 2 renders `包荒` via the Song moral reading (`"Holding the wild land within."`) and then renders `用馮河` via the Bronze Age gourd-float syntax (`"Use this to wade the River."`) — making `"this"` refer nonsensically to "holding the wild land within." In early Chinese `用` before a verb often functions as "thereby / in order to", or refers specifically to `匏洿` (a hollow gourd float). Additionally, `得尚于中行` → `"Honor comes on the middle road."` drops `得` ("obtain/attain") and ignores the major traditional gloss `尚` = `配` ("match/pair with").
   - **Proposed fix**: Render `"Holding the wild land within; / wading the River on foot."` (or commit cleanly to the gourd-float reading and note the other), and `"Attaining a match on the middle road."` (with a `gap` note on `尚` and `中行`).

10. **Rendering–comment contradiction in `不拯其隨` (Hexagram 52 line 2)**
    - **File & field**: [52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L63-L76), `lines[1].rendering` (L73) & `comment` (L76)
    - **Problem**: `不拯其隨` is rendered `"What it follows is not lifted."`, while `comment` explains `"the calf cannot hold that part back."` `拯` means "rescue / check / pull up" (not literally lifting the thigh), so `"is not lifted"` is opaque and contradicts the comment.
    - **Proposed fix**: Render `"What it follows cannot be rescued."` (or `"checked"`), matching `gloss` L66 and `notes.follow`.

11. **Traditional/Simplified character confusion (`發` vs `髮`) in Mawangdui variant claim**
    - **File & field**: [63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L186), `notes.screen`
    - **Problem**: Claims `"the Mawangdui silk manuscript is reported to read 發, 'hair'."` In Traditional Chinese (used throughout the repo), **`發`** means "to launch/send out"; "hair" is **`髮`** (merged only in Simplified `发`). Moreover, the Mawangdui silk graph at 63.2 is actually **`犮`** (interpreted by scholars via loan as `髮`/`髴` hairpiece or `紱` ribbon/curtain).
    - **Proposed fix**: State that Mawangdui is reported to write `犮`, read by some scholars as `髮` ("hair") or `髴` ("hairpiece") or `紱` ("sash/curtain").

12. **Historical overstatement on `天` ("no will") driven by the non-dual frame**
    - **File & field**: [01.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/01.json#L200), `notes.tian`
    - **Problem**: Immediately after noting that Zhou kings attributed the mandate to rule (`天命`) to `天`, the note asserts: `"It has no will apart from the turning of the seasons."` In Western Zhou bronze inscriptions, *Shangshu*, and *Shijing*, `天` explicitly exercises will, moral scrutiny, favor, and anger. The naturalistic "no will" `天` is a Warring States development (e.g., Xunzi / Daoist texts), not a fact about Western Zhou `天`.
    - **Proposed fix**: Revise to: `"In Western Zhou royal texts 天 grants and withdraws the mandate; later naturalistic thinkers (and the Great Image here) treat it as the regular turning of the sky, without a personal ruler's will."`

---

#### Minor

13. **Inaccurate cross-hexagram claim on `元亨利貞` in Hexagram 1**
    - **File & field**: [01.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/01.json#L327), `translators[0]` (`legge`)
    - **Problem (verified against `sources/zhouyi.json`)**: Claims `元亨利貞` `"opens five other hexagrams that have no link to the sky."` In `sources/zhouyi.json`, the formula occurs in 5 other hexagrams (`3, 17, 19, 25, 49`), **not** all opening them: in Hexagram 49 (`革`) it is mid-judgment (`已日乃孚，元亨。利貞。悔亡。`), so it opens only **four** other hexagrams. Also Hexagram 25 (`無妄`) has `乾` (Sky) as its upper trigram, contradicting `"no link to the sky"`.
    - **Proposed fix**: Change to `"recurs in five other hexagrams (opening four of them), most of which have no link to the sky."`

14. **Misleading line-verdict count in Hexagram 12**
    - **File & field**: [12.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/12.json#L267), `notes.pair-pi-tai`
    - **Problem (verified against `sources/zhouyi.json`)**: `"Three of the six say 吉 and three say 亨 or 无咎; none says 凶."` Lines 1 and 2 contain **both** `吉` and `亨`; line 4 has `无咎`; line 5 has `吉`; lines 3 (`包羞`) and 6 (`傾否，先否後喜`) have none of them. Counting lines 1–2 twice makes it read as if all 6 lines split 3+3.
    - **Proposed fix**: `"Three of the six say 吉 (two of them with 亨), one says 无咎, and none says 凶."`

15. **Compound glosses attached only to the first character in Hexagrams 63 and 64**
    - **File & fields**: [63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L73-L79) (`0:高`, `3:鬼`, `13:勿`), [63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L90-L96) (`5:終`), [64.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/64.json#L90-L96) (`9:鬼`)
    - **Problem**: Multi-character compounds (`高宗`, `鬼方`, `勿用`, `終日`) are glossed on their first character index only, leaving `1:宗`, `4:方`, `14:用`, `6:日`, `10:方` unglossed and assigning compound meanings to single characters (`勿` → `"do not use"` instead of `"do not"`). Inconsistent with `01.json` and `02.json`, which gloss each character individually.
    - **Proposed fix**: Gloss each character at its own index (e.g., `13: "do not"`, `14: "to use"`).

16. **Unsupported gloss for `禴` ("vegetables and grain") in Hexagram 63**
    - **File & field**: [63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L222), `notes.two-neighbors`
    - **Problem**: Describes `禴` as `"a sparse seasonal offering of vegetables and grain"`. Classical sources define `禴`/`礿` as the spring (*Liji*) or summer (*Zhouli*, *Shuowen* `夏祭也`) ancestral sacrifice, characterized as simple/thin (`薄祭`, relying on music/seasonal produce rather than lavish slaughter), not specifically `"vegetables and grain"`.
    - **Proposed fix**: Describe `禴` as `"the thin seasonal (spring or summer) ancestral offering, without lavish animal slaughter."`

17. **`用缶` mistranslated as `"in plain clay"` in Hexagram 29 line 4**
    - **File & field**: [29.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L97-L108), `lines[3].rendering` (L104–105)
    - **Problem**: `樽酒簋貳，用缶` is rendered `"A flask of wine, a bowl of grain beside it, in plain clay."` A `缶` is a specific earthenware pot/jar, not a material modifier ("made of clay") applied to the `樽` and `簋`.
    - **Proposed fix**: `"A flask of wine, a second bowl of grain, / using a clay pot."`

18. **Passive + `"and"` flattens `有孚失是` in Hexagram 64 line 6**
    - **File & field**: [64.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/64.json#L123-L138), `lines[5].rendering` (L137)
    - **Problem**: `有孚失是` is rendered `"There is trust, and this is lost."` `失是` is active verb–object ("loses this / loses what is right"); adding `"and"` + passive obscures the causal/ironic tension that excess trust/ease in drinking causes loss of measure.
    - **Proposed fix**: `"Trusting, losing this."` or `"There is trust; losing what is right."`

19. **Hexagram name inserted into `judgment.rendering` when absent from `judgment.zh`**
    - **File & field**: [11.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/11.json#L12-L25), `judgment.rendering` (L22)
    - **Problem**: `judgment.zh` is `小往大來，吉亨。` (no `泰`), yet `rendering` prepends `"[[Open Passage|name-tai]]."`. Inconsistent with `01.json`, `02.json`, `63.json`, `64.json`.
    - **Proposed fix**: Remove line 22 and link `name-tai` from `image.rendering` (where `泰` actually appears in `zh`).

20. **Internal OCR/pipeline flaws exposed in user-facing Legge notes**
    - **File & fields**: [63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L258) (`notes.legge-brackets`), [64.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/64.json#L254) (`notes.legge-young-fox`)
    - **Problem (verified against `sources/legge.json`)**: Both notes end with `"The scan of his judgment text is cut short in our source"` / `"The scan of Legge's text for the top line is damaged in our source"`. While factually true of `sources/legge.json` (which also truncates `52.J` and garbles `52.L6` without note), leaking raw scraper/OCR defects into reader-facing notes degrades the translation apparatus.
    - **Proposed fix**: Fix `sources/legge.json` from the clean 1882 SBE vol. 16 text and remove those sentences.

---

#### Nit

21. **Subtle Shuowen mistranslation of `目相匕` in Hexagram 52**
    - **File & field**: [52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L335-L336), `chars.艮.shuowenEn`
    - **Problem (verified against `sources/shuowen.txt` L10903, L10919)**: `匕目，猶目相匕，不相下也` is translated `'"Figure and eye" is like eyes that are set against each other...'` In *Shuowen* `匕部`, `匕` is defined `相與比敘也` ("to compare/match side by side"); `目相匕` uses `匕` verbally (= `比`, "eyes vying/measuring against each other").
    - **Proposed fix**: `'"Comparing eyes" is like eyes measuring against each other, neither giving way.'`

22. **Minor inconsistencies in Shuowen radical names, note `kind`, and style-guide terminology**
    - [29.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L212) (`notes.xian`) and [52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L199) (`notes.waist`) cite `阜部`, whereas `sources/shuowen.txt` uses `𨸏部` (as `11.json` does).
    - [12.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/12.json#L249) tags `notes.mulberry` as `"kind": "variant"` even though it discusses no textual variant (only two glosses of `苞`); should be `"gap"` or `"image"`.
    - [29.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json#L109) (`lines[3].comment`) renders `柔` as `"yielding"` instead of the binding `"open"` (`translation-style.md §4.3`).
    - [12.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/12.json#L40) (`image.rendering`) and [11.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/11.json#L178) use `"can not"` (two words) and `"pay"` for `祿` (official stipend/emolument).

---

### Where the Non-Dual Frame Distorts the Chinese (Summary)

The non-dual approach generally works well on process/divinatory lines (especially `01`, `02`, `63.1–4`, `64.1–5`) and cleanly keeps the Zhouyi and Ten Wings apart. It **distorts** the Chinese in four recurring ways:
1. **Smuggling Buddhist/Advaita non-grasping into concrete verbs**: `不獲其身` → `"the body is not grasped"` ([52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json#L28)), turning a hunting/finding verb into mindfulness terminology.
2. **Flattening explicit rankings in the Zhouyi**: `不如` → `"not like"` ([63.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/63.json#L119)) avoids a value comparison the Chinese explicitly asserts.
3. **Erasing historical/theistic agency**: `notes.tian` ([01.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/01.json#L200)) denies that Western Zhou `天` had will; `notes.not-fitting` / `lenses.inner` ([12.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/12.json#L273)) turns a divinatory/political phrase (`不利君子貞`) into non-dual advice against "pushing harder."
4. **Forcing uniform `貞` = `"holding steady"` across nominal divinatory formulas**: works smoothly in `01.J` and `02.J` (`"the mare's steadiness"`), but strains `12.J` (`不利君子貞`) into an awkward verbal clause.

---

### Best and Worst Rendering in the Set

- **Best**: **[01.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/01.json)** (`乾`, *Sky Moving*). Every line rendering stays terse, subject-free, and faithful to the Chinese grammar and imagery (`或躍在淵` → `"Perhaps a leap, in the deep."`, `見羣龍无首，吉` → `"A flock of dragons appears, none the head. In accord."`); all glosses align character-by-character; Shuowen quotes are verbatim against `sources/shuowen.txt`; and the non-dual frame clarifies rather than bends the text. (Only two minor note fixes needed: #12 and #13.)
- **Worst**: **[29.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/29.json)** (`坎`, *The Pit*). Drops `習坎` from the judgment rendering; mistranslates `維心亨` as `"Tied to the heart: flowing through"`; leaves 13 characters of line 4 and `祗` in line 5 unglossed; mistranslates `用缶` as `"in plain clay"`; and contains three notes directly contradicting its own `zh` text. (Runner-up worst for frame distortion and pinyin error: **[52.json](file:///Users/billyz/code/book-of-changes/app/data/hexagrams/52.json)**.)

