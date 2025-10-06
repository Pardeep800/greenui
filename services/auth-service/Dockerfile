FROM node:18-alpine

# Install build dependencies including Python
RUN apk add --no-cache curl python3 python3-dev make g++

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
WORKDIR /app/services/auth-service

# Install service-specific dependencies and ensure workspace packages are linked
RUN pnpm install --recursive

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3001/health || exit 1

CMD ["pnpm", "run", "start"] 
