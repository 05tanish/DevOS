import type { ExtensionPreferences } from '../types/link.js';

const PREFS_KEY = 'extensionPreferences';

export const DEFAULT_PREFERENCES: ExtensionPreferences = {
  defaultReminderPreset: 'tomorrow',
  aiClassificationConsent: false,
  browserNotifications: true,
  duplicateCheck: true,
};

export async function getPreferences(): Promise<ExtensionPreferences> {
  try {
    const res = await chrome.storage.local.get(PREFS_KEY);
    return {
      ...DEFAULT_PREFERENCES,
      ...(res[PREFS_KEY] || {}),
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export async function savePreferences(
  patch: Partial<ExtensionPreferences>
): Promise<ExtensionPreferences> {
  const current = await getPreferences();
  const next: ExtensionPreferences = { ...current, ...patch };
  await chrome.storage.local.set({ [PREFS_KEY]: next });
  return next;
}
