FROM node:18-alpine

# Install curl for health checks
RUN apk add --no-cache curl

WORKDIR /app

# Copy workspace configuration
COPY package.json ./
COPY pnpm-workspace.yaml ./

# Copy all packages and services (excluding node_modules)
COPY packages ./packages
COPY services ./services

# Install pnpm
RUN npm install -g pnpm

# Install all dependencies with recursive flag to ensure workspace linking
RUN pnpm install --recursive

# Set working directory to the specific service
WORKDIR /app/services/api-gateway

# Install service-specific dependencies and ensure workspace packages are linked
RUN pnpm install --recursive

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

CMD ["pnpm", "start"]

#test-1
