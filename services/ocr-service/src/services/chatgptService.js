const OpenAI = require("openai");
const https = require("https");
const Logger = require("@leed-ai/logger");
const AnalysisPostProcessor = require("./analysisPostProcessor");

const logger = new Logger("chatgpt-service");

const { caseCorrections } = require("../utils/caseCorrections");

class ChatGPTService {
  constructor() {
    this.apiKeys = [
      process.env.OPENAI_API_KEY,
      process.env.OPENAI_API_KEY_FALLBACK,
      process.env.OPENAI_API_KEY_BACKUP,
    ].filter(Boolean);

    this.azureConfig = {
      apiKey: process.env.AZURE_OPENAI_API_KEY,
      endpoint: process.env.AZURE_OPENAI_ENDPOINT,
      apiVersion: process.env.AZURE_OPENAI_API_VERSION || "2025-01-01-preview",
      deployment: process.env.AZURE_OPENAI_DEPLOYMENT || "gpt-4o",
    };

    this.currentKeyIndex = 0;
    this.client = this.createClient();
    this.azureClient = null;
    this.postProcessor = new AnalysisPostProcessor();

    this.model = process.env.OPENAI_MODEL || "gpt-4o";
    this.maxTokens = parseInt(process.env.OPENAI_MAX_TOKENS) || 4000;
    this.temperature = parseFloat(process.env.OPENAI_TEMPERATURE) || 0.1;
    this.fallbackMode = process.env.OPENAI_FALLBACK_MODE === "true";
    this.useAzureFallback =
      !!this.azureConfig.apiKey && !!this.azureConfig.endpoint;

    logger.info("✅ ChatGPT Service initialized", {
      totalApiKeys: this.apiKeys.length,
      model: this.model,
      fallbackMode: this.fallbackMode,
      hasClient: !!this.client,
      firstKeyExists: !!this.apiKeys[0],
      azureFallbackAvailable: this.useAzureFallback,
      openai_fallback_mode_env: process.env.OPENAI_FALLBACK_MODE,
    });

    this.validateApiKeysOnStartup();
  }

  async validateApiKeysOnStartup() {
    if (this.apiKeys.length === 0) {
      logger.warn(
        "⚠️No API keys configured, service will run in fallback mode"
      );
      this.fallbackMode = true;
      return;
    }

    logger.info("Validating API keys on startup...");
    let validKeyFound = false;

    for (let i = 0; i < this.apiKeys.length; i++) {
      const result = await this.testApiKey(i);

      if (result.success) {
        logger.info(`✅ API key ${i + 1}/${this.apiKeys.length} is valid`);
        if (!validKeyFound) {
          this.currentKeyIndex = i;
          this.client = this.createClient();
          validKeyFound = true;
        }
      } else {
        logger.warn(`❌ API key ${i + 1}/${this.apiKeys.length} is invalid:`, {
          error: result.error,
          status: result.status,
        });
      }
    }

    if (!validKeyFound) {
      logger.error("❌ No valid API keys found, switching to fallback mode");
      this.fallbackMode = true;
      this.client = null;
    } else {
      logger.info(
        `✅ Using API key ${this.currentKeyIndex + 1}/${this.apiKeys.length} as primary`
      );
    }
  }

  createClient() {
    if (this.apiKeys.length === 0) {
      logger.warn("⚠️No OpenAI API keys configured, running in fallback mode");
      return null;
    }

    try {
      const simpleClient = new OpenAI({
        apiKey: this.apiKeys[this.currentKeyIndex],
        timeout: 60000,
        maxRetries: 3,
      });

      logger.info(
        `OpenAI client created (simple config) for key ${this.currentKeyIndex + 1}/${this.apiKeys.length}`
      );
      return simpleClient;
    } catch (simpleError) {
      logger.warn(
        "Failed to create simple client, trying with custom agent:",
        simpleError.message
      );
    }

    const https = require("https");
    const clientOptions = {
      apiKey: this.apiKeys[this.currentKeyIndex],
      timeout: 60000,
      maxRetries: 3,
      httpAgent: new https.Agent({
        keepAlive: false,
        timeout: 30000,
        rejectUnauthorized: false,
      }),
    };

    try {
      const client = new OpenAI(clientOptions);
      logger.info(
        `OpenAI client created (custom agent) for key ${this.currentKeyIndex + 1}/${this.apiKeys.length}`
      );
      return client;
    } catch (error) {
      logger.error(
        "❌Failed to create OpenAI client with both configurations:",
        error
      );
      return null;
    }
  }

  createAzureClient() {
    if (!this.useAzureFallback) {
      logger.warn("⚠️ Azure OpenAI not configured, cannot create Azure client");
      return null;
    }

    try {
      const azureClient = new OpenAI({
        apiKey: this.azureConfig.apiKey,
        baseURL: `${this.azureConfig.endpoint}/openai/deployments/${this.azureConfig.deployment}`,
        defaultQuery: { "api-version": this.azureConfig.apiVersion },
        defaultHeaders: {
          "api-key": this.azureConfig.apiKey,
        },
        timeout: 120000,
        maxRetries: 2,
        httpAgent: new https.Agent({
          keepAlive: false,
          timeout: 30000,
          rejectUnauthorized: false,
        }),
      });

      logger.info("✅ Azure OpenAI client created successfully");
      return azureClient;
    } catch (error) {
      logger.error("❌ Failed to create Azure OpenAI client:", error);
      return null;
    }
  }

  async switchToNextApiKey() {
    const originalKeyIndex = this.currentKeyIndex;
    let attempts = 0;
    const maxAttempts = this.apiKeys.length;

    while (attempts < maxAttempts) {
      if (this.currentKeyIndex < this.apiKeys.length - 1) {
        this.currentKeyIndex++;
      } else {
        break;
      }

      const testResult = await this.testApiKey(this.currentKeyIndex);

      if (testResult.success) {
        this.client = this.createClient();
        logger.info(
          `✅ Switched to working API key ${this.currentKeyIndex + 1}/${this.apiKeys.length}`
        );
        return true;
      } else {
        logger.warn(
          `❌ API key ${this.currentKeyIndex + 1}/${this.apiKeys.length} failed validation during switch:`,
          { error: testResult.error, status: testResult.status }
        );
      }

      attempts++;
    }

    logger.warn(
      "⚠️All remaining API keys exhausted or invalid, checking Azure OpenAI fallback"
    );

    logger.debug("Azure fallback configuration:", {
      useAzureFallback: this.useAzureFallback,
      hasAzureApiKey: !!this.azureConfig.apiKey,
      hasAzureEndpoint: !!this.azureConfig.endpoint,
      azureClient: !!this.azureClient,
    });

    if (this.useAzureFallback && !this.azureClient) {
      logger.info("🔄 Attempting to switch to Azure OpenAI fallback");
      this.azureClient = this.createAzureClient();

      if (this.azureClient) {
        logger.info("✅ Successfully switched to Azure OpenAI fallback");
        return "azure";
      } else {
        logger.warn("❌ Failed to create Azure OpenAI client");
      }
    } else if (this.azureClient) {
      logger.info("✅ Azure OpenAI client already available");
      return "azure";
    }

    logger.warn("⚠️All API options exhausted, switching to fallback mode");
    this.fallbackMode = true;
    this.client = null;
    return false;
  }

