import React, { useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Download, AlertTriangle, Wrench } from 'lucide-react-native';
import { useAppConfig } from '@/context/app-config-context';
import { useLanguage } from '@/context/language-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

export default function AppUpdatePrompt() {
  const { updateStatus, updatePolicy, maintenance } = useAppConfig();
  const { t } = useLanguage();
  const { colors, radii } = useChalkboardTheme();
  const [dismissedOptional, setDismissedOptional] = useState(false);

  // Maintenance mode overlay (controlled by remote config)
  if (maintenance?.enabled) {
    return (
      <Modal visible transparent={false} animationType="fade">
        <View style={[styles.fullCenter, { backgroundColor: colors.bg }]}>
          <Wrench size={40} color={colors.accent} />
          <Text style={[styles.title, { color: colors.text, marginTop: 14 }]}>
            {t('Under Brief Maintenance', 'संक्षिप्त रखरखाव जारी है')}
          </Text>
          <Text style={[styles.body, { color: colors.muted }]}>
            {t(maintenance.messageEn, maintenance.messageHi)}
          </Text>
        </View>
      </Modal>
    );
  }

  if (Platform.OS !== 'android' || !updatePolicy) return null;
  if (updateStatus === 'none') return null;
  if (updateStatus === 'optional' && dismissedOptional) return null;

  const isMandatory = updateStatus === 'mandatory';
  const playUrl =
    updatePolicy.playStoreUrl || 'https://play.google.com/store/apps/details?id=com.alaotach.astra';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => !isMandatory && setDismissedOptional(true)}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.card }]}>
          <View style={[styles.iconWrap, { backgroundColor: isMandatory ? colors.dangerBg : colors.surface2 }]}>
            {isMandatory ? (
              <AlertTriangle size={24} color={colors.danger} />
            ) : (
              <Download size={24} color={colors.accent} />
            )}
          </View>

          <Text style={[styles.title, { color: colors.text }]}>
            {isMandatory
              ? t('Update Required', 'अपडेट आवश्यक है')
              : t('Update Available', 'नया अपडेट उपलब्ध है')}
          </Text>

          <Text style={[styles.body, { color: colors.muted }]}>
            {isMandatory
              ? t(updatePolicy.criticalUpdateMessageEn, updatePolicy.criticalUpdateMessageHi)
              : t(updatePolicy.optionalUpdateMessageEn, updatePolicy.optionalUpdateMessageHi)}
          </Text>

          <View style={styles.btnRow}>
            {!isMandatory && (
              <TouchableOpacity
                style={[styles.btn, { borderColor: colors.line, borderWidth: 1, backgroundColor: colors.surface2, borderRadius: radii.button }]}
                onPress={() => setDismissedOptional(true)}
              >
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>
                  {t('Later', 'बाद में')}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.accent, borderRadius: radii.button, flex: 1 }]}
              onPress={() => Linking.openURL(playUrl).catch(() => {})}
            >
              <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 14 }}>
                {t('Update on Play Store', 'Play Store से अपडेट करें')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 8,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  btn: {
    minHeight: 44,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
