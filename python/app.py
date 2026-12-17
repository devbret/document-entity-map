import json
from collections import Counter, defaultdict

import spacy

from cleaning import preclean
from config import INPUT_DIR, JSON_FILE, OUTPUT_DIR, PREFERRED_MODELS
from extraction import entities_in
from graph import build_graph
from readers import READERS


def find_files():
    files = sorted(
        p for p in INPUT_DIR.glob("*") if p.suffix.lower() in READERS
    )
    skipped = sorted(
        p.name for p in INPUT_DIR.glob("*")
        if p.is_file() and p.suffix.lower() not in READERS
    )
    if skipped:
        print(f"Skipping unsupported file(s): {', '.join(skipped)}")
        if any(name.lower().endswith(".ppt") for name in skipped):
            print(
                "  Legacy .ppt (binary PowerPoint) can't be read; "
                "convert it to .pptx first."
            )
    if not files:
        raise SystemExit(
            f"No .pdf, .pptx or .txt files found in {INPUT_DIR}/"
        )
    return files


def load_model():
    for model in PREFERRED_MODELS:
        try:
            nlp = spacy.load(model)
            break
        except OSError:
            continue
    if nlp is None:
        raise SystemExit(
            "No spaCy English model is installed. Install one with:\n"
            "    pip install -r requirements.txt\n"
            f"or: python -m spacy download {PREFERRED_MODELS[-1]}"
        )
    nlp.select_pipes(enable=["transformer", "curated_transformer", "tok2vec", "ner"])
    print(f"Using spaCy model {model}.")
    if model == "en_core_web_sm":
        print(
            "  Tip: en_core_web_lg or en_core_web_trf gives noticeably more "
            "accurate entities\n"
            "  (python -m spacy download en_core_web_lg) - app.py picks the "
            "best installed model."
        )
    return nlp


def collect_mentions(files, nlp):
    mentions = defaultdict(Counter)
    doc_formats = {}

    total = len(files)
    for i, path in enumerate(files, 1):
        reader, fmt = READERS[path.suffix.lower()]
        doc_formats[path.name] = fmt
        print(f"[{i}/{total}] {path.name}", flush=True)
        try:
            text = preclean(reader(path))
        except Exception as exc:
            print(f"          ! could not read: {exc}", flush=True)
            continue

        seen = set()
        for display, key, _label in entities_in(text, nlp):
            mentions[(path.name, key)][display] += 1
            seen.add(key)

        print(f"          {len(seen)} distinct entities", flush=True)

    return mentions, doc_formats


def main():
    files = find_files()
    nlp = load_model()
    mentions, doc_formats = collect_mentions(files, nlp)
    graph = build_graph(mentions, doc_formats)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    JSON_FILE.write_text(json.dumps(graph, indent=2), encoding="utf-8")

    meta = graph["meta"]
    print(
        f"\nWrote {len(graph['nodes'])} nodes "
        f"({meta['documents']} documents, {meta['entities']} entities) "
        f"and {len(graph['links'])} links."
    )
    print(f"  data: {JSON_FILE}")
    print(
        "  View it by serving the repo root over http (e.g. VS Code Live "
        f"Server) and opening index.html; it fetches {JSON_FILE} at runtime."
    )


if __name__ == "__main__":
    main()
