import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { ZoomIn, ZoomOut, Download } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

interface WebPdfCanvasViewerProps {
  data: Uint8Array;
  filename: string;
  onDownload?: () => void;
}

const PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let pdfJsLoadPromise: Promise<any> | null = null;

function loadPdfJs(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Not in browser'));
  if ((window as any).pdfjsLib) return Promise.resolve((window as any).pdfjsLib);
  if (pdfJsLoadPromise) return pdfJsLoadPromise;

  pdfJsLoadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('pdfjs-lib-script');
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).pdfjsLib));
      existing.addEventListener('error', () => {
        pdfJsLoadPromise = null;
        reject(new Error('Failed to load PDF viewer'));
      });
      return;
    }
    const script = document.createElement('script');
    script.id = 'pdfjs-lib-script';
    script.src = PDFJS_CDN;
    script.async = true;
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (!lib) {
        pdfJsLoadPromise = null;
        reject(new Error('PDF.js unavailable'));
        return;
      }
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
      resolve(lib);
    };
    script.onerror = () => {
      pdfJsLoadPromise = null;
      reject(new Error('Failed to load PDF viewer script'));
    };
    document.body.appendChild(script);
  });

  return pdfJsLoadPromise;
}

export default function WebPdfCanvasViewer({ data, filename, onDownload }: WebPdfCanvasViewerProps) {
  const { colors } = useChalkboardTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [renderedCount, setRenderedCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;
    let pdfDoc: any = null;

    const renderAllPages = async () => {
      setLoading(true);
      setError('');
      setRenderedCount(0);

      try {
        const pdfjsLib = await loadPdfJs();
        if (cancelled) return;

        // Pass a fresh copy so PDF.js worker transfer doesn't detach props.data
        const loadingTask = pdfjsLib.getDocument({ data: data.slice() });
        pdfDoc = await loadingTask.promise;
        if (cancelled) {
          pdfDoc?.destroy?.();
          return;
        }

        const total = pdfDoc.numPages || 0;
        setNumPages(total);
        setLoading(false);

        const host = containerRef.current;
        if (!host) return;
        host.innerHTML = '';

        const availWidth = Math.max(280, Math.min(host.clientWidth - 20, 860));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= total; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) break;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = (availWidth / baseViewport.width) * zoom;
          const viewport = page.getViewport({ scale: fitScale });

          const wrapper = document.createElement('div');
          wrapper.style.position = 'relative';
          wrapper.style.margin = '0 auto 14px auto';
          wrapper.style.width = `${Math.floor(viewport.width)}px`;
          wrapper.style.background = '#ffffff';
          wrapper.style.borderRadius = '8px';
          wrapper.style.boxShadow = '0 2px 10px rgba(0,0,0,0.16)';
          wrapper.style.overflow = 'hidden';

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.style.display = 'block';

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            await page.render({ canvasContext: ctx, viewport }).promise;
          }

          const badge = document.createElement('div');
          badge.textContent = `${pageNum} / ${total}`;
          badge.style.position = 'absolute';
          badge.style.bottom = '8px';
          badge.style.right = '10px';
          badge.style.background = 'rgba(22,36,31,0.72)';
          badge.style.color = '#ffffff';
          badge.style.fontSize = '11px';
          badge.style.fontWeight = '600';
          badge.style.padding = '2px 7px';
          badge.style.borderRadius = '99px';

          wrapper.appendChild(canvas);
          wrapper.appendChild(badge);
          host.appendChild(wrapper);
          setRenderedCount(pageNum);
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || 'Unable to render PDF inline');
          setLoading(false);
        }
      }
    };

    renderAllPages();

    return () => {
      cancelled = true;
      pdfDoc?.destroy?.();
    };
  }, [data, zoom]);

  const handleFallbackOpen = () => {
    if (onDownload) {
      onDownload();
      return;
    }
    const blob = new Blob([data.slice()], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  if (Platform.OS !== 'web') return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Compact Viewer Toolbar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 14,
          paddingVertical: 8,
          backgroundColor: colors.surface2,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          gap: 10,
        }}
      >
        <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted }}>
          {numPages > 0
            ? renderedCount < numPages
              ? `Loading pages (${renderedCount}/${numPages})...`
              : `${numPages} pages`
            : 'Preparing PDF...'}
        </Text>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            onPress={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
            style={{
              padding: 6,
              borderRadius: 8,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
            }}
            accessibilityLabel="Zoom out"
          >
            <ZoomOut size={16} color={colors.text} />
          </TouchableOpacity>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text, minWidth: 42, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </Text>
          <TouchableOpacity
            onPress={() => setZoom((z) => Math.min(2.25, +(z + 0.25).toFixed(2)))}
            style={{
              padding: 6,
              borderRadius: 8,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
            }}
            accessibilityLabel="Zoom in"
          >
            <ZoomIn size={16} color={colors.text} />
          </TouchableOpacity>
          {onDownload && (
            <TouchableOpacity
              onPress={onDownload}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: colors.accent,
                marginLeft: 4,
              }}
            >
              <Download size={14} color={colors.accentText} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accentText }}>Save</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading && (
        <View style={{ padding: 32, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={{ marginTop: 10, color: colors.muted, fontSize: 13.5 }}>Rendering {filename}...</Text>
        </View>
      )}

      {error ? (
        <View style={{ padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Text style={{ color: colors.text, fontSize: 14.5, textAlign: 'center' }}>
            {error}
          </Text>
          <TouchableOpacity
            onPress={handleFallbackOpen}
            style={{
              backgroundColor: colors.accent,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 10,
            }}
          >
            <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 14 }}>
              Download / Open PDF
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <div
          ref={containerRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            padding: '12px 10px 28px 10px',
          }}
        />
      )}
    </View>
  );
}
