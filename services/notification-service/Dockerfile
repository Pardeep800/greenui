FROM node:18-alpine

# Install build dependencies including Python
RUN apk add --no-cache curl python3 python3-dev make g++

WORKDIR /app

# Copy workspace configuration
COPY package.json pnpm-workspace.yaml ./

# Copy packages and services
COPY packages/ ./packages/
COPY services/ ./services/

# Install pnpm
RUN npm install -g pnpm

# Install dependencies
RUN pnpm install --recursive

# Set working directory
WORKDIR /app/services/notification-service

# Install service dependencies
RUN pnpm install --recursive

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3005

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3005/health || exit 1

CMD ["pnpm", "run", "start"]

