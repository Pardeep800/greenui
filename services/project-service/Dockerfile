FROM node:18-alpine

# Install build dependencies including Python
RUN apk add --no-cache curl python3 python3-dev make g++

# Install pnpm
RUN npm install -g pnpm

WORKDIR /app

# Copy and install dependencies
COPY package.json pnpm-workspace.yaml ./
COPY packages/ ./packages/
COPY services/ ./services/
RUN pnpm install --recursive

# Set service directory
WORKDIR /app/services/project-service
RUN pnpm install --recursive
RUN mkdir -p logs

# Correct port configuration
EXPOSE 3003
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3003/health || exit 1

# Start command
CMD ["pnpm", "run", "start"] 
