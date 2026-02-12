import Bot from 'node-telegram-bot-api';
import dotenv from 'dotenv';
import cron from 'node-cron';

dotenv.config();

const POLL_START_HOUR = 20;
const POLL_INCREMENTS_IN_HOURS = 0.5;
const MIN_PLAYERS = 3;
const MAX_PLAYERS = 4;

// Store chat IDs of users who have interacted with the bot
const userChatIds = new Set<number>();
const sentPolls = new Map<string, number>(); // Store chatId-date -> messageId mapping
const pollVotes = new Map<string, Map<number, number[]>>(); // pollId -> userId -> optionIds[]

const bot = new Bot(process.env.BOT_TOKEN as string, { polling: true });

const sendPoll = async (chatId: number, date: string) => {
  const pollKey = `${chatId}-${date}`;
  
  if (sentPolls.has(pollKey)) {
    const existingPollMessageId = sentPolls.get(pollKey);
    await bot.sendMessage(chatId, "Hup two three four! It's here already you idiot 😊", {
      reply_to_message_id: existingPollMessageId
    });
    return;
  }

  const pollTimes = Array.from({ length: (24 - POLL_START_HOUR) / POLL_INCREMENTS_IN_HOURS }, (_, i) => {
    const startHour = POLL_START_HOUR + i * POLL_INCREMENTS_IN_HOURS;
    const endHour = startHour + POLL_INCREMENTS_IN_HOURS;
    const formatHour = (hour: number) => {
      const h = Math.floor(hour);
      const m = (hour - h) * 60;
      const period = h >= 12 && h !== 24 ? 'pm' : 'am';

      const formattedHour = ((h - 1) % 12) + 1; // Convert to 12-hour format
      return m === 0 ? `${formattedHour}${period}` : `${formattedHour}:${m.toString().padStart(2, '0')}${period}`;
    };
    return `${formatHour(startHour)} - ${formatHour(endHour)}`;
  });

  pollTimes.push("12am - late", "I will be abandoning my post");

  const formattedDate = date.slice(0, -5); // Remove year;

  await bot.sendMessage(chatId, "Captain Teemo needs you on duty!")
  const pollMessage = await bot.sendPoll(chatId, 
    `Reporting for duty on ${formattedDate} at:`,
    pollTimes,
    { is_anonymous: false, type: 'regular', allows_multiple_answers: true }
  );
  
  // Store the poll message ID for future reference
  sentPolls.set(pollKey, pollMessage.message_id);
  
  // Initialize poll vote tracking
  pollVotes.set(pollMessage.poll!.id, new Map());
}

const closePoll = async (chatId: number, messageId: number) => {
  try {
    const poll = await bot.stopPoll(chatId, messageId);
    sentPolls.delete(`${chatId}-${new Date().toDateString()}`);
    
    // Analyze poll results for options with more than 3 votes
    const popularTimeSlots: string[] = [];
    
    poll.options.slice(0, -1).forEach((option, index) => {
      if (option.voter_count >= MIN_PLAYERS) {
        popularTimeSlots.push(option.text);
      }
    });

    const renderTimeSlot = (slot: string, count: number) => {
      return `• ${slot} ${count === MAX_PLAYERS ? `⭐️` : ''}`;
    }

    const combineConsecutiveTimeSlots = (options: any[]) => {
      const combined: { text: string; count: number }[] = [];
      
      for (let i = 0; i < options.length - 2; i++) { // -2 to exclude "12am - late" and "I will be abandoning my post"
        const option = options[i];
        if (option.voter_count >= MIN_PLAYERS) {
          let endIndex = i;
          // Find consecutive slots with same vote count
          while (endIndex + 1 < options.length - 2 && 
                 options[endIndex + 1].voter_count === option.voter_count &&
                 options[endIndex + 1].voter_count >= MIN_PLAYERS) {
            endIndex++;
          }
          
          if (endIndex > i) {
            // Multiple consecutive slots - combine them
            const startTime = option.text.split(' - ')[0];
            const endTime = options[endIndex].text.split(' - ')[1];
            combined.push({
              text: `${startTime} - ${endTime}`,
              count: option.voter_count
            });
          } else {
            // Single slot
            combined.push({
              text: option.text,
              count: option.voter_count
            });
          }
          i = endIndex; // Skip the slots we've already processed
        }
      }
      
      // Handle "12am - late" separately if it has enough votes
      const lateOption = options[options.length - 2];
      if (lateOption && lateOption.voter_count >= MIN_PLAYERS) {
        combined.push({
          text: lateOption.text,
          count: lateOption.voter_count
        });
      }
      
      return combined;
    }

    const abandonedUsers: string[] = [];
    if (poll.options[poll.options.length - 1]!.voter_count > 0) {
      // Get users who voted for "I will be abandoning my post" (last option)
      const votes = pollVotes.get(poll.id);
      
      if (votes) {
        const lastOptionIndex = poll.options.length - 1;
        for (const [userId, optionIds] of votes.entries()) {
          if (optionIds.includes(lastOptionIndex)) {
            try {
              const user = await bot.getChatMember(chatId, userId);
              const userName = user.user.first_name + (user.user.last_name ? ` ${user.user.last_name}` : '');
              abandonedUsers.push(userName);
            } catch (error) {
              console.error(`Failed to get user info for ${userId}:`, error);
              abandonedUsers.push(`User ${userId}`);
            }
          }
        }
      }
    } 
    
    if (popularTimeSlots.length > 0) {
      const combinedSlots = combineConsecutiveTimeSlots(poll.options);
      const announcement = `Reporting in!\n${combinedSlots.map(slot => renderTimeSlot(slot.text, slot.count)).join('\n')}\n\n`;
      
      await bot.sendMessage(chatId, announcement, {
        parse_mode: 'Markdown',
        reply_to_message_id: messageId
      });
    } else {
      await bot.sendMessage(chatId, "We're low on troops, Captain! No party today 😢", {
        reply_to_message_id: messageId
      });
    }
          
    if (abandonedUsers.length > 0) {
      await bot.sendMessage(chatId, `We've got deserters!!\n${abandonedUsers.map(name => `• ${name}`).join('\n')}`);
    }
  } catch (error) {
    console.error('Error closing poll:', error);
    await bot.sendMessage(chatId, "Failed to close the poll. It might already be closed or expired.");
  } 
}

