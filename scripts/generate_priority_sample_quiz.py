#!/usr/bin/env python3
"""
Selects a Tier-1 / Tier-2 High-Priority UPESSC/Principal topic, builds a fresh
12-question (10-15 Qs) free sample test in tests_json/custom_mocks/, renders
a 1080x1350 PNG question card via headless Chromium, and outputs ready-to-send
WhatsApp + Telegram Poll/Photo payloads.
"""
import argparse
import glob
import html
import json
import os
import random
import re
import subprocess
import urllib.parse
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOPIC_DIR = os.path.join(BASE_DIR, "tests_json", "topic_wise")
CUSTOM_DIR = os.path.join(BASE_DIR, "tests_json", "custom_mocks")
CARD_DIR = os.path.join(BASE_DIR, "uploads", "quiz_cards")
HISTORY_FILE = os.path.join(BASE_DIR, "scripts", ".hourly_quiz_history.json")
CHROME_BIN = os.path.expanduser(
    "~/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
)
os.makedirs(CUSTOM_DIR, exist_ok=True)
os.makedirs(CARD_DIR, exist_ok=True)

PRIORITY_PATTERNS = [
    ("RTE Act, 2009", [r"right_to_education_rte_act_2009_test", r"rte-2009_test"]),
    ("NEP 2020", [r"nep-2020_test", r"national_education_policy_test"]),
    ("Educational Commissions", [r"Radhakrishnan_Commission", r"Mudaliar_Commission", r"Kothari_Commission"]),
    ("Education Policies (NPE 1986 & NCF)", [r"Regulation_1986_and_NPE_1986", r"ncf-fs_test", r"ncf-se_test"]),
    ("Educational Leadership & Principal Role", [r"Principal_as_a_Leader", r"Powers_and_Duties_of_Principal_UP", r"Supervision_and_Control_in_Schools", r"Decision_Making_Responsibilities_of_Principal", r"Leadership_Theories_test"]),
    ("Office Administration & RTI 2005", [r"rti-2005_test", r"office-procedure_test", r"UP_Janhit_Guarantee_Adhiniyam_2011"]),
    ("Financial Admin, GFR & GeM", [r"General_Financial_Rules_GFR_2017", r"GeM_Government_e_Marketplace", r"PFMS_Public_Financial_Management_System", r"Income_Tax_and_GST"]),
    ("ICT in Education & DIKSHA", [r"DIKSHA_Platform", r"ICT_for_Improving_Teaching_Quality", r"digital_classrooms_lms"]),
    ("Indian Constitution & Education", [r"UPESSC_Ch_030_Fundamental_Rights", r"UPESSC_Ch_031_DPSP", r"Constitutional_Provisions_Related_to_Education", r"Rights_of_Divyang"]),
    ("UP Intermediate Education Act 1921", [r"Intermediate_Education_Act_1921", r"UP_Intermediate_Act_Rules"]),
    ("UP Education Bodies (UPMSP, SCERT, UPESSC)", [r"UP_Madhyamik_Shiksha_Parishad", r"SCERT_Uttar_Pradesh", r"UP_Education_Service_Selection_Commission", r"Organisational_Structure_UP_Secondary"]),
    ("Educational History (Charter Act 1813)", [r"Charter_Act_1813", r"Macaulays_Minute_1835", r"Woods_Despatch_1854", r"Hunter_Commission_1882", r"Sadler_Commission_1917", r"Wardha_Scheme"]),
    ("Indian Educational Thinkers", [r"Gandhis_Educational_Philosophy", r"Vivekanandas_Educational_Philosophy", r"Tagores_Educational_Philosophy", r"Ambedkars_Educational_Philosophy", r"APJ_Abdul_Kalams_Educational_Philosophy"]),
    ("UP Service Rules & Manav Sampada", [r"UP_Specific_Leave_Rules", r"UP_Specific_Transfer_Rules", r"Seniority_Rules_UP_1991", r"HR_Portal_Manav_Sampada", r"Adhiyachan_Portal"]),
    ("Academic Admin & SMC", [r"School_Management_Committee_SMC", r"Academic_Calendar_Preparation", r"Timetable_Preparation", r"Lesson_Planning"]),
    ("UP & National Schemes (ALANKAR, Kayakalp, NIPUN)", [r"Project_ALANKAR_UP", r"Operation_Kayakalp_UP", r"NIPUN_Bharat_Mission", r"NISHTHA_Teacher_Training", r"Sharda_Programme_UP", r"Mission_Prerna_UP"]),
    ("Teacher Awards (National, State & CM)", [r"National_Teachers_Awards", r"UP_State_Teacher_Awards", r"Chief_Minister_Teacher_Awards_UP"]),
]

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Astra Question Post</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:wght@500;600&display=swap">
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{width:1080px;height:1350px;background:radial-gradient(ellipse at 50% 30%,#17302a 0,#101c18 60%,#0b1411 100%);color:#edf2ea;font:400 32px/1.4 Inter,system-ui,sans-serif;padding:72px;display:flex;flex-direction:column}}
.top{{display:flex;justify-content:space-between;align-items:center}}
.top svg{{width:68px;height:68px}}
.pill{{font-size:28px;color:#9bb0a5;border:1px solid #2b4239;border-radius:99px;padding:6px 22px}}
h1{{font:600 76px/1.08 Newsreader,Georgia,serif;letter-spacing:-.01em;margin-top:40px}}
h1 span{{color:#f2c94c}}
.sub{{color:#b9cac1;margin-top:12px;font-size:32px}}
.card{{margin-top:34px;padding:34px 34px 26px;border:1px solid #2b4239;border-radius:20px;background:#142320}}
.q{{font:600 {q_font_size}px/1.28 Newsreader,Georgia,serif;color:#fff}}
.opts{{display:grid;gap:12px;margin-top:26px}}
.o{{display:grid;grid-template-columns:52px 1fr;align-items:center;gap:16px;padding:14px 20px;border:1px solid #2b4239;border-radius:14px;background:#182822;color:#e4ede7;font-size:30px;line-height:1.25}}
.o i{{font-style:normal;width:46px;height:46px;border-radius:50%;border:1.5px solid #3a5448;display:grid;place-items:center;font-size:26px;font-weight:500;color:#b9cac1}}
.ft{{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:24px}}
.ft .t{{font-size:28px;color:#9bb0a5;line-height:1.4}}
.ft .t b{{display:block;color:#edf2ea;font-weight:600;font-size:32px}}
.btn{{background:#f2c94c;color:#1b1500;font-weight:600;font-size:34px;padding:22px 40px;border-radius:99px;white-space:nowrap}}
</style></head><body>
<div class="top"><svg viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#f2c94c"/><polyline points="9,32 20,8 31,32" fill="none" stroke="#16241f" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 19.2L21.4 22.6L24.8 24L21.4 25.4L20 28.8L18.6 25.4L15.2 24L18.6 22.6Z" fill="#16241f"/></svg><span class="pill">UPSC / UPESSC Principal &amp; VP</span></div>
<h1>Quiz: <span>{topic_escaped}</span></h1>
<p class="sub">Exam-style question. Can you get it right?</p>
<div class="card">
<p class="q">{q_escaped}</p>
<div class="opts">
<div class="o"><i>A</i>{o0}</div>
<div class="o"><i>B</i>{o1}</div>
<div class="o"><i>C</i>{o2}</div>
<div class="o"><i>D</i>{o3}</div>
</div></div>
<div class="ft"><div class="t"><b>Reply with A, B, C or D</b>Attempt the full free test &amp; solutions.<br>astraa.study</div><div class="btn">Try the free mock</div></div>
</body></html>"""

def load_history():
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"recent_topics": []}

def save_history(hist):
    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(hist, f, ensure_ascii=False, indent=2)

def render_card_png(topic_label, poll_q, out_png_path):
    q_len = len(poll_q["question_english"])
    q_font_size = 34 if q_len > 170 else 40
    html_str = HTML_TEMPLATE.format(
        topic_escaped=html.escape(topic_label),
        q_font_size=q_font_size,
        q_escaped=html.escape(poll_q["question_english"]),
        o0=html.escape(poll_q["options_english"][0]),
        o1=html.escape(poll_q["options_english"][1]),
        o2=html.escape(poll_q["options_english"][2]),
        o3=html.escape(poll_q["options_english"][3]),
    )
    html_path = out_png_path.replace(".png", ".html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html_str)
    if os.path.exists(CHROME_BIN):
        subprocess.run(
            [
                CHROME_BIN,
                "--headless",
                "--disable-gpu",
                "--no-sandbox",
                f"--screenshot={out_png_path}",
                "--window-size=1080,1350",
                "--hide-scrollbars",
                f"file://{html_path}",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return True
    return False

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=12, help="Questions per mini test (10-15)")
    parser.add_argument("--source", choices=["auto", "important", "topic_wise"], default="auto", help="Question source pool")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--send-telegram", action="store_true", help="Send PNG card + Quiz Poll via Telegram Bot API")
    parser.add_argument("--send-whatsapp", action="store_true", help="Upload PNG card + send to WhatsApp groups via Beeper Desktop API")
    args = parser.parse_args()
    q_count = max(10, min(15, args.count))

    hist = load_history()
    rng = random.Random()
    imp_files = sorted(glob.glob(os.path.join(CUSTOM_DIR, "imp_*.json")))
    use_important = (args.source == "important") or (args.source == "auto" and len(imp_files) > 0)

    if use_important and imp_files:
        recent_imp = set(hist.get("recent_important", [])[-max(1, len(imp_files) - 1):])
        imp_candidates = [fp for fp in imp_files if os.path.basename(fp) not in recent_imp] or imp_files
        chosen_fp = rng.choice(imp_candidates)
        matched_files = [chosen_fp]
        with open(chosen_fp, "r", encoding="utf-8") as cf:
            meta = json.load(cf)
        group_label = (meta.get("topic") or meta.get("title") or os.path.basename(chosen_fp)).replace(" (Important Quiz)", "")
        if not args.dry_run:
            hist["recent_important"] = (hist.get("recent_important", []) + [os.path.basename(chosen_fp)])[-30:]
            save_history(hist)
    else:
        all_files = sorted(glob.glob(os.path.join(TOPIC_DIR, "*.json")))
        recent = set(hist.get("recent_topics", [])[-10:])
        candidates = [p for p in PRIORITY_PATTERNS if p[0] not in recent] or PRIORITY_PATTERNS
        group_label, regexes = rng.choice(candidates)
        matched_files = [
            fp for fp in all_files
            if any(re.search(rx, os.path.basename(fp), re.I) for rx in regexes)
        ]
        if not matched_files:
            raise RuntimeError(f"No matching files found for {group_label}")

    pool = []
    seen = set()
    for fp in matched_files:
        with open(fp, "r", encoding="utf-8") as f:
            d = json.load(f)
        for q in d.get("questions", []):
            qe = (q.get("question_english") or "").strip()
            oe = q.get("options_english") or []
            oh = q.get("options_hindi") or []
            if len(qe) < 15 or len(oe) != 4 or len(oh) != 4:
                continue
            if q.get("correct_answer") not in ("a", "b", "c", "d"):
                continue
            # Exclude Assertion-Reasoning questions
            if re.search(
                r"(assertion\s*\(a\)|reason\s*\(r\)|labelled\s+as\s+assertion|assertion\s+and\s+reason|both\s*\(a\)\s*and\s*\(r\))",
                qe,
                re.I,
            ) or any(
                re.search(r"(both\s*\(a\)\s*and\s*\(r\)|\(a\)\s+is\s+(true|correct).*\(r\))", o, re.I)
                for o in oe
            ):
                continue
            key = qe.lower()[:160]
            if key in seen:
                continue
            seen.add(key)
            pool.append(dict(q))

    def toughness_score(q):
        qe = q["question_english"]
        diff = str(q.get("difficulty") or "").lower()
        sc = 0
        if diff == "hard":
            sc += 500
        elif diff == "medium":
            sc += 200
        # Reward analytical / scenario / multi-clause questions
        if 110 <= len(qe) <= 450:
            sc += 250 + min(len(qe), 320)
        elif len(qe) > 450:
            sc += 350
        if re.search(
            r"(consider the following|which of the statements|1\.\s+.*2\.|i\.\s+.*ii\.|list\s*-?\s*i|match\s+the\s+following|only\s+1\s+and\s+2|1,\s*2\s+and\s+3)",
            qe + " " + " ".join(oe),
            re.I | re.S,
        ):
            sc += 260
        if re.search(r"(which of the following|incorrect|not true|exception|scenario|principal|section|article|rule)", qe, re.I):
            sc += 120
        return sc

    def is_longest_correct(q):
        oe = q.get("options_english") or []
        ans = str(q.get("correct_answer") or "").strip().lower()
        if len(oe) != 4 or ans not in ("a", "b", "c", "d"):
            return False
        idx = ord(ans) - ord("a")
        lengths = [len(str(o or "").strip()) for o in oe]
        max_len = max(lengths)
        return lengths[idx] == max_len and lengths.count(max_len) == 1

    def option_balance_score(q):
        oe = q.get("options_english") or []
        lengths = [len(str(o or "").strip()) for o in oe]
        if not lengths or min(lengths) == 0:
            return -500
        max_l = max(lengths)
        min_l = min(lengths)
        ratio = max_l / min_l
        score = 0
        # Prefer concise, exam-crisp options (not bloated paragraphs)
        if max_l <= 95:
            score += 180
        elif max_l <= 130:
            score += 80
        else:
            score -= min(240, max_l - 130)
        # Prefer balanced option lengths so no single option stands out
        if ratio <= 1.45:
            score += 160
        elif ratio <= 1.85:
            score += 60
        else:
            score -= int((ratio - 1.85) * 120)
        return score

    # Sort pool by toughness + option balance, penalizing longest-option-correct
    pool.sort(
        key=lambda q: (
            toughness_score(q)
            + option_balance_score(q)
            - (260 if is_longest_correct(q) else 0)
            + rng.randint(0, 70)
        ),
        reverse=True,
    )

    # Balance selection so at most ~20% of questions have the longest option as correct
    max_longest = max(1, q_count // 5)
    selected = []
    longest_used = 0
    overflow = []
    for q in pool:
        if len(selected) >= q_count:
            break
        if is_longest_correct(q):
            if longest_used < max_longest:
                selected.append(q)
                longest_used += 1
            else:
                overflow.append(q)
        else:
            selected.append(q)
    while len(selected) < q_count and overflow:
        selected.append(overflow.pop(0))
    for i, q in enumerate(selected, 1):
        # Preserve each question's original unique ID so old attempts/submissions never collide
        if not q.get("id"):
            q["id"] = f"{slug if 'slug' in locals() else 'q'}_{i}"

    slug = re.sub(r"[^a-z0-9]+", "_", group_label.lower()).strip("_")[:40]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M")
    filename = f"hourly_{slug}_{stamp}.json"
    test_id = f"custom_mocks/{filename}"
    out_path = os.path.join(CUSTOM_DIR, filename)
    card_png = os.path.join(CARD_DIR, f"hourly_{slug}_{stamp}.png")

    payload = {
        "test_id": f"hourly_{slug}_{stamp}",
        "_id": f"hourly_{slug}_{stamp}",
        "test_name": f"Hot Topic Practice: {group_label} ({len(selected)} Qs)",
        "title": f"Hot Topic Practice: {group_label} ({len(selected)} Qs)",
        "type": "custom_mock",
        "exam": "uppsc",
        "examBoard": "UPESSC",
        "topic": group_label,
        "isFree": True,
        "isAlwaysFree": True,
        "price": 0,
        "duration_minutes": 15,
        "total_questions": len(selected),
        "totalQuestions": len(selected),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "questions": selected,
    }

    # Pick a tough, long analytical card/poll question that still fits Telegram 300-char poll limit
    poll_q = next(
        (
            q for q in selected
            if 100 <= len(q["question_english"]) <= 255
            and all(len(o) <= 95 for o in q["options_english"])
        ),
        next(
            (q for q in selected if len(q["question_english"]) <= 260 and all(len(o) <= 95 for o in q["options_english"])),
            selected[0],
        ),
    )

    if not args.dry_run:
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        render_card_png(group_label, poll_q, card_png)
        hist["recent_topics"] = (hist.get("recent_topics", []) + [group_label])[-12:]
        save_history(hist)

    ans_idx = ["a", "b", "c", "d"].index(poll_q["correct_answer"])
    encoded_fn = urllib.parse.quote(test_id, safe="")
    platform_url = f"https://astraa.study/mock-test?filename={encoded_fn}"

    wa_msg = (
        f"Quiz on {group_label}\n"
        f"UPSC / UPESSC Principal and Vice-Principal\n\n"
        f"You can attempt the complete test free on our website: {len(selected)} bilingual questions, 15 minutes, solutions after. No sign-up needed.\n"
        f"{platform_url}"
    )

    tg_poll_obj = {
        "question": f"[{group_label}] {poll_q['question_english'][:250]}",
        "options": [o[:95] for o in poll_q["options_english"]],
        "type": "quiz",
        "correct_option_id": ans_idx,
        "explanation": (poll_q.get("explanation_english") or "")[:195],
        "is_anonymous": True,
    }

    tg_result = None
    if args.send_telegram and not args.dry_run:
        env_map = {}
        env_path = os.path.join(BASE_DIR, "server", ".env")
        if os.path.exists(env_path):
            with open(env_path, "r", encoding="utf-8") as ef:
                for ln in ef:
                    if "=" in ln and not ln.strip().startswith("#"):
                        k, v = ln.split("=", 1)
                        env_map[k.strip()] = v.strip().strip("'\"")
        bot_token = env_map.get("TELEGRAM_BOT_TOKEN")
        chan_id = env_map.get("TELEGRAM_CHANNEL_ID")
        if bot_token and chan_id:
            import requests
            with open(card_png, "rb") as img:
                r1 = requests.post(
                    f"https://api.telegram.org/bot{bot_token}/sendPhoto",
                    data={"chat_id": chan_id, "caption": wa_msg},
                    files={"photo": img},
                    timeout=25,
                ).json()
            r2 = requests.post(
                f"https://api.telegram.org/bot{bot_token}/sendPoll",
                data={
                    "chat_id": chan_id,
                    "question": tg_poll_obj["question"],
                    "options": json.dumps(tg_poll_obj["options"]),
                    "type": "quiz",
                    "correct_option_id": tg_poll_obj["correct_option_id"],
                    "explanation": tg_poll_obj["explanation"],
                    "is_anonymous": True,
                },
                timeout=25,
            ).json()
            tg_result = {"photo_ok": r1.get("ok"), "poll_ok": r2.get("ok")}

    wa_result = None
    if args.send_whatsapp and not args.dry_run:
        import base64, requests
        mcp_cfg = os.path.expanduser("~/.gemini/config/mcp_config.json")
        beeper_token = ""
        if os.path.exists(mcp_cfg):
            with open(mcp_cfg, "r", encoding="utf-8") as mf:
                auth_hdr = json.load(mf).get("mcpServers", {}).get("beeper", {}).get("headers", {}).get("Authorization", "")
                beeper_token = auth_hdr.replace("Bearer ", "").strip()
        if beeper_token:
            b_headers = {"Authorization": f"Bearer {beeper_token}", "Content-Type": "application/json"}
            with open(card_png, "rb") as img:
                b64 = base64.b64encode(img.read()).decode("ascii")
            up = requests.post(
                "http://127.0.0.1:23373/v1/assets/upload/base64",
                headers=b_headers,
                json={"content": b64, "fileName": os.path.basename(card_png), "mimeType": "image/png"},
                timeout=25,
            )
            if up.ok:
                upload_id = up.json()["uploadID"]
                wa_result = {}
                for cid in ["616", "534"]:
                    sr = requests.post(
                        f"http://127.0.0.1:23373/v1/chats/{cid}/messages",
                        headers=b_headers,
                        json={"text": wa_msg, "attachment": {"uploadID": upload_id}},
                        timeout=25,
                    )
                    wa_result[cid] = sr.ok

    out = {
        "topic": group_label,
        "test_id": test_id,
        "file_path": out_path,
        "card_image_path": card_png,
        "question_count": len(selected),
        "platform_url": platform_url,
        "whatsapp_message": wa_msg,
        "telegram_poll": tg_poll_obj,
        "telegram_sent": tg_result,
        "whatsapp_sent": wa_result,
    }
    print(json.dumps(out, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
