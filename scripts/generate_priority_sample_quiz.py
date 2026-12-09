#!/usr/bin/env python3
"""
Selects a Tier-1 / Tier-2 High-Priority UPESSC/Principal topic, builds a fresh
12-question (10-15 Qs) free sample test in tests_json/custom_mocks/, and outputs
ready-to-send WhatsApp + Telegram Poll payloads.
"""
import argparse
import glob
import json
import os
import random
import re
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOPIC_DIR = os.path.join(BASE_DIR, "tests_json", "topic_wise")
CUSTOM_DIR = os.path.join(BASE_DIR, "tests_json", "custom_mocks")
HISTORY_FILE = os.path.join(BASE_DIR, "scripts", ".hourly_quiz_history.json")
os.makedirs(CUSTOM_DIR, exist_ok=True)

# Curated Tier-1 & Tier-2 High-Priority topic file patterns (Authority Hot Topics)
PRIORITY_PATTERNS = [
    # Tier 1 — Highest Priority
    ("RTE Act 2009", [r"right_to_education_rte_act_2009_test", r"rte-2009_test"]),
    ("NEP 2020", [r"nep-2020_test", r"national_education_policy_test"]),
    ("Educational Commissions (Radhakrishnan, Mudaliar, Kothari)", [r"Radhakrishnan_Commission", r"Mudaliar_Commission", r"Kothari_Commission"]),
    ("Education Policies (NPE 1986 & NCF)", [r"Regulation_1986_and_NPE_1986", r"ncf-fs_test", r"ncf-se_test"]),
    ("Educational Leadership & Principal Role", [r"Principal_as_a_Leader", r"Powers_and_Duties_of_Principal_UP", r"Supervision_and_Control_in_Schools", r"Decision_Making_Responsibilities_of_Principal", r"Leadership_Theories_test"]),
    ("Office Administration & RTI 2005", [r"rti-2005_test", r"office-procedure_test", r"UP_Janhit_Guarantee_Adhiniyam_2011"]),
    ("Financial Administration, GFR & GeM", [r"General_Financial_Rules_GFR_2017", r"GeM_Government_e_Marketplace", r"PFMS_Public_Financial_Management_System", r"Income_Tax_and_GST"]),
    ("ICT in Education & DIKSHA", [r"DIKSHA_Platform", r"ICT_for_Improving_Teaching_Quality", r"digital_classrooms_lms"]),
    ("Indian Constitution & Education Rights", [r"UPESSC_Ch_030_Fundamental_Rights", r"UPESSC_Ch_031_DPSP", r"Constitutional_Provisions_Related_to_Education", r"Rights_of_Divyang"]),
    # Tier 2 — High Priority UPESSC
    ("UP Intermediate Education Act 1921", [r"Intermediate_Education_Act_1921", r"UP_Intermediate_Act_Rules"]),
    ("UP Education Bodies (UPMSP, SCERT, UPESSC)", [r"UP_Madhyamik_Shiksha_Parishad", r"SCERT_Uttar_Pradesh", r"UP_Education_Service_Selection_Commission", r"Organisational_Structure_UP_Secondary"]),
    ("Educational History (Charter Act 1813 to Sargent Plan)", [r"Charter_Act_1813", r"Macaulays_Minute_1835", r"Woods_Despatch_1854", r"Hunter_Commission_1882", r"Sadler_Commission_1917", r"Wardha_Scheme"]),
    ("Indian Educational Thinkers", [r"Gandhis_Educational_Philosophy", r"Vivekanandas_Educational_Philosophy", r"Tagores_Educational_Philosophy", r"Ambedkars_Educational_Philosophy", r"APJ_Abdul_Kalams_Educational_Philosophy"]),
    ("UP Service Rules & Portals (Leave, Transfer, Manav Sampada)", [r"UP_Specific_Leave_Rules", r"UP_Specific_Transfer_Rules", r"Seniority_Rules_UP_1991", r"HR_Portal_Manav_Sampada", r"Adhiyachan_Portal"]),
    ("Academic Admin & School Management Committee", [r"School_Management_Committee_SMC", r"Academic_Calendar_Preparation", r"Timetable_Preparation", r"Lesson_Planning"]),
    ("UP & National Education Schemes (ALANKAR, Kayakalp, NIPUN, NISHTHA)", [r"Project_ALANKAR_UP", r"Operation_Kayakalp_UP", r"NIPUN_Bharat_Mission", r"NISHTHA_Teacher_Training", r"Sharda_Programme_UP", r"Mission_Prerna_UP"]),
    ("Teacher Awards (National, State & CM Awards)", [r"National_Teachers_Awards", r"UP_State_Teacher_Awards", r"Chief_Minister_Teacher_Awards_UP"]),
]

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

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=12, help="Questions per mini test (10-15)")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    q_count = max(10, min(15, args.count))

    all_files = sorted(glob.glob(os.path.join(TOPIC_DIR, "*.json")))
    hist = load_history()
    recent = set(hist.get("recent_topics", [])[-10:])

    candidates = [p for p in PRIORITY_PATTERNS if p[0] not in recent]
    if not candidates:
        candidates = PRIORITY_PATTERNS

    rng = random.Random()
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
            key = qe.lower()[:160]
            if key in seen:
                continue
            seen.add(key)
            pool.append(dict(q))

    rng.shuffle(pool)
    selected = pool[:q_count]
    for i, q in enumerate(selected, 1):
        q["id"] = i

    slug = re.sub(r"[^a-z0-9]+", "_", group_label.lower()).strip("_")[:48]
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M")
    filename = f"hourly_{slug}.json"
    test_id = f"custom_mocks/{filename}"
    out_path = os.path.join(CUSTOM_DIR, filename)

    payload = {
        "test_id": f"hourly_{slug}",
        "_id": f"hourly_{slug}",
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

    if not args.dry_run:
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        hist["recent_topics"] = (hist.get("recent_topics", []) + [group_label])[-12:]
        save_history(hist)

    # Pick a crisp poll question (fits Telegram 300-char question / 100-char option limits)
    poll_q = None
    for q in selected:
        if len(q["question_english"]) <= 240 and all(len(o) <= 90 for o in q["options_english"]):
            poll_q = q
            break
    if not poll_q:
        poll_q = selected[0]

    ans_idx = ["a", "b", "c", "d"].index(poll_q["correct_answer"])
    platform_url = f"https://astra.eryzalabs.cloud/mock-test?testId={test_id}"

    wa_msg = (
        f"🎯 *Hourly High-Priority Practice Quiz ({len(selected)} Qs)*\n"
        f"📌 *Hot Topic:* {group_label}\n\n"
        f"*Sample Question:*\n{poll_q['question_english']}\n"
        f"A) {poll_q['options_english'][0]}\n"
        f"B) {poll_q['options_english'][1]}\n"
        f"C) {poll_q['options_english'][2]}\n"
        f"D) {poll_q['options_english'][3]}\n\n"
        f"👉 *Attempt all {len(selected)} Questions FREE & check your score + detailed bilingual explanations:*\n"
        f"{platform_url}\n\n"
        f"📚 Unlock 1,000+ UPESSC / Principal Mock Tests & Daily Notes starting at just ₹79/month!"
    )

    out = {
        "topic": group_label,
        "test_id": test_id,
        "file_path": out_path,
        "question_count": len(selected),
        "platform_url": platform_url,
        "whatsapp_message": wa_msg,
        "telegram_poll": {
            "question": f"[{group_label}] {poll_q['question_english'][:250]}",
            "options": [o[:95] for o in poll_q["options_english"]],
            "type": "quiz",
            "correct_option_id": ans_idx,
            "explanation": (poll_q.get("explanation_english") or "")[:195],
            "is_anonymous": True,
        },
    }
    print(json.dumps(out, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
