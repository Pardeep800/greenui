# OCR Service with ChatGPT Integration

A dedicated microservice for LEED AI document analysis using ChatGPT API for intelligent OCR and compliance assessment.

## Features

- **Document Processing**: Supports PDF, TXT, DOC, DOCX file formats
- **ChatGPT Integration**: Uses GPT-4 for intelligent document analysis
- **Credit-based Analysis**: Specialized prompts for different LEED credits
- **Real-time Progress**: Live updates via Server-Sent Events
- **Comprehensive Reporting**: Detailed gap analysis and recommendations
- **Cost Tracking**: Token usage and cost monitoring

## Architecture

```
src/
├── controllers/         # Request handlers
├── services/           # Core business logic
├── models/            # Database schemas
├── middleware/        # Express middleware
├── routes/           # API routes
├── schemas/          # Validation schemas
├── prompts/          # Credit-specific prompts
└── integrations/     # External service integrations
```

## API Endpoints

### Extract Documents

```http
POST /api/ocr/extract
Authorization: Bearer <token>
Content-Type: application/json

{
  "projectId": "uuid",
  "files": {
    "IEQCR3": {
      "document.pdf": "https://storage.url/document.pdf"
    }
  },
  "credits": ["IEQCR3"],
  "options": {
    "enable_summary": true,
    "detailed_analysis": true
  }
}
```

### Check Status

```http
GET /api/ocr/status/:jobId
Authorization: Bearer <token>
```

### Stream Progress

```http
GET /api/ocr/stream/:jobId
Authorization: Bearer <token>
```

## Environment Setup

1. Copy environment file:

```bash
cp .env.example .env
```

2. Configure required variables:

```env
OPENAI_API_KEY=your-openai-api-key
MONGODB_URI=mongodb://localhost:27017/leed-ai
REDIS_URI=redis://localhost:6379
JWT_SECRET=your-jwt-secret
```

## Installation

```bash
# Install dependencies
pnpm install

# Development mode
pnpm run dev

# Production mode
pnpm start
```

## Supported Credits

Currently supports:

- **IEQCR3**: Construction Indoor Air Quality Management Plan

Additional credits can be added by:

1. Adding prompt file in `src/prompts/`
2. Updating `PromptManager` service

## Response Format

```json
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "status": "completed",
    "results": {
      "executiveSummary": "...",
      "creditAnalysis": {...},
      "complianceOverview": {...},
      "recommendations": {...},
      "scorecard": {...}
    }
  }
}
```

## Error Handling

The service uses structured error responses:

```json
{
  "success": false,
  "error": {
    "message": "Error description",
    "code": "ERROR_CODE",
    "details": {...}
  }
}
```

## Rate Limiting

- Extract: 10 requests per hour
- Status: 100 requests per minute
- Stream: 50 requests per minute

## Cost Management

Token usage and costs are tracked per job:

- Estimated cost shown before processing
- Actual cost recorded in job metadata
- Organization-level cost reporting available

## Health Check

```http
GET /health
```

Returns service status and database connectivity.

///


test