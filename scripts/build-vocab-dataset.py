#!/usr/bin/env python3
"""Build 5,400+ CSAT (수능 고난도·다의어) & TOEIC (850~990) vocabulary dataset.

Combines:
- Exam word lists (TSL, BSL, NAWL, SAT, TOEFL, IELTS, GRE, CEFR B1-upper/B2/C1/C2)
  with strict elementary A1/A2 exclusion (except trap polysemous exam words).
- Korean Wiktionary (`ko-extract.jsonl.gz`) + curated trap polysemy + WordNet POS
  for accurate multi-POS polysemous Korean definitions.
- `open-dict-data/ipa-dict` (`en_US.txt`) + Wiktionary for US IPA.
- `lemon-mint/korean_parallel_sentences_v1.1` (MIT, 492k aligned sentences)
  for clean English example sentences + Korean translations.
- 3-tier Collocations (Curated CSAT/TOEIC collocations + Wiktionary bilingual
  phrases/preposition markers + Corpus high-PMI grammatical & lexical collocations).

Output:
    public/data/vocab.json
"""

from __future__ import annotations

import gzip
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

import nltk
import pyarrow.parquet as pq
from nltk.corpus import wordnet as wn

from curated_exam_enrichment import (
    CURATED_COLLOCATIONS,
    CURATED_POLYSEMY,
    TRAP_POLYSEMY_WORDS,
)

ROOT = Path(__file__).resolve().parent.parent
PROBE_DIR = Path("/tmp/vocab_probe")
OUTPUT_PATH = ROOT / "public" / "data" / "vocab.json"
TARGET_COUNT = 5400

# Ensure WordNet is available
try:
    wn.synsets("account")
except LookupError:
    nltk.download("wordnet", quiet=True)
    nltk.download("omw-1.4", quiet=True)

