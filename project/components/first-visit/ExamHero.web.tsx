import React from 'react';
import { Play } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import type { ComponentProps } from 'react';
import type ExamHeroNative from './ExamHero';

export default function ExamHero({
  examName,
  sampleQuestionCount,
  sampleDurationMinutes,
  onStartSampleTest,
  isSubscribed,
}: ComponentProps<typeof ExamHeroNative>) {
  const { t } = useLanguage();
  return (
    <section className="as-ui as-hero">
      <span className="as-kicker">
        {isSubscribed
          ? t('Series pass active', 'सीरीज़ पास सक्रिय')
          : t('Free sample test', 'निःशुल्क नमूना टेस्ट')}
      </span>
      <h1>{examName}</h1>
      <p>
        {[
          sampleQuestionCount && sampleQuestionCount + t(' questions', ' प्रश्न'),
          sampleDurationMinutes && sampleDurationMinutes + t(' min', ' मिनट'),
          t('English & Hindi', 'अंग्रेज़ी और हिंदी'),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <button className="as-btn as-gold" onClick={onStartSampleTest}>
        <Play size={16} fill="currentColor" />
        {isSubscribed
          ? t('Start mock test', 'मॉक टेस्ट शुरू करें')
          : t('Try a free test', 'निःशुल्क टेस्ट दें')}
      </button>
    </section>
  );
}
