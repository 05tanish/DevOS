// ─── Extension Auth Service ───
// Manages connection/disconnection between the Chrome Extension and DevOS.

import {
  getBackendUrl,
  normalizeBackendUrl,
  setBackendUrl,
  setExtensionToken,
  clearAuth,
  getExtensionToken,
  formatFetchError,
} from './api.js';

/** Verify a token against the specified or stored backend URL and persist both if valid */
export async function connectWithToken(
  token: string,
  requestedBackendUrl?: string
): Promise<{
  success: boolean;
  error?: string;
}> {
  const backendUrl = requestedBackendUrl
    ? normalizeBackendUrl(requestedBackendUrl)
    : await getBackendUrl();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(`${backendUrl}/api/auth/extension-verify`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        'X-Extension-Token': token,
      },
      body: JSON.stringify({ token }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let serverMsg = 'Invalid or expired token';
      try {
        const errJson = await response.json();
        if (errJson?.message) serverMsg = errJson.message;
      } catch {
        // ignore non-json
      }
      return { success: false, error: serverMsg };
    }

    const data = await response.json();
    if (data.success) {
      await setBackendUrl(backendUrl);
      await setExtensionToken(token);
      return { success: true };
    }

    return { success: false, error: data.message || 'Verification failed' };
  } catch (err: unknown) {
    return {
      success: false,
      error: formatFetchError(err, backendUrl),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Disconnect the extension */
export async function disconnect(): Promise<void> {
  await clearAuth();
  await chrome.action.setBadgeText({ text: '' });
}

/** Check if connected */
export async function isConnected(): Promise<boolean> {
  const token = await getExtensionToken();
  return !!token;
}
