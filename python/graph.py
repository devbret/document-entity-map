from collections import Counter, defaultdict
from datetime import datetime, timezone

from aliases import majority_types, merge_aliases, merged_names
from config import MERGE_ALIASES, MIN_MENTIONS, NAMED_LABELS


def build_graph(mentions, doc_formats):
    raw_total = Counter()
    raw_docs = defaultdict(set)
    for (doc_name, key), spellings in mentions.items():
        raw_total[key] += sum(spellings.values())
        raw_docs[key].add(doc_name)

    retype = majority_types(raw_total, raw_docs)
    if retype:
        print(
            f"Consolidated {len(retype)} same-name entities under their "
            "majority type."
        )

    typed_total = Counter()
    for key, count in raw_total.items():
        typed_total[retype.get(key, key)] += count
    kept = {k for k, count in typed_total.items() if count >= MIN_MENTIONS}
    if not kept:
        raise SystemExit("No entities found in the input documents.")

    canonical = {}
    if MERGE_ALIASES:
        doc_keys = defaultdict(set)
        for doc_name, key in mentions:
            key = retype.get(key, key)
            if key in kept:
                doc_keys[doc_name].add(key)
        canonical = merge_aliases(doc_keys)

    edge = Counter()
    ent_total = Counter()
    ent_docs = defaultdict(set)
    ent_surface = defaultdict(Counter)
    type_votes = defaultdict(Counter)
    for (doc_name, raw_key), spellings in mentions.items():
        key = retype.get(raw_key, raw_key)
        if key not in kept:
            continue
        key = canonical.get((doc_name, key), key)
        count = sum(spellings.values())
        edge[(doc_name, key)] += count
        ent_total[key] += count
        ent_docs[key].add(doc_name)
        ent_surface[key].update(spellings)
        type_votes[key][raw_key[1]] += count

    if any(canon != key for (_doc, key), canon in canonical.items()):
        print(f"Merged aliases: down to {len(ent_total)} distinct entities.")
    kept = set(ent_total)

    nodes = []

    doc_mentions = Counter()
    doc_distinct = Counter()
    for (doc_name, key), count in edge.items():
        if key in kept:
            doc_mentions[doc_name] += count
            doc_distinct[doc_name] += 1
    for name in sorted(doc_mentions):
        nodes.append({
            "id": f"doc::{name}",
            "type": "document",
            "label": name,
            "format": doc_formats[name],
            "entityCount": doc_distinct[name],
            "mentionCount": doc_mentions[name],
        })

    def ent_id(key):
        name_lc, label = key
        return f"ent::{label}::{name_lc}"

    for key in sorted(kept, key=lambda k: (-ent_total[k], k)):
        _name_lc, label = key
        display = ent_surface[key].most_common(1)[0][0]
        node = {
            "id": ent_id(key),
            "type": "entity",
            "label": display,
            "entityType": label,
            "entityTypeLabel": NAMED_LABELS[label],
            "docCount": len(ent_docs[key]),
            "mentionCount": ent_total[key],
        }
        if len(type_votes[key]) > 1:
            node["typeVotes"] = dict(type_votes[key].most_common())
        aliases = merged_names(ent_surface[key], display)
        if aliases:
            node["aliases"] = aliases
        nodes.append(node)

    links = []
    for (doc_name, key), count in sorted(edge.items()):
        if key not in kept:
            continue
        links.append({
            "source": f"doc::{doc_name}",
            "target": ent_id(key),
            "value": count,
        })

    graph = {
        "meta": {
            "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "documents": len(doc_mentions),
            "entities": len(kept),
            "links": len(links),
            "typeConflicts": sum("typeVotes" in n for n in nodes),
            "mergedEntities": sum("aliases" in n for n in nodes),
            "entityTypes": NAMED_LABELS,
        },
        "nodes": nodes,
        "links": links,
    }
    return graph
