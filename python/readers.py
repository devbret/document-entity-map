from collections import Counter


def read_pdf(path):
    import fitz

    flags = fitz.TEXTFLAGS_TEXT | fitz.TEXT_DEHYPHENATE
    pages = []
    with fitz.open(path) as doc:
        for page in doc:
            pages.append(page.get_text("text", flags=flags))

    if len(pages) >= 4:
        line_pages = Counter()
        for page in pages:
            for line in {ln.strip() for ln in page.splitlines()}:
                if line:
                    line_pages[line] += 1
        cutoff = max(3, int(len(pages) * 0.6))
        boiler = {ln for ln, n in line_pages.items() if n >= cutoff}
        if boiler:
            pages = [
                "\n".join(
                    ln for ln in page.splitlines() if ln.strip() not in boiler
                )
                for page in pages
            ]
    return "\n".join(pages)


def _iter_shapes(shapes):
    from pptx.enum.shapes import MSO_SHAPE_TYPE

    for shape in shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from _iter_shapes(shape.shapes)
        else:
            yield shape


def read_pptx(path):
    from pptx import Presentation

    parts = []
    prs = Presentation(path)
    for slide in prs.slides:
        for shape in _iter_shapes(slide.shapes):
            if shape.has_text_frame and shape.text_frame.text.strip():
                parts.append(shape.text_frame.text)
            if shape.has_table:
                for row in shape.table.rows:
                    for cell in row.cells:
                        if cell.text.strip():
                            parts.append(cell.text)
        if slide.has_notes_slide:
            notes = slide.notes_slide.notes_text_frame.text
            if notes.strip():
                parts.append(notes)
    return "\n".join(parts)


def read_txt(path):
    try:
        return path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        return path.read_text(encoding="latin-1")


READERS = {
    ".pdf": (read_pdf, "pdf"),
    ".pptx": (read_pptx, "pptx"),
    ".txt": (read_txt, "txt"),
}
