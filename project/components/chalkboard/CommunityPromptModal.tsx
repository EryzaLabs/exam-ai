import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FontAwesome5 } from '@expo/vector-icons';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import Modal from './Modal';

export const TELEGRAM_CHANNEL_URL = 'https://t.me/upscprincipalmock';
export const WHATSAPP_GROUP_URL = 'https://chat.whatsapp.com/L7KIgNU8ONv3a0V3SegphF';

const STORAGE_KEY = '@astra_community_prompt_v1';
const COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours between random prompts

export interface CommunityPromptOptions {
  reason?: 'purchase' | 'random';
}

let activeTrigger: ((opts?: CommunityPromptOptions) => void) | null = null;

export function requestCommunityPrompt(opts?: CommunityPromptOptions): void {
  if (activeTrigger) {
    activeTrigger(opts);
  }
}

export async function maybePromptCommunity(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.joined || parsed?.dismissedForever) return;
      if (parsed?.lastShownAt && Date.now() - parsed.lastShownAt < COOLDOWN_MS) return;
    }
    // ~35% random chance when eligible
    if (Math.random() > 0.35) return;
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ lastShownAt: Date.now() })
    ).catch(() => {});
    requestCommunityPrompt({ reason: 'random' });
  } catch {}
}

export default function CommunityPromptModal() {
  const { colors, radii } = useChalkboardTheme();
  const [visible, setVisible] = useState(false);
  const [reason, setReason] = useState<'purchase' | 'random'>('random');

  useEffect(() => {
    activeTrigger = (opts) => {
      setReason(opts?.reason || 'random');
      setVisible(true);
    };
    return () => {
      if (activeTrigger) activeTrigger = null;
    };
  }, []);

  const openExternal = async (url: string) => {
    try {
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ joined: true, lastShownAt: Date.now() })
      ).catch(() => {});
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(url);
      }
    } catch {}
    setVisible(false);
  };

  const handleDismissForever = async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ dismissedForever: true, lastShownAt: Date.now() })
    ).catch(() => {});
    setVisible(false);
  };

  const isPurchase = reason === 'purchase';

  return (
    <Modal
      visible={visible}
      onClose={() => setVisible(false)}
      title={isPurchase ? 'Pass Activated — Join Our Community' : 'Join Astra Exam AI Community'}
      maxWidth={430}
    >
      <View style={styles.body}>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          {isPurchase
            ? 'Welcome to Astra Pro! Join our official Telegram & WhatsApp channels for daily high-yield MCQs, exam circulars, and instant updates.'
            : 'Get daily practice questions, official exam alerts, and strategy notes from fellow Principal & TGT/PGT aspirants.'}
        </Text>

        <TouchableOpacity
          style={[
            styles.channelBtn,
            {
              backgroundColor: 'rgba(34, 158, 217, 0.12)',
              borderColor: '#229ED9',
              borderRadius: radii.button,
            },
          ]}
          onPress={() => openExternal(TELEGRAM_CHANNEL_URL)}
          activeOpacity={0.8}
        >
          <View style={[styles.iconBadge, { backgroundColor: '#229ED9' }]}>
            <FontAwesome5 name="telegram-plane" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.channelTitle, { color: colors.text }]}>
              Join Telegram Channel
            </Text>
            <Text style={[styles.channelSub, { color: colors.muted }]}>
              t.me/upscprincipalmock
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.channelBtn,
            {
              backgroundColor: 'rgba(37, 211, 102, 0.12)',
              borderColor: '#25D366',
              borderRadius: radii.button,
            },
          ]}
          onPress={() => openExternal(WHATSAPP_GROUP_URL)}
          activeOpacity={0.8}
        >
          <View style={[styles.iconBadge, { backgroundColor: '#25D366' }]}>
            <FontAwesome5 name="whatsapp" size={19} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.channelTitle, { color: colors.text }]}>
              Join WhatsApp Channel
            </Text>
            <Text style={[styles.channelSub, { color: colors.muted }]}>
              Official Aspirant Updates & Doubt Support
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.footerRow}>
          <TouchableOpacity onPress={handleDismissForever} hitSlop={8}>
            <Text style={[styles.laterText, { color: colors.muted }]}>
              Already joined / Don't show again
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setVisible(false)} hitSlop={8}>
            <Text style={[styles.closeText, { color: colors.text }]}>
              Maybe later
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 12,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 4,
  },
  channelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderWidth: 1.5,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  channelSub: {
    fontSize: 12,
    marginTop: 1,
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    paddingTop: 6,
  },
  laterText: {
    fontSize: 12,
  },
  closeText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
