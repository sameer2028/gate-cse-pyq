#!/usr/bin/env python3
"""
GATE CSE PYQ - question extractor.

Reads the GATEOverflow "filter" volume PDFs and produces:
  data/questions.js       -> window.GATE_DATA = {subjects: [...], questions: {...}}
  images/v<vol>/<id>.png  -> each question cropped from the PDF as an image
                             (math in these PDFs is drawn as tiny images, so a
                             crop keeps every formula and figure intact)

Usage:
  pip install pymupdf
  python3 extract.py ~/Downloads/filter1_volume1.pdf ~/Downloads/filter1_volume2.pdf ~/Downloads/filter1_volume3.pdf
"""
import json
import os
import re
import sys

import fitz  # PyMuPDF

ROOT = os.path.dirname(os.path.abspath(__file__))
IMG_DIR = os.path.join(ROOT, "images")
DATA_DIR = os.path.join(ROOT, "data")

ZOOM = 2.0               # render scale (2.0 = 144 dpi)
CROP_X0, CROP_X1 = 44, 562
FOOTER_Y = 775           # decorative footer bar lives below this
QNUM_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)\b")
CHAPTER_RE = re.compile(r"^(\d+)\s+(.+?)\s+\((\d+)\)$")
SUBTOPIC_RE = re.compile(r"^(\d+)\.(\d+)\s+(.+?)\s+\((\d+)\)$")


def page_lines(page):
    """Text lines on a page: (y0, y1, x0, text, font, size, bbox)."""
    out = []
    for b in page.get_text("dict")["blocks"]:
        if b["type"] != 0:
            continue
        for ln in b["lines"]:
            text = "".join(s["text"] for s in ln["spans"]).strip()
            if not text:
                continue
            sp = ln["spans"][0]
            x0, y0, x1, y1 = ln["bbox"]
            out.append(dict(x0=x0, y0=y0, x1=x1, y1=y1, text=text,
                            font=sp["font"], size=sp["size"]))
    out.sort(key=lambda l: (round(l["y0"]), l["x0"]))
    return out


def content_bounds(page):
    """Top and bottom y of real content on a page (ignores the footer bar)."""
    ys = []
    H = page.rect.height
    for b in page.get_text("dict")["blocks"]:
        y0, y1 = b["bbox"][1], b["bbox"][3]
        if 0 <= y0 and y1 < FOOTER_Y + 8:
            ys += [y0, y1]
    for d in page.get_drawings():
        r = d["rect"]
        # white filled boxes are invisible backgrounds - ignore them
        if d.get("fill") == (1.0, 1.0, 1.0) and not d.get("color"):
            continue
        if 0 <= r.y0 and r.y1 < FOOTER_Y and r.height < 700:
            ys += [r.y0, r.y1]
    if not ys:
        return 40, FOOTER_Y
    return max(30, min(ys)), min(H - 40, max(ys))


def parse_toc(doc):
    chapters = []  # [{num, name, page, subtopics:[{num, name, page}]}]
    for level, title, page in doc.get_toc():
        title = title.strip()
        if level == 1:
            m = CHAPTER_RE.match(title)
            if m:
                chapters.append(dict(num=int(m.group(1)), name=m.group(2).strip(),
                                     page=page, subtopics=[]))
        elif level == 2 and chapters:
            m = SUBTOPIC_RE.match(title)
            if m and int(m.group(1)) == chapters[-1]["num"]:
                chapters[-1]["subtopics"].append(
                    dict(num=int(m.group(2)), name=m.group(3).strip(), page=page))
    return chapters


def parse_answer_keys(doc, chapters):
    """Answer Keys tables at the end of every chapter: '1.2.3' -> 'B'."""
    keys = {}
    chapter_pages = {c["page"] for c in chapters}
    in_keys = False
    pending = None
    for pno in range(doc.page_count):
        if (pno + 1) in chapter_pages:
            in_keys, pending = False, None
        for ln in page_lines(doc[pno]):
            t = ln["text"]
            if t == "Answer Keys":
                in_keys, pending = True, None
                continue
            if not in_keys:
                continue
            if re.fullmatch(r"\d+\.\d+\.\d+", t):
                pending = t
            elif pending:
                keys[pending] = t
                pending = None
    return keys


