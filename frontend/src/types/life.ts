export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK' | 'CUSTOM';
export type WorkoutStatus = 'NOT_STARTED' | 'COMPLETED' | 'SKIPPED';
export type DataSource =
  | 'MANUAL'
  | 'ESTIMATED'
  | 'AI_ESTIMATED'
  | 'ANDROID_HEALTH_CONNECT'
  | 'ANDROID_USAGE_STATS'
  | 'APPLE_HEALTHKIT'
  | 'APPLE_SCREEN_TIME';

export interface HealthDbStatus {
  configured: boolean;
  isolated: boolean;
  reachable: boolean;
  reason?: string;
  aiFoodEstimatorAvailable: boolean;
}

export interface HealthProfile {
  id: string;
  devosUserId: string;
  calorieGoal: number;
  waterGoalMl: number;
  stepsGoal: number;
  workoutGoalMin: number;
  screenTimeLimitMin: number;
  aiFoodEstimationConsent: boolean;
  timezone: string;
}

export interface FoodEntry {
  id: string;
  entryDate: string;
  mealType: MealType;
  name: string;
  portionLabel?: string | null;
  servings: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  notes?: string | null;
  isEstimate: boolean;
  source: DataSource;
  createdAt: string;
}

export interface WaterEntry {
  id: string;
  entryDate: string;
  amountMl: number;
  loggedAt: string;
  notes?: string | null;
  source: DataSource;
}

export interface ActivityLog {
  id: string;
  entryDate: string;
  steps: number;
  walkingMinutes: number;
  activeMinutes: number;
  distanceKm: number;
  caloriesBurned: number;
  source: DataSource;
  isEstimate: boolean;
  notes?: string | null;
}

export interface WorkoutSession {
  id: string;
  entryDate: string;
  title: string;
  workoutType: string;
  status: WorkoutStatus;
  durationMin: number;
  caloriesBurned?: number | null;
  completedAt?: string | null;
  skippedReason?: string | null;
  notes?: string | null;
  source: DataSource;
}

export interface ScreenTimeLog {
  id: string;
  entryDate: string;
  totalMinutes: number;
  productiveMinutes: number;
  distractionMinutes: number;
  pickupCount?: number | null;
  topAppCategory?: string | null;
  notes?: string | null;
  source: DataSource;
  isEstimate: boolean;
}

export interface HealthIntegrationStatus {
  id: string;
  provider: 'ANDROID_HEALTH_CONNECT' | 'ANDROID_USAGE_STATS' | 'APPLE_HEALTHKIT' | 'APPLE_SCREEN_TIME';
  platform: 'ANDROID' | 'IOS' | 'WEB_PWA';
  permissionStatus: 'NOT_REQUESTED' | 'GRANTED' | 'DENIED' | 'UNAVAILABLE_IN_PWA';
  lastSyncedAt?: string | null;
  lastSyncSummary?: string | null;
}

export interface LifeTrendDay {
  date: string;
  calories: number;
  waterMl: number;
  steps: number;
  screenMinutes: number;
}

export interface LifeOverviewResponse {
  date: string;
  profile: HealthProfile;
  summary: {
    caloriesConsumed: number;
    caloriesRemaining: number;
    macros: { proteinG: number; carbsG: number; fatG: number };
    waterTotalMl: number;
    steps: number;
    walkingMinutes: number;
    activeMinutes: number;
    workouts: {
      total: number;
      completed: number;
      skipped: number;
      notStarted: number;
      completedMinutes: number;
    };
    screenTimeMinutes: number;
    screenTimeLimitMin: number;
  };
  foodEntries: FoodEntry[];
  waterEntries: WaterEntry[];
  activityLog: ActivityLog | null;
  workouts: WorkoutSession[];
  screenTimeLog: ScreenTimeLog | null;
  integrations: HealthIntegrationStatus[];
  trend7d: LifeTrendDay[];
}

export interface LifeHistoryRow {
  date: string;
  calories: number;
  waterMl: number;
  steps: number;
  walkingMinutes: number;
  workoutsCompleted: number;
  workoutsSkipped: number;
  screenMinutes: number;
}
