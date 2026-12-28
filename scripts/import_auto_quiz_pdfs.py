#!/usr/bin/env python3
"""
Extract clean, brand-scrubbed English MCQ quizzes from PDFs in /home/aloo/Downloads/auto/
into tests_json/custom_mocks/imp_<slug>.json.

- Skips 0-byte / unreadable PDFs safely.
- Strips ALL third-party coaching names, Telegram/WhatsApp handles, taglines, copyright lines.
- Extracts printed Answer Key + English Explanation from the back table.
- Asserts zero forbidden brand strings remain before writing each JSON.
"""
import glob
import json
import os
import re
import sys
from datetime import datetime, timezone
import pymupdf

SRC_DIR = "/home/aloo/Downloads/auto"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tests_json", "custom_mocks")

FORBIDDEN_TERMS = [
    "chalk2chair",
    "chalk 2 chair",
    "t.me/",
    "whatsapp:",
    "telegram:",
    "developed by chalk",
    "by teachers, for teachers",
    "classroom2cabin",
    "c2c-pvp",
    "copyright",
    "all rights reserved",
]

HEADER_PAT = re.compile(
    r"CHALK2CHAIR|Developed by|By Teachers|शिक्षकों द्वारा|Telegram:|WhatsApp:|Page \d+|UPSC Principal & Vice-Principal CRT|TOPIC-WISE TEST SERIES",
    re.I,
)


