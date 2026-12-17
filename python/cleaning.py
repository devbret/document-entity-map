import re

NOISE_TERMS = {
    "al", "al.", "et al", "et al.", "ibid", "ibid.", "pp", "pp.",
    "e.g", "e.g.", "i.e", "i.e.", "etc", "etc.", "vol", "vol.",
    "n.d.", "op. cit.",
}

DROP_TERMS = {
    "ai", "a.i.", "ml", "genai", "gen ai", "gen-ai", "llm", "llms",
    "iot", "stem", "dei",
}

TRIM_CHARS = " \t\"'“”‘’`•·◦▪*∙–—‐‑,;:!?/\\|<>"

LAYOUT_REF = re.compile(
    r"^(figure|figures|fig|table|tables|chapter|section|page|box|annex|"
    r"appendix|exhibit)\s+\S+$"
)

SPACED_LETTERS = re.compile(r"\b(?:[A-Za-z] ){2,}[A-Za-z]\b")


def normalize(text):
    return " ".join(text.split())


def preclean(text):
    return SPACED_LETTERS.sub(lambda m: m.group().replace(" ", ""), text)


def clean_entity(name):
    name = name.strip(TRIM_CHARS)
    if name.startswith("(") and name.endswith(")"):
        name = name[1:-1].strip(TRIM_CHARS)
    for suffix in ("'s", "’s"):
        if name.lower().endswith(suffix):
            name = name[: -len(suffix)].rstrip()
    first, _, rest = name.partition(" ")
    if first.lower() in ("the", "a", "an") and rest:
        name = rest.strip(TRIM_CHARS)
    low = name.lower()
    if len(re.sub(r"[^a-z0-9]", "", low)) < 2:
        return None
    if not re.search(r"[a-z]", low):
        return None
    if low in NOISE_TERMS or low in DROP_TERMS:
        return None
    if "http" in low or "www." in low or "@" in low:
        return None
    if LAYOUT_REF.match(low):
        return None
    return name
