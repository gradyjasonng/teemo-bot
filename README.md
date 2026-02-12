# Wild Rift Telegram Bot 🎮

A Telegram bot for coordinating Wild Rift gaming sessions with your squad!

## Features

- 📊 **Scheduling Polls**: Create polls for game time coordination
- ⏰ **Daily Reminders**: Automatic 4 PM daily polls
- 🎯 **Smart Reporting**: Combines consecutive time slots and shows popular times
- 💔 **Abandonment Tracking**: Reports who won't be available
- 🔄 **Poll Management**: Prevents duplicate polls and provides easy navigation

## Commands

- `/schedule` - Send a poll for today's gaming session
- `/assemble` - Close the poll and see results

## Docker Deployment

### Prerequisites

- Docker and Docker Compose installed
- Telegram Bot Token from [@BotFather](https://t.me/botfather)

### Setup

1. **Clone/Copy the project files**

2. **Create environment file:**
   ```bash
   cp .env.example .env
   ```

3. **Edit `.env` and add your bot token:**
   ```env
   BOT_TOKEN=your_actual_bot_token_here
   ```

### Run with Docker Compose (Recommended)

```bash
# Build and start the bot
docker-compose up -d

# View logs
docker-compose logs -f wild-rift-bot

# Stop the bot
docker-compose down

# Rebuild after code changes
docker-compose up -d --build
```

### Run with Docker directly

```bash
# Build the image
docker build -t wild-rift-bot .

# Run the container
docker run -d \
  --name wild-rift-bot \
  --env-file .env \
  --restart unless-stopped \
  wild-rift-bot

# View logs
docker logs -f wild-rift-bot

# Stop and remove
docker stop wild-rift-bot && docker rm wild-rift-bot
```

## Development

For local development without Docker:

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your bot token
# Then run in development mode
npm run dev
```

## Configuration

- **Timezone**: Set in docker-compose.yml (default: Asia/Singapore)
- **Poll Schedule**: 4:00 PM daily (configurable in source code)
- **Min Players**: 1 vote minimum for time slots
- **Max Players**: 4 votes for ⭐️ highlighting

## Logs

Logs are available via:
- `docker-compose logs -f wild-rift-bot`
- `docker logs -f wild-rift-bot`

## Troubleshooting

1. **Bot not responding**: Check if BOT_TOKEN is correct in .env
2. **Timezone issues**: Verify TZ environment variable in docker-compose.yml
3. **Permission errors**: Ensure bot has proper permissions in your Telegram group

## License

ISC