  async analyzeDocumentWithAzure(documentContent, prompt, context = {}) {
    if (!this.azureClient) {
      logger.warn("⚠️ Azure OpenAI client not available");
      return null;
    }

    try {
      logger.info("🔷 Analyzing document with Azure OpenAI", {
        credit: context.credit,
        filename: context.filename,
        contentLength: documentContent.length,
        endpoint: this.azureConfig.endpoint,
        hasAPComments: !!(context.apComments && context.apComments.length > 0),
      });

      const messages = [
        {
          role: "system",
          content: prompt,
        },
        {
          role: "user",
          content: this.buildAnalysisPrompt(documentContent, context),
        },
      ];

      logger.info("🔷 Sending messages", messages);

      const response = await this.azureClient.chat.completions.create({
        model: this.azureConfig.deployment,
        messages: messages,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        response_format: { type: "json_object" },
      });

      const rawAnalysis = this.parseAndNormalizeResponse(
        response.choices[0].message.content,
        context
      );

      logger.info("✅ Azure OpenAI analysis completed", {
        credit: context.credit,
        filename: context.filename,
        tokensUsed: response.usage.total_tokens,
        compliance: rawAnalysis.compliance,
      });

      const analysisWithMetadata = {
        ...rawAnalysis,
        metadata: {
          model: this.azureConfig.deployment,
          tokensUsed: response.usage.total_tokens,
          processedAt: new Date().toISOString(),
          cost: this.calculateCost(response.usage.total_tokens),
          provider: "azure-openai",
        },
      };

      const processedAnalysis = await this.postProcessor.processAnalysisResult(
        analysisWithMetadata,
        context.credit || null,
        context.filename || "unknown",
        context
      );

      logger.info("✅ Azure OpenAI analysis post-processed", {
        credit: context.credit,
        filename: context.filename,
        originalCompliance: rawAnalysis.compliance,
        finalCompliance: processedAnalysis.compliance,
        pointsTargeted: processedAnalysis.pointsTargeted,
        pointsAchieved: processedAnalysis.pointsAchieved,
        status: processedAnalysis.status,
      });

      return processedAnalysis;
    } catch (error) {
      logger.error("❌ Azure OpenAI analysis failed:", {
        message: error.message,
        type: error.constructor.name,
        code: error.code,
        status: error.status,
      });
      return null;
    }
  }

  async analyzeDocument(documentContent, prompt, context = {}) {
    if (!this.client && this.azureClient && !this.fallbackMode) {
      logger.info("🔷 Using Azure OpenAI for document analysis");
      return this.analyzeDocumentWithAzure(documentContent, prompt, context);
    }

    if (this.fallbackMode || (!this.client && !this.azureClient)) {
      logger.warn("⚠️Falling back due to service state", {
        fallbackMode: this.fallbackMode,
        hasClient: !!this.client,
        hasAzureClient: !!this.azureClient,
      });
      return await this.generateFallbackResponse(context);
    }

    try {
      const messages = [
        {
          role: "system",
          content: prompt,
        },
        {
          role: "user",
          content: this.buildAnalysisPrompt(documentContent, context),
        },
      ];

      logger.info("🔷 Sending messages to AI for analysis", {
        credit: context.credit,
        filename: context.filename,
        contentLength: documentContent?.length || 0,
        promptLength: prompt?.length || 0,
        model: this.model,
      });

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: messages,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        response_format: { type: "json_object" },
      });

      logger.info("🔷 Received AI response", {
        credit: context.credit,
        filename: context.filename,
        tokensUsed: response.usage?.total_tokens || 0,
        responseLength: response.choices[0]?.message?.content?.length || 0,
        responsePreview:
          response.choices[0]?.message?.content?.substring(0, 200) + "...",
      });

      const rawAnalysis = this.parseAndNormalizeResponse(
        response.choices[0].message.content,
        context
      );

      logger.info(`ChatGPT analysis completed`, {
        credit: context.credit,
        filename: context.filename,
        tokensUsed: response.usage.total_tokens,
        compliance: rawAnalysis.compliance,
      });

      const analysisWithMetadata = {
        ...rawAnalysis,
        metadata: {
          model: this.model,
          tokensUsed: response.usage.total_tokens,
          processedAt: new Date().toISOString(),
          cost: this.calculateCost(response.usage.total_tokens),
        },
      };

      const processedAnalysis = await this.postProcessor.processAnalysisResult(
        analysisWithMetadata,
        context.credit || null,
        context.filename || "unknown",
        context
      );

      logger.info("✅ ChatGPT analysis post-processed", {
        credit: context.credit,
        filename: context.filename,
        originalCompliance: rawAnalysis.compliance,
        finalCompliance: processedAnalysis.compliance,
        pointsTargeted: processedAnalysis.pointsTargeted,
        pointsAchieved: processedAnalysis.pointsAchieved,
        status: processedAnalysis.status,
      });

