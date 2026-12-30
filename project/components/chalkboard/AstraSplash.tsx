import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { AstraMark } from './AstraLogo';

export interface AstraSplashProps {
  subtitle?: string;
}

export default function AstraSplash({ subtitle }: AstraSplashProps) {
  const { colors, typography } = useChalkboardTheme();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(12)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const sweep = useRef(new Animated.Value(-1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.07,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const sweepLoop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );

    pulseLoop.start();
    sweepLoop.start();

    return () => {
      pulseLoop.stop();
      sweepLoop.stop();
    };
  }, [fade, pulse, rise, sweep]);

  const sweepTranslate = sweep.interpolate({
    inputRange: [-1, 1],
    outputRange: [-90, 90],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Animated.View
        style={[
          styles.center,
          {
            opacity: fade,
            transform: [{ translateY: rise }],
          },
        ]}
      >
        <View style={styles.markWrap}>
          <Animated.View
            style={[
              styles.haloOuter,
              {
                backgroundColor: colors.accent,
                transform: [{ scale: pulse }],
              },
            ]}
          />
          <View style={styles.markCard}>
            <AstraMark size={72} />
          </View>
        </View>

        <View style={styles.wordmarkWrap}>
          <Text
            style={[
              styles.wordmark,
              { color: colors.text, fontFamily: typography.headingFamily },
            ]}
          >
            Astra Exam
          </Text>
        </View>

        <Text style={[styles.tagline, { color: colors.muted }]}>
          {subtitle || 'UPSC  ·  UPESSC  ·  DSSSB  Exam Prep'}
        </Text>

        <View style={[styles.track, { backgroundColor: colors.line }]}>
          <Animated.View
            style={[
              styles.bar,
              {
                backgroundColor: colors.accent,
                transform: [{ translateX: sweepTranslate }],
              },
            ]}
          />
        </View>
      </Animated.View>

      <Text style={[styles.footer, { color: colors.muted }]}>ASTRA EXAM AI</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  markWrap: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  haloOuter: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 32,
    opacity: 0.14,
  },
  markCard: {
    borderRadius: 20,
    elevation: 10,
    shadowColor: '#f2c94c',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
  },
  wordmarkWrap: {
    marginBottom: 6,
  },
  wordmark: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.8,
    textAlign: 'center',
    marginBottom: 26,
  },
  track: {
    width: 136,
    height: 3,
    borderRadius: 99,
    overflow: 'hidden',
    position: 'relative',
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 34,
    width: 68,
    height: 3,
    borderRadius: 99,
  },
  footer: {
    position: 'absolute',
    bottom: 28,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 2.4,
    opacity: 0.55,
  },
});