BASIC_STOP_WORDS = {
    "about", "above", "across", "after", "again", "against", "almost", "alone",
    "along", "already", "also", "although", "always", "among", "another", "anyone",
    "anything", "anywhere", "around", "away", "baby", "back", "ball", "banana",
    "bath", "beach", "because", "become", "bedroom", "beer", "before", "begin",
    "behind", "below", "beside", "best", "better", "between", "bicycle", "bird",
    "birthday", "black", "blue", "boat", "body", "book", "boot", "born", "both",
    "bottle", "bottom", "bowl", "bread", "breakfast", "brother", "brown", "build",
    "building", "busy", "butter", "cake", "call", "camera", "candy", "card",
    "careful", "carrot", "carry", "catch", "chair", "cheap", "cheese", "chicken",
    "child", "children", "chocolate", "church", "cinema", "city", "class",
    "classroom", "clean", "clever", "clock", "close", "clothes", "cloud", "cloudy",
    "coat", "coffee", "cold", "color", "colour", "come", "computer", "cook",
    "cookie", "cool", "corner", "country", "cousin", "cream", "cross", "cry",
    "cupboard", "cute", "daddy", "dance", "danger", "dangerous", "dark",
    "daughter", "dead", "dear", "december", "deep", "desk", "diary", "dictionary",
    "different", "dinner", "dirty", "dish", "doctor", "doll", "dollar", "door",
    "down", "downstairs", "dress", "drink", "driver", "duck", "each", "early",
    "earth", "east", "easy", "eight", "eighteen", "eighty", "eleven", "elephant",
    "else", "email", "empty", "english", "enjoy", "enough", "enter", "erasers",
    "evening", "every", "everybody", "everyone", "everything", "everywhere",
    "exam", "excited", "exciting", "Fathers", "family", "famous", "farm", "farmer",
    "fast", "father", "favorite", "february", "feel", "fifteen", "fifth", "fifty",
    "fill", "film", "find", "finger", "finish", "fire", "first", "fish", "five",
    "floor", "flower", "food", "foot", "football", "foreign", "forest", "forget",
    "fork", "forty", "four", "fourteen", "fourth", "free", "friday", "friend",
    "friendly", "frog", "from", "front", "fruit", "full", "funny", "game",
    "garden", "girl", "girlfriend", "give", "glass", "glove", "goat", "gold",
    "good", "goodbye", "grandfather", "grandma", "grandmother", "grandpa", "grape",
    "grass", "gray", "great", "green", "grey", "group", "grow", "guitar", "hair",
    "half", "hall", "hand", "happy", "hard", "hate", "have", "head", "health",
    "healthy", "hear", "heart", "heavy", "hello", "help", "here", "high", "hill",
    "history", "hobby", "holiday", "home", "homework", "honey", "hope", "horse",
    "hospital", "hotel", "hour", "house", "hundred", "hungry", "hurry", "husband",
    "ice", "idea", "inside", "internet", "into", "island", "jacket", "january",
    "jeans", "juice", "july", "jump", "june", "just", "keep", "kick", "kilogram",
    "kilometer", "kind", "king", "kiss", "kitchen", "kite", "knee", "knife",
    "know", " Korean", "lady", "lake", "lamp", "large", "last", "late", "later",
    "laugh", "lazy", "learn", "left", "lemon", "lesson", "library", "life",
    "light", "like", "lion", "list", "listen", "little", "live", "living", "long",
    "look", "lose", "loud", "love", "lovely", "luck", "lucky", "lunch", "machine",
    "magazine", "make", "mama", "many", "march", "market", "marry", "math",
    "maybe", "meal", "meat", "meet", "meeting", "member", "menu", "message",
    "meter", "middle", "milk", "million", "mind", "mine", "mirror", "miss",
    "mistake", "modern", "moment", "monday", "money", "monkey", "month", "moon",
    "more", "morning", "most", "mother", "mountain", "mouse", "mouth", "movie",
    "much", "museum", "music", "must", "myself", "name", "near", "neck", "need",
    "neighbor", "never", "news", "newspaper", "next", "nice", "night", "nine",
    "nineteen", "ninety", "nobody", "noise", "noisy", "none", "noon", "north",
    "nose", "notebook", "nothing", "november", "number", "nurse", "ocean",
    "october", "office", "often", "okay", "once", "only", "open", "orange",
    "other", "outside", "over", "page", "paint", "painting", "pair", "pants",
    "paper", "parent", "park", "part", "pass", "past", "pasta", "pear", "pencil",
    "people", "pepper", "perfect", "person", "phone", "photo", "piano", "pick",
    "picnic", "picture", "piece", "pilot", "pink", "pizza", "plan", "plane",
    "play", "player", "please", "pocket", "police", "polite", "poor", "popular",
    "pork", "potato", "pretty", "price", "problem", "pull", "purple", "push",
    "queen", "question", "quick", "quickly", "quiet", "rabbit", "radio", "rain",
    "rainy", "read", "ready", "real", "really", "remember", "repeat", "restaurant",
    "rice", "rich", "ride", "ring", "river", "road", "robot", "rock", "roof",
    "room", "rose", "round", "ruler", "safe", "salad", "salt", "same", "sand",
    "sandwich", "saturday", "save", "scarf", "school", "science", "scissors",
    "seat", "secret", "sell", "send", "september", "seven", "seventeen", "seventy",
    "sheep", "shirt", "shoe", "shop", "shopping", "short", "shoulder", "shout",
    "show", "shower", "shut", "sick", "side", "silver", "simple", "sing", "singer",
    "sister", "sixteen", "sixty", "size", "skate", "skirt", "sleep", "sleepy",
    "slow", "slowly", "small", "smart", "smell", "smile", "smoke", "snack",
    "snake", "snow", "snowy", "soap", "soccer", "sock", "sofa", "some", "somebody",
    "someone", "something", "sometimes", "somewhere", "song", "soon", "sorry",
    "soup", "south", "speak", "special", "spend", "spoon", "sport", "stairs",
    "star", "start", "stay", "steak", "stop", "story", "straight", "street",
    "strong", "student", "study", "subway", "sugar", "summer", "sunday", "sunny",
    "supermarket", "sure", "sweater", "sweet", "swim", "swimming", "take", "talk",
    "tall", "taxi", "teach", "teacher", "team", "teeth", "telephone", "television",
    "tell", "tennis", "test", "than", "thank", "that", "their", "them", "then",
    "there", "these", "they", "thick", "thin", "thing", "think", "third",
    "thirsty", "thirteen", "thirty", "this", "those", "thousand", "three",
    "through", "throw", "thursday", "ticket", "tiger", "time", "tired", "today",
    "together", "toilet", "tomato", "tomorrow", "tonight", "tooth", "town",
    "trainers", "travel", "tree", "trip", "trousers", "truck", "true", "tuesday",
    "twelve", "twenty", "twice", "umbrella", "uncle", "under", "understand",
    "until", "usually", "vacation", "vegetable", "very", "video", "village",
    "violin", "visit", "visitor", "wait", "waiter", "wake", "walk", "wall",
    "wallet", "want", "warm", "wash", "watch", "water", "weather", "wednesday",
    "week", "weekend", "welcome", "well", "west", "what", "when", "where",
    "which", "while", "white", "whole", "whose", "wide", "wife", "wind", "window",
    "windy", "wine", "winter", "wish", "with", "without", "woman", "women",
    "wonderful", "wood", "word", "world", "worry", "write", "writer", "wrong",
    "yard", "year", "yellow", "yesterday", "young", "your", "yourself", "zebra",
}
BASIC_STOP_WORDS = {w.lower() for w in BASIC_STOP_WORDS} - TRAP_POLYSEMY_WORDS

INFLECTION_STUB_RE = re.compile(
    r"(의\s*(과거|복수|단수|현재분사|과거분사|분사|비교급|최상급|명사형|동명사|부사형|형용사형|다른\s*표기|철자|약자|준말))|"
    r"(^(동사|명사|형용사)\s*[a-zA-Z-]+의\s)"
)