def classify(answer, tags, has_options):
    tagset = set(tags)
    a = (answer or "").strip()
    if "descriptive" in tagset and not re.fullmatch(r"[A-D](\s*;\s*[A-D])*|-?\d.*", a):
        return "DESC"
    if "multiple-selects" in tagset or "multiple-select" in tagset:
        return "MSQ"
    if re.fullmatch(r"[A-D](\s*;\s*[A-D])+", a):
        return "MSQ" if not has_options else ("MSQ" if "multiple-selects" in tagset else "MCQ")
    if re.fullmatch(r"[A-D]", a):
        return "MCQ"
    if "numerical-answers" in tagset or re.match(r"^-?\d", a):
        return "NAT"
    if has_options:
        return "MCQ"
    return "DESC"


def extract_volume(path, vol):
    doc = fitz.open(path)
    chapters = parse_toc(doc)
    keys = parse_answer_keys(doc, chapters)
    print(f"[vol {vol}] {os.path.basename(path)}: {doc.page_count} pages, "
          f"{len(chapters)} chapters, {len(keys)} answer keys")

    # Pass 1: walk all pages, record question headers and "Answer key" markers
    events = []  # (pno, y, kind, payload)
    bounds = {}
    for pno in range(doc.page_count):
        page = doc[pno]
        lines = page_lines(page)
        links = [l for l in page.get_links() if l.get("uri")]
        bounds[pno] = content_bounds(page)
        for ln in lines:
            t = ln["text"]
            if t == "Answer Keys":
                events.append((pno, ln["y0"], "end", None))
            elif t.startswith("Answer key"):
                events.append((pno, ln["y0"], "akey", None))
            elif "Bold" in ln["font"] and ln["x0"] < 60 and QNUM_RE.match(t):
                qnum = QNUM_RE.match(t).group(0)
                # title is the bold text on the same row (same line or a separate span)
                row = [l for l in lines if abs(l["y0"] - ln["y0"]) < 3 and "Bold" in l["font"]]
                title = " ".join(l["text"] for l in sorted(row, key=lambda l: l["x0"]))
                title = title[len(qnum):].strip() if title.startswith(qnum) else title
                url = None
                for lk in links:
                    r = lk["from"]
                    if abs(r.y0 - ln["y0"]) < 6 and "gateoverflow.in/" in lk["uri"] \
                            and "/tag/" not in lk["uri"] and r.x0 < 300:
                        url = lk["uri"]
                        break
                events.append((pno, ln["y0"], "q", dict(qnum=qnum, title=title, url=url)))
    events.sort(key=lambda e: (e[0], e[1]))

    # Pass 2: each question spans from its header to the next "Answer key" marker
    questions = []
    for i, (pno, y, kind, info) in enumerate(events):
        if kind != "q":
            continue
        end = None
        for j in range(i + 1, len(events)):
            if events[j][2] in ("akey", "q", "end"):
                end = events[j]
                break
        if end is None:
            end = (pno, bounds[pno][1] + 2, "eof", None)
        segs = []
        p, top = pno, y - 3.5
        while True:
            if p == end[0]:
                segs.append((p, top, end[1] - 2))
                break
            segs.append((p, top, bounds[p][1] + 2))
            p += 1
            top = bounds[p][0] - 2
            if p > end[0]:
                break
        questions.append(dict(info, segs=segs))

    # Pass 3: render + metadata
    out_dir = os.path.join(IMG_DIR, f"v{vol}")
    os.makedirs(out_dir, exist_ok=True)
    result = []
    for q in questions:
        c, s, n = (int(x) for x in q["qnum"].split("."))
        chap = next((ch for ch in chapters if ch["num"] == c), None)
        if chap is None:
            continue
        sub = next((st for st in chap["subtopics"] if st["num"] == s), None)
        subname = sub["name"] if sub else "General"

        # text from all segments (for tags / options detection)
        tags, has_options, text_parts = [], False, []
        for (p, y0, y1) in q["segs"]:
            clip = fitz.Rect(CROP_X0, y0, CROP_X1, y1)
            for ln in page_lines(doc[p]):
                if not clip.contains(fitz.Point(ln["x0"] + 1, (ln["y0"] + ln["y1"]) / 2)):
                    continue
                if ln["size"] < 6:  # tag row
                    tags += ln["text"].split()
                elif re.fullmatch(r"[A-D]\.", ln["text"]):
                    has_options = True
                else:
                    text_parts.append(ln["text"])
        if not tags:
            # tag row spilled onto the next page: crop would be incomplete, so skip it
            print(f"  skipped {q['qnum']} (tag row not captured)")
            continue
        answer = keys.get(q["qnum"], "N/A")
        qtype = classify(answer, tags, has_options)
        marks = 2 if ("two-marks" in tags or "2-marks" in tags) else 1
        neg = round(marks / 3, 2) if qtype == "MCQ" else 0

        qid = f"v{vol}-{q['qnum']}"
        img_rel = f"images/v{vol}/{q['qnum']}.png"
        render_question(doc, q["segs"], os.path.join(ROOT, img_rel))

        title = q["title"]
        exam = title.split(":", 1)[1].strip() if ":" in title else title
        ym = re.search(r"(19|20)\d{2}", exam)
        result.append(dict(
            id=qid, num=q["qnum"], subject=chap["name"], subtopic=subname,
            title=title, exam=exam, year=int(ym.group(0)) if ym else None,
            url=q["url"], tags=tags, answer=answer, type=qtype,
            marks=marks, neg=neg, img=img_rel,
            text=" ".join(text_parts)[:400],
        ))
    return chapters, result


