import React, { useState } from 'react';
import { useLanguage } from '@/context/language-context';
import type NativeList from './ExamTestList';
import TestRow from '../chalkboard/TestRow';

export default function ExamTestList({
  tests,
  onStartTest,
  onUnlockPress,
  isSubscribed,
}: React.ComponentProps<typeof NativeList>) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(8);
  const results = tests.filter((test) =>
    test.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="as-ui as-bank">
      <h2>
        {t('Test library', 'टेस्ट संग्रह')} ({results.length})
      </h2>
      {tests.length > 5 && (
        <input
          type="search"
          aria-label={t('Search papers', 'पेपर खोजें')}
          placeholder={t('Search by paper or subject', 'पेपर या विषय खोजें')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(8);
          }}
        />
      )}
      {results.slice(0, limit).map((test) => (
        <TestRow
          key={test.id}
          {...test}
          isLocked={!isSubscribed && test.isLocked}
          status={test.isAttempted ? 'completed' : 'not-started'}
          onStart={() => onStartTest(test)}
          onUnlock={() => onUnlockPress(test)}
        />
      ))}
      {!results.length && <p>{t('No papers found.', 'कोई पेपर नहीं मिला।')}</p>}
      {limit < results.length && (
        <button className="as-btn as-outline" onClick={() => setLimit(limit + 12)}>
          {t('Load more tests', 'और टेस्ट देखें')}
        </button>
      )}
    </section>
  );
}