const doForAllChats = async (action: (chatId: number) => Promise<void>) => {
  userChatIds.forEach(async (chatId) => {
    try {
      await action(chatId);
    }
    catch (error) {
      console.error(`Failed action for chat ${chatId}:`, error);
      // Remove inactive chat IDs
      userChatIds.delete(chatId);
    }
  });
}

cron.schedule('0 16 * * *', () => {
  doForAllChats(async (chatId) => {
    const pollKey = `${chatId}-${new Date().toDateString()}`;
    if (!sentPolls.has(pollKey)) {
      await sendPoll(chatId, new Date().toDateString());
    }
  });
}, {
  timezone: "Asia/Singapore"
});

cron.schedule(`0 ${POLL_START_HOUR - 2} * * *`, () => {
  doForAllChats(async (chatId) => {
    const pollKey = `${chatId}-${new Date().toDateString()}`;
    if (sentPolls.has(pollKey)) {
      const messageId = sentPolls.get(pollKey) as number;
      await closePoll(chatId, messageId);
    }
  });
}, {
  timezone: "Asia/Singapore" 
});

// Handle Teemo messages
bot.onText(/Teemo,$()!/, async (msg) => {
  const chatId = msg.chat.id;
  userChatIds.add(chatId);
  sendPoll(chatId, new Date().toDateString());
});

// Stop today's poll
bot.onText(/\/assemble/, async (msg) => {
  const chatId = msg.chat.id;
  const pollKey = `${chatId}-${new Date().toDateString()}`;
  if (sentPolls.has(pollKey)) {
    const messageId = sentPolls.get(pollKey) as number;
    await closePoll(chatId, messageId);
  }
});

// Track poll votes to identify who voted for what
bot.on('poll_answer', (pollAnswer) => {
  const pollId = pollAnswer.poll_id;
  const userId = pollAnswer.user.id;
  const optionIds = pollAnswer.option_ids;
  
  if (pollVotes.has(pollId)) {
    const votes = pollVotes.get(pollId)!;
    votes.set(userId, optionIds);
  }
});

// Handle "Teemo, [command]!" messages
bot.onText(/^Teemo,\s+(.+)!$/i, async (msg, match) => {
  const chatId = msg.chat.id;
  const command = match?.[1]?.toLowerCase().trim();
  
  if (!command) return;
  
  // Track user for scheduled messages
  userChatIds.add(chatId);
  
  try {
    switch (command) {
      case 'assemble':
      case 'gather':
        const pollKey = `${chatId}-${new Date().toDateString()}`;
        if (sentPolls.has(pollKey)) {
          const messageId = sentPolls.get(pollKey) as number;
          await closePoll(chatId, messageId);
        } else {
          await bot.sendMessage(chatId, "Nothing to see here, Captain! 🎯");
        }
        break;
        
      case 'recon':
      case 'roll call':
        await sendPoll(chatId, new Date().toDateString());
        break;
        
      case 'report':
      case 'status':
        const activePollKey = `${chatId}-${new Date().toDateString()}`;
        if (sentPolls.has(activePollKey)) {
          const messageId = sentPolls.get(activePollKey) as number;
          await bot.sendMessage(chatId, `Recon active, Captain!`, {
            reply_to_message_id: messageId
          });
        } else {
          await bot.sendMessage(chatId, "Nothing here, Captain! Use 'Teemo, recon!' to create one. 📋");
        }
        break;
        
      case 'help':
      case 'commands':
        const helpText = `🎮 **Captain Teemo Commands** 🎮

Available commands:
• **Teemo, recon!** - Create today's gaming poll
• **Teemo, assemble!** - Close poll and see results  
• **Teemo, report!** - Check if there's an active poll
• **Teemo, help!** - Show this command list`;
        
        await bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
        break;
        
      default:
        await bot.sendMessage(chatId, `"${command}"? What's ${command}? 🤔 I'm a big dumb dumb but so are you!\n Try 'Teemo, help!'`);
        break;
    }
  } catch (error) {
    console.error(`Error processing Teemo command "${command}":`, error);
    await bot.sendMessage(chatId, "Oopsie something went wrong! 💥");
  }
});

// Handle general messages (for user tracking)
bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  
  // Track user for scheduled messages (but don't send poll for every message)
  userChatIds.add(chatId);
});
