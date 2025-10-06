FROM node:18-alpine

# Install build dependencies including Python
RUN apk add --no-cache curl python3 python3-dev make g++

# Install pnpm
RUN npm install -g pnpm

WORKDIR /app

# Copy workspace configuration
COPY package.json pnpm-workspace.yaml ./

# Copy packages and specific service
COPY packages/ ./packages/
COPY services/audit-service/ ./services/audit-service/

# Install dependencies
RUN pnpm install --recursive

# Set working directory
WORKDIR /app/services/audit-service

# Install service dependencies
RUN pnpm install --recursive

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3007

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3007/health || exit 1

CMD ["pnpm", "run", "start"] 
