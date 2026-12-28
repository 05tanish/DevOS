import cron from 'node-cron';
import { runDsaRevisionJob } from './dsaRevision.job';
import { runGithubReminderJob } from './githubReminder.job';
import { runAnalyticsSnapshotJob } from './analyticsSnapshot.job';
import { runHourlyReminderJob } from './hourlyReminder.job';
import { startV2Jobs } from './v2Jobs';
import { runDailyResetJob } from './dailyReset.job';
import { runPlatformSyncJob } from './platformSync.job';
import { isTriWeeklyCleanupDue, runDatabaseCleanupJob, runWeeklyTaskCleanupJob } from './cleanup.job';
import { startDailyReportJob } from './dailyReport.job';
import { runGlobalNotificationSweep } from '../modules/notifications/notifications.service';
import { recoverStaleAssistantActions } from '../modules/assistant/assistant.service';
import { runDistributedJob } from './distributedJob';

export const initScheduler = () => {
  console.log('⏰ Initializing background job scheduler...');

  startDailyReportJob();

  // 0. Database Cleanup (Expired Jobs, Sessions, Logs) - Once every 3 weeks (Sunday 3:00 AM check)
  cron.schedule('0 3 * * 0', () => runDistributedJob('tri-weekly-database-cleanup', async () => {
    if (!isTriWeeklyCleanupDue()) return;
    console.log('⏰ Triggered Scheduled Task: Tri-Weekly Database Cleanup (every 3 weeks)');
    await runDatabaseCleanupJob();
  }));

  // 0b. Weekly Task Cleanup (1-week-old tasks + Redis cache) - Once a week (Sunday 3:00 AM)
  cron.schedule('0 3 * * 0', () => runDistributedJob('weekly-task-cleanup', async () => {
    console.log('⏰ Triggered Scheduled Task: Weekly Task Cleanup');
    await runWeeklyTaskCleanupJob();
  }));

  // 1. DSA Revision Check - Daily at 8:00 AM
  cron.schedule('0 8 * * *', () => runDistributedJob('dsa-revision', async () => {
    console.log('⏰ Triggered Scheduled Task: DSA Revision Check');
    await runDsaRevisionJob();
  }));

  // 2. GitHub Push Reminder - Daily at 9:00 PM
  cron.schedule('0 21 * * *', () => runDistributedJob('github-reminder', async () => {
    console.log('⏰ Triggered Scheduled Task: GitHub Consistency Reminder');
    await runGithubReminderJob();
  }));

  // 3. Analytics Snapshot - Daily at 4:05 AM (computes snapshot for completed day)
  cron.schedule('5 4 * * *', () => runDistributedJob('analytics-snapshot', async () => {
    console.log('⏰ Triggered Scheduled Task: Analytics Daily Snapshot');
    await runAnalyticsSnapshotJob();
  }));

  // 4. Hourly Status Digest - Run every hour
  cron.schedule('0 * * * *', () => runDistributedJob('hourly-reminder', async () => {
    console.log('⏰ Triggered Scheduled Task: Hourly Status Digest');
    await runHourlyReminderJob();
  }));

  // 5. Daily Reset - Every day at 4:00 AM
  //    - Creates fresh DsaDailyGoal for today (tasks stay on their original date)
  cron.schedule('0 4 * * *', () => runDistributedJob('daily-reset', async () => {
    console.log('⏰ Triggered Scheduled Task: Daily Reset');
    await runDailyResetJob();
  }));

  // 6. Platform Sync (LeetCode, GFG) - Daily at 6:00 AM
  cron.schedule('0 6 * * *', () => runDistributedJob('platform-sync', async () => {
    console.log('⏰ Triggered Scheduled Task: Platform Sync (LeetCode/GFG)');
    await runPlatformSyncJob();
  }));

  // V2 Jobs - Alert scanner, AI mentor, weekly review
  startV2Jobs();

  // 7. In-App & Web Push Notification Sweep + Stale Assistant Action Recovery - Every 30 minutes
  cron.schedule('*/30 * * * *', () => runDistributedJob('notification-sweep', async () => {
    await recoverStaleAssistantActions().catch((err) => {
      console.error('Stale assistant action recovery error:', err);
    });
    await runGlobalNotificationSweep();
  }));

  console.log('⏰ Background jobs scheduled successfully.');
};
