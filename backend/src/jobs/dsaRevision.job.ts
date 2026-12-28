import prisma from '../config/database';
import { sendDsaRevisionReminderEmail } from '../services/email.service';
import { sendTelegramMessage } from '../services/telegram.service';
import { endOfDay } from 'date-fns';

export const runDsaRevisionJob = async () => {
  console.log('⏰ Starting DSA Revision Check Job...');
  try {
    const users = await prisma.user.findMany({
      include: {
        profile: true,
      },
    });

    const todayEnd = endOfDay(new Date());

    for (const user of users) {
      try {
        // Find all due uncompleted revisions for this user
        const dueRevisions = await prisma.dsaRevision.findMany({
          where: {
            problem: {
              userId: user.id,
            },
            dueDate: {
              lte: todayEnd,
            },
            completedAt: null,
          },
          include: {
            problem: true,
          },
        });

        if (dueRevisions.length === 0) continue;

        const problemNames = dueRevisions.map((rev: any) => rev.problem.name);
        const problemsListText = problemNames.map((name: string) => `- ${name}`).join('\n');

        console.log(`⏰ Found ${dueRevisions.length} due DSA revisions for user ${user.id}`);

        // Send Email
        if (user.profile?.notifEmail) {
          await sendDsaRevisionReminderEmail(user.email, `${dueRevisions.length} Problems`, new Date());
        }

        // Send Telegram
        if (user.profile?.notifTelegram && user.profile.telegramChatId) {
          const tgMessage = `📚 <b>DSA Revisions Due Today</b>\n\nYou have <b>${dueRevisions.length}</b> problem(s) to revise:\n\n${problemsListText}\n\nKeep your streak going! 💪`;
          await sendTelegramMessage(user.profile.telegramChatId, tgMessage);
        }
      } catch (userErr) {
        console.error(`❌ DSA revision job error for user ${user.id}:`, userErr);
      }
    }
  } catch (error) {
    console.error('❌ Error in DSA Revision Job:', error);
  }
};
