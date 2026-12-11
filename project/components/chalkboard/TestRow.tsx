import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Lock, Play, RotateCcw, CheckCircle, ArrowRight, FileText } from 'lucide-react-native';
import { useSub } from '@/context/subscription-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import Pill from './Pill';
import Button from './Button';

export interface TestRowProps {
  id: string;
  title: string;
  questionCount: number;
  marks?: number;
  durationMinutes: number;
  isFree?: boolean;
  isLocked?: boolean;
  status?: 'not-started' | 'in-progress' | 'completed';
  score?: number; // accuracy percentage or marks
  onStart: () => void;
  onUnlock?: () => void;
  onReview?: () => void;
  onDownloadPdf?: () => void;
}

export default function TestRow({
  id,
  title,
  questionCount,
  marks,
  durationMinutes,
  isFree = false,
  isLocked = false,
  status = 'not-started',
  score,
  onStart,
  onUnlock,
  onReview,
  onDownloadPdf,
}: TestRowProps) {
  const { colors, radii } = useChalkboardTheme();
  const { isSubscribed } = useSub();

  const isActuallyLocked = isSubscribed ? false : isLocked;
  const isActuallyFree = isSubscribed ? false : isFree;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          borderRadius: radii.card,
          opacity: isActuallyLocked ? 0.8 : 1,
        },
      ]}
    >
      <View style={styles.leftInfo}>
        <View style={styles.titleRow}>
          <Text
            style={[
              styles.title,
              { color: isActuallyLocked ? colors.muted : colors.text },
            ]}
            numberOfLines={2}
          >
            {title}
          </Text>
        </View>

        <View style={styles.metaRow}>
          {isActuallyFree ? (
            <Pill label="Free" variant="free" />
          ) : isActuallyLocked ? (
            <Pill
              label="Series Pass"
              variant="series"
              icon={<Lock size={11} color={colors.muted} />}
            />
          ) : status === 'completed' ? (
            <Pill
              label={score !== undefined ? `${Math.round(score)}% Score` : 'Completed'}
              variant="owned"
              icon={<CheckCircle size={11} color={colors.success} />}
            />
          ) : isSubscribed ? (
            <Pill
              label="Unlocked"
              variant="owned"
              icon={<CheckCircle size={11} color={colors.success} />}
            />
          ) : null}

          <Text style={[styles.metaText, { color: colors.muted }]}>
            {questionCount} Qs
          </Text>
          <Text style={[styles.bullet, { color: colors.line }]}>•</Text>
          <Text style={[styles.metaText, { color: colors.muted }]}>
            {durationMinutes} mins
          </Text>
          {marks ? (
            <>
              <Text style={[styles.bullet, { color: colors.line }]}>•</Text>
              <Text style={[styles.metaText, { color: colors.muted }]}>
                {marks} marks
              </Text>
            </>
          ) : null}
        </View>
      </View>

      <View style={[styles.rightAction, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
        {!isActuallyLocked && onDownloadPdf ? (
          <Button
            title="PDF"
            variant="secondary"
            size="sm"
            onPress={onDownloadPdf}
            icon={<FileText size={13} color={colors.text} />}
          />
        ) : null}
        {isActuallyLocked ? (
          <Button
            title="Unlock"
            variant="secondary"
            size="sm"
            onPress={onUnlock}
            icon={<Lock size={13} color={colors.muted} />}
          />
        ) : status === 'completed' && onReview ? (
          <Button
            title="Review"
            variant="secondary"
            size="sm"
            onPress={onReview}
          />
        ) : status === 'in-progress' ? (
          <Button
            title="Resume"
            variant="primary"
            size="sm"
            onPress={onStart}
            iconRight={<ArrowRight size={13} color={colors.accentText} />}
          />
        ) : (
          <Button
            title={isActuallyFree ? 'Start free' : 'Start'}
            variant="primary"
            size="sm"
            onPress={onStart}
            iconRight={<Play size={12} color={colors.accentText} fill={colors.accentText} />}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 10,
  },
  leftInfo: {
    flex: 1,
  },
  titleRow: {
    marginBottom: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  bullet: {
    fontSize: 12,
  },
  rightAction: {
    alignItems: 'flex-end',
  },
});
