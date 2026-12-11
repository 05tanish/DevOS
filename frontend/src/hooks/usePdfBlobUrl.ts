import { useEffect, useState } from 'react';

interface UsePdfBlobUrlResult {
  resolvedUrl: string | null;
  loading: boolean;
}

/**
 * Fetches an external PDF URL into a same-origin `blob:` URL so inline
 * `<iframe>` previews work even under strict `frame-src 'self' blob:` CSPs
 * and when storage serves PDFs with generic binary content types.
 */
export function usePdfBlobUrl(url: string | null): UsePdfBlobUrlResult {
  const [resolved, setResolved] = useState<{ sourceUrl: string; targetUrl: string } | null>(null);

  const isDirectUrl = !url || url.startsWith('blob:') || url.startsWith('data:');

  useEffect(() => {
    if (!url || isDirectUrl) return;

    let revoked = false;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    const isSameOrigin = (() => {
      try {
        return new URL(url, window.location.origin).origin === window.location.origin;
      } catch {
        return false;
      }
    })();

    fetch(url, {
      credentials: isSameOrigin ? 'include' : 'omit',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rawBlob = await res.blob();
        const pdfBlob =
          rawBlob.type === 'application/pdf'
            ? rawBlob
            : new Blob([rawBlob], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(pdfBlob);
        if (!revoked) {
          setResolved({ sourceUrl: url, targetUrl: objectUrl });
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || revoked) return;
        console.warn('PDF blob fetch failed, falling back to direct URL:', err);
        setResolved({ sourceUrl: url, targetUrl: url });
      });

    return () => {
      revoked = true;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [url, isDirectUrl]);

  if (!url) return { resolvedUrl: null, loading: false };
  if (isDirectUrl) return { resolvedUrl: url, loading: false };
  if (resolved?.sourceUrl === url) return { resolvedUrl: resolved.targetUrl, loading: false };
  return { resolvedUrl: null, loading: true };
}
