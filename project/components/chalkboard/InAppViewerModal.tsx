import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExternalLink, X } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

export interface InAppViewerParams {
  url: string;
  title?: string;
  type?: 'pdf' | 'image';
}

type Handler = (params: InAppViewerParams) => void;
let activeHandler: Handler | null = null;

export function openInAppViewer(params: InAppViewerParams): void {
  if (!params?.url) return;
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.open(params.url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(params.url).catch(() => {});
    }
    return;
  }
  if (activeHandler) {
    activeHandler(params);
  } else {
    Linking.openURL(params.url).catch(() => {});
  }
}

export default function InAppViewerModal() {
  const { colors } = useChalkboardTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [params, setParams] = useState<InAppViewerParams | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    activeHandler = (next) => {
      setParams(next);
      setLoading(true);
      setVisible(true);
    };
    return () => {
      activeHandler = null;
    };
  }, []);

  if (Platform.OS === 'web' || !visible || !params) {
    return null;
  }

  const isImage =
    params.type === 'image' ||
    /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(params.url);

  const webViewUrl = isImage
    ? params.url
    : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(params.url)}`;

  let WebViewComponent: any = null;
  if (!isImage) {
    try {
      WebViewComponent = require('react-native-webview').WebView;
    } catch {
      WebViewComponent = null;
    }
  }

  const close = () => {
    setVisible(false);
    setParams(null);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <View
        style={[
          styles.container,
          { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 12) },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: colors.line, backgroundColor: colors.surface }]}>
          <TouchableOpacity onPress={close} style={styles.iconBtn} accessibilityLabel="Close viewer">
            <X size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {params.title || (isImage ? 'Preview' : 'PDF Preview')}
          </Text>
          <TouchableOpacity
            onPress={() => Linking.openURL(params.url).catch(() => {})}
            style={styles.iconBtn}
            accessibilityLabel="Open externally"
          >
            <ExternalLink size={18} color={colors.accent} />
          </TouchableOpacity>
        </View>

        <View style={[styles.body, { paddingBottom: insets.bottom }]}>
          {isImage ? (
            <ScrollView
              contentContainerStyle={styles.imageScroll}
              maximumZoomScale={4}
              minimumZoomScale={1}
              showsVerticalScrollIndicator={false}
            >
              <Image
                source={{ uri: params.url }}
                style={styles.image}
                resizeMode="contain"
                onLoadEnd={() => setLoading(false)}
              />
            </ScrollView>
          ) : WebViewComponent ? (
            <WebViewComponent
              source={{ uri: webViewUrl }}
              style={styles.webview}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              onLoadEnd={() => setLoading(false)}
              onError={() => setLoading(false)}
            />
          ) : (
            <View style={styles.center}>
              <Text style={{ color: colors.muted, marginBottom: 12 }}>
                PDF preview unavailable on this device.
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL(params.url).catch(() => {})}
                style={[styles.fallbackBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: colors.accentText, fontWeight: '700' }}>Open Externally</Text>
              </TouchableOpacity>
            </View>
          )}

          {loading ? (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color={colors.accent} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    flex: 1,
    position: 'relative',
  },
  webview: {
    flex: 1,
    backgroundColor: '#111',
  },
  imageScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },
  image: {
    width: '100%',
    height: '100%',
    minHeight: 520,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  fallbackBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
