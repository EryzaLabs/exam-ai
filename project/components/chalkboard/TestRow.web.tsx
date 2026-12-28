import React from 'react';
import { FileText, Download, Lock, CheckCircle } from 'lucide-react';
import { useSub } from '@/context/subscription-context';
import { useLanguage } from '@/context/language-context';
import type { TestRowProps } from './TestRow';

export default function TestRow({
  title,
  questionCount,
  marks,
  durationMinutes,
  isFree,
  isLocked,
  status,
  score,
  onStart,
  onUnlock,
  onReview,
  onDownloadPdf,
}: TestRowProps) {
  const { t } = useLanguage();
  const { isSubscribed } = useSub();
  const locked = !isSubscribed && !!isLocked;
  const review = status === 'completed' && !!onReview;
  const resume = status === 'in-progress';
  const action = locked
    ? t('Unlock', 'अनलॉक करें')
    : review
      ? t('Review', 'समीक्षा')
      : resume
        ? t('Resume', 'जारी रखें')
        : t('Start', 'शुरू करें');
  return (
    <article className="as-ui as-paper as-row as-panel">
      <span className={'as-tile ' + (locked ? 'orange' : review ? 'green' : 'blue')}>
        {locked ? <Lock /> : review ? <CheckCircle /> : <FileText />}
      </span>
      <div className="as-grow">
        <strong>{title}</strong>
        <div className="as-info">
          {locked ? (
            <b>{t('Series pass', 'सीरीज़ पास')}</b>
          ) : review && score != null ? (
            <b>{Math.round(score)}%</b>
          ) : isFree && !isSubscribed ? (
            <b>{t('Free', 'निःशुल्क')}</b>
          ) : null}
          {questionCount} {t('questions', 'प्रश्न')} · {durationMinutes} {t('min', 'मिनट')}
          {marks ? ' · ' + marks + t(' marks', ' अंक') : ''}
        </div>
      </div>
      <div className="as-actions">
        {!locked && onDownloadPdf && (
          <button
            className="as-btn as-outline"
            aria-label={'PDF · ' + title}
            onClick={onDownloadPdf}
          >
            <Download size={16} />
            PDF
          </button>
        )}
        <button
          className={locked || review ? 'as-btn as-outline' : 'as-btn'}
          aria-label={action + ' · ' + title}
          onClick={locked ? onUnlock : review ? onReview : onStart}
        >
          {action}
        </button>
      </div>
    </article>
  );
}
