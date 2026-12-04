import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import * as c from './life.controller';

const router = Router();

// All DEVOS LIFE routes require authentication; isolated health DB check is enforced per request
router.use(authenticate);

router.get('/status', c.getStatus);
router.get('/overview', c.getOverview);
router.get('/history', c.getHistory);

router.get('/goals', c.getGoals);
router.put('/goals', c.updateGoals);

router.get('/nutrition', c.listFood);
router.post('/nutrition', c.createFood);
router.post('/nutrition/estimate', c.estimateNutrition);
router.patch('/nutrition/:id', c.updateFood);
router.delete('/nutrition/:id', c.deleteFood);

router.get('/water', c.listWater);
router.post('/water', c.createWater);
router.patch('/water/:id', c.updateWater);
router.delete('/water/:id', c.deleteWater);

router.get('/activity', c.listActivity);
router.put('/activity', c.upsertActivity);

router.get('/workouts', c.listWorkouts);
router.post('/workouts', c.createWorkout);
router.patch('/workouts/:id', c.updateWorkout);
router.delete('/workouts/:id', c.deleteWorkout);

router.get('/screen-time', c.listScreenTime);
router.put('/screen-time', c.upsertScreenTime);

router.get('/integrations', c.listIntegrations);
router.put('/integrations', c.updateIntegration);

router.post('/sync', c.syncBatch);
router.get('/export', c.exportData);
router.delete('/data', c.deleteAllData);

export default router;