PREPOSITIONS = {
    "with", "to", "for", "from", "on", "in", "of", "into",
    "over", "against", "upon", "about", "at", "by", "under",
}

PREP_KO_HINT = {
    "with": "~과 함께 / ~에 대해",
    "to": "~에 / ~에게",
    "for": "~을 위해 / ~에 대해",
    "from": "~로부터 / ~에서",
    "on": "~에 대해 / ~에 기반해",
    "in": "~에 / ~에 있어",
    "of": "~의 / ~에 대해",
    "into": "~으로",
    "over": "~에 대해 / ~을 두고",
    "against": "~에 맞서 / ~에 대비해",
    "upon": "~에 / ~하자마자",
    "about": "~에 관해",
    "at": "~에",
    "by": "~에 의해",
    "under": "~하에",
}

POS_MAP = {
    "noun": "n.",
    "verb": "v.",
    "adj": "adj.",
    "adv": "adv.",
    "prep": "prep.",
    "conj": "conj.",
    "pron": "pron.",
    "n.": "n.",
    "v.": "v.",
    "adj.": "adj.",
    "adv.": "adv.",
}


def load_word_book(name: str) -> list[str]:
    p = PROBE_DIR / name
    if not p.exists():
        return []
    data = json.loads(p.read_text(encoding="utf-8"))
    out: list[str] = []
    for w in data.get("words", []):
        wl = w.strip().lower()
        if wl.isalpha() and wl.isascii() and 3 <= len(wl) <= 18:
            out.append(wl)
    return out


def load_ipa_dict() -> dict[str, str]:
    ipa_map: dict[str, str] = {}
    p = PROBE_DIR / "en_US.txt"
    if not p.exists():
        return ipa_map
    for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
        parts = line.split("\t")
        if len(parts) >= 2:
            w = parts[0].strip().lower()
            raw_ipa = parts[1].split(",")[0].strip()
            if w and raw_ipa and w not in ipa_map:
                if not raw_ipa.startswith("/"):
                    raw_ipa = f"/{raw_ipa.strip('[]')}/"
                ipa_map[w] = raw_ipa
    return ipa_map


def clean_korean_gloss(raw: str) -> tuple[str | None, str | None, list[str]]:
    """Clean a Korean Wiktionary gloss; returns (hint_pos, cleaned_gloss, preps)."""
    g = raw.strip()
    if not g or not re.search(r"[가-힣]", g):
        return None, None, []

    if INFLECTION_STUB_RE.search(g):
        return None, None, []

    if any(bad in g for bad in ["(속어)", "(비속어)", "(욕설)", "(고어)", "(옛말)", "성교", "음경", "질("]):
        return None, None, []

    # Extract «with» / «to» preposition governance hints before stripping
    preps: list[str] = []
    for m in re.findall(r"«([^»]+)»", g):
        for tok in re.split(r"[,/\s]+", m.lower()):
            if tok in PREPOSITIONS and tok not in preps:
                preps.append(tok)
    g = re.sub(r"«[^»]*»", "", g)

    # Detect explicit leading Korean POS marker
    hint_pos: str | None = None
    m_pos = re.match(r"^\((명사|타동사|자동사|동사|형용사|부사|전치사|접속사|타|자|명|형|부)\)\s*", g)
    if m_pos:
        tag = m_pos.group(1)
        if tag in ("명사", "명"):
            hint_pos = "n."
        elif tag in ("타동사", "자동사", "동사", "타", "자"):
            hint_pos = "v."
        elif tag in ("형용사", "형"):
            hint_pos = "adj."
        elif tag in ("부사", "부"):
            hint_pos = "adv."
        elif tag == "전치사":
            hint_pos = "prep."
        elif tag == "접속사":
            hint_pos = "conj."
        g = g[m_pos.end():]

    # Strip Hanja-only parentheticals like (計定) while keeping Korean domain notes like (법률), (회계)
    g = re.sub(r"\([\u4e00-\u9fff\u3400-\u4dbf·,\s]+\)", "", g)
    # Clean wiki noise & redundant punctuation
    g = re.sub(r"\s+", " ", g).strip(" .;:/")
    g = g.replace(" ;", ", ").replace(";", ", ")
    g = re.sub(r",\s*,+", ",", g).strip(" ,.")

    if len(g) < 1 or len(g) > 95 or not re.search(r"[가-힣]", g):
        return None, None, preps

    return hint_pos, g, preps


