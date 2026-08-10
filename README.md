# WordRush v1.6 — Sentence-guaranteed sense learning

WordRush is an iPhone-first PWA for stage-based English vocabulary learning.

## What changed in v1.6

- Every displayed meaning now **always** has an English sentence and Turkish counterpart.
- The feedback screen shows a safe local sentence immediately; higher-quality curated/Tatoeba/dictionary examples can replace it when available.
- No meaning card is ever left with “no example found”.
- Curated polysemous words continue rotating through different tense/grammar examples.

## Sense-aware foundation from v1.5

- Words are no longer treated as having one Turkish translation only.
- A word can expose up to 3 common senses with part-of-speech information.
- High-frequency polysemous words have a hand-checked local sense pack.
- Other words are enriched from the FreeDict English→Turkish lexicon through the Kosh REST endpoint when available.
- EN→TR questions use the primary/general meaning so a bare English word is not made artificially ambiguous.
- TR→EN questions rotate through alternate senses, prioritizing senses the learner has not recalled yet.
- Word mastery now also requires coverage of the common senses discovered for that word.
- After every answer, the feedback screen shows each common meaning separately.
- Each displayed sense tries to get its own English example sentence and Turkish translation.
- Tatoeba examples are accepted for a sense only when the Turkish translation overlaps that sense; otherwise the app avoids showing a potentially wrong context.
- Curated ambiguous words rotate among different tense/grammar examples.
- If a reliable sense-aligned example cannot be found, WordRush explicitly skips it rather than inventing a misleading sentence.

## Learning flow

- Stage size: 50 words.
- CEFR level order is not used for sequencing; stage words are mixed.
- A word returns multiple times with spaced gaps.
- Mastery requires EN→TR, TR→EN, spaced recall, and coverage of known common senses.
- In later stages, current-stage words are mixed with weak words and older-stage reviews.

## Data sources

- English study pool: Oxford-oriented community word list already used by the previous WordRush build.
- Turkish sense enrichment: FreeDict English→Turkish via Kosh, with local curated overrides for high-risk polysemous words.
- Context sentences: sense-matched Tatoeba sentences when a Turkish translation can be aligned confidently.
- Additional English examples: Free Dictionary API only when part-of-speech mapping is unambiguous.

The app deliberately does not copy Oxford dictionary definitions.

## Local run

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

Open `http://127.0.0.1:8080`.

## GitHub Pages

Publish the folder contents at the repository root. The PWA service worker is versioned as v1.6 and removes older static caches on activation.
