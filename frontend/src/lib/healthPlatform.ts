// Device Health & Usage Platform Bridge Abstractions
// Browser PWAs cannot silently read OS step counters, Health Connect, Apple HealthKit,
// Android UsageStatsManager, or iOS ScreenTime without a native app wrapper/bridge.
// This module checks runtime availability honestly and never fabricates sensor numbers.

export type RuntimePlatform = 'ANDROID' | 'IOS' | 'WEB_PWA';

export type HealthProviderId =
  | 'ANDROID_HEALTH_CONNECT'
  | 'ANDROID_USAGE_STATS'
  | 'APPLE_HEALTHKIT'
  | 'APPLE_SCREEN_TIME';

export interface NativeHealthBridge {
  isAvailable?: (provider: HealthProviderId) => Promise<boolean> | boolean;
  requestPermissions?: (provider: HealthProviderId) => Promise<'GRANTED' | 'DENIED'>;
  readTodayActivity?: () => Promise<{
    steps: number;
    walkingMinutes: number;
    activeMinutes: number;
    distanceKm: number;
    caloriesBurned: number;
  } | null>;
  readTodayScreenTime?: () => Promise<{
    totalMinutes: number;
    productiveMinutes?: number;
    distractionMinutes?: number;
    pickupCount?: number;
    topAppCategory?: string;
  } | null>;
}

declare global {
  interface Window {
    DevOSHealthBridge?: NativeHealthBridge;
  }
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof navigator === 'undefined') return 'WEB_PWA';
  const ua = navigator.userAgent.toLowerCase();
  if (/android/.test(ua)) return 'ANDROID';
  if (/iphone|ipad|ipod/.test(ua)) return 'IOS';
  return 'WEB_PWA';
}

export interface ProviderCapability {
  provider: HealthProviderId;
  title: string;
  platform: RuntimePlatform;
  nativeBridgePresent: boolean;
  pwaExplanation: string;
}

export function getProviderCapabilities(): ProviderCapability[] {
  const hasNativeBridge = typeof window !== 'undefined' && Boolean(window.DevOSHealthBridge);
  return [
    {
      provider: 'ANDROID_HEALTH_CONNECT',
      title: 'Android Health Connect (Steps & Workouts)',
      platform: 'ANDROID',
      nativeBridgePresent: hasNativeBridge,
      pwaExplanation:
        'Standard mobile browsers/PWAs do not expose Android Health Connect APIs directly. Log activity manually here, or pair with the native DevOS Android wrapper to sync steps automatically.',
    },
    {
      provider: 'ANDROID_USAGE_STATS',
      title: 'Android Digital Wellbeing / UsageStats',
      platform: 'ANDROID',
      nativeBridgePresent: hasNativeBridge,
      pwaExplanation:
        'Browsers cannot access OS-wide app usage via UsageStatsManager without an Android native permission (PACKAGE_USAGE_STATS). Manual daily logging keeps screen-time tracking accurate and private.',
    },
    {
      provider: 'APPLE_HEALTHKIT',
      title: 'Apple HealthKit (Steps & Workouts)',
      platform: 'IOS',
      nativeBridgePresent: hasNativeBridge,
      pwaExplanation:
        'Safari and iOS Home Screen PWAs cannot read Apple HealthKit data directly. Use manual logs here or connect via an iOS native shell exposing DevOSHealthBridge.',
    },
    {
      provider: 'APPLE_SCREEN_TIME',
      title: 'Apple Screen Time / DeviceActivity',
      platform: 'IOS',
      nativeBridgePresent: hasNativeBridge,
      pwaExplanation:
        'iOS Screen Time (DeviceActivity/FamilyControls) requires a signed native iOS app entitlement and cannot be accessed from web browsers.',
    },
  ];
}