def render_question(src, segs, out_path):
    """Stitch the question's page segments into one image."""
    w = CROP_X1 - CROP_X0
    h = sum(max(0.0, y1 - y0) for _, y0, y1 in segs)
    tmp = fitz.open()
    page = tmp.new_page(width=w, height=max(h, 10))
    y = 0
    for p, y0, y1 in segs:
        if y1 <= y0:
            continue
        clip = fitz.Rect(CROP_X0, y0, CROP_X1, y1)
        page.show_pdf_page(fitz.Rect(0, y, w, y + (y1 - y0)), src, p, clip=clip)
        y += y1 - y0
    pix = page.get_pixmap(matrix=fitz.Matrix(ZOOM, ZOOM), colorspace=fitz.csGRAY, alpha=False)
    pix.save(out_path)
    tmp.close()


def main(paths):
    if not paths:
        print(__doc__)
        sys.exit(1)
    os.makedirs(DATA_DIR, exist_ok=True)
    subjects, questions = [], {}
    for vol, path in enumerate(paths, 1):
        chapters, qs = extract_volume(os.path.expanduser(path), vol)
        by_subject = {}
        for q in qs:
            questions[q["id"]] = q
            by_subject.setdefault(q["subject"], {}).setdefault(q["subtopic"], []).append(q["id"])
        for ch in chapters:
            subs = by_subject.get(ch["name"], {})
            if not subs:
                continue
            order = [st["name"] for st in ch["subtopics"]]
            names = sorted(subs, key=lambda n: order.index(n) if n in order else 999)
            subjects.append(dict(name=ch["name"], volume=vol,
                                 subtopics=[dict(name=n, ids=subs[n]) for n in names]))
        print(f"[vol {vol}] {len(qs)} questions extracted")
    with open(os.path.join(DATA_DIR, "questions.js"), "w") as f:
        f.write("// Generated by extract.py - do not edit by hand\n")
        f.write("window.GATE_DATA = ")
        json.dump(dict(subjects=subjects, questions=questions), f, separators=(",", ":"))
        f.write(";\n")
    print(f"Total: {len(questions)} questions in {len(subjects)} subjects -> data/questions.js")


if __name__ == "__main__":
    main(sys.argv[1:])
