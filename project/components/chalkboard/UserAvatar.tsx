import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, Platform } from 'react-native';
import { User as UserIcon } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

export interface UserAvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
}

export default function UserAvatar({ uri, name, size = 24 }: UserAvatarProps) {
  const { colors } = useChalkboardTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const cleanUri = typeof uri === 'string' && uri.trim().length > 0 ? uri.trim() : null;

  if (cleanUri && !failed) {
    return (
      <Image
        source={{ uri: cleanUri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.surface2,
        }}
        resizeMode="cover"
        onError={() => setFailed(true)}
        {...(Platform.OS === 'web' ? ({ referrerPolicy: 'no-referrer' } as any) : {})}
      />
    );
  }

  const initials = name && name.trim().length > 0 ? name.trim().slice(0, 2).toUpperCase() : null;

  if (initials && size >= 32) {
    return (
      <View
        style={[
          styles.fallback,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: colors.surface2,
            borderColor: colors.line,
          },
        ]}
      >
        <Text
          style={[
            styles.initials,
            {
              color: colors.text,
              fontSize: Math.round(size * 0.36),
            },
          ]}
        >
          {initials}
        </Text>
      </View>
    );
  }

  return <UserIcon size={Math.max(13, Math.round(size * 0.65))} color={colors.text} />;
}

const styles = StyleSheet.create({
  fallback: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '700',
  },
});