def scrub_text(s: str) -> str:
    if not s:
        return ""
    # Strip any forbidden tokens / handles / URLs
    s = re.sub(r"(?i)chalk\s*2\s*chair", "", s)
    s = re.sub(r"(?i)t\.me/\S+", "", s)
    s = re.sub(r"(?i)(?:whatsapp|telegram)\s*:\s*\S*", "", s)
    s = re.sub(r"(?i)developed by\s+chalk\s*2\s*chair[^.\n|·]*", "", s)
    s = re.sub(r"(?i)by teachers,?\s*for teachers", "", s)
    s = re.sub(r"शिक्षकों द्वारा,?\s*शिक्षकों के\s*[^\s]*", "", s)
    s = re.sub(r"(?i)classroom\s*2\s*cabin", "", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip(" ·|-:")


def make_slug_and_title(filename: str):
    base = os.path.splitext(os.path.basename(filename))[0]
    base = re.sub(r"_?(corrected|audited)(_v\d+)?", "", base, flags=re.I)
    base = re.sub(r"\s*\(\d+\)$", "", base)
    base = re.sub(r"(?i)free_sample_\s*", "", base)
    base = re.sub(r"(?i)_?chalk2chair", "", base)
    slug = re.sub(r"[^a-z0-9]+", "_", base.lower()).strip("_")
    title = re.sub(r"[_-]+", " ", base).strip()
    title = re.sub(r"\s+", " ", title)
    # Human-friendly expansion
    title = title.replace("MgmtFinAdmin OfficeProc", "Management, Finance, Admin & Office Procedure")
    title = title.replace("Pedagogy of edu ", "Pedagogy & Education: ")
    return f"imp_{slug}", f"{title} (Important Quiz)"


def extract_pdf(pdf_path: str):
    doc = pymupdf.open(pdf_path)
    q_blocks = []
    ans_map = {}

    # Separate question pages vs answer-key pages
    full_pages = []
    ans_start_idx = len(doc)
    for i, page in enumerate(doc):
        txt = page.get_text("text")
        if re.search(r"ANSWER KEY WITH EXPLANATIONS|ANSWER KEY\s*/\s*उत्तर कुंजी", txt, re.I):
            ans_start_idx = i
            break
        full_pages.append((i, page))

    # 1. Extract Answer Key + English Explanations using PyMuPDF tables (fallback regex)
    for i in range(ans_start_idx, len(doc)):
        page = doc[i]
        tables = []
        try:
            tf = page.find_tables()
            tables = tf.tables if tf else []
        except Exception:
            tables = []
        for tbl in tables:
            rows = tbl.extract() or []
            for row in rows:
                if not row or len(row) < 3:
                    continue
                qno_raw = (row[0] or "").strip()
                ans_raw = (row[1] or "").strip().lower()
                exp_en = scrub_text(row[2] or "")
                m_q = re.match(r"^(\d{1,3})$", qno_raw)
                m_a = re.search(r"\b([abcd])\b", ans_raw)
                if m_q and m_a:
                    qno = int(m_q.group(1))
                    ans_map[qno] = (m_a.group(1), exp_en)

    # 2. Extract English questions cleanly from left column (x0 < page_width * 0.50)
    # In these 2-column bilingual PDFs, English is always the LEFT column and Hindi is the RIGHT column!
    en_lines = []
    for i, page in full_pages:
        mid_x = page.rect.width * 0.49
        blocks = page.get_text("blocks")
        # Sort top-to-bottom within left column
        left_blocks = [b for b in blocks if b[0] < mid_x and b[6] == 0]
        left_blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
        for b in left_blocks:
            txt = b[4]
            for ln in txt.splitlines():
                s = ln.strip()
                if not s:
                    continue
                if HEADER_PAT.search(s):
                    continue
                # Skip lines that are predominantly Devanagari
                dev = sum(1 for ch in s if "\u0900" <= ch <= "\u097F")
                if dev > len(s) * 0.3:
                    continue
                en_lines.append(s)

    en_text = "\n".join(en_lines)
    # Split sequentially by question numbers 1, 2, 3...
    pat = re.compile(r"(?m)^(\d{1,3})\.\s+(?:Question:\s*)?")
    matches = []
    last_n = 0
    for m in pat.finditer(en_text):
        n = int(m.group(1))
        if n == last_n + 1:
            matches.append((n, m.start(), m.end()))
            last_n = n
        elif last_n == 0 and n == 1:
            matches.append((n, m.start(), m.end()))
            last_n = n

    questions = []
    for idx, (n, _st, en) in enumerate(matches):
        nxt = matches[idx + 1][1] if idx + 1 < len(matches) else len(en_text)
        chunk = en_text[en:nxt].strip()
        # Extract options (a)...(b)...(c)...(d)...
        om = re.search(
            r"\(a\)\s*(.*?)\s*\(b\)\s*(.*?)\s*\(c\)\s*(.*?)\s*\(d\)\s*(.*)$",
            chunk,
            re.S,
        )
        if not om:
            continue
        stem = scrub_text(chunk[: om.start()])
        opts = [scrub_text(om.group(k)) for k in range(1, 5)]
        if len(stem) < 10 or any(not o for o in opts):
            continue
        if n not in ans_map:
            continue
        ca, exp_en = ans_map[n]
        if not exp_en:
            exp_en = f"Option ({ca}) is correct."
        questions.append(
            {
                "id": f"{n:03d}",
                "question_english": stem,
                "question_hindi": stem,
                "options_english": opts,
                "options_hindi": opts,
                "correct_answer": ca,
                "explanation_english": exp_en,
                "explanation_hindi": exp_en,
                "key_facts": f"Verified answer key: ({ca.upper()})",
                "language": "en",
            }
        )

    doc.close()
    return questions


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pdfs = sorted(glob.glob(os.path.join(SRC_DIR, "*.pdf")))
    created = []
    skipped_empty = 0
    for p in pdfs:
        if os.path.getsize(p) == 0:
            skipped_empty += 1
            continue
        test_id, title = make_slug_and_title(p)
        qs = extract_pdf(p)
        if len(qs) < 5:
            print(f"SKIP (only {len(qs)} Qs parsed): {os.path.basename(p)}")
            continue
        # Prefix unique question IDs
        for q in qs:
            q["id"] = f"{test_id}_{q['id']}"
        payload = {
            "test_id": test_id,
            "_id": test_id,
            "test_name": title,
            "title": title,
            "type": "custom_mock",
            "category": "important",
            "isImportant": True,
            "exam": "upsc",
            "examBoard": "UPSC / DoE Delhi Principal & VP",
            "topic": title.replace(" (Important Quiz)", ""),
            "isFree": True,
            "isAlwaysFree": True,
            "price": 0,
            "duration_minutes": max(15, len(qs)),
            "total_questions": len(qs),
            "totalQuestions": len(qs),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "questions": qs,
        }
        raw = json.dumps(payload, ensure_ascii=False, indent=2)
        low = raw.lower()
        for bad in FORBIDDEN_TERMS:
            if bad in low:
                raise RuntimeError(f"FORBIDDEN TERM '{bad}' leaked in {test_id}!")
        out_path = os.path.join(OUT_DIR, f"{test_id}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            f.write(raw)
        created.append((test_id, len(qs), out_path))
        print(f"OK  {len(qs):3d} Qs -> {test_id}.json")

    print(f"\nSummary: created={len(created)} PDFs, skipped_0byte={skipped_empty} PDFs")


if __name__ == "__main__":
    main()
