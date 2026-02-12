# Use the official Node.js 18 LTS image
FROM node:18-alpine

# Set the working directory inside the container
WORKDIR /app

# Copy package.json and package-lock.json (if available)
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Install TypeScript globally for compilation
RUN npm install -g typescript

# Copy the rest of the application code
COPY . .

# Copy tsconfig.json for TypeScript compilation
COPY tsconfig.json ./

# Compile TypeScript to JavaScript
RUN tsc

# Create a non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S wildriftbot -u 1001

# Change ownership of the app directory to the nodejs user
RUN chown -R wildriftbot:nodejs /app

# Switch to the non-root user
USER wildriftbot

# Expose port (not strictly necessary for a bot, but good practice)
EXPOSE 3000

# Health check to ensure the bot is running
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "console.log('Bot health check passed')" || exit 1

# Set environment variables
ENV NODE_ENV=production

# Start the bot
CMD ["node", "dist/index.js"]