import { Request, Response, NextFunction } from 'express';
import { sendCreated, sendError, sendSuccess } from '../../utils/response';
import {
  goalsUpdateSchema,
  foodCreateSchema,
  foodUpdateSchema,
  foodAiEstimateSchema,
  waterCreateSchema,
  waterUpdateSchema,
  activityUpsertSchema,
  workoutCreateSchema,
  workoutUpdateSchema,
  screenTimeUpsertSchema,
  integrationStatusSchema,
  offlineSyncBatchSchema,
} from './life.schema';
import * as lifeService from './life.service';

const paramId = (req: Request): string =>
  Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');

export async function getStatus(_req: Request, res: Response, next: NextFunction) {
  try {
    const status = await lifeService.getStatus();
    return sendSuccess(res, status);
  } catch (err) {
    return next(err);
  }
}

export async function getOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const data = await lifeService.getOverview(req.user!.userId, date);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function getHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const days = typeof req.query.days === 'string' ? parseInt(req.query.days, 10) || 30 : 30;
    const data = await lifeService.getHistory(req.user!.userId, days);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function getGoals(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lifeService.getOrCreateProfile(req.user!.userId);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateGoals(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = goalsUpdateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.updateProfileGoals(req.user!.userId, parsed.data);
    return sendSuccess(res, data, 'Goals updated');
  } catch (err) {
    return next(err);
  }
}

export async function listFood(req: Request, res: Response, next: NextFunction) {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const data = await lifeService.listFood(req.user!.userId, date);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function createFood(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = foodCreateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.createFood(req.user!.userId, parsed.data);
    return sendCreated(res, data, 'Food entry logged');
  } catch (err) {
    return next(err);
  }
}

export async function updateFood(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = foodUpdateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.updateFood(req.user!.userId, paramId(req), parsed.data);
    return sendSuccess(res, data, 'Food entry updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteFood(req: Request, res: Response, next: NextFunction) {
  try {
    await lifeService.deleteFood(req.user!.userId, paramId(req));
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

export async function estimateNutrition(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = foodAiEstimateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.estimateNutrition(req.user!.userId, parsed.data.query);
    return sendSuccess(res, data, 'Estimated nutritional profile');
  } catch (err) {
    return next(err);
  }
}

export async function listWater(req: Request, res: Response, next: NextFunction) {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const data = await lifeService.listWater(req.user!.userId, date);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function createWater(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = waterCreateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.createWater(req.user!.userId, parsed.data);
    return sendCreated(res, data, 'Water intake logged');
  } catch (err) {
    return next(err);
  }
}

export async function updateWater(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = waterUpdateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.updateWater(req.user!.userId, paramId(req), parsed.data);
    return sendSuccess(res, data, 'Water intake updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteWater(req: Request, res: Response, next: NextFunction) {
  try {
    await lifeService.deleteWater(req.user!.userId, paramId(req));
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

export async function listActivity(req: Request, res: Response, next: NextFunction) {
  try {
    const days = typeof req.query.days === 'string' ? parseInt(req.query.days, 10) || 30 : 30;
    const data = await lifeService.listActivity(req.user!.userId, days);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function upsertActivity(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = activityUpsertSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.upsertActivity(req.user!.userId, parsed.data);
    return sendSuccess(res, data, 'Activity log saved');
  } catch (err) {
    return next(err);
  }
}

export async function listWorkouts(req: Request, res: Response, next: NextFunction) {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const data = await lifeService.listWorkouts(req.user!.userId, date);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function createWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = workoutCreateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.createWorkout(req.user!.userId, parsed.data);
    return sendCreated(res, data, 'Workout saved');
  } catch (err) {
    return next(err);
  }
}

export async function updateWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = workoutUpdateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.updateWorkout(req.user!.userId, paramId(req), parsed.data);
    return sendSuccess(res, data, 'Workout updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    await lifeService.deleteWorkout(req.user!.userId, paramId(req));
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

export async function listScreenTime(req: Request, res: Response, next: NextFunction) {
  try {
    const days = typeof req.query.days === 'string' ? parseInt(req.query.days, 10) || 30 : 30;
    const data = await lifeService.listScreenTime(req.user!.userId, days);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function upsertScreenTime(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = screenTimeUpsertSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.upsertScreenTime(req.user!.userId, parsed.data);
    return sendSuccess(res, data, 'Screen time saved');
  } catch (err) {
    return next(err);
  }
}

export async function listIntegrations(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lifeService.listIntegrations(req.user!.userId);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

export async function updateIntegration(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = integrationStatusSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.updateIntegrationStatus(req.user!.userId, parsed.data);
    return sendSuccess(res, data, 'Integration status updated');
  } catch (err) {
    return next(err);
  }
}

export async function syncBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = offlineSyncBatchSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', 400, parsed.error.flatten());
    const data = await lifeService.syncOfflineBatch(req.user!.userId, parsed.data.items);
    return sendSuccess(res, data, 'Sync batch processed');
  } catch (err) {
    return next(err);
  }
}

export async function exportData(req: Request, res: Response, next: NextFunction) {
  try {
    const bundle = await lifeService.exportUserData(req.user!.userId);
    return sendSuccess(res, bundle);
  } catch (err) {
    return next(err);
  }
}

export async function deleteAllData(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await lifeService.deleteAllUserData(req.user!.userId);
    return sendSuccess(res, result, 'All DEVOS LIFE personal health data deleted');
  } catch (err) {
    return next(err);
  }
}
