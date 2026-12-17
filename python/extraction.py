from cleaning import clean_entity, normalize
from config import CHUNK_CHARS, NAMED_LABELS


def chunks(text, size):
    if len(text) <= size:
        yield text
        return
    start, n = 0, len(text)
    while start < n:
        end = min(start + size, n)
        if end < n:
            split = text.rfind("\n", start, end)
            if split > start:
                end = split
        yield text[start:end]
        start = end


def entities_in(text, nlp):
    size = min(CHUNK_CHARS, nlp.max_length - 1)
    for doc in nlp.pipe(chunks(text, size)):
        for ent in doc.ents:
            if ent.label_ not in NAMED_LABELS:
                continue
            name = clean_entity(normalize(ent.text))
            if not name:
                continue
            yield name, (name.lower(), ent.label_), ent.label_
