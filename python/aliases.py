import re
from collections import Counter, defaultdict


def _contains_tokens(short, long):
    n = len(short)
    return any(long[i:i + n] == short for i in range(len(long) - n + 1))


ACRO_STOP = {"of", "the", "and", "for", "in", "on", "at", "to", "&"}


def _acronym_of(name):
    tokens = [t for t in re.split(r"[\s\-]+", name) if t and t not in ACRO_STOP]
    if len(tokens) < 2:
        return None
    return "".join(t[0] for t in tokens)


def _containment_aliases(keys):
    by_label = defaultdict(list)
    for key in keys:
        by_label[key[1]].append(key)

    canonical = {}
    for group in by_label.values():
        token_index = defaultdict(list)
        for key in group:
            for tok in set(key[0].split()):
                token_index[tok].append(key)
        for short in sorted(group, key=lambda k: -len(k[0].split())):
            short_tokens = short[0].split()
            roots = {
                canonical.get(long, long)
                for long in token_index.get(short_tokens[0], ())
                if len(long[0].split()) > len(short_tokens)
                and _contains_tokens(short_tokens, long[0].split())
            }
            if len(roots) == 1:
                canonical[short] = roots.pop()
    return canonical


def _acronym_aliases(keys):
    by_label = defaultdict(set)
    for key in keys:
        by_label[key[1]].add(key)

    canonical = {}
    for group in by_label.values():
        expansions = defaultdict(set)
        for key in group:
            acro = _acronym_of(key[0])
            if acro:
                expansions[acro].add(key)
        for key in group:
            if " " in key[0]:
                continue
            word = re.sub(r"[^a-z0-9]", "", key[0])
            if not 2 <= len(word) <= 6:
                continue
            targets = expansions.get(word, set()) - {key}
            if len(targets) == 1:
                canonical[key] = next(iter(targets))
    return canonical


def merge_aliases(doc_keys):
    resolved = {}
    for doc_name, keys in doc_keys.items():
        canonical = _containment_aliases(keys)
        for key in keys:
            resolved[(doc_name, key)] = canonical.get(key, key)
    acronyms = _acronym_aliases(set(resolved.values()))
    return {
        doc_key: acronyms.get(canon, canon)
        for doc_key, canon in resolved.items()
    }


def majority_types(ent_total, ent_docs):
    by_name = defaultdict(list)
    for key in ent_total:
        by_name[key[0]].append(key)
    mapping = {}
    for keys in by_name.values():
        if len(keys) < 2:
            continue
        winner = max(
            keys, key=lambda k: (ent_total[k], len(ent_docs[k]), k[1])
        )
        for key in keys:
            if key != winner:
                mapping[key] = winner
    return mapping


def merged_names(spellings, display):
    names = defaultdict(Counter)
    for spelling, count in spellings.items():
        names[spelling.lower()][spelling] += count
    merged = [
        {
            "label": forms.most_common(1)[0][0],
            "mentionCount": sum(forms.values()),
        }
        for name, forms in names.items()
        if name != display.lower()
    ]
    return sorted(merged, key=lambda m: (-m["mentionCount"], m["label"]))