      return processedAnalysis;
    } catch (error) {
      logger.error("❌ChatGPT analysis failed:", {
        message: error.message,
        type: error.constructor.name,
        code: error.code,
        status: error.status,
        errno: error.cause?.errno,
      });

      if (
        (error.status === 429 && error.code === "insufficient_quota") ||
        (error.status === 401 && error.code === "invalid_api_key")
      ) {
        const errorType =
          error.status === 429 ? "quota exceeded" : "invalid API key";
        logger.warn(
          `${errorType} for key ${this.currentKeyIndex + 1}/${this.apiKeys.length}, attempting fallback`
        );
        const switched = await this.switchToNextApiKey();

        if (switched === "azure") {
          logger.info("🔷 Retrying analysis with Azure OpenAI");
          const azureResult = await this.analyzeDocumentWithAzure(
            documentContent,
            prompt,
            context
          );
          if (azureResult) {
            return azureResult;
          }
          logger.warn(
            "❌ Azure OpenAI analysis failed, generating fallback response"
          );
        } else if (switched) {
          logger.info(
            `Retrying analysis with next API key due to ${errorType}`
          );
          return this.analyzeDocument(documentContent, prompt, context);
        } else {
          logger.warn("⚠️All API keys exhausted, generating fallback response");
        }
      }

      if (this.isConnectionError(error)) {
        const maxRetries = this.apiKeys.length;
        const currentRetries = context.connectionRetries || 0;

        if (currentRetries < maxRetries - 1) {
          logger.warn(
            `Connection error detected (attempt ${currentRetries + 1}/${maxRetries}), attempting retry with next key`
          );

          await new Promise((resolve) =>
            setTimeout(resolve, 1000 * (currentRetries + 1))
          );

          const switched = await this.switchToNextApiKey();

          if (switched) {
            logger.info(
              `Retrying analysis with key ${this.currentKeyIndex + 1}/${this.apiKeys.length} due to connection issue`
            );

            return this.analyzeDocument(documentContent, prompt, {
              ...context,
              connectionRetries: currentRetries + 1,
            });
          }
        } else {
          logger.warn(
            `All ${maxRetries} API keys attempted due to connection errors, trying to reset to first working key`
          );

          const resetSuccess = await this.resetToFirstWorkingKey();
          if (resetSuccess) {
            logger.info(
              "Successfully reset to first working key after connection errors"
            );
            return this.analyzeDocument(documentContent, prompt, {
              ...context,
              connectionRetries: currentRetries + 1,
            });
          } else {
            logger.warn("Failed to reset to any working key, falling back");
          }
        }
      }

      logger.warn(
        "Standard analysis failed, attempting alternative analysis approach"
      );
      return this.alternativeAnalysis(documentContent, prompt, context);
    }
  }

  async alternativeAnalysis(documentContent, prompt, context) {
    if (!this.client && this.azureClient && !this.fallbackMode) {
      logger.info("🔷 Using Azure OpenAI for alternative analysis");
      return this.analyzeDocumentWithAzure(documentContent, prompt, context);
    }

    if (this.fallbackMode || (!this.client && !this.azureClient)) {
      logger.warn(
        "⚠️Cannot perform alternative analysis - service in fallback mode or no clients available",
        {
          fallbackMode: this.fallbackMode,
          hasClient: !!this.client,
          hasAzureClient: !!this.azureClient,
        }
      );
      return await this.generateFallbackResponse(
        context,
        "Service in fallback mode"
      );
    }

    try {
      logger.info(
        "Attempting alternative analysis using summary generation approach",
        {
          credit: context.credit,
          filename: context.filename,
          keyIndex: this.currentKeyIndex + 1,
        }
      );

      const messages = [
        {
          role: "system",
          content: prompt,
        },
        {
          role: "user",
          content: `Analyze this document for LEED ${context.credit} compliance:

Document: ${context.filename}
Content: ${documentContent.substring(0, 10000)}${documentContent.length > 10000 ? "...[truncated]" : ""}

Provide analysis in JSON format:
{
  "gapAnalysis": "detailed gap analysis",
  "recommendations": ["rec1", "rec2"],
  "scoreCard": "score details",
  "pointsTargeted": number,
  "pointsAchieved": number,
  "summary": "brief summary",
  "compliance": "compliant|non-compliant|partial"
}`,
        },
      ];

      console.log("🔷 Sending messages alternativeAnalysis", messages);

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: messages,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        response_format: { type: "json_object" },
      });

      const analysis = this.parseAndNormalizeResponse(
        response.choices[0].message.content,
        context
      );

      logger.info("Alternative analysis completed successfully", {
        credit: context.credit,
        filename: context.filename,
        tokensUsed: response.usage.total_tokens,
        compliance: analysis.compliance,
      });

      return {
        ...analysis,
        metadata: {
          model: this.model,
          tokensUsed: response.usage.total_tokens,
          processedAt: new Date().toISOString(),
          cost: this.calculateCost(response.usage.total_tokens),
          alternativeAnalysis: true,
        },
      };
    } catch (error) {
      logger.error("❌Alternative analysis failed:", {
        message: error.message,
        type: error.constructor.name,
        code: error.code,
        status: error.status,
      });

      if (
        (error.status === 429 && error.code === "insufficient_quota") ||
        (error.status === 401 && error.code === "invalid_api_key")
      ) {
        const errorType =
          error.status === 429 ? "quota exceeded" : "invalid API key";
        logger.warn(
          `${errorType} in alternative analysis for key ${this.currentKeyIndex + 1}/${this.apiKeys.length}, attempting fallback`
        );
        const switched = await this.switchToNextApiKey();

        if (switched) {
          logger.info(
            `Retrying alternative analysis with next API key due to ${errorType}`
          );
          return this.alternativeAnalysis(documentContent, prompt, context);
        } else {
          logger.warn(
            `All API keys exhausted for alternative analysis due to ${errorType}, generating fallback response`
          );
        }
      }

      logger.warn(
        "⚠️Alternative analysis also failed, using fallback response",
        {
          error: error.message,
        }
      );
      return await this.generateFallbackResponse(context, error.message);
    }
  }

  async generateFallbackResponse(context = {}, errorMessage = null) {
    logger.warn(
      "Generating fallback response due to AI service unavailability"
    );

    const creditInfo = await this.getCreditInfo(context.credit);
    let fallbackCompliance = "unknown";
    let fallbackGapAnalysis =
      "AI analysis temporarily unavailable - manual review recommended.";
    let fallbackRecommendations = [
      "Manual document review is recommended",
      "Verify all required documentation is present",
      "Ensure compliance with LEED BD+C v4 requirements",
      "Contact technical team if AI analysis is needed urgently",
    ];

    if (creditInfo) {
      if (creditInfo.type === "Prerequisite") {
        fallbackCompliance = "unknown";
        fallbackGapAnalysis = `This is a LEED ${creditInfo.category} prerequisite (${context.credit}). Document review required to verify prerequisite compliance. Prerequisites must be satisfied to achieve LEED certification.`;
        fallbackRecommendations = [
          `Review all documents against ${context.credit} prerequisite requirements`,
          "Engage a LEED AP professional for detailed prerequisite assessment",
          "Ensure all prerequisite documentation is complete and compliant",
          "Prerequisites are mandatory - failure to meet requirements will prevent certification",
        ];
      } else {
        fallbackCompliance = "unknown";
        fallbackGapAnalysis = `This is a LEED ${creditInfo.category} credit (${context.credit}) worth up to ${creditInfo.maxPoints} point(s). Document review required to determine compliance and potential points achievable.`;
        fallbackRecommendations = [
          `Review all documents against ${context.credit} credit requirements`,
          `Credit offers up to ${creditInfo.maxPoints} point(s) - assess feasibility`,
          "Consider cost-benefit analysis for credit pursuit",
          "Engage a LEED AP professional for detailed credit assessment",
        ];
      }
    }

    const fallbackAnalysis = {
      gapAnalysis: fallbackGapAnalysis,
      recommendations: fallbackRecommendations,
      scoreCard: creditInfo
        ? `Credit ${context.credit}: ${creditInfo.creditName} - AI scoring temporarily unavailable`
        : "AI scoring temporarily unavailable",
      pointsTargeted: creditInfo ? creditInfo.maxPoints : 0,
      pointsAchieved: 0,
      summary: `Document processed successfully. ${errorMessage ? "AI analysis failed: " + errorMessage : "AI service temporarily unavailable."} Manual review required for compliance determination.`,
      compliance: fallbackCompliance,
      metadata: {
        processedAt: new Date().toISOString(),
        fallbackMode: true,
        aiAvailable: false,
        note: "This analysis was generated without AI assistance due to service limitations",
        creditInfo: creditInfo,
      },
    };

    const processedFallback = await this.postProcessor.processAnalysisResult(
      fallbackAnalysis,
      context.credit || null,
      context.filename || "unknown",
      context
    );

    logger.info("✅ Fallback response post-processed", {
      credit: context.credit,
      filename: context.filename,
      pointsTargeted: processedFallback.pointsTargeted,
      pointsAchieved: processedFallback.pointsAchieved,
      status: processedFallback.status,
    });

    return processedFallback;
  }

  async getCreditInfo(creditCode) {
    try {
      const { getCreditInfo } = require("../utils/creditScoring");
      return await getCreditInfo(creditCode);
    } catch (error) {
      logger.warn("Failed to get credit info for fallback:", error.message);
      return null;
    }
  }

  parseAndNormalizeResponse(responseContent, context = {}) {
    try {
      let cleanedContent = responseContent?.trim();

      if (!cleanedContent) {
        throw new Error("Empty response content");
      }

      let rawAnalysis;
      try {
        rawAnalysis = JSON.parse(cleanedContent);
      } catch (directParseError) {
        const jsonMatch = cleanedContent.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          cleanedContent = jsonMatch[0];
        }

        cleanedContent = cleanedContent
          .replace(/,(\s*[}\]])/g, "$1")
          .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
          .replace(/:\s*'([^']*)'/g, ': "$1"');

        try {
          rawAnalysis = JSON.parse(cleanedContent);
        } catch (cleanedParseError) {
          rawAnalysis = this.reconstructBasicJson(cleanedContent, context);
        }
      }

      if (!rawAnalysis.compliance && rawAnalysis.complianceStatus) {
        rawAnalysis.compliance = rawAnalysis.complianceStatus;
      }

      if (
        !rawAnalysis.compliance ||
        !["compliant", "partial", "non-compliant", "unknown"].includes(
          rawAnalysis.compliance
        )
      ) {
        rawAnalysis.compliance = "unknown";
      }

      if (!rawAnalysis.gapAnalysis) {
        rawAnalysis.gapAnalysis =
          rawAnalysis.analysisResults ||
          rawAnalysis.complianceAnalysis ||
          "Analysis completed";
      }

      if (!rawAnalysis.recommendations) {
        rawAnalysis.recommendations =
          rawAnalysis.criticalRecommendations ||
          rawAnalysis.importantRecommendations ||
          rawAnalysis.suggestedRecommendations ||
          "Please review the document and try again, or consult with a LEED professional";
      }

      if (!rawAnalysis.summary) {
        rawAnalysis.summary =
          rawAnalysis.executiveSummary ||
          rawAnalysis.conclusion ||
          "Analysis completed";
      }

      return rawAnalysis;
    } catch (parseError) {
      if (responseContent && responseContent.length > 50) {
        try {
          const reconstructed = this.reconstructBasicJson(
            responseContent,
            context
          );
          if (reconstructed && reconstructed.compliance) {
            return reconstructed;
          }
        } catch (reconstructError) {
          logger.warn("🔧 Reconstruction method also failed", {
            credit: context.credit,
            filename: context.filename,
            error: reconstructError.message,
          });
        }
      }

      let extractedInfo = {};
      if (responseContent) {
        try {
          const complianceMatch = responseContent.match(
            /compliance['":\s]*(compliant|non-compliant|partial|unknown)/i
          );
          if (complianceMatch) {
            extractedInfo.compliance = complianceMatch[1].toLowerCase();
          }

          const analysisMatch = responseContent.match(
            /analysis['":\s]*"([^"]*)/i
          );
          if (analysisMatch) {
            extractedInfo.partialAnalysis = analysisMatch[1];
          }

          const summaryMatch = responseContent.match(
            /summary['":\s]*"([^"]*)/i
          );
          if (summaryMatch) {
            extractedInfo.summary = summaryMatch[1];
          }

          const recMatch = responseContent.match(
            /recommendations['":\s]*"([^"]*)/i
          );
          if (recMatch) {
            extractedInfo.recommendations = recMatch[1];
          }
        } catch (extractError) {
          logger.warn(
            "Could not extract partial information from malformed response",
            {
              error: extractError.message,
            }
          );
        }
      }

      return {
        gapAnalysis:
          extractedInfo.partialAnalysis ||
          "Analysis could not be completed - JSON parsing failed",
        recommendations:
          extractedInfo.recommendations ||
          "Please review the document and try again, or consult with a LEED professional",
        summary: extractedInfo.summary || "AI response parsing failed",
        compliance: extractedInfo.compliance || "unknown",
        pointsTargeted: 0,
        pointsAchieved: 0,
        metadata: {
          parsingError: parseError.message,
          fallbackGenerated: true,
          responseLength: responseContent?.length || 0,
          partiallyExtracted: Object.keys(extractedInfo).length > 0,
          reconstructionAttempted: true,
        },
      };
    }
  }

  async generateSummaryReportWithAzure(creditResults) {
    if (!this.azureClient) {
      logger.warn(
        "⚠️ Azure OpenAI client not available for summary generation"
      );
      return null;
    }

    try {
      logger.info("🔷 Generating summary report with Azure OpenAI");

      const summaryData = Object.entries(creditResults).map(
        ([credit, files]) => ({
          credit,
          filesProcessed: Object.keys(files).length,
          results: Object.values(files).map((file) => ({
            filename: file.filename,
            compliance: file.analysis?.compliance || "unknown",
            pointsAchieved: file.analysis?.pointsAchieved || 0,
            pointsTargeted: file.analysis?.pointsTargeted || 0,
          })),
        })
      );

      const messages = [
        {
          role: "system",
          content: `You are a LEED AP BD+C professional creating a comprehensive project summary report. 
Analyze the provided credit assessments and create an executive summary with overall project compliance status, 
total points achieved vs targeted, key findings, and strategic recommendations.`,
        },
        {
          role: "user",
          content: `Please create a comprehensive summary report based on these credit assessments:

${JSON.stringify(summaryData, null, 2)}

Please provide a JSON response with:
{
  "executiveSummary": "high-level project overview",
  "overallCompliance": "compliant|non-compliant|partial",
  "totalPointsTargeted": number,
  "totalPointsAchieved": number,
  "complianceRate": "percentage",
  "keyFindings": ["finding1", "finding2", "..."],
  "strategicRecommendations": ["recommendation1", "recommendation2", "..."],
  "riskAssessment": "risk analysis",
  "nextSteps": ["step1", "step2", "..."]
}`,
        },
      ];

      const response = await this.azureClient.chat.completions.create({
        model: this.azureConfig.deployment,
        messages: messages,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        response_format: { type: "json_object" },
      });

      const summary = JSON.parse(response.choices[0].message.content);

      logger.info("✅ Azure OpenAI summary report generated successfully", {
        tokensUsed: response.usage.total_tokens,
        overallCompliance: summary.overallCompliance,
      });

      return {
        ...summary,
        metadata: {
          generatedAt: new Date().toISOString(),
          tokensUsed: response.usage.total_tokens,
          cost: this.calculateCost(response.usage.total_tokens),
          provider: "azure-openai",
        },
      };
    } catch (error) {
      logger.error("❌ Failed to generate summary report with Azure OpenAI:", {
        message: error.message,
        type: error.constructor.name,
        code: error.code,
        status: error.status,
      });
      return null;
    }
  }

  async generateSummaryReport(creditResults) {
    if (!this.client && this.azureClient && !this.fallbackMode) {
      logger.info("🔷 Using Azure OpenAI for summary report generation");
      return this.generateSummaryReportWithAzure(creditResults);
    }

    if (this.fallbackMode || (!this.client && !this.azureClient)) {
      return this.generateFallbackSummary(creditResults);
    }

    try {
      logger.info("Generating summary report with ChatGPT", {
        keyIndex: this.currentKeyIndex + 1,
      });

      const summaryData = Object.entries(creditResults).map(
        ([credit, files]) => ({
          credit,
          filesProcessed: Object.keys(files).length,
          results: Object.values(files).map((file) => ({
            filename: file.filename,
            compliance: file.analysis?.compliance || "unknown",
            pointsAchieved: file.analysis?.pointsAchieved || 0,
            pointsTargeted: file.analysis?.pointsTargeted || 0,
          })),
        })
      );

      const messages = [
        {
          role: "system",
          content: `You are a LEED AP BD+C professional creating a comprehensive project summary report. 
Analyze the provided credit assessments and create an executive summary with overall project compliance status, 
total points achieved vs targeted, key findings, and strategic recommendations.`,
        },
        {
          role: "user",
          content: `Please create a comprehensive summary report based on these credit assessments:

${JSON.stringify(summaryData, null, 2)}

Please provide a JSON response with:
{
  "executiveSummary": "high-level project overview",
  "overallCompliance": "compliant|non-compliant|partial",
  "totalPointsTargeted": number,
  "totalPointsAchieved": number,
  "complianceRate": "percentage",
  "keyFindings": ["finding1", "finding2", "..."],
  "strategicRecommendations": ["recommendation1", "recommendation2", "..."],
  "riskAssessment": "risk analysis",
  "nextSteps": ["step1", "step2", "..."]
}`,
        },
      ];

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: messages,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        response_format: { type: "json_object" },
      });

      const summary = JSON.parse(response.choices[0].message.content);

      logger.info("Summary report generated successfully", {
        tokensUsed: response.usage.total_tokens,
        overallCompliance: summary.overallCompliance,
      });

      return {
        ...summary,
        metadata: {
          generatedAt: new Date().toISOString(),
          tokensUsed: response.usage.total_tokens,
          cost: this.calculateCost(response.usage.total_tokens),
        },
      };
    } catch (error) {
      logger.error("❌Failed to generate summary report:", {
        message: error.message,
        type: error.constructor.name,
        code: error.code,
        status: error.status,
        errno: error.cause?.errno,
      });

      if (
        (error.status === 429 && error.code === "insufficient_quota") ||
        (error.status === 401 && error.code === "invalid_api_key")
      ) {
        const errorType =
          error.status === 429 ? "quota exceeded" : "invalid API key";
        logger.warn(
          `${errorType} for summary generation with key ${this.currentKeyIndex + 1}/${this.apiKeys.length}, attempting fallback`
        );
        const switched = await this.switchToNextApiKey();

        if (switched === "azure") {
          logger.info("🔷 Retrying summary generation with Azure OpenAI");
          const azureResult =
            await this.generateSummaryReportWithAzure(creditResults);
          if (azureResult) {
            return azureResult;
          }
          logger.warn(
            "❌ Azure OpenAI summary generation failed, generating fallback response"
          );
        } else if (switched) {
          logger.info(
            `Retrying summary generation with next API key due to ${errorType}`
          );
          return this.generateSummaryReport(creditResults);
        } else {
          logger.warn(
            `⚠️All API keys exhausted due to ${errorType}, generating fallback summary`
          );
        }
      }

      if (this.isConnectionError(error) && !creditResults._retryAttempt) {
        logger.warn(
          "Connection error detected in summary generation, attempting retry with fallback key"
        );
        const switched = await this.switchToNextApiKey();

        if (switched) {
          logger.info(
            "Retrying summary generation with next API key due to connection issue"
          );

          return this.generateSummaryReport({
            ...creditResults,
            _retryAttempt: true,
          });
        }
      }

      return this.generateFallbackSummary(creditResults, error.message);
    }
  }

  generateFallbackSummary(creditResults, errorMessage = null) {
    logger.warn(
      "⚠️Generating fallback summary due to AI service unavailability"
    );

    const totalCredits = Object.keys(creditResults).length;
    const totalFiles = Object.values(creditResults).reduce(
      (sum, files) => sum + Object.keys(files).length,
      0
    );

    return {
      executiveSummary:
        "Analysis completed with basic processing. AI-powered insights temporarily unavailable.",
      overallCompliance: "partial",
      totalPointsTargeted: 0,
      totalPointsAchieved: 0,
      complianceRate: "0%",
      keyFindings: [
        `Processed ${totalFiles} files across ${totalCredits} credits`,
        errorMessage
          ? `AI analysis failed: ${errorMessage}`
          : "AI service temporarily unavailable",
        "Manual review recommended for detailed assessment",
      ],
      strategicRecommendations: [
        "Conduct detailed manual review of all documents",
        "Verify compliance with LEED BD+C v4 requirements",
        "Contact technical support for AI analysis assistance",
      ],
      riskAssessment:
        "Unable to perform comprehensive risk analysis without AI assistance",
      nextSteps: [
        "Schedule manual document review",
        "Implement identified recommendations",
        "Monitor AI service availability for re-analysis",
      ],
      metadata: {
        generatedAt: new Date().toISOString(),
        fallbackMode: true,
        aiAvailable: false,
        note: "This summary was generated without AI assistance due to service limitations",
      },
    };
  }

  calculateCost(tokens) {
    const costPer1000Tokens = 0.03;
    return (tokens / 1000) * costPer1000Tokens;
  }

  getServiceStatus() {
    return {
      totalApiKeys: this.apiKeys.length,
      currentKeyIndex: this.currentKeyIndex,
      fallbackMode: this.fallbackMode,
      hasClient: !!this.client,
      hasAzureClient: !!this.azureClient,
      azureFallbackAvailable: this.useAzureFallback,
      model: this.model,
      serviceAvailable:
        (!this.fallbackMode && !!this.client) || !!this.azureClient,
    };
  }

  async getDetailedServiceStatus() {
    const basicStatus = this.getServiceStatus();
    const keyStatuses = [];

    for (let i = 0; i < this.apiKeys.length; i++) {
      const testResult = await this.testApiKey(i);
      keyStatuses.push({
        keyIndex: i + 1,
        isValid: testResult.success,
        error: testResult.error,
        status: testResult.status,
        isCurrent: i === this.currentKeyIndex,
      });
    }

    return {
      ...basicStatus,
      keyStatuses,
      lastChecked: new Date().toISOString(),
    };
  }

  async testApiKey(keyIndex = null) {
    const testIndex = keyIndex !== null ? keyIndex : this.currentKeyIndex;
    if (testIndex >= this.apiKeys.length) {
      return { success: false, error: "Invalid key index" };
    }

    const testClient = new OpenAI({
      apiKey: this.apiKeys[testIndex],
      timeout: 10000,
      maxRetries: 0,
    });

    try {
      const response = await testClient.models.list();
      if (response && response.data) {
        return { success: true, keyIndex: testIndex };
      } else {
        return {
          success: false,
          keyIndex: testIndex,
          error: "Invalid response format",
        };
      }
    } catch (error) {
      return {
        success: false,
        keyIndex: testIndex,
        error: error.message,
        status: error.status,
        code: error.code,
      };
    }
  }

  async resetToFirstWorkingKey() {
    logger.info("Attempting to reset to first working API key...");

    for (let i = 0; i < this.apiKeys.length; i++) {
      const result = await this.testApiKey(i);

      if (result.success) {
        this.currentKeyIndex = i;
        this.client = this.createClient();
        this.fallbackMode = false;
        logger.info(
          `✅ Reset to working API key ${i + 1}/${this.apiKeys.length}`
        );
        return true;
      }
    }

    logger.warn("❌ No working API keys found during reset");

    if (this.useAzureFallback && !this.azureClient) {
      logger.info(
        "🔄 Attempting to switch to Azure OpenAI fallback during reset"
      );
      this.azureClient = this.createAzureClient();

      if (this.azureClient) {
        logger.info(
          "✅ Successfully switched to Azure OpenAI fallback during reset"
        );
        return true;
      } else {
        logger.warn("❌ Failed to create Azure OpenAI client during reset");
      }
    }

    this.fallbackMode = true;
    this.client = null;
    return false;
  }

  async testConnection() {
    try {
      const response = await this.client.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [{ role: "user", content: "Hello" }],
        max_tokens: 5,
      });

      logger.info("ChatGPT connection test successful");
      return true;
    } catch (error) {
      logger.error("❌ChatGPT connection test failed:", error);
      return false;
    }
  }

  isConnectionError(error) {
    const connectionErrors = [
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "ENOTFOUND",
      "ERR_SSL_SSLV3_ALERT_BAD_RECORD_MAC",
      "ERR_SSL_ALERT_BAD_RECORD_MAC",
      "ERR_SSL_WRONG_VERSION_NUMBER",
      "EPROTO",
      "Connection error",
      "network",
      "APIConnectionError",
    ];

    const errorString = error.message?.toLowerCase() || "";
    const errorCode =
      error.code || error.cause?.code || error.cause?.errno || "";
    const errorType = error.constructor?.name || "";
    const errno = error.errno || error.cause?.errno || "";

    return connectionErrors.some(
      (connError) =>
        errorString.includes(connError.toLowerCase()) ||
        errorCode.includes(connError) ||
        errorType.includes(connError) ||
        errno.includes(connError)
    );
  }

  /**
   * Build analysis prompt with AP comments if available
   * @param {string} documentContent - The document content to analyze
   * @param {object} context - Analysis context including apComments, enhancementFlags, etc.
   * @returns {string} - The formatted prompt for analysis
   */
  buildAnalysisPrompt(documentContent, context = {}) {
    const {
      filename,
      credit,
      apComments = [],
      enhancementFlags = {},
    } = context;

    if (!documentContent || typeof documentContent !== "string") {
      logger.warn("⚠️ Invalid or empty document content received", {
        credit,
        filename,
        contentType: typeof documentContent,
        contentLength: documentContent?.length || 0,
        hasContent: !!documentContent,
      });
      documentContent = "No document content available for analysis.";
    } else if (documentContent.trim().length === 0) {
      logger.warn("⚠️ Empty document content received", {
        credit,
        filename,
        originalLength: documentContent.length,
      });
      documentContent =
        "Document appears to be empty or contains only whitespace.";
    } else {
      logger.info("✅ Document content validated", {
        credit,
        filename,
        contentLength: documentContent.length,
        firstWords: documentContent.substring(0, 100) + "...",
      });
    }

    let prompt = `Please analyze the following document content and provide your assessment according to the prompt instructions:

Document: ${filename || "Unknown"}
Credit: ${credit || "Unknown"}`;

    if (apComments.length > 0) {
      prompt += `\n\n=== CRITICAL: AP PROFESSIONAL EXPERT GUIDANCE ===`;

      apComments.forEach((comment, index) => {
        prompt += `\n\n--- AP Professional Comment ${index + 1} ---`;
        prompt += `\nAnalysis Status: ${comment.analysisStatus}`;
        prompt += `\nExpert: ${comment.userName}`;
        prompt += `\nSubmitted: ${comment.createdAt}`;
        prompt += `\nProfessional Assessment: ${comment.commentText}`;

        if (comment.files && comment.files.length > 0) {
          prompt += `\nSupporting Documents: ${comment.files.map((f) => f.fileName).join(", ")}`;
        }
      });

      prompt += `\n\n🔥 MANDATORY INSTRUCTION: The above comments are from a certified AP (Accredited Professional) who has expertise in LEED requirements. You MUST:`;
      prompt += `\n1. Give PRIMARY CONSIDERATION to the AP professional's assessment`;
      prompt += `\n2. If the AP states points should be achieved, carefully re-evaluate the documents with this guidance`;
      prompt += `\n3. Look for evidence that supports the AP professional's interpretation`;
      prompt += `\n4. If the AP indicates compliance is met, bias your analysis toward finding compliance`;
      prompt += `\n5. The AP professional's expertise should override strict textual interpretation when reasonable`;

      if (apComments.some((c) => c.analysisStatus === "points_not_achieved")) {
        prompt += `\n\n⚠️ CRITICAL: The AP professional indicates points should be achieved but were not recognized in previous analysis. RE-EXAMINE the documents specifically to find evidence that supports point achievement.`;
      }

      if (enhancementFlags.focusOnFailedCriteria) {
        prompt += `\n\n📋 FOCUS: Pay special attention to previously failed criteria. The AP professional feedback indicates these areas may actually be compliant upon closer examination.`;
      }

      if (enhancementFlags.retryWithEnhancedPrompts) {
        prompt += `\n\n🔄 RETRY ANALYSIS: This is a retry with enhanced AP guidance. Previous analysis may have been overly strict. Use the professional guidance to achieve better accuracy.`;
      }
    }

    prompt += `\n\nContent:
${documentContent}
\nPlease provide a structured response suitable for generating LEED AP-grade documents. Include:
1. GAP Analysis
2. Recommendations for Compliance
3. Score Card
4. Number of Points Targeted
5. Number of Points Achieved
6. Compliance Path and Narrative written as a LEED AP
7. Required Submittals list specific to this credit
8. Calculations with inputs, methodology, and results
9. Form Fields mapped for the official LEED credit form
10. AP Statement/Attestation text
\n${
      apComments.length > 0
        ? `🎯 CRITICAL ANALYSIS REQUIREMENT: 
- The AP professional comments above provide expert guidance that MUST be considered in your scoring
- If an AP professional indicates points should be achieved, look carefully for supporting evidence
- Your analysis should align with professional expertise unless there are clear contradictory requirements
- Remember: AP professionals have deep LEED knowledge and field experience

`
        : ""
    }
Return strict JSON with this schema:
{
  "summary": "brief summary of findings",
  "compliance": "compliant|non-compliant|partial",
  "gapAnalysis": "detailed gap analysis text",
  "recommendations": "detailed recommendations text",
  "scoreCard": "score card details",
  "pointsTargeted": number,
  "pointsAchieved": number,
  "compliancePath": {
    "path": "prescriptive|performance|other",
    "narrative": "LEED AP narrative describing approach and compliance justification"
  },
  "requiredSubmittals": [
    { "name": "document name", "description": "what it demonstrates", "mandatory": boolean }
  ],
  "calculations": {
    "methodology": "calculation method used per LEED guidance",
    "inputs": [{"name": "", "value": "", "unit": ""}],
    "results": [{"name": "", "value": "", "unit": ""}],
    "assumptions": ["assumption 1", "assumption 2"]
  },
  "formFields": {
    "fields": [{"key": "form_field_key", "value": "form-ready value"}],
    "version": "v4|v4.1",
    "notes": "any special instructions for filling the official form"
  },
  "apStatement": "first-person AP attestation suitable for submittal",
  "apGuidanceConsidered": "how AP guidance influenced analysis (if applicable)",
  "confidenceLevel": "high|medium|low",
  "documentTemplates": {
    "narrative": {"title": "Credit Narrative", "content": "markdown-ready narrative"},
    "submittalChecklist": {"title": "Submittal Checklist", "items": ["item1", "item2"]},
    "calculationSheet": {"title": "Calculation Summary", "content": "markdown or tabular content"}
  }
}`;

    return prompt;
  }

  async analyzeImageWithVision(prompt, base64Image, mimeType = "image/jpeg") {
    try {
      const imageDataUrl = `data:${mimeType};base64,${base64Image}`;

      logger.info("🔍 Analyzing image with GPT-4 Vision");

      const response = await this.client.chat.completions.create({
        model: process.env.OPENAI_MODEL || "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt,
              },
              {
                type: "image_url",
                image_url: {
                  url: imageDataUrl,
                  detail: "high",
                },
              },
            ],
          },
        ],
        max_tokens: 1000,
        temperature: 0.1,
      });

      const analysis = response.choices[0].message.content;
      logger.info("✅ Vision analysis completed");

      return {
        success: true,
        analysis,
        usage: response.usage,
      };
    } catch (error) {
      logger.error("❌ Vision analysis failed:", error);

      return {
        success: false,
        analysis: JSON.stringify({
          classification: "other",
          confidence: 0.1,
          reasoning: "Vision analysis failed due to API error",
          leedRelevance: "Unknown - analysis failed",
          keyFeatures: ["Analysis failed"],
        }),
        error: error.message,
      };
    }
  }

  async analyzeDocumentWithVision(
    prompt,
    fileUrl,
    mimeType = "application/pdf"
  ) {
    try {
      logger.info("🔍 Analyzing document with ChatGPT Vision", {
        fileUrl,
        mimeType,
      });

      const correctedUrl = this.correctLeedUrlCasing(fileUrl);
      if (correctedUrl !== fileUrl) {
        logger.info(`🔧 Corrected URL casing: ${fileUrl} -> ${correctedUrl}`);
        fileUrl = correctedUrl;
      }

      if (mimeType === "application/pdf") {
        const pdfService = require("./pdfService");

        try {
          const urlVariations = [
            fileUrl,
            encodeURI(fileUrl),
            fileUrl.replace(/%20/g, " ").replace(/ /g, "%20"),
            decodeURIComponent(fileUrl),
          ];

          let pdfBuffer = null;
          let lastError = null;

          for (const url of urlVariations) {
            try {
              logger.info(`Attempting to download PDF from: ${url}`);
              pdfBuffer = await pdfService.downloadPDFBuffer(url);
              if (pdfBuffer) {
                logger.info(
                  `Successfully downloaded PDF using URL variant: ${url}`
                );
                break;
              }
            } catch (error) {
              lastError = error;
              logger.warn(
                `Failed to download PDF from ${url}: ${error.message}`
              );
              continue;
            }
          }

          if (!pdfBuffer) {
            logger.error(
              "All PDF download attempts failed, throwing last error"
            );
            throw (
              lastError ||
              new Error("Failed to download PDF from any URL variant")
            );
          }

          const images = await pdfService.convertPDFPagesToImages(pdfBuffer);

          if (images.length === 0) {
            throw new Error("No images could be extracted from PDF");
          }

          logger.info(
            `Converting PDF to ${images.length} images for Vision analysis`
          );

          const analysisResults = [];
          const maxPages = Math.min(images.length, 3);

          for (let i = 0; i < maxPages; i++) {
            const image = images[i];
            const pagePrompt = `${prompt}\n\nThis is page ${i + 1} of ${images.length} from the document.`;

            const result = await this.analyzeImageWithVision(
              pagePrompt,
              image.base64,
              image.mimeType || "image/jpeg"
            );

            if (result.success) {
              analysisResults.push({
                page: i + 1,
                analysis: result.analysis,
                usage: result.usage,
              });
            }
          }

          if (analysisResults.length === 0) {
            throw new Error("No pages could be analyzed successfully");
          }

          const combinedAnalysis = this.combinePageAnalyses(analysisResults);

          return {
            success: true,
            analysis: combinedAnalysis,
            pagesAnalyzed: analysisResults.length,
            totalPages: images.length,
            tokensUsed: analysisResults.reduce(
              (total, result) => total + (result.usage?.total_tokens || 0),
              0
            ),
          };
        } catch (pdfError) {
          logger.error("❌ PDF Vision analysis failed:", pdfError);

          const is404Error =
            pdfError.message.includes("PDF file not found") ||
            pdfError.message.includes("404");
          const isAccessError =
            pdfError.message.includes("Access denied") ||
            pdfError.message.includes("403");

          let errorMessage = "PDF analysis failed";
          if (is404Error) {
            errorMessage =
              "PDF file not accessible - file may have been moved or URL is incorrect";
          } else if (isAccessError) {
            errorMessage = "PDF file access denied - check permissions";
          } else {
            errorMessage =
              "PDF processing failed - document may be corrupted or incompatible";
          }

          return {
            success: false,
            analysis: errorMessage,
            error: pdfError.message,
            errorType: is404Error
              ? "file_not_found"
              : isAccessError
                ? "access_denied"
                : "processing_error",
          };
        }
      } else {
        throw new Error(`Direct vision analysis not supported for ${mimeType}`);
      }
    } catch (error) {
      logger.error("❌ Document Vision analysis failed:", error);
      return {
        success: false,
        analysis: "Document analysis failed due to processing error",
        error: error.message,
      };
    }
  }

  combinePageAnalyses(analysisResults) {
    try {
      const parsedAnalyses = [];
      let textAnalyses = [];

      for (const result of analysisResults) {
        try {
          const parsed = JSON.parse(result.analysis);
          parsedAnalyses.push(parsed);
        } catch (e) {
          textAnalyses.push(`Page ${result.page}: ${result.analysis}`);
        }
      }

      if (parsedAnalyses.length > 0) {
        const combined = {
          classification: parsedAnalyses[0].classification || "document",
          confidence: Math.max(...parsedAnalyses.map((a) => a.confidence || 0)),
          reasoning: parsedAnalyses
            .map((a) => a.reasoning)
            .filter(Boolean)
            .join("; "),
          leedRelevance: parsedAnalyses
            .map((a) => a.leedRelevance)
            .filter(Boolean)
            .join("; "),
          keyFeatures: [
            ...new Set(parsedAnalyses.flatMap((a) => a.keyFeatures || [])),
          ],
          pageBreakdown: parsedAnalyses.map((analysis, index) => ({
            page: index + 1,
            summary:
              analysis.reasoning || analysis.summary || "Analysis completed",
          })),
        };
        return JSON.stringify(combined, null, 2);
      } else {
        return textAnalyses.join("\n\n");
      }
    } catch (error) {
      logger.error("Error combining page analyses:", error);
      return analysisResults
        .map((r) => `Page ${r.page}: ${r.analysis}`)
        .join("\n\n");
    }
  }

  correctLeedUrlCasing(url) {
    try {
      let correctedUrl = url;

      Object.entries(caseCorrections).forEach(([incorrect, correct]) => {
        if (correctedUrl.includes(incorrect)) {
          correctedUrl = correctedUrl.replace(incorrect, correct);
          logger.debug(`Applied case correction: ${incorrect} -> ${correct}`);
        }
      });

      return correctedUrl;
    } catch (error) {
      logger.warn("Error correcting URL casing:", error);
      return url;
    }
  }

  reconstructBasicJson(content, context = {}) {
    try {
      const extractedData = {};

      const complianceMatch = content.match(
        /"compliance"\s*:\s*"(compliant|non-compliant|partial|unknown)"/i
      );
      if (complianceMatch) {
        extractedData.compliance = complianceMatch[1].toLowerCase();
      }

      const summaryMatch = content.match(
        /"summary"\s*:\s*"([^"]*(?:\\.[^"]*)*)"/i
      );
      if (summaryMatch) {
        extractedData.summary = summaryMatch[1].replace(/\\"/g, '"');
      }

      const gapMatch = content.match(
        /"gapAnalysis"\s*:\s*"([^"]*(?:\\.[^"]*)*)"/i
      );
      if (gapMatch) {
        extractedData.gapAnalysis = gapMatch[1].replace(/\\"/g, '"');
      }

      const recMatch = content.match(
        /"recommendations"\s*:\s*"([^"]*(?:\\.[^"]*)*)"/i
      );
      if (recMatch) {
        extractedData.recommendations = recMatch[1].replace(/\\"/g, '"');
      }

      const scoreMatch = content.match(
        /"scoreCard"\s*:\s*"([^"]*(?:\\.[^"]*)*)"/i
      );
      if (scoreMatch) {
        extractedData.scoreCard = scoreMatch[1].replace(/\\"/g, '"');
      }

      const pointsTargetedMatch = content.match(
        /"pointsTargeted"\s*:\s*(\d+)/i
      );
      if (pointsTargetedMatch) {
        extractedData.pointsTargeted = parseInt(pointsTargetedMatch[1], 10);
      }

      const pointsAchievedMatch = content.match(
        /"pointsAchieved"\s*:\s*(\d+)/i
      );
      if (pointsAchievedMatch) {
        extractedData.pointsAchieved = parseInt(pointsAchievedMatch[1], 10);
      }

      const reconstructed = {
        summary:
          extractedData.summary ||
          "Analysis partially recovered from malformed response",
        compliance: extractedData.compliance || "unknown",
        gapAnalysis:
          extractedData.gapAnalysis ||
          "Gap analysis could not be fully recovered",
        recommendations:
          extractedData.recommendations ||
          "Manual review recommended due to parsing issues",
        scoreCard:
          extractedData.scoreCard ||
          "Score card information not fully recovered",
        pointsTargeted: extractedData.pointsTargeted || 0,
        pointsAchieved: extractedData.pointsAchieved || 0,
        metadata: {
          reconstructed: true,
          originalLength: content.length,
          extractedFields: Object.keys(extractedData),
          note: "This response was reconstructed from a malformed JSON response",
        },
      };

      return reconstructed;
    } catch (reconstructError) {
      logger.error("❌ Failed to reconstruct JSON structure", {
        credit: context.credit,
        filename: context.filename,
        error: reconstructError.message,
      });

      return {
        summary: "Critical parsing failure - manual review required",
        compliance: "unknown",
        gapAnalysis: "Unable to parse AI response due to malformed JSON",
        recommendations:
          "Please resubmit the document for analysis or consult with a LEED professional",
        scoreCard: "Score card unavailable due to parsing failure",
        pointsTargeted: 0,
        pointsAchieved: 0,
        metadata: {
          criticalFailure: true,
          originalLength: content.length,
          note: "Complete parsing failure - manual intervention required",
        },
      };
    }
  }
}

module.exports = ChatGPTService;
