import React, { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/context/theme-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { Button, Card, ThemeToggle, AstraLogo } from '@/components/chalkboard';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '@/services/firebaseConfig';
import {
  User,
  ArrowRight,
  ArrowLeft,
  Briefcase,
  BookOpen,
  Bell,
  CheckCircle2,
  Award,
  GraduationCap,
  School,
  FileCheck,
  MapPin,
  Sparkles,
  Globe,
  Check,
} from 'lucide-react-native';

const CADRES = [
  { id: 'UPSC', label: 'UPSC', icon: Award },
  { id: 'KVS', label: 'KVS', icon: School },
  { id: 'NVS', label: 'NVS', icon: GraduationCap },
  { id: 'DSSSB', label: 'DSSSB', icon: FileCheck },
  { id: 'State Education Dept', label: 'State Ed. Dept', icon: MapPin },
  { id: 'Other', label: 'Other', icon: Sparkles },
];

const DESIGNATIONS = [
  { id: 'PGT / TGT Teacher', label: 'PGT / TGT Teacher', icon: BookOpen, desc: 'Secondary & Sr. Secondary' },
  { id: 'Vice Principal', label: 'Vice Principal', icon: GraduationCap, desc: 'School administration' },
  { id: 'Principal', label: 'Principal', icon: Award, desc: 'Head of Institution' },
  { id: 'Admin Officer', label: 'Admin Officer', icon: Briefcase, desc: 'Educational admin & GFR' },
  { id: 'Other', label: 'Other', icon: User, desc: 'Aspirant or other post' },
];

const TOPICS = [
  'Education Policy & NEP',
  'Service Matters (CCS/Leave Rules)',
  'Financial Admin (GFR)',
  'Office Procedure & Law',
  'School Management & Pedagogy',
];

export default function ProfileSetupScreen() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { typography, radii } = useChalkboardTheme();
  const { width: windowWidth } = useWindowDimensions();
  const isLargeScreen = windowWidth > 768;

  const [fullName, setFullName] = useState('');
  const [language, setLanguage] = useState<'English' | 'Hindi'>('English');
  const [targetCadre, setTargetCadre] = useState('');
  const [designation, setDesignation] = useState('');
  const [weakestSubject, setWeakestSubject] = useState('');
  const [notifications, setNotifications] = useState(true);

  useEffect(() => {
    if (user?.displayName) {
      setFullName(user.displayName);
    }
  }, [user]);

  const handleNext = () => {
    if (step === 1 && !fullName.trim()) {
      Alert.alert('Error', 'Please enter your name');
      return;
    }
    if (step === 2 && (!targetCadre || !designation)) {
      Alert.alert('Error', 'Please select your cadre and designation');
      return;
    }
    setStep(step + 1);
  };

  const handleBack = () => setStep(step - 1);

  const handleSkip = async () => {
    if (!targetCadre) setTargetCadre('UPSC');
    if (!designation) setDesignation('PGT / TGT Teacher');
    if (!weakestSubject) setWeakestSubject('Education Policy & NEP');
    await saveProfile();
  };

  const saveProfile = async () => {
    if (!user) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    setLoading(true);
    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email || '',
        displayName: fullName.trim() || 'User',
        photoURL: user.photoURL || null,
        phoneNumber: user.phoneNumber || null,
        targetCadre: targetCadre || 'UPSC',
        currentDesignation: designation || 'PGT / TGT Teacher',
        weakestSubject: weakestSubject || 'Education Policy & NEP',
        languagePreference: language,
        notificationsEnabled: notifications,
        profileCompleted: true,
        updatedAt: new Date().toISOString(),
        stats: {
          questionsAttempted: 0,
          accuracy: 0,
          streak: 0,
          totalTests: 0,
          topicStats: {},
        },
      });

      await AsyncStorage.setItem(`@profile_completed_${user.uid}`, 'true');
      router.replace('/');
    } catch (error: any) {
      console.error('Error saving profile:', error);
      Alert.alert('Error', 'Failed to save profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderStepIndicator = () => (
    <View style={styles.stepIndicatorContainer}>
      {[1, 2, 3].map((i) => {
        const done = step > i;
        const active = step >= i;
        return (
          <React.Fragment key={i}>
            <View
              style={[
                styles.stepDot,
                {
                  borderColor: active ? colors.accent : colors.line,
                  backgroundColor: done
                    ? colors.accent
                    : active
                    ? "rgba(224, 168, 0, 0.12)"
                    : colors.surface,
                },
              ]}
            >
              {done ? (
                <Check size={13} color={colors.accentText} />
              ) : (
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? colors.accent : colors.muted,
                  }}
                >
                  {i}
                </Text>
              )}
            </View>
            {i < 3 && (
              <View
                style={[
                  styles.stepLine,
                  { backgroundColor: step > i ? colors.accent : colors.line },
                ]}
              />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollRoot,
            isLargeScreen && { paddingVertical: 32 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <View style={styles.topBar}>
              <View style={styles.topLeft}>
                {step > 1 ? (
                  <TouchableOpacity
                    onPress={handleBack}
                    style={[
                      styles.backBtn,
                      { backgroundColor: colors.surface, borderColor: colors.line },
                    ]}
                  >
                    <ArrowLeft size={16} color={colors.text} />
                  </TouchableOpacity>
                ) : (
                  <AstraLogo />
                )}
              </View>
              <View style={styles.topRight}>
                <ThemeToggle />
                <TouchableOpacity
                  onPress={handleSkip}
                  disabled={loading}
                  style={[
                    styles.skipBtn,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  <Text style={[styles.skipText, { color: colors.muted }]}>Skip</Text>
                </TouchableOpacity>
              </View>
            </View>

            <Card style={styles.card}>
              {renderStepIndicator()}

              <View style={styles.headerBlock}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: colors.text,
                      fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                    },
                  ]}
                >
                  {step === 1
                    ? 'Welcome to Astra Exam AI'
                    : step === 2
                    ? 'Your Exam Profile'
                    : 'Personalize Your Prep'}
                </Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  {step === 1 && 'Confirm your name and preferred exam language.'}
                  {step === 2 && 'Select your target cadre and current role.'}
                  {step === 3 && 'Choose your focus area for tailored mock tests.'}
                </Text>
              </View>

              {step === 1 && (
                <View style={styles.stepBody}>
                  <View style={styles.avatarRow}>
                    {user?.photoURL ? (
                      <Image
                        source={{ uri: user.photoURL }}
                        style={[styles.avatarImg, { borderColor: colors.accent }]}
                      />
                    ) : (
                      <View
                        style={[
                          styles.avatarFallback,
                          {
                            backgroundColor: "rgba(224, 168, 0, 0.12)",
                            borderColor: colors.accent,
                          },
                        ]}
                      >
                        <Text style={[styles.avatarLetter, { color: colors.accent }]}>
                          {fullName ? fullName.charAt(0).toUpperCase() : 'A'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>Full Name</Text>
                    <View
                      style={[
                        styles.inputBox,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.line,
                          borderRadius: radii.button,
                        },
                      ]}
                    >
                      <User size={18} color={colors.muted} />
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        placeholder="Enter your full name"
                        placeholderTextColor={colors.muted}
                        value={fullName}
                        onChangeText={setFullName}
                        autoCapitalize="words"
                        textContentType="name"
                      />
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>Preferred Language</Text>
                    <View style={styles.languageRow}>
                      {(['English', 'Hindi'] as const).map((lang) => {
                        const active = language === lang;
                        return (
                          <TouchableOpacity
                            key={lang}
                            style={[
                              styles.langCard,
                              {
                                backgroundColor: active ? "rgba(224, 168, 0, 0.12)" : colors.bg,
                                borderColor: active ? colors.accent : colors.line,
                                borderRadius: radii.button,
                              },
                            ]}
                            onPress={() => setLanguage(lang)}
                          >
                            <Globe size={18} color={active ? colors.accent : colors.muted} />
                            <Text
                              style={[
                                styles.langTitle,
                                { color: active ? colors.accent : colors.text },
                              ]}
                            >
                              {lang === 'Hindi' ? 'हिंदी (Hindi)' : 'English'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <Text style={[styles.helperText, { color: colors.muted }]}>
                      You can switch between English and Hindi anytime during tests.
                    </Text>
                  </View>
                </View>
              )}

              {step === 2 && (
                <View style={styles.stepBody}>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>Target Cadre</Text>
                    <View style={styles.gridContainer}>
                      {CADRES.map((cadre) => {
                        const Icon = cadre.icon;
                        const isActive = targetCadre === cadre.id;
                        return (
                          <TouchableOpacity
                            key={cadre.id}
                            style={[
                              styles.gridCard,
                              {
                                backgroundColor: isActive ? "rgba(224, 168, 0, 0.12)" : colors.bg,
                                borderColor: isActive ? colors.accent : colors.line,
                                borderRadius: radii.button,
                              },
                            ]}
                            onPress={() => setTargetCadre(cadre.id)}
                          >
                            <Icon size={20} color={isActive ? colors.accent : colors.muted} />
                            <Text
                              style={[
                                styles.gridCardText,
                                { color: isActive ? colors.accent : colors.text },
                              ]}
                            >
                              {cadre.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>Current Designation</Text>
                    {DESIGNATIONS.map((d) => {
                      const Icon = d.icon;
                      const isActive = designation === d.id;
                      return (
                        <TouchableOpacity
                          key={d.id}
                          style={[
                            styles.listCard,
                            {
                              backgroundColor: isActive ? "rgba(224, 168, 0, 0.12)" : colors.bg,
                              borderColor: isActive ? colors.accent : colors.line,
                              borderRadius: radii.button,
                            },
                          ]}
                          onPress={() => setDesignation(d.id)}
                        >
                          <View style={styles.listIconBox}>
                            <Icon size={18} color={isActive ? colors.accent : colors.muted} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.listCardTitle,
                                { color: isActive ? colors.accent : colors.text },
                              ]}
                            >
                              {d.label}
                            </Text>
                            <Text style={[styles.listCardDesc, { color: colors.muted }]}>
                              {d.desc}
                            </Text>
                          </View>
                          {isActive && <CheckCircle2 size={18} color={colors.accent} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {step === 3 && (
                <View style={styles.stepBody}>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.label, { color: colors.text }]}>
                      Priority Focus Area
                    </Text>
                    <Text style={[styles.helperText, { color: colors.muted }]}>
                      We’ll highlight relevant mock sets for your weak areas.
                    </Text>
                    {TOPICS.map((t) => {
                      const isActive = weakestSubject === t;
                      return (
                        <TouchableOpacity
                          key={t}
                          style={[
                            styles.topicCard,
                            {
                              backgroundColor: isActive ? "rgba(224, 168, 0, 0.12)" : colors.bg,
                              borderColor: isActive ? colors.accent : colors.line,
                              borderRadius: radii.button,
                            },
                          ]}
                          onPress={() => setWeakestSubject(t)}
                        >
                          <Text
                            style={[
                              styles.topicText,
                              { color: isActive ? colors.accent : colors.text },
                            ]}
                          >
                            {t}
                          </Text>
                          {isActive && <CheckCircle2 size={18} color={colors.accent} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.notificationCard,
                      {
                        backgroundColor: notifications ? "rgba(224, 168, 0, 0.12)" : colors.bg,
                        borderColor: notifications ? colors.accent : colors.line,
                        borderRadius: radii.button,
                      },
                    ]}
                    onPress={() => setNotifications(!notifications)}
                    activeOpacity={0.8}
                  >
                    <Bell size={20} color={notifications ? colors.accent : colors.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.listCardTitle, { color: colors.text }]}>
                        Practice Reminders
                      </Text>
                      <Text style={[styles.listCardDesc, { color: colors.muted }]}>
                        Keep your daily study streak active.
                      </Text>
                    </View>
                    <CheckCircle2
                      size={20}
                      color={notifications ? colors.accent : colors.line}
                    />
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.footer}>
                <Button
                  title={step === 3 ? 'Complete Setup & Continue' : 'Continue'}
                  onPress={step === 3 ? saveProfile : handleNext}
                  loading={loading}
                  disabled={loading}
                  size="lg"
                  fullWidth
                  icon={<ArrowRight size={18} color={colors.accentText} />}
                />
              </View>
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollRoot: { flexGrow: 1, justifyContent: 'center', padding: 16 },
  container: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topLeft: { flexDirection: 'row', alignItems: 'center' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  skipText: { fontSize: 13, fontWeight: '600' },
  card: { padding: 24, gap: 20 },
  stepIndicatorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { width: 36, height: 2, marginHorizontal: 6, borderRadius: 1 },
  headerBlock: { alignItems: 'center', gap: 6 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4, textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  stepBody: { gap: 18 },
  avatarRow: { alignItems: 'center', marginVertical: 4 },
  avatarImg: { width: 72, height: 72, borderRadius: 36, borderWidth: 2 },
  avatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontSize: 28, fontWeight: '700' },
  fieldGroup: { gap: 8 },
  label: { fontSize: 13.5, fontWeight: '600' },
  helperText: { fontSize: 12.5, lineHeight: 18 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 48,
  },
  input: { flex: 1, fontSize: 15, height: '100%' },
  languageRow: { flexDirection: 'row', gap: 10 },
  langCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderWidth: 1,
  },
  langTitle: { fontSize: 14, fontWeight: '600' },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCard: {
    width: '31%',
    minWidth: 110,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
  },
  gridCardText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
  },
  listIconBox: { width: 28, alignItems: 'center' },
  listCardTitle: { fontSize: 14, fontWeight: '600' },
  listCardDesc: { fontSize: 12, marginTop: 2 },
  topicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
  },
  topicText: { fontSize: 14, fontWeight: '500', flex: 1 },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
  },
  footer: { marginTop: 4 },
});
