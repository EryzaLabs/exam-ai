import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { AlertTriangle, CheckCircle, X } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import ReportService, { ReportType } from '@/services/report-service';

export interface ReportQuestionTarget {
  questionId: string;
  questionNumber?: number;
  questionText: string;
  testId: string;
  testTitle?: string;
  filename?: string;
}

interface ReportQuestionModalProps {
  visible: boolean;
  target: ReportQuestionTarget | null;
  onClose: () => void;
}

const REPORT_TYPES: Array<{ id: ReportType; label: string }> = [
  { id: 'wrong_answer', label: 'Wrong Answer Key' },
  { id: 'incorrect_question', label: 'Incorrect / Ambiguous Question' },
  { id: 'typo', label: 'Typo / Translation Error' },
  { id: 'inappropriate', label: 'Incomplete Options / Formatting' },
  { id: 'other', label: 'Other Issue' },
];

export default function ReportQuestionModal({
  visible,
  target,
  onClose,
}: ReportQuestionModalProps) {
  const { colors, radii } = useChalkboardTheme();
  const [reportType, setReportType] = useState<ReportType>('wrong_answer');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setReportType('wrong_answer');
      setDescription('');
      setSubmitting(false);
      setSubmitted(false);
      setErrorMsg('');
    }
  }, [visible, target?.questionId]);

  const handleSubmit = async () => {
    if (!target) return;
    const trimmed = description.trim();
    if (!trimmed) {
      setErrorMsg('Please describe the issue briefly so we can fix it.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await ReportService.submitReport({
        userId: 'guest',
        testId: target.testId || target.filename || 'unknown',
        testTitle: target.testTitle,
        filename: target.filename,
        questionId: target.questionId,
        questionNumber: target.questionNumber,
        questionText: target.questionText,
        reportType,
        description: trimmed,
      });
      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to submit report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.line,
              borderRadius: radii.card,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <AlertTriangle size={18} color={colors.accent} />
              <Text style={[styles.title, { color: colors.text }]}>
                Report Question {target?.questionNumber ? `#${target.questionNumber}` : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close report modal">
              <X size={20} color={colors.muted} />
            </TouchableOpacity>
          </View>

          {submitted ? (
            <View style={styles.successBox}>
              <CheckCircle size={40} color={colors.success} />
              <Text style={[styles.successTitle, { color: colors.text }]}>Report Submitted</Text>
              <Text style={[styles.successSub, { color: colors.muted }]}>
                Thank you! Our team will review this question in the Admin Reports queue and fix it.
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.primaryBtn, { backgroundColor: colors.accent, borderRadius: radii.button }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false}>
              {target?.questionText ? (
                <View
                  style={[
                    styles.previewBox,
                    { backgroundColor: colors.surface2, borderColor: colors.line },
                  ]}
                >
                  <Text style={[styles.previewText, { color: colors.muted }]} numberOfLines={3}>
                    {target.questionText}
                  </Text>
                </View>
              ) : null}

              <Text style={[styles.label, { color: colors.text }]}>Issue Type</Text>
              <View style={styles.typeGrid}>
                {REPORT_TYPES.map((t) => {
                  const active = reportType === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => setReportType(t.id)}
                      style={[
                        styles.typeChip,
                        {
                          backgroundColor: active ? colors.accent : colors.surface2,
                          borderColor: active ? colors.accent : colors.line,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.typeChipText,
                          { color: active ? colors.accentText : colors.text },
                        ]}
                      >
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: colors.text, marginTop: 14 }]}>
                Details / Correct Reference
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Option B is correct as per NEP 2020 Para 4.35..."
                placeholderTextColor={colors.muted}
                multiline
                numberOfLines={4}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface2,
                    borderColor: colors.line,
                    color: colors.text,
                  },
                ]}
              />

              {errorMsg ? (
                <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
              ) : null}

              <View style={styles.actions}>
                <TouchableOpacity
                  onPress={onClose}
                  style={[styles.secondaryBtn, { borderColor: colors.line, borderRadius: radii.button }]}
                  disabled={submitting}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSubmit}
                  style={[styles.primaryBtn, { backgroundColor: colors.accent, borderRadius: radii.button }]}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={colors.accentText} />
                  ) : (
                    <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>Submit Report</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    borderWidth: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  previewText: {
    fontSize: 13,
    lineHeight: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  typeChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 12.5,
    marginTop: 8,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  secondaryBtn: {
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    minWidth: 120,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  successBox: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 10,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  successSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
});
