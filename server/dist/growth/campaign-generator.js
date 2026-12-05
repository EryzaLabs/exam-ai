"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generate30DayCampaign = generate30DayCampaign;
const content_store_1 = require("./content-store");
const research_agent_1 = require("./research-agent");
const video_producer_1 = require("./video-producer");
const quality_control_1 = require("./quality-control");
const SEO_BRIEFS = [
    { exam: 'pgt', keyword: 'DSSSB PGT mock test', title: 'DSSSB PGT Mock Test & Subject-Wise Previous Year Papers Guide', topic: 'DSSSB PGT Preparation' },
    { exam: 'tgt', keyword: 'DSSSB TGT practice questions', title: 'DSSSB TGT Practice Questions & Bilingual CBT Strategy', topic: 'DSSSB TGT Practice' },
    { exam: 'uppsc', keyword: 'UP Principal previous-year papers', title: 'UP Principal Previous-Year Papers & Administration Syllabus Breakdown', topic: 'UP Principal PYQs' },
    { exam: 'upsc', keyword: 'UPSC Principal preparation', title: 'UPSC Principal Preparation: Complete CCS, GFR & Policy Roadmap', topic: 'UPSC Principal Roadmap' },
    { exam: 'upsc', keyword: 'CCS Conduct Rules MCQs', title: 'CCS (Conduct) Rules, 1964 MCQs with Official Rule Explanations', topic: 'CCS Conduct Rules 1964' },
    { exam: 'upsc', keyword: 'GFR 2017 questions', title: 'General Financial Rules (GFR) 2017 Practice Questions for Principals', topic: 'GFR 2017' },
    { exam: 'upsc', keyword: 'NEP 2020 practice questions', title: 'NEP 2020 Practice Questions for UPSC & UP Principal Exams', topic: 'NEP 2020' },
    { exam: 'uppsc', keyword: 'School leadership and administration MCQs', title: 'School Leadership & Administration MCQs for Principal Aspirants', topic: 'School Leadership' },
    { exam: 'upsc', keyword: 'DSEA 1973 MCQs', title: 'Delhi School Education Act & Rules (DSEA 1973) Important MCQs', topic: 'DSEA 1973' },
    { exam: 'tgt', keyword: 'RTE Act 2009 practice questions', title: 'RTE Act 2009 Practice Questions for DSSSB TGT & Principal', topic: 'RTE Act 2009' },
    { exam: 'upsc', keyword: 'CCS Leave Rules 1972 MCQs', title: 'CCS (Leave) Rules, 1972 MCQs & Service Matter Revision Notes', topic: 'CCS Leave Rules 1972' },
    { exam: 'pgt', keyword: 'Educational pedagogy MCQs', title: 'Educational Psychology & Pedagogy MCQs for DSSSB PGT & TGT', topic: 'Pedagogy & Assessment' },
];
function generate30DayCampaign(startDateIso = new Date().toISOString()) {
    const db = (0, content_store_1.loadGrowthDb)();
    const existingHashes = new Set(db.assets.map((a) => a.dedupeHash));
    const samplesByExam = (0, research_agent_1.sampleVerifiedQuestions)(40);
    const exams = ['upsc', 'uppsc', 'tgt', 'pgt'];
    const startMs = new Date(startDateIso).getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    let created = 0;
    let skippedDuplicates = 0;
    const pushAsset = (asset) => {
        if (existingHashes.has(asset.dedupeHash)) {
            skippedDuplicates++;
            return;
        }
        const qc = (0, quality_control_1.validateContentAsset)(asset, existingHashes);
        asset.publicationStatus = qc.passed ? 'scheduled' : 'draft';
        asset.factualVerificationStatus = qc.passed ? 'verified_from_bank' : 'needs_review';
        db.assets.push(asset);
        existingHashes.add(asset.dedupeHash);
        created++;
    };
    // 1. 60 YouTube Shorts (2/day x 30 days)
    for (let i = 0; i < 60; i++) {
        const day = Math.floor(i / 2);
        const exam = exams[i % exams.length];
        const pool = samplesByExam[exam];
        const q = pool[i % pool.length];
        if (!q)
            continue;
        const contentId = `yt_short_${String(i + 1).padStart(3, '0')}`;
        const durationSec = i % 3 === 0 ? 40 : 25;
        const hook = `Can you solve this ${exam.toUpperCase()} question in 5 seconds?`;
        const cta = 'Attempt 2 Full Tests Free — No Sign-Up Required on Astra Exam AI.';
        const landingUrl = `https://astra.eryzalabs.cloud/exam/${exam}?utm_source=youtube&utm_medium=short&utm_campaign=launch_30d&utm_content=${contentId}`;
        const asset = {
            contentId,
            exam,
            topic: q.topic,
            language: q.questionHi ? 'bilingual' : 'en',
            format: durationSec === 40 ? 'youtube_short_40s' : 'youtube_short_25s',
            platform: 'youtube',
            title: `${exam.toUpperCase()} Mock Challenge: ${q.topic.slice(0, 48)} #Shorts`,
            body: `${hook}\n\nQ: ${q.questionEn}\nAnswer: ${q.answerText}\n${q.explanationEn}\n\n${cta}`,
            script: {
                hook,
                question: q.questionEn,
                options: q.optionsEn,
                correctIndex: q.correctIndex,
                answerText: q.answerText,
                explanation: q.explanationEn,
                cta,
                durationSec,
                captionsSrt: (0, video_producer_1.buildSrtCaptions)({
                    hook,
                    question: q.questionEn,
                    answerText: q.answerText,
                    explanation: q.explanationEn,
                    cta,
                    durationSec,
                }),
            },
            seo: {
                title: `${exam.toUpperCase()} Question: ${q.topic.slice(0, 52)} | Astra Exam AI #Shorts`,
                description: `Practice ${exam.toUpperCase()} ${q.topic} with bilingual explanations.\n\nAttempt 2 Full Tests Free (No Sign-Up Required): ${landingUrl}`,
                tags: [exam.toUpperCase(), q.topic, 'Astra Exam AI', 'Mock Test', 'PYQ'],
                playlist: research_agent_1.EXAM_PLAYLIST_MAP[exam],
            },
            sourceRef: {
                paperFilename: q.paperFilename,
                questionId: `${q.questionId}_yt_${i}`,
                verifiedBy: 'question_bank_audit',
            },
            factualVerificationStatus: 'verified_from_bank',
            publicationStatus: 'scheduled',
            scheduledFor: new Date(startMs + day * dayMs + (i % 2 === 0 ? 9 : 18) * 3600 * 1000).toISOString(),
            retryCount: 0,
            dedupeHash: (0, content_store_1.computeDedupeHash)('youtube', q.paperFilename, `${q.questionId}_yt_${i}`, durationSec === 40 ? 'youtube_short_40s' : 'youtube_short_25s'),
            attribution: {
                utm_source: 'youtube',
                utm_medium: 'short',
                utm_campaign: 'launch_30d',
                utm_content: contentId,
                landingUrl,
            },
            performance: { views: 0, impressions: 0, clicks: 0, freeTestStarts: 0, completions: 0, paidConversions: 0, revenueInr: 0 },
        };
        pushAsset(asset);
    }
    // 2. 90 Telegram Posts (3/day x 30 days: Morning Quiz, Afternoon Explanation, Evening Revision)
    for (let day = 0; day < 30; day++) {
        const exam = exams[day % exams.length];
        const pool = samplesByExam[exam];
        const q = pool[(day + 3) % pool.length];
        if (!q)
            continue;
        const slots = [
            {
                suffix: 'morning_quiz',
                hour: 8,
                format: 'telegram_quiz',
                title: `Morning ${exam.toUpperCase()} Quiz • ${q.topic}`,
                body: q.questionEn,
            },
            {
                suffix: 'afternoon_expl',
                hour: 14,
                format: 'telegram_explanation',
                title: `Answer & Explanation • ${q.topic}`,
                body: `Correct Answer: ${q.answerText}\n\nEnglish: ${q.explanationEn}${q.explanationHi ? `\n\nHindi: ${q.explanationHi}` : ''}`,
            },
            {
                suffix: 'evening_rev',
                hour: 20,
                format: 'telegram_revision',
                title: `Evening Revision (${exam.toUpperCase()}) • ${q.topic}`,
                body: `Key Takeaway from ${q.topic}: ${q.explanationEn.slice(0, 260)}\n\nPractice 2 Full Tests Free — No Sign-Up Required.`,
            },
        ];
        for (const slot of slots) {
            const contentId = `tg_d${String(day + 1).padStart(2, '0')}_${slot.suffix}`;
            const landingUrl = `https://astra.eryzalabs.cloud/exam/${exam}?utm_source=telegram&utm_medium=channel&utm_campaign=launch_30d&utm_content=${contentId}`;
            pushAsset({
                contentId,
                exam,
                topic: q.topic,
                language: q.explanationHi ? 'bilingual' : 'en',
                format: slot.format,
                platform: 'telegram',
                title: slot.title,
                body: slot.body,
                script: slot.format === 'telegram_quiz'
                    ? {
                        hook: slot.title,
                        question: q.questionEn,
                        options: q.optionsEn,
                        correctIndex: q.correctIndex,
                        answerText: q.answerText,
                        explanation: q.explanationEn,
                        cta: 'Attempt 2 Full Tests Free — No Sign-Up Required',
                        durationSec: 0,
                        captionsSrt: '',
                    }
                    : undefined,
                sourceRef: {
                    paperFilename: q.paperFilename,
                    questionId: `${q.questionId}_${slot.suffix}_${day}`,
                    verifiedBy: 'question_bank_audit',
                },
                factualVerificationStatus: 'verified_from_bank',
                publicationStatus: 'scheduled',
                scheduledFor: new Date(startMs + day * dayMs + slot.hour * 3600 * 1000).toISOString(),
                retryCount: 0,
                dedupeHash: (0, content_store_1.computeDedupeHash)('telegram', q.paperFilename, `${q.questionId}_${slot.suffix}_${day}`, slot.format),
                attribution: {
                    utm_source: 'telegram',
                    utm_medium: 'channel',
                    utm_campaign: 'launch_30d',
                    utm_content: contentId,
                    landingUrl,
                },
                performance: { views: 0, impressions: 0, clicks: 0, freeTestStarts: 0, completions: 0, paidConversions: 0, revenueInr: 0 },
            });
        }
    }
    // 3. 12 SEO Article Briefs (3/week x 4 weeks)
    SEO_BRIEFS.forEach((brief, idx) => {
        const contentId = `seo_art_${String(idx + 1).padStart(3, '0')}`;
        const pool = samplesByExam[brief.exam];
        const q = pool[idx % pool.length];
        const landingUrl = `https://astra.eryzalabs.cloud/exam/${brief.exam}?utm_source=organic_seo&utm_medium=article&utm_campaign=launch_30d&utm_content=${contentId}`;
        pushAsset({
            contentId,
            exam: brief.exam,
            topic: brief.topic,
            language: 'bilingual',
            format: 'seo_article_brief',
            platform: 'seo',
            title: brief.title,
            body: `Target Keyword: ${brief.keyword}. Include syllabus overview, 3–5 verified free sample practice questions (no paid keys exposed), bilingual study tips, and internal links to /exam/${brief.exam}.`,
            seo: {
                title: `${brief.title} | Astra Exam AI`,
                description: `Prepare for ${brief.keyword} with bilingual explanations and 2 full-length CBT mock tests free (no sign-up required).`,
                tags: [brief.keyword, brief.topic, brief.exam.toUpperCase()],
                targetKeyword: brief.keyword,
            },
            sourceRef: {
                paperFilename: q?.paperFilename || 'catalog',
                questionId: q?.questionId || contentId,
                verifiedBy: 'question_bank_audit',
            },
            factualVerificationStatus: 'verified_from_bank',
            publicationStatus: 'scheduled',
            scheduledFor: new Date(startMs + Math.floor(idx / 3) * 7 * dayMs + (idx % 3) * 2 * dayMs).toISOString(),
            retryCount: 0,
            dedupeHash: (0, content_store_1.computeDedupeHash)('seo', brief.keyword, contentId, 'seo_article_brief'),
            attribution: {
                utm_source: 'organic_seo',
                utm_medium: 'article',
                utm_campaign: 'launch_30d',
                utm_content: contentId,
                landingUrl,
            },
            performance: { views: 0, impressions: 0, clicks: 0, freeTestStarts: 0, completions: 0, paidConversions: 0, revenueInr: 0 },
        });
    });
    (0, content_store_1.saveGrowthDb)(db);
    (0, content_store_1.appendGrowthAudit)('campaign_30d_generated', { created, skippedDuplicates });
    const totalsByPlatform = {};
    for (const a of db.assets) {
        totalsByPlatform[a.platform] = (totalsByPlatform[a.platform] || 0) + 1;
    }
    return { created, skippedDuplicates, totalsByPlatform };
}
//# sourceMappingURL=campaign-generator.js.map