def infer_pos(word: str, wikt_pos: str, hint_pos: str | None, gloss: str) -> str:
    if hint_pos:
        return hint_pos
    if wikt_pos in POS_MAP:
        return POS_MAP[wikt_pos]

    synsets = wn.synsets(word)
    wn_pos_set = {s.pos() for s in synsets}  # 'n', 'v', 'a', 's', 'r'
    has_n = "n" in wn_pos_set
    has_v = "v" in wn_pos_set
    has_a = ("a" in wn_pos_set) or ("s" in wn_pos_set)
    has_r = "r" in wn_pos_set

    last_part = gloss.split(",")[-1].strip()
    last_part_clean = re.sub(r"\([^)]*\)", "", last_part).strip()

    # Adverb check
    if (word.endswith("ly") or has_r) and re.search(r"(하게|히|적으로|로|없이|스레|듯이)$", last_part_clean):
        return "adv."

    # Adjective check
    if re.search(r"(한|운|적인|있는|없는|쉬운|어려운|스러운|스런|된|진|같은|다운|빠른|느린|높은|낮은|큰|작은|많은|적은)$", last_part_clean):
        if has_a or not has_n:
            return "adj."

    # Verb check
    if last_part_clean.endswith("다"):
        # Stative adjectives sometimes end in ~하다 in Wiktionary (e.g. 복잡하다)
        if has_a and not has_v:
            return "adj."
        return "v."

    if has_n and not (has_v or has_a):
        return "n."
    if has_a and not (has_n or has_v):
        return "adj."
    if has_v and not (has_n or has_a):
        return "v."
    if word.endswith("ly") and has_r:
        return "adv."
    if re.search(r"(tion|sion|ment|ness|ity|ship|ance|ence|ism|ist|er|or)$", word) and has_n:
        return "n."
    if re.search(r"(ous|ive|al|ic|able|ible|ful|less|ant|ent)$", word) and has_a:
        return "adj."
    if re.search(r"(ize|ise|ate|ify)$", word) and has_v:
        return "v."

    return "n." if has_n else ("v." if has_v else ("adj." if has_a else ("adv." if has_r else "n.")))


