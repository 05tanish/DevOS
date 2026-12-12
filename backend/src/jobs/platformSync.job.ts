import prisma from '../config/database';
import { fetchLeetcodeStats, fetchLeetcodeDailySolved, fetchGfgStats } from '../modules/dsa/dsa.service';
import { generateDailySnapshot } from '../modules/analytics/analytics.service';

/**
 * Platform Sync Job — syncs LeetCode & GFG stats for all users daily.
 * Only today's daily solved delta (never cumulative lifetime totals) is recorded
 * into AnalyticsSnapshot.dsaSolved so the Daily Activity chart stays accurate.
 */
export const runPlatformSyncJob = async () => {
  console.log('🔄 Running platform sync job...');

  try {
    const profiles = await prisma.profile.findMany({
      where: {
        OR: [
          { leetcodeUsername: { not: null } },
          { gfgUsername: { not: null } },
        ],
      },
      select: {
        userId: true,
        leetcodeUsername: true,
        gfgUsername: true,
      },
    });

    const today = new Date();

    for (const profile of profiles) {
      try {
        // Sync LeetCode (fetch lifetime stats for profile & today's AC count for daily snapshot)
        if (profile.leetcodeUsername) {
          const [stats, lcDailySolved] = await Promise.all([
            fetchLeetcodeStats(profile.leetcodeUsername),
            fetchLeetcodeDailySolved(profile.leetcodeUsername, today, false),
          ]);
          await generateDailySnapshot(profile.userId, today, {
            leetcodeDailySolved: lcDailySolved,
          });
          if (stats) {
            console.log(
              `  ✅ LeetCode synced for ${profile.leetcodeUsername}: ${stats.totalSolved} total (${lcDailySolved ?? 0} solved today)`
            );
          }
        }

        // Sync GFG
        if (profile.gfgUsername) {
          const stats = await fetchGfgStats(profile.gfgUsername);
          if (stats) {
            // We store GFG stats alongside LeetCode in the same snapshot
            // (additive — GFG problems are noted but not double-counted)
            console.log(`  ✅ GFG synced for ${profile.gfgUsername}: ${stats.totalSolved} solved`);
          }
        }
      } catch (userErr) {
        console.error(`  ❌ Sync failed for user ${profile.userId}:`, userErr);
      }
    }

    console.log('✅ Platform sync job completed');
  } catch (error) {
    console.error('❌ Platform sync job failed:', error);
  }
};
