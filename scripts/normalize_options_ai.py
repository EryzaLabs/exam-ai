#!/usr/bin/env python3
"""
Uses Hack Club AI Proxy (VLM_API_KEY from server/.env) to rewrite skewed MCQ options
where the correct answer is noticeably longer than the distractors, making all 4
options concise (~35-85 chars) and balanced in length in both English and Hindi.
"""
import argparse
import glob
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(BASE_DIR, "server", ".env")
API_URL = "https://ai.hackclub.com/proxy/v1/chat/completions"

SKIP_OPTION_RE = re.compile(
    r"^(all\s+of\s+the\s+above|none\s+of\s+the\s+above|both\s*\(a\)|only\s+[1-4]|"
    r"[a-d]-\d|1,\s*2|i,\s*ii|केवल\s+[1-4]|उपर्युक्त\s+सभी)",
    re.I,
)


def load_vlm_key() -> str:
    if os.path.exists(ENV_PATH):
        with open(ENV_PATH, "r", encoding="utf-8") as f:
            for ln in f:
                if ln.strip().startswith("VLM_API_KEY="):
                    return ln.split("=", 1)[1].strip().strip("'\"")
    return os.environ.get("VLM_API_KEY", "")


def is_skewed_longest_correct(q: dict) -> bool:
    oe = q.get("options_english") or []
    ans = str(q.get("correct_answer") or "").strip().lower()
    if len(oe) != 4 or ans not in ("a", "b", "c", "d"):
        return False
    if any(SKIP_OPTION_RE.match(str(o or "").strip()) for o in oe):
        return False
    idx = ord(ans) - 97
    ls = [len(str(o or "").strip()) for o in oe]
    max_l = max(ls)
    min_l = min(ls)
    if min_l == 0 or max_l < 40:
        return False
    return ls[idx] == max_l and ls.count(max_l) == 1 and max_l > min_l * 1.15


def call_llm_batch(api_key: str, batch: list, model: str = "openai/gpt-4o-mini") -> list:
    items_payload = []
    for i, q in enumerate(batch):
        items_payload.append({
            "idx": i,
            "question_english": q.get("question_english", ""),
            "correct_answer": q.get("correct_answer", ""),
            "options_english": q.get("options_english", []),
            "options_hindi": q.get("options_hindi") if len(q.get("options_hindi") or []) == 4 else None,
        })

    prompt = (
        "You are an expert UPSC/UPESSC exam editor. Each MCQ below currently has a correct option "
        "longer than its distractors, making the correct answer obvious by length.\n"
        "For EACH item, rewrite all 4 options so that:\n"
        "1. The correct option (at `correct_answer` index) keeps the EXACT same factual meaning and stays 100% unambiguously right.\n"
        "2. All 4 options MUST be concise and balanced (~45-75 chars in English). "
        "Condense the correct option AND expand the 3 distractors with realistic, plausible exam details "
        "so that AT LEAST TWO distractors are equal to or LONGER than the correct option.\n"
        "3. If `options_hindi` is provided (non-null), also rewrite `options_hindi` to match your new English options with equally balanced Hindi lengths.\n"
        "4. NEVER change which option index (`correct_answer`) is correct.\n"
        "Return ONLY a valid JSON array of objects with keys: `idx`, `options_english` (4 strings), and `options_hindi` (4 strings or null).\n\n"
        + json.dumps(items_payload, ensure_ascii=False)
    )

    for mdl in (model, "openrouter/free"):
        resp = requests.post(
            API_URL,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": mdl,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.3,
                "max_tokens": 3500,
            },
            timeout=60,
        )
        if resp.status_code == 402 and mdl != "openrouter/free":
            continue
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"].strip()
        # Strip markdown fences if present
        content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content, flags=re.S).strip()
        return json.loads(content)
    return []


def process_folder(folder: str, api_key: str, start_file: int = 0, max_files: int = 0, workers: int = 12):
    files = sorted(glob.glob(os.path.join(BASE_DIR, "tests_json", folder, "*.json")))
    if start_file > 0:
        files = files[start_file:]
    if max_files > 0:
        files = files[:max_files]

    # Gather all skewed questions across files
    tasks = []  # (filepath, q_index, q_obj)
    file_cache = {}
    for fp in files:
        with open(fp, "r", encoding="utf-8") as f:
            d = json.load(f)
        file_cache[fp] = d
        for qi, q in enumerate(d.get("questions", [])):
            if is_skewed_longest_correct(q):
                tasks.append((fp, qi, q))

    print(f"[{folder}] Found {len(tasks)} skewed longest-correct questions across {len(files)} files")
    if not tasks:
        return

    batches = [tasks[i:i + 8] for i in range(0, len(tasks), 8)]
    updated_count = 0
    dirty_files = set()

    def run_batch(b):
        qs = [t[2] for t in b]
        res = call_llm_batch(api_key, qs)
        return b, res

    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(run_batch, b) for b in batches]
        for fut in as_completed(futs):
            try:
                b, res = fut.result()
            except Exception as e:
                print(f"[{folder}] Batch error: {e}")
                continue
            if not isinstance(res, list):
                continue
            by_idx = {r.get("idx"): r for r in res if isinstance(r, dict)}
            for i, (fp, qi, q) in enumerate(b):
                r = by_idx.get(i)
                if not r:
                    continue
                new_oe = r.get("options_english")
                if not (isinstance(new_oe, list) and len(new_oe) == 4 and all(isinstance(x, str) and len(x.strip()) >= 8 for x in new_oe)):
                    continue
                q["options_english"] = [x.strip() for x in new_oe]
                new_oh = r.get("options_hindi")
                if isinstance(new_oh, list) and len(new_oh) == 4 and all(isinstance(x, str) and len(x.strip()) >= 6 for x in new_oh):
                    q["options_hindi"] = [x.strip() for x in new_oh]
                dirty_files.add(fp)
                updated_count += 1

    for fp in dirty_files:
        with open(fp, "w", encoding="utf-8") as f:
            json.dump(file_cache[fp], f, ensure_ascii=False, indent=2)
            f.write("\n")

    print(f"[{folder}] Updated {updated_count} questions across {len(dirty_files)} files")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--folders", nargs="+", default=["custom_mocks"])
    parser.add_argument("--start-file", type=int, default=0)
    parser.add_argument("--max-files", type=int, default=0)
    parser.add_argument("--workers", type=int, default=12)
    args = parser.parse_args()

    api_key = load_vlm_key()
    if not api_key:
        raise RuntimeError("VLM_API_KEY not found in server/.env")

    for folder in args.folders:
        process_folder(folder, api_key, start_file=args.start_file, max_files=args.max_files, workers=args.workers)


if __name__ == "__main__":
    main()
