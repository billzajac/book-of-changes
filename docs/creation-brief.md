# Creation Brief: one hexagram file

Read `docs/translation-style.md` first. It is binding. This brief gives the
file shape and the steps.

## Inputs

- `sources/zhouyi.json`: the Chinese for hexagram N (index N−1): `judgment`,
  `image` (大象), `lines[]` (`label`, `zh`, `xiang` = 小象), `tuan`, `wenyan`.
- `sources/legge.json`: Legge 1882. Entries with `"ocr": true` come from a
  scan and may hold OCR errors. Never copy Legge into a rendering.
- `app/data/lexicon.json`: pinyin and Unihan senses for every character.
- `sources/shuowen.txt`: the Shuowen Jiezi. Quote only what is in it.
- `app/data/translators.json`: the translator profiles for `translators`.

## Output: `app/data/hexagrams/NN.json` (NN = two digits)

```json
{
  "n": 2,
  "name": { "zh": "坤", "py": "kūn", "en": "Earth Yielding", "literal": "earth; the yielding" },
  "title": "Frost Underfoot, Ice to Come",
  "moment": "One sentence, 12–30 words: the time this hexagram names, as a process.",
  "judgment": {
    "zh": "<exactly sources judgment>",
    "gloss": { "0": "occurrence sense of the character at this code-point offset" },
    "rendering": ["Short line with a [[marked phrase|note-id]].", "", "Another stanza."]
  },
  "image": {
    "zh": "<exactly sources image>",
    "rendering": ["..."]
  },
  "lines": [
    {
      "label": "初六",
      "zh": "<exactly sources lines[0].zh>",
      "gloss": { "0": "..." },
      "rendering": ["Treading on [[frost|frost]]:", "hard ice is coming."],
      "comment": "40–90 words: the line in its place and its moment, our voice."
    }
  ],
  "notes": {
    "frost": { "kind": "image", "title": "Frost Underfoot", "body": "40–180 words…", "src": ["optional source names"] }
  },
  "lenses": { "ground": "…", "flow": "…", "inner": "…", "relating": "…", "body": "…", "practice": "…" },
  "translators": [
    { "who": "legge", "on": "履霜，堅冰至", "body": "40–120 words in our own words; may quote Legge." }
  ],
  "questions": [
    { "id": "small-signs", "claim": "…", "prompts": ["…", "…", "…"] }
  ],
  "chars": {
    "霜": { "senses": ["frost", "hoarfrost; white hair (later)"], "parts": [{ "c": "雨", "m": "rain, weather" }, { "c": "相", "m": "sound" }], "story": "40–120 words.", "shuowen": "<copied exactly from sources/shuowen.txt>", "shuowenEn": "our translation" }
  }
}
```

Rules the checker enforces (`node scripts/check-content.mjs`):

- `lines` has 6 entries (7 for hexagrams 1 and 2: the 用九 / 用六 line), with
  `label` and `zh` exactly as in the source, in order.
- `judgment.zh` and `image.zh` exactly as in the source.
- Every `[[text|id]]` points at a note in `notes`; every note is used at least
  once (in a rendering, a comment, a lens, or another note).
- Note `kind` is one of: etymology, gap, history, wordplay, variant, wings,
  legge, translators, position, image, pair, practice.
- At least one `pair` note. 2–4 `translators` entries with known `who`.
  2–3 `questions`, each with 3–5 prompts. At least 4 lenses.
- `gloss` keys are code-point offsets that land on a Han character.
- A `shuowen` value must appear in `sources/shuowen.txt`.
- Banned words in renderings (unless a note names them): "superior man",
  "good fortune", "misfortune", "evil", "perseverance", "furthers", "God",
  "sin", "destiny", "fate".

## Steps

1. Read the Chinese for the hexagram, with lexicon senses for each character.
2. Read Legge's text for it, and the 彖 and 小象 lines, as checks.
3. Draft the renderings with the term table (style guide §5).
4. Write notes, lenses, translators, questions, chars.
5. Run `node scripts/check-content.mjs NN` until it passes. Fix, do not
   weaken. Then run it for all your files.
6. Report: which pairs you found, which readings you were unsure of, and any
   line where the term table did not fit.

## Volume

Per hexagram: 10–22 marked phrases, 14–26 notes, 4–6 lenses, 2–4
translators, 2–3 questions, 2–6 chars. Quality over count.
