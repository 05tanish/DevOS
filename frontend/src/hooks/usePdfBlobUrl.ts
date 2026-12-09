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
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!url) {
      setResolvedUrl(null);
      setLoading(false);
      return;
    }

    if (url.startsWith('blob:') || url.startsWith('data:')) {
      setResolvedUrl(url);
      setLoading(false);
      return;
    }

    let revoked = false;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    setResolvedUrl(null);
    setLoading(true);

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
          setResolvedUrl(objectUrl);
          setLoading(false);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || revoked) return;
        console.warn('PDF blob fetch failed, falling back to direct URL:', err);
        setResolvedUrl(url);
        setLoading(false);
      });

    return () => {
      revoked = true;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [url]);

  return { resolvedUrl, loading };
}
