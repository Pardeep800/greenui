FROM node:18-alpine

# Install system dependencies for OCR service, Puppeteer, and pdf2pic
RUN apk add --no-cache \
    curl \
    graphicsmagick \
    imagemagick \
    ghostscript \
    poppler-utils

# Install pnpm
RUN npm install -g pnpm

WORKDIR /app

# Copy root package files
COPY package.json pnpm-workspace.yaml ./

# Copy all packages and services
COPY packages/ ./packages/
COPY services/ ./services/

# Install all dependencies recursively
RUN pnpm install --recursive

# Set working directory to service
WORKDIR /app/services/ocr-service

# Install service-specific dependencies and ensure workspace packages are linked
RUN pnpm install --recursive
RUN pnpm install docx pdf2pic pdf-parse

# Verify GraphicsMagick installation
RUN gm version || echo "GraphicsMagick installed"

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3006

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3006/health || exit 1

CMD ["pnpm", "start"]