def split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def main() -> int:
    print("1. Loading exam word lists...")
    a1 = set(load_word_book("cefr-a1.json"))
    a2 = set(load_word_book("cefr-a2.json"))
    b1 = load_word_book("cefr-b1.json")
    b2 = load_word_book("cefr-b2.json")
    c1 = load_word_book("cefr-c1.json")
    c2 = load_word_book("cefr-c2.json")
    tsl = load_word_book("tsl.json")
    bsl = load_word_book("bsl.json")
    nawl = load_word_book("nawl.json")
    sat = load_word_book("sat.json")
    toefl = load_word_book("toefl-new.json")
    ielts = load_word_book("ielts-new.json")
    gre = load_word_book("gre-new.json")
    coca8k = load_word_book("coca-8k.json")
    coca12k = load_word_book("coca-12k.json")

    tsl_set, bsl_set = set(tsl), set(bsl)
    nawl_set, sat_set, toefl_set, ielts_set, gre_set = (
        set(nawl), set(sat), set(toefl), set(ielts), set(gre)
    )
    b1_set, b2_set, c1_set, c2_set = set(b1), set(b2), set(c1), set(c2)

    exam_keep = tsl_set | bsl_set | nawl_set | sat_set | toefl_set | ielts_set | TRAP_POLYSEMY_WORDS
    elementary_exclude = ((a1 | a2) - exam_keep) | BASIC_STOP_WORDS

    # Score candidate priority so the top 5,400 words are the highest-yield CSAT & TOEIC vocabulary
    candidate_scores: dict[str, int] = defaultdict(int)
    for w in TRAP_POLYSEMY_WORDS:
        candidate_scores[w] += 130
    for w in tsl:
        candidate_scores[w] += 110
    for w in bsl:
        candidate_scores[w] += 95
    for w in nawl:
        candidate_scores[w] += 105
    for w in toefl:
        candidate_scores[w] += 90
    for w in sat:
        candidate_scores[w] += 85
    for w in ielts:
        candidate_scores[w] += 75
    for w in b2:
        candidate_scores[w] += 70
    for w in c1:
        candidate_scores[w] += 65
    for w in gre:
        candidate_scores[w] += 55
    for w in c2:
        candidate_scores[w] += 40
    for w in b1:
        if w not in elementary_exclude:
            candidate_scores[w] += 35
    for w in coca8k + coca12k:
        if w not in elementary_exclude:
            candidate_scores[w] += 15

    for bad in list(candidate_scores.keys()):
        if bad in elementary_exclude or len(bad) < 3 or not bad.isalpha():
            candidate_scores.pop(bad, None)

    print(f"   Candidate exam pool: {len(candidate_scores)} words")

    print("2. Loading US IPA dictionary...")
    ipa_map = load_ipa_dict()
    print(f"   Loaded {len(ipa_map)} US IPA entries")

    print("3. Parsing Korean Wiktionary (`ko-extract.jsonl.gz`)...")
    wikt_pos_defs: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    wikt_ipas: dict[str, str] = {}
    wikt_examples: dict[str, list[tuple[str, str]]] = defaultdict(list)
    wikt_collocs: dict[str, list[tuple[str, str]]] = defaultdict(list)
    wikt_preps: dict[str, list[str]] = defaultdict(list)

    with gzip.open(PROBE_DIR / "ko-extract.jsonl.gz", "rt", encoding="utf-8") as f:
        for line in f:
            d = json.loads(line)
            if d.get("lang_code") != "en":
                continue
            w = d.get("word", "").strip()
            if not w.islower() or w not in candidate_scores:
                continue

            raw_pos = d.get("pos", "unknown")
            for snd in d.get("sounds", []):
                ipa = snd.get("ipa")
                if ipa and w not in wikt_ipas:
                    ipa_clean = ipa.strip()
                    if not ipa_clean.startswith("/"):
                        ipa_clean = f"/{ipa_clean.strip('[]')}/"
                    wikt_ipas[w] = ipa_clean

            for s in d.get("senses", []):
                for g in s.get("glosses", []):
                    h_pos, cleaned, preps = clean_korean_gloss(g)
                    for pr in preps:
                        if pr not in wikt_preps[w]:
                            wikt_preps[w].append(pr)
                    if not cleaned:
                        continue
                    final_pos = infer_pos(w, raw_pos, h_pos, cleaned)
                    existing = wikt_pos_defs[w][final_pos]
                    if cleaned not in existing and len(existing) < 5:
                        existing.append(cleaned)

                # Check bilingual examples or short collocation phrases in Wiktionary
                for ex in s.get("examples", []):
                    txt = (ex.get("text") or "").strip()
                    tr = (ex.get("translation") or "").strip()
                    if not txt:
                        continue
                    # Sometimes Korean Wiktionary puts "English text 한국어 번역" together in txt
                    if not tr and re.search(r"[가-힣]", txt) and re.search(r"[a-zA-Z]", txt):
                        m_split = re.match(r"^([A-Za-z0-9 ,.'’\"?!;-]+?)\s+([가-힣].*)$", txt)
                        if m_split:
                            en_part = m_split.group(1).strip()
                            ko_part = m_split.group(2).strip(" .")
                            en_words = en_part.split()
                            if (
                                2 <= len(en_words) <= 4
                                and w in en_part.lower()
                                and len(ko_part) <= 28
                                and not any(ch in en_part for ch in "?!,\"")
                                and en_words[0].lower() not in {"i", "you", "he", "she", "we", "they", "it", "yes", "no", "this", "that"}
                                and "'" not in en_part
                                and "’" not in en_part
                            ):
                                clean_phr = " ".join(
                                    tok.lower() if tok.isupper() and len(tok) > 2 else tok
                                    for tok in en_part.strip(" .").split()
                                )
                                pair = (clean_phr, ko_part)
                                if pair not in wikt_collocs[w]:
                                    wikt_collocs[w].append(pair)
                            elif 6 <= len(en_words) <= 24 and en_part[0].isupper():
                                wikt_examples[w].append((en_part, ko_part))
                    elif tr and re.search(r"[가-힣]", tr):
                        en_words = txt.split()
                        if (
                            2 <= len(en_words) <= 4
                            and w in txt.lower()
                            and len(tr) <= 28
                            and not any(ch in txt for ch in "?!,\"")
                            and en_words[0].lower() not in {"i", "you", "he", "she", "we", "they", "it", "yes", "no", "this", "that"}
                            and "'" not in txt
                            and "’" not in txt
                        ):
                            clean_phr = " ".join(
                                tok.lower() if tok.isupper() and len(tok) > 2 else tok
                                for tok in txt.strip(" .").split()
                            )
                            pair = (clean_phr, tr.strip(" ."))
                            if pair not in wikt_collocs[w]:
                                wikt_collocs[w].append(pair)
                        elif 6 <= len(en_words) <= 24 and txt[0].isupper():
                            wikt_examples[w].append((txt, tr))

    # Apply curated polysemy overrides/merges so classic trap words have 100% textbook senses
    for w, groups in CURATED_POLYSEMY.items():
        if w not in candidate_scores:
            candidate_scores[w] = 200
        merged: dict[str, list[str]] = defaultdict(list)
        for grp in groups:
            pos = str(grp["pos"])
            for df in grp["defs"]:  # type: ignore[index]
                merged[pos].append(str(df))
        # Append any extra distinct Wiktionary POS senses not already covered
        for pos, defs in wikt_pos_defs.get(w, {}).items():
            if pos not in merged and len(merged) < 4:
                merged[pos] = defs[:3]
        wikt_pos_defs[w] = merged

    valid_words = [w for w in candidate_scores if wikt_pos_defs.get(w)]
    print(f"   Words with clean multi-POS Korean definitions: {len(valid_words)}")

    print("4. Mining aligned EN-KO example sentences & high-PMI collocations from 492k parallel corpus...")
    table = pq.read_table(PROBE_DIR / "lemon_parallel.parquet")
    en_list = table["english"].to_pylist()
    ko_list = table["korean"].to_pylist()

    valid_set = set(valid_words)
    # Build inflection-to-lemma lookup for valid words so inflected appearances match examples cleanly
    inflect_to_base: dict[str, str] = {}
    for w in valid_words:
        for form in (
            f"{w}s",
            f"{w}es",
            f"{w}ed",
            f"{w}d",
            f"{w}ing",
            (w[:-1] + "ies") if w.endswith("y") else "",
            (w[:-1] + "ied") if w.endswith("y") else "",
            (w[:-1] + "ing") if w.endswith("e") else "",
        ):
            if form and form not in valid_set and form not in inflect_to_base:
                inflect_to_base[form] = w

    corpus_examples: dict[str, list[tuple[int, str, str]]] = defaultdict(list)
    word_counts: Counter[str] = Counter()
    prep_follows: dict[str, Counter[str]] = defaultdict(Counter)
    noun_follows: dict[str, Counter[str]] = defaultdict(Counter)

    tok_re = re.compile(r"[A-Za-z]+")
    total_tokens = 0

    for en_raw, ko_raw in zip(en_list, ko_list):
        if not en_raw or not ko_raw:
            continue
        en_sents = split_sentences(en_raw)
        ko_sents = split_sentences(ko_raw)
        if len(en_sents) != len(ko_sents):
            pairs = [(en_raw.strip(), ko_raw.strip())] if len(en_sents) == 1 else []
        else:
            pairs = list(zip(en_sents, ko_sents))

        for en_s, ko_s in pairs:
            if not en_s or not ko_s:
                continue
            if not (35 <= len(en_s) <= 165) or not en_s[0].isupper() or en_s[-1] not in ".?!":
                continue
            if "http" in en_s or "[" in en_s or "]" in en_s or len(ko_s) < 10 or len(ko_s) > 150:
                continue

            tokens_orig = tok_re.findall(en_s)
            n_toks = len(tokens_orig)
            if not (7 <= n_toks <= 23):
                continue

            tokens = [t.lower() for t in tokens_orig]
            total_tokens += n_toks

            # Quality preference: 11~17 words is ideal flashcard reading length
            length_penalty = abs(n_toks - 14)

            seen_in_sent: set[str] = set()
            for idx, tok in enumerate(tokens):
                base = tok if tok in valid_set else inflect_to_base.get(tok)
                if not base:
                    continue

                word_counts[base] += 1

                # Track following preposition or complete NP head noun for collocation mining
                if idx + 1 < n_toks:
                    nxt = tokens[idx + 1]
                    after_nxt = tokens[idx + 2] if idx + 2 < n_toks else ""
                    after_is_boundary = (not after_nxt) or (after_nxt in PREPOSITIONS) or (after_nxt in {"and", "or", "that", "which", "who", "to", "in", "for", "of", "with", "on", "by", "from", "as", "is", "are", "was", "were"})
                    if nxt in PREPOSITIONS:
                        prep_follows[base][nxt] += 1
                    elif after_is_boundary and nxt in valid_set and nxt not in BASIC_STOP_WORDS and len(nxt) >= 4:
                        noun_follows[base][nxt] += 1
                if idx + 2 < n_toks and tokens[idx + 1] in ("a", "an", "the"):
                    nxt2 = tokens[idx + 2]
                    after_nxt2 = tokens[idx + 3] if idx + 3 < n_toks else ""
                    after2_is_boundary = (not after_nxt2) or (after_nxt2 in PREPOSITIONS) or (after_nxt2 in {"and", "or", "that", "which", "who", "to", "in", "for", "of", "with", "on", "by", "from", "as"})
                    if after2_is_boundary and nxt2 in valid_set and nxt2 not in BASIC_STOP_WORDS and len(nxt2) >= 4:
                        noun_follows[base][f"{tokens[idx + 1]} {nxt2}"] += 1

                if base not in seen_in_sent:
                    seen_in_sent.add(base)
                    bucket = corpus_examples[base]
                    exact_bonus = 0 if tok == base else 3
                    score = length_penalty + exact_bonus
                    if len(bucket) < 4:
                        bucket.append((score, en_s, ko_s))
                    else:
                        worst_i = max(range(len(bucket)), key=lambda k: bucket[k][0])
                        if score < bucket[worst_i][0]:
                            bucket[worst_i] = (score, en_s, ko_s)

    print(f"   Matched parallel sentences for {len(corpus_examples)} / {len(valid_words)} words")

    # Filter to words that ALSO have at least 1 parallel example sentence & exclude redundant -ly/-ness if needed?
    # Keep words that have clean Korean defs AND at least 1 parallel or Wiktionary example!
    qualified: list[tuple[int, str]] = []
    for w in valid_words:
        has_ex = bool(corpus_examples.get(w) or wikt_examples.get(w))
        if not has_ex:
            continue
        ipa = ipa_map.get(w) or wikt_ipas.get(w)
        if not ipa:
            continue

        # Boost polysemous words (2+ POS or 3+ total defs) and words with curated collocations
        pos_groups = wikt_pos_defs[w]
        total_defs = sum(len(v) for v in pos_groups.values())
        score = candidate_scores[w]
        if len(pos_groups) >= 2:
            score += 45
        elif total_defs >= 3:
            score += 25
        if w in CURATED_COLLOCATIONS:
            score += 40
        # Slight boost for natural corpus frequency (neither ultra-obscure hapax nor trivial)
        freq = word_counts[w]
        if freq >= 20:
            score += 20
        elif freq >= 5:
            score += 10

        qualified.append((score, w))

    qualified.sort(key=lambda x: (-x[0], x[1]))
    selected_words = [w for _, w in qualified[:TARGET_COUNT]]
    print(f"5. Selected top {len(selected_words)} high-yield exam words (target >= 5,000)!")

    # Helper to get short primary Korean meaning of a noun/verb for corpus collocation glossing
    def short_ko(word: str, want_pos: str | None = None) -> str:
        groups = wikt_pos_defs.get(word, {})
        if want_pos and want_pos in groups and groups[want_pos]:
            first = groups[want_pos][0]
        else:
            first = next(iter(groups.values()))[0] if groups else ""
        # Take first concise chunk before comma
        chunk = re.sub(r"\([^)]*\)", "", first).split(",")[0].strip()
        return chunk

    entries = []
    track_counts = Counter()
    colloc_covered = 0
    poly_count = 0

    POS_ORDER = {"n.": 0, "v.": 1, "adj.": 2, "adv.": 3, "prep.": 4, "conj.": 5, "pron.": 6}

    for idx, w in enumerate(selected_words, start=1):
        ipa = ipa_map.get(w) or wikt_ipas.get(w, "")
        pos_dict = wikt_pos_defs[w]
        meanings = [
            {"pos": pos, "defs": defs[:4]}
            for pos, defs in sorted(pos_dict.items(), key=lambda kv: POS_ORDER.get(kv[0], 9))
            if defs
        ]

        total_defs = sum(len(m["defs"]) for m in meanings)
        is_poly = (len(meanings) >= 2) or (total_defs >= 3) or (w in TRAP_POLYSEMY_WORDS)
        if is_poly:
            poly_count += 1

        # Determine exam tracks
        tracks: list[str] = []
        in_toeic = (w in tsl_set) or (w in bsl_set)
        in_csat = (
            (w in nawl_set)
            or (w in sat_set)
            or (w in toefl_set)
            or (w in ielts_set)
            or (w in gre_set)
            or (w in c1_set)
            or (w in b2_set)
            or (w in TRAP_POLYSEMY_WORDS)
        )
        if in_csat or not in_toeic:
            tracks.append("csat")
        if in_toeic:
            tracks.append("toeic")
        if is_poly:
            tracks.append("poly")
        for tr in tracks:
            track_counts[tr] += 1

        # Level badge
        if w in TRAP_POLYSEMY_WORDS:
            level = "빈출 다의어"
        elif w in tsl_set or w in bsl_set:
            level = "TOEIC 850+"
        elif w in gre_set or w in c1_set or w in c2_set:
            level = "최상급 심화"
        elif w in nawl_set or w in sat_set or w in toefl_set:
            level = "수능 고난도"
        else:
            level = "수능·실전"

        # Assemble up to 2 diverse, crisp examples
        ex_items: list[dict[str, str]] = []
        sorted_c_ex = sorted(corpus_examples.get(w, []), key=lambda x: x[0])
        for _, en_s, ko_s in sorted_c_ex:
            if all(en_s != e["en"] for e in ex_items):
                ex_items.append({"en": en_s, "ko": ko_s})
            if len(ex_items) >= (2 if is_poly else 1):
                break
        if not ex_items:
            for en_s, ko_s in wikt_examples.get(w, [])[:2]:
                ex_items.append({"en": en_s, "ko": ko_s})

        # Assemble collocations ("자주 결합하는 어휘")
        collocs: list[dict[str, str]] = []
        seen_phrases: set[str] = set()

        # Tier 1: Curated exam collocations
        for phr, ko_m in CURATED_COLLOCATIONS.get(w, []):
            pl = phr.lower()
            if pl not in seen_phrases:
                seen_phrases.add(pl)
                collocs.append({"phrase": phr, "meaning": ko_m})

        # Tier 2: Wiktionary bilingual short collocations
        for phr, ko_m in wikt_collocs.get(w, []):
            pl = phr.lower()
            if pl not in seen_phrases and len(collocs) < 3:
                seen_phrases.add(pl)
                collocs.append({"phrase": phr, "meaning": ko_m})

        # Tier 3a: Corpus-verified / Wiktionary preposition collocations (for verbs & adjectives)
        word_pos_set = {m["pos"] for m in meanings}
        if ("v." in word_pos_set or "adj." in word_pos_set) and len(collocs) < 3:
            w_total = max(1, word_counts[w])
            cand_preps: list[str] = list(wikt_preps.get(w, []))
            for pr, cnt in prep_follows[w].most_common(2):
                if cnt >= 12 and (cnt / w_total) >= 0.24 and pr not in cand_preps:
                    cand_preps.append(pr)
            for pr in cand_preps:
                prefix = f"{w} {pr}"
                already_covered = any(prefix in sp for sp in seen_phrases)
                if not already_covered and len(collocs) < 3:
                    seen_phrases.add(prefix)
                    collocs.append({
                        "phrase": f"{w} {pr} + 명사",
                        "meaning": f"전치사 {pr}({PREP_KO_HINT.get(pr, '~')})와 자주 결합",
                    })

        # Tier 3b: High-PMI lexical collocations (only when fewer than 2 curated/dict collocations)
        if len(collocs) < 2 and word_counts[w] >= 8:
            scored_bigrams: list[tuple[float, str, str]] = []
            for rhs, cnt in noun_follows[w].items():
                if cnt < 6:
                    continue
                rhs_head = rhs.split()[-1]
                rhs_pos = {p for p in wikt_pos_defs.get(rhs_head, {}).keys()}
                if "n." not in rhs_pos:
                    continue
                if not ("adj." in word_pos_set or "v." in word_pos_set):
                    continue
                if " " in rhs and "v." not in word_pos_set:
                    continue
                c_rhs = max(1, word_counts[rhs_head])
                pmi = math.log2((cnt * total_tokens) / (word_counts[w] * c_rhs))
                if pmi >= 5.5:
                    scored_bigrams.append((pmi + math.log2(cnt), rhs, rhs_head))

            scored_bigrams.sort(reverse=True)
            for _, rhs, rhs_head in scored_bigrams[:2]:
                phr = f"{w} {rhs}"
                if all(rhs_head not in sp for sp in seen_phrases) and len(collocs) < 2:
                    seen_phrases.add(phr)
                    rhs_ko = short_ko(rhs_head, "n.")
                    if "adj." in word_pos_set and " " not in rhs:
                        w_ko = short_ko(w, "adj.")
                        ko_gloss = f"{w_ko} · {rhs_ko}" if w_ko and rhs_ko else "빈출 연어 결합"
                    else:
                        last_ch = rhs_ko[-1] if rhs_ko else ""
                        obj_josa = "을" if (last_ch and "가" <= last_ch <= "힣" and (ord(last_ch) - 0xAC00) % 28 != 0) else "를"
                        w_ko = short_ko(w, "v.")
                        ko_gloss = f"{rhs_ko}{obj_josa} {w_ko}" if w_ko and rhs_ko else "빈출 연어 결합"
                    collocs.append({"phrase": phr, "meaning": ko_gloss})

        if collocs:
            colloc_covered += 1

        first_letter = w[0]
        entry: dict[str, object] = {
            "id": idx,
            "w": w,
            "ipa": ipa,
            "a": f"audio/{first_letter}/{w}.mp3",
            "lv": level,
            "tr": tracks,
            "m": meanings,
            "ex": ex_items,
        }
        if collocs:
            entry["col"] = collocs

        entries.append(entry)

    payload = {
        "version": "2.0.0",
        "totalWords": len(entries),
        "daySize": 50,
        "tracks": [
            {"id": "all", "title": "전체 통합 어휘", "subtitle": "수능 고난도 + 토익 850~990 핵심 5,400단어"},
            {"id": "csat", "title": "수능 고난도 · 평가원", "subtitle": "학술·추상·논리 독해 및 평가원 빈출 어휘"},
            {"id": "toeic", "title": "토익 850~990 실전", "subtitle": "비즈니스·금융·계약·인사·물류 실전 어휘"},
            {"id": "poly", "title": "함정 다의어 특화", "subtitle": "품사·문맥에 따라 뜻이 달라지는 시험 단골 다의어"},
        ],
        "words": entries,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    size_mb = OUTPUT_PATH.stat().st_size / (1024 * 1024)
    print(f"\nSaved {OUTPUT_PATH} ({size_mb:.2f} MB uncompressed)")
    print(f"Total words: {len(entries)}")
    print(f"Track breakdown: {dict(track_counts)}")
    print(f"Polysemous words (2+ POS or 3+ senses): {poly_count}")
    print(f"Words with frequent collocations: {colloc_covered}")

    print("\n--- SAMPLE ENTRIES ---")
    for sample_w in ["accommodate", "comply", "subject", "mitigate", "stringent", "reimburse", "yield"]:
        found = next((e for e in entries if e["w"] == sample_w), None)
        if found:
            print(json.dumps(found, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
