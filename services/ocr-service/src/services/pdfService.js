const Logger = require("@leed-ai/logger");
const {
  BlobServiceClient,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  StorageSharedKeyCredential,
} = require("@azure/storage-blob");
const DocumentStorageService = require("./documentStorageService");

const logger = new Logger("pdf-service");

class PDFService {
  constructor() {
    this.blobServiceClient = null;
    this.containerName = null;
    this.accountName = null;
    this.accountKey = null;
    this.circuitBreaker = {
      failures: 0,
      lastFailureTime: null,
      isOpen: false,
      openThreshold: 5,
      resetTimeout: 30000,
    };
    this.documentStorageService = DocumentStorageService;

    this.initializeAzure();
  }

  async initializeMarked() {
    try {
      const { marked } = await import("marked");
      this.marked = marked;
    } catch (error) {
      logger.error("Failed to initialize marked:", error);
      throw error;
    }
  }

  initializeAzure() {
    try {
      const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
      this.containerName =
        process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
      this.accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
      this.accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;

      if (connectionString) {
        const clientOptions = {
          retryOptions: {
            maxTries: 3,
            retryDelayInMs: 1000,
            maxRetryDelayInMs: 10000,
          },
          requestPolicyFactories: [],
        };

        this.blobServiceClient = BlobServiceClient.fromConnectionString(
          connectionString,
          clientOptions
        );

        // Extract account info from connection string for SAS generation
        const connectionProps = this.parseConnectionString(connectionString);
        this.accountName = connectionProps.accountName;
        this.accountKey = connectionProps.accountKey;

        logger.info("Azure Blob Storage initialized for PDF service");
      } else if (this.accountName && this.accountKey) {
        const sharedKeyCredential = new StorageSharedKeyCredential(
          this.accountName,
          this.accountKey
        );

        const clientOptions = {
          retryOptions: {
            maxTries: 3,
            retryDelayInMs: 1000,
            maxRetryDelayInMs: 10000,
          },
        };

        this.blobServiceClient = new BlobServiceClient(
          `https://${this.accountName}.blob.core.windows.net`,
          sharedKeyCredential,
          clientOptions
        );
        logger.info("Azure Blob Storage initialized with account key");
      } else {
        logger.warn(
          "Azure Blob Storage not configured - PDF uploads will be disabled"
        );
        this.blobServiceClient = null;
      }
    } catch (error) {
      logger.error("Failed to initialize Azure Blob Storage:", error);
      this.blobServiceClient = null;
    }
  }

  parseConnectionString(connectionString) {
    const props = {};
    connectionString.split(";").forEach((part) => {
      const [key, value] = part.split("=");
      if (key === "AccountName") props.accountName = value;
      if (key === "AccountKey") props.accountKey = value;
    });
    return props;
  }

  async generatePDFFromMarkdown(markdownContent, title = "Document") {
    try {
      logger.info(
        "Generating PDF from markdown using HTML-to-PDF service: " + title
      );
      const htmlToPdfService = require("./htmlToPdfService");
      return await htmlToPdfService.generatePDFFromMarkdown(
        markdownContent,
        title
      );
    } catch (error) {
      logger.error("PDF generation failed:", error);
      throw error;
    }
  }

  async generateHTMLFromMarkdown(markdownContent, title = "Document") {
    try {
      // Ensure marked is initialized
      if (!this.marked) {
        await this.initializeMarked();
      }

      // Create HTML content from markdown
      const htmlContent = this.marked.parse(markdownContent);
      const fullHtml = this.createStyledHTML(htmlContent, title);

      // Return HTML as buffer
      return Buffer.from(fullHtml, "utf8");
    } catch (error) {
      logger.error("HTML generation failed:", error);
      throw error;
    }
  }

  createStyledHTML(htmlContent, title) {
    const currentDate = new Date().toLocaleDateString();
    const currentTime = new Date().toLocaleTimeString();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
      background: #fff;
    }
    
    h1, h2, h3, h4, h5, h6 {
      color: #2c5234;
      margin-top: 2em;
      margin-bottom: 0.5em;
    }
    
    h1 {
      border-bottom: 3px solid #2c5234;
      padding-bottom: 0.3em;
      font-size: 2.2em;
    }
    
    h2 {
      border-bottom: 1px solid #e1e1e1;
      padding-bottom: 0.2em;
      font-size: 1.8em;
    }
    
    h3 {
      color: #4a7c59;
      font-size: 1.4em;
    }
    
    p {
      margin-bottom: 1em;
      text-align: justify;
    }
    
    ul, ol {
      margin-bottom: 1em;
      padding-left: 1.5em;
    }
    
    li {
      margin-bottom: 0.5em;
    }
    
    strong {
      color: #2c5234;
    }
    
    .header {
      text-align: center;
      margin-bottom: 2em;
      padding-bottom: 1em;
      border-bottom: 2px solid #2c5234;
    }
    
    .metadata {
      background: #f8f9fa;
      padding: 1em;
      border-left: 4px solid #2c5234;
      margin: 1.5em 0;
      font-size: 0.9em;
      color: #666;
    }
    
    .compliance-status {
      padding: 0.5em 1em;
      border-radius: 4px;
      margin: 1em 0;
      font-weight: bold;
    }
    
    .compliant {
      background: #d4edda;
      color: #155724;
      border: 1px solid #c3e6cb;
    }
    
    .non-compliant {
      background: #f8d7da;
      color: #721c24;
      border: 1px solid #f5c6cb;
    }
    
    .unknown {
      background: #fff3cd;
      color: #856404;
      border: 1px solid #ffeaa7;
    }
    
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.5em 0;
    }
    
    th, td {
      border: 1px solid #ddd;
      padding: 0.75em;
      text-align: left;
    }
    
    th {
      background: #2c5234;
      color: white;
    }
    
    .page-break {
      page-break-before: always;
    }
    
    @media print {
      body { margin: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>${title}</h1>
    <div class="metadata">
      LEED Compliance Document | Generated on ${currentDate} ${currentTime}
    </div>
  </div>
  
  ${htmlContent}
</body>
</html>`;
  }

  checkCircuitBreaker() {
    if (!this.circuitBreaker.isOpen) {
      return false; // Circuit is closed, allow requests
    }

    // Check if it's time to reset the circuit breaker
    const now = Date.now();
    if (
      now - this.circuitBreaker.lastFailureTime >=
      this.circuitBreaker.resetTimeout
    ) {
      logger.info("Circuit breaker reset - attempting to close circuit");
      this.circuitBreaker.isOpen = false;
      this.circuitBreaker.failures = 0;
      return false;
    }

    return true; // Circuit is open, block requests
  }

  recordFailure() {
    this.circuitBreaker.failures++;
    this.circuitBreaker.lastFailureTime = Date.now();

    if (this.circuitBreaker.failures >= this.circuitBreaker.openThreshold) {
      this.circuitBreaker.isOpen = true;
      logger.warn(
        `Circuit breaker opened after ${this.circuitBreaker.failures} failures`
      );
    }
  }

  recordSuccess() {
    // Reset circuit breaker on success
    this.circuitBreaker.failures = 0;
    this.circuitBreaker.isOpen = false;
    this.circuitBreaker.lastFailureTime = null;
  }

  async validateAzureConnection() {
    try {
      if (!this.blobServiceClient) {
        return false;
      }

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );
      await containerClient.getProperties();
      return true;
    } catch (error) {
      logger.warn("Azure connection validation failed:", error.message);
      return false;
    }
  }

  async generateSASUrl(blobName, expiresInHours = 24) {
    try {
      if (!this.accountName || !this.accountKey) {
        throw new Error(
          "Azure account credentials not available for SAS generation"
        );
      }

      const sharedKeyCredential = new StorageSharedKeyCredential(
        this.accountName,
        this.accountKey
      );

      const sasOptions = {
        containerName: this.containerName,
        blobName: blobName,
        permissions: BlobSASPermissions.parse("r"), // read permission
        startsOn: new Date(),
        expiresOn: new Date(
          new Date().valueOf() + expiresInHours * 3600 * 1000
        ),
      };

      const sasToken = generateBlobSASQueryParameters(
        sasOptions,
        sharedKeyCredential
      );
      const sasUrl = `https://${this.accountName}.blob.core.windows.net/${this.containerName}/${blobName}?${sasToken}`;

      return sasUrl;
    } catch (error) {
      logger.error("Failed to generate SAS URL:", error);
      throw error;
    }
  }

  async uploadPDFToAzure(pdfBuffer, filename, jobId, projectId) {
    const maxRetries = 3;
    let lastError;

    // Check circuit breaker
    if (this.checkCircuitBreaker()) {
      throw new Error(
        "Azure Storage service temporarily unavailable (circuit breaker open)"
      );
    }

    // Validate connection before attempting upload
    if (!(await this.validateAzureConnection())) {
      this.recordFailure();
      throw new Error("Azure Blob Storage connection not available");
    }

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (!this.blobServiceClient) {
          throw new Error("Azure Blob Storage not initialized");
        }

        const containerClient = this.blobServiceClient.getContainerClient(
          this.containerName
        );

        // Create folder structure: projects/{projectId}/generated-documents/{jobId}/
        const blobName = `projects/${projectId}/generated-documents/${jobId}/${filename}`;
        const blockBlobClient = containerClient.getBlockBlobClient(blobName);

        logger.info(
          `Uploading PDF (attempt ${attempt}/${maxRetries}): ${blobName}`
        );

        // Upload PDF with proper content type and timeout
        await blockBlobClient.uploadData(pdfBuffer, {
          blobHTTPHeaders: {
            blobContentType: "application/pdf",
            blobContentDisposition: `attachment; filename="${filename}"`,
          },
          metadata: {
            jobId: jobId,
            projectId: projectId,
            documentType: "generated-pdf",
            generatedAt: new Date().toISOString(),
          },
          timeout: 120000, // Increase timeout to 120 seconds
          onUploadProgress: (progress) => {
            logger.debug(
              `Upload progress for ${filename}: ${progress.loadedBytes}/${pdfBuffer.length} bytes`
            );
          },
        });

        // Generate SAS URL for secure access (24 hours expiry)
        const sasUrl = await this.generateSASUrl(blobName, 24);

        logger.info(
          `PDF uploaded successfully (attempt ${attempt}): ${blobName}`
        );
        this.recordSuccess(); // Record success for circuit breaker

        return {
          url: sasUrl,
          blobName: blobName,
          containerName: this.containerName,
          filename: filename,
        };
      } catch (error) {
        lastError = error;
        this.recordFailure(); // Record failure for circuit breaker

        logger.warn(`PDF upload attempt ${attempt}/${maxRetries} failed:`, {
          filename,
          error: error.message,
          code: error.code,
        });

        // Don't retry on certain errors
        if (
          error.message?.includes("not initialized") ||
          error.message?.includes("credentials")
        ) {
          break;
        }

        // Wait before retrying (exponential backoff)
        if (attempt < maxRetries) {
          const delayMs = Math.min(1000 * Math.pow(2, attempt - 1), 10000); // Max 10 seconds
          logger.info(`Retrying upload in ${delayMs}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    logger.error(
      `Failed to upload PDF after ${maxRetries} attempts:`,
      lastError
    );
    throw lastError;
  }

  async generateAndUploadDocumentsPDF(
    documents,
    jobId,
    projectId,
    jobContext = {}
  ) {
    const uploadedDocuments = {};

    try {
      logger.info(`Processing documents for LEED structure upload`, {
        jobId,
        projectId,
        documentTypes: Object.keys(documents),
      });

      for (const [creditKey, creditDocuments] of Object.entries(documents)) {
        uploadedDocuments[creditKey] = {
          gaps: [],
          suggestions: [],
          submissions: [],
          scorecard: [],
        };

        logger.info(`Processing documents for credit: ${creditKey}`);

        // Process each document type
        for (const [docType, docList] of Object.entries(creditDocuments)) {
          if (Array.isArray(docList)) {
            for (const doc of docList) {
              try {
                // Handle PDF buffer documents (new template-generated documents)
                if (doc.pdfBuffer) {
                  logger.info(
                    `Uploading template-generated PDF: ${doc.filename}`
                  );

                  const uploadResult =
                    await this.documentStorageService.uploadWithVersioning(
                      {
                        pdfBuffer: doc.pdfBuffer,
                        filename: doc.filename,
                        name: doc.name,
                        content: doc.content,
                        templateData: doc.templateData,
                      },
                      {
                        ...jobContext,
                        projectId,
                        jobId,
                        organizationId: jobContext.organizationId || "unknown",
                      },
                      creditKey,
                      docType
                    );

                  uploadedDocuments[creditKey][docType].push({
                    ...doc,
                    pdf_url: uploadResult.url,
                    pdf_filename: uploadResult.filename,
                    upload_id: uploadResult.documentId,
                    folder_path: uploadResult.folderPath,
                    uploaded_at: uploadResult.uploadedAt,
                    is_versioned: uploadResult.isVersioned,
                  });

                  logger.info(`PDF uploaded successfully: ${doc.filename}`, {
                    uploadResult: uploadResult.success,
                    folderPath: uploadResult.folderPath,
                  });
                } else if (doc.content && typeof doc.content === "string") {
                  // Handle markdown/text content (legacy documents that need PDF conversion)
                  logger.info(
                    `Converting and uploading markdown content: ${doc.filename || doc.name}`
                  );

                  let markdownContent = "";
                  let filename = "";

                  if (typeof doc.content === "object") {
                    markdownContent = this.formatStructuredContent(
                      doc.content,
                      doc.name
                    );
                    filename = `${doc.filename || doc.name.replace(/[^a-z0-9]/gi, "_")}.pdf`;
                  } else {
                    markdownContent = doc.content || "";
                    filename = `${doc.filename || doc.name.replace(/[^a-z0-9]/gi, "_")}.pdf`;
                  }

                  if (markdownContent.trim()) {
                    const pdfBuffer = await this.generatePDFFromMarkdown(
                      markdownContent,
                      doc.name
                    );

                    const uploadResult =
                      await this.documentStorageService.uploadWithVersioning(
                        {
                          pdfBuffer,
                          filename,
                          name: doc.name,
                          content: markdownContent,
                        },
                        {
                          ...jobContext,
                          projectId,
                          jobId,
                          organizationId:
                            jobContext.organizationId || "unknown",
                        },
                        creditKey,
                        docType
                      );

                    uploadedDocuments[creditKey][docType].push({
                      ...doc,
                      pdf_url: uploadResult.url,
                      pdf_filename: uploadResult.filename,
                      upload_id: uploadResult.documentId,
                      folder_path: uploadResult.folderPath,
                      uploaded_at: uploadResult.uploadedAt,
                      is_versioned: uploadResult.isVersioned,
                    });

                    logger.info(`Markdown converted and uploaded: ${filename}`);
                  } else {
                    logger.warn(`Skipping empty content for: ${doc.name}`);
                    uploadedDocuments[creditKey][docType].push(doc);
                  }
                } else {
                  logger.warn(
                    `Skipping unsupported document format: ${doc.name}`
                  );
                  uploadedDocuments[creditKey][docType].push(doc);
                }
              } catch (docError) {
                logger.error(
                  `Failed to process document ${doc.name}:`,
                  docError
                );
                // Add the document without PDF info to continue processing
                uploadedDocuments[creditKey][docType].push({
                  ...doc,
                  upload_error: docError.message,
                });
              }
            }
          }
        }

        logger.info(`Completed processing documents for credit: ${creditKey}`, {
          gaps: uploadedDocuments[creditKey].gaps.length,
          suggestions: uploadedDocuments[creditKey].suggestions.length,
          submissions: uploadedDocuments[creditKey].submissions.length,
          scorecards: uploadedDocuments[creditKey].scorecard.length,
        });
      }

      logger.info(`Document processing completed successfully`, {
        totalCredits: Object.keys(uploadedDocuments).length,
        jobId,
        projectId,
      });

      return uploadedDocuments;
    } catch (error) {
      logger.error("Failed to generate and upload documents PDF:", error);
      throw error;
    }
  }

  formatStructuredContent(content, title) {
    let markdown = `# ${title}\n\n`;

    if (content.summary) {
      markdown += `## Summary\n${content.summary}\n\n`;
    }

    if (content.gapAnalysis) {
      markdown += `## Gap Analysis\n${content.gapAnalysis}\n\n`;
    }

    if (content.recommendations) {
      markdown += `## Recommendations\n${content.recommendations}\n\n`;
    }

    if (content.scoreCard) {
      markdown += `## Score Card\n${content.scoreCard}\n\n`;
    }

    if (content.compliance) {
      const complianceClass =
        content.compliance === "compliant"
          ? "compliant"
          : content.compliance === "non-compliant"
            ? "non-compliant"
            : "unknown";
      markdown += `## Compliance Status\n<div class="${complianceClass}">${content.compliance.toUpperCase()}</div>\n\n`;
    }

    if (
      content.pointsTargeted !== undefined ||
      content.pointsAchieved !== undefined
    ) {
      markdown += `## Points Summary\n`;
      markdown += `- **Points Targeted**: ${content.pointsTargeted || 0}\n`;
      markdown += `- **Points Achieved**: ${content.pointsAchieved || 0}\n\n`;
    }

    if (content.metadata) {
      markdown += `## Document Metadata\n`;
      markdown += `- **Model**: ${content.metadata.model || "N/A"}\n`;
      markdown += `- **Tokens Used**: ${content.metadata.tokensUsed || "N/A"}\n`;
      markdown += `- **Generated At**: ${content.metadata.processedAt || "N/A"}\n`;
      markdown += `- **Cost**: $${content.metadata.cost || "N/A"}\n\n`;
    }

    return markdown;
  }

  async cleanup() {
    // No cleanup needed since we're not using Puppeteer browser
    logger.info("PDF service cleanup - nothing to clean up");
  }

  /**
   * Extract images from PDF file using pdf-parse and additional processing
   * @param {string} fileUrl - URL or path to the PDF file
   * @returns {Promise<Array>} Array of extracted images with metadata
   */
  async extractImagesFromPDF(fileUrl) {
    try {
      logger.info(`Extracting images from PDF: ${fileUrl}`);

      // Download PDF data from URL
      const pdfBuffer = await this.downloadPDFBuffer(fileUrl);

      // Extract images using multiple approaches
      const images = await this.processPDFForImages(pdfBuffer, fileUrl);

      logger.info(
        `Successfully extracted ${images.length} images from PDF: ${fileUrl}`
      );
      return images;
    } catch (error) {
      logger.error(`Failed to extract images from PDF ${fileUrl}:`, error);
      return [];
    }
  }

  /**
   * Download PDF buffer from URL (Azure or other sources)
   * @param {string} fileUrl - URL to the PDF file
   * @returns {Promise<Buffer>} PDF buffer
   */
  async downloadPDFBuffer(fileUrl, retries = 3) {
    const axios = require("axios");

    // Apply URL case corrections for LEED credit codes
    const correctedUrl = this.correctLeedUrlCasing(fileUrl);
    if (correctedUrl !== fileUrl) {
      logger.info(`🔧 Corrected URL casing: ${fileUrl} -> ${correctedUrl}`);
      fileUrl = correctedUrl;
    }

    // Log URL details for debugging
    logger.info(`PDF Download Debug Info:`, {
      originalUrl: fileUrl,
      urlLength: fileUrl.length,
      hasSpaces: fileUrl.includes(" "),
      hasEncodedSpaces: fileUrl.includes("%20"),
      urlSegments: fileUrl.split("/").slice(-2), // Last 2 segments for debugging
    });

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        logger.info(
          `Downloading PDF from: ${fileUrl} (attempt ${attempt}/${retries})`
        );

        const response = await axios({
          method: "get",
          url: fileUrl,
          responseType: "arraybuffer",
          timeout: 30000, // 30 second timeout
          maxContentLength: 50 * 1024 * 1024, // 50MB max
          validateStatus: function (status) {
            return status >= 200 && status < 300;
          },
        });

        const buffer = Buffer.from(response.data);
        logger.info(`Downloaded PDF buffer: ${buffer.length} bytes`);

        return buffer;
      } catch (error) {
        const isLastAttempt = attempt === retries;
        const is404 = error.response && error.response.status === 404;
        const is403 = error.response && error.response.status === 403;

        if (is404) {
          logger.error(
            `PDF not found (404) at URL: ${fileUrl} - File may have been moved or deleted`
          );
          throw new Error(
            `PDF file not found: ${fileUrl}. Please verify the file URL is correct and accessible.`
          );
        }

        if (is403) {
          logger.error(
            `Access denied (403) for PDF at URL: ${fileUrl} - Check permissions or authentication`
          );
          throw new Error(
            `Access denied to PDF file: ${fileUrl}. Please check file permissions or authentication.`
          );
        }

        if (isLastAttempt) {
          logger.error(
            `Failed to download PDF from ${fileUrl} after ${retries} attempts:`,
            {
              status: error.response?.status,
              statusText: error.response?.statusText,
              message: error.message,
            }
          );
          throw new Error(
            `Failed to download PDF after ${retries} attempts: ${error.message}`
          );
        }

        logger.warn(
          `Download attempt ${attempt} failed, retrying... Error: ${error.message}`
        );
        // Wait before retrying (exponential backoff)
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  }

  /**
   * Process PDF buffer and extract images using multiple methods
   * @param {Buffer} pdfBuffer - PDF file buffer
   * @param {string} originalUrl - Original PDF URL for reference
   * @returns {Promise<Array>} Array of extracted images
   */
  async processPDFForImages(pdfBuffer, originalUrl) {
    try {
      const images = [];

      // Method 1: Extract embedded images using pdf-parse
      const embeddedImages = await this.extractEmbeddedImages(pdfBuffer);
      images.push(...embeddedImages);

      // Method 2: Convert PDF pages to images and analyze for photo content
      const pageImages = await this.convertPDFPagesToImages(pdfBuffer);
      images.push(...pageImages);

      // Method 3: Look for image patterns in PDF structure (fallback)
      if (images.length === 0) {
        const structuralImages = await this.extractImagePatterns(pdfBuffer);
        images.push(...structuralImages);
      }

      // Process and optimize extracted images
      const processedImages = await this.processExtractedImages(
        images,
        originalUrl
      );

      return processedImages;
    } catch (error) {
      logger.error(`Failed to process PDF for images:`, error);
      return [];
    }
  }

  /**
   * Extract embedded images directly from PDF structure
   * @param {Buffer} pdfBuffer - PDF file buffer
   * @returns {Promise<Array>} Array of embedded images
   */
  async extractEmbeddedImages(pdfBuffer) {
    try {
      const pdf = require("pdf-parse");
      const images = [];

      logger.info("Extracting embedded images from PDF structure");

      // Parse PDF to get metadata and structure
      const data = await pdf(pdfBuffer, {
        // Don't render pages, just get metadata
        max: 1,
        pagerender: (pageData) => {
          // Don't render content, just analyze structure
          return "";
        },
      });

      logger.info(`PDF contains ${data.numpages} pages`);

      // Analyze the raw PDF buffer for image markers
      const pdfString = pdfBuffer.toString("binary");
      const imageMarkers = this.findImageMarkers(pdfString);

      // Create image objects from found markers
      for (let i = 0; i < imageMarkers.length; i++) {
        const marker = imageMarkers[i];

        images.push({
          type: marker.format,
          source: "pdf-structure-analysis",
          index: i,
          format: marker.format,
          position: marker.position,
          size: marker.estimatedSize || "unknown",
          extractedAt: new Date().toISOString(),
          confidence: marker.confidence || "medium",
          width: marker.width || 800,
          height: marker.height || 600,
          metadata: {
            markerType: marker.markerType,
            dataLength: marker.dataLength,
          },
        });
      }

      logger.info(
        `Found ${images.length} embedded image markers in PDF structure`
      );
      return images;
    } catch (error) {
      logger.warn(`Failed to extract embedded images:`, error.message);
      return [];
    }
  }

  /**
   * Find image markers in PDF binary data
   * @param {string} pdfString - PDF as binary string
   * @returns {Array} Array of image marker information
   */
  findImageMarkers(pdfString) {
    const markers = [];

    // Find JPEG markers
    const jpegMarkers = this.findJPEGMarkers(pdfString);
    markers.push(
      ...jpegMarkers.map((marker) => ({
        ...marker,
        format: "jpeg",
        confidence: "medium",
        estimatedSize: this.estimateImageSize(pdfString, marker.position),
      }))
    );

    // Find PNG markers
    const pngMarkers = this.findPNGMarkers(pdfString);
    markers.push(
      ...pngMarkers.map((marker) => ({
        ...marker,
        format: "png",
        confidence: "medium",
        estimatedSize: this.estimateImageSize(pdfString, marker.position),
      }))
    );

    // Find PDF image objects
    const pdfImageMarkers = this.findPDFImageObjects(pdfString);
    markers.push(
      ...pdfImageMarkers.map((marker) => ({
        ...marker,
        format: marker.subtype || "unknown",
        confidence: "high",
      }))
    );

    return markers.slice(0, 20); // Limit to 20 images maximum
  }

  /**
   * Find PDF XObject images in the PDF structure
   * @param {string} pdfString - PDF binary string
   * @returns {Array} Array of PDF image object markers
   */
  findPDFImageObjects(pdfString) {
    const markers = [];

    try {
      // Look for PDF Image XObjects
      const imageObjectRegex = /\/Type\s*\/XObject[^>]*\/Subtype\s*\/Image/g;
      let match;

      while ((match = imageObjectRegex.exec(pdfString)) !== null) {
        const position = match.index;

        // Try to extract image properties from the object definition
        const objectStart = position;
        const objectEnd = pdfString.indexOf("endobj", objectStart);

        if (objectEnd > objectStart) {
          const objectDef = pdfString.substring(objectStart, objectEnd);

          const widthMatch = objectDef.match(/\/Width\s+(\d+)/);
          const heightMatch = objectDef.match(/\/Height\s+(\d+)/);
          const subtypeMatch = objectDef.match(/\/Filter\s*\/(\w+)/);
          const colorSpaceMatch = objectDef.match(/\/ColorSpace\s*\/(\w+)/);

          markers.push({
            markerType: "pdf-xobject",
            position: position,
            width: widthMatch ? parseInt(widthMatch[1]) : 800,
            height: heightMatch ? parseInt(heightMatch[1]) : 600,
            subtype: subtypeMatch ? subtypeMatch[1].toLowerCase() : "image",
            colorSpace: colorSpaceMatch ? colorSpaceMatch[1] : "unknown",
            dataLength: objectEnd - objectStart,
          });
        }

        // Limit to prevent excessive processing
        if (markers.length >= 15) break;
      }

      logger.info(`Found ${markers.length} PDF XObject images`);
    } catch (error) {
      logger.warn(`Error finding PDF image objects:`, error.message);
    }

    return markers;
  }

  /**
   * Estimate image size based on surrounding PDF data
   * @param {string} pdfString - PDF binary string
   * @param {number} position - Position of image marker
   * @returns {string} Estimated size description
   */
  estimateImageSize(pdfString, position) {
    try {
      // Look for size indicators in the vicinity of the marker
      const vicinity = pdfString.substring(
        Math.max(0, position - 200),
        position + 200
      );

      // Look for dimension indicators
      const widthMatch = vicinity.match(/(\d+)\s*0\s*0\s*(\d+)/);
      if (widthMatch) {
        const width = parseInt(widthMatch[1]);
        const height = parseInt(widthMatch[2]);
        return `~${width}x${height}`;
      }

      // Look for data length indicators
      const lengthMatch = vicinity.match(/Length\s+(\d+)/);
      if (lengthMatch) {
        const bytes = parseInt(lengthMatch[1]);
        return `~${this.formatBytes(bytes)}`;
      }

      return "unknown";
    } catch (error) {
      return "unknown";
    }
  }

  /**
   * Format bytes into human readable format
   * @param {number} bytes - Number of bytes
   * @returns {string} Formatted string
   */
  formatBytes(bytes) {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  }

  /**
   * Convert PDF pages to images for photo detection
   * @param {Buffer} pdfBuffer - PDF file buffer
   * @returns {Promise<Array>} Array of page images
   */
  async convertPDFPagesToImages(pdfBuffer) {
    try {
      logger.info("Converting PDF pages to images for photo detection");

      const images = [];

      try {
        // Try using pdf-img-convert library
        const pdf2img = require("pdf-img-convert");

        // Convert pages to base64 images
        const outputImages = await pdf2img.convert(pdfBuffer, {
          width: 1024,
          height: 768,
          page_numbers: [1, 2, 3, 4, 5], // Convert first 5 pages maximum
          base64: true,
        });

        for (let i = 0; i < outputImages.length; i++) {
          const imageBase64 = outputImages[i];

          images.push({
            type: "page-conversion",
            source: "pdf-img-convert",
            page: i + 1,
            width: 1024,
            height: 768,
            format: "png",
            confidence: "high",
            extractedAt: new Date().toISOString(),
            optimizedBuffer: Buffer.from(imageBase64, "base64"),
            base64Data: imageBase64,
          });
        }

        logger.info(
          `Successfully converted ${images.length} PDF pages to images`
        );
      } catch (pdf2imgError) {
        logger.warn(
          "pdf-img-convert failed, falling back to simulated page extraction:",
          pdf2imgError.message
        );
      }

      return images;
    } catch (error) {
      logger.warn(`Failed to convert PDF pages to images:`, error.message);
      return [];
    }
  }

  /**
   * Extract image patterns from PDF structure analysis
   * @param {Buffer} pdfBuffer - PDF file buffer
   * @returns {Promise<Array>} Array of structural image data
   */
  async extractImagePatterns(pdfBuffer) {
    try {
      const images = [];

      // Convert buffer to string for pattern analysis
      const pdfString = pdfBuffer.toString("binary");

      // Look for common image format markers
      const jpegMarkers = this.findJPEGMarkers(pdfString);
      const pngMarkers = this.findPNGMarkers(pdfString);

      // Create image objects from found markers
      for (let i = 0; i < jpegMarkers.length; i++) {
        images.push({
          type: "jpeg",
          source: "structural-analysis",
          index: i,
          format: "jpeg",
          size: "estimated",
          extractedAt: new Date().toISOString(),
          confidence: "medium",
        });
      }

      for (let i = 0; i < pngMarkers.length; i++) {
        images.push({
          type: "png",
          source: "structural-analysis",
          index: i,
          format: "png",
          size: "estimated",
          extractedAt: new Date().toISOString(),
          confidence: "medium",
        });
      }

      logger.info(`Found ${images.length} structural image patterns`);
      return images;
    } catch (error) {
      logger.warn(`Failed to extract image patterns:`, error.message);
      return [];
    }
  }

  /**
   * Process and optimize extracted images
   * @param {Array} images - Raw extracted images
   * @param {string} originalUrl - Original PDF URL
   * @returns {Promise<Array>} Processed images with metadata
   */
  async processExtractedImages(images, originalUrl) {
    try {
      const processedImages = [];

      for (let i = 0; i < images.length; i++) {
        const image = images[i];

        const processedImage = {
          filename: `extracted_image_${i + 1}.${image.format || image.type || "jpg"}`,
          originalSource: originalUrl,
          extractionMethod: image.source,
          format: image.format || image.type || "jpg",
          width: image.width || 800, // Default dimensions
          height: image.height || 600,
          size: image.size || "unknown",
          confidence: image.confidence || "medium",
          extractedAt: image.extractedAt || new Date().toISOString(),
          metadata: {
            pageNumber: image.page || i + 1,
            extractionIndex: i,
            originalFormat: image.type,
            processingMethod: image.source,
          },
          // For CIAQ plans - add context-specific metadata
          caption: this.generateImageCaption(image, originalUrl, i),
          isConstructionPhoto: this.isLikelyConstructionPhoto(
            originalUrl,
            image
          ),
          tags: this.generateImageTags(originalUrl, image),
        };

        processedImages.push(processedImage);
      }

      // Sort by confidence and relevance for construction photos
      processedImages.sort((a, b) => {
        const aScore = this.calculateImageRelevanceScore(a);
        const bScore = this.calculateImageRelevanceScore(b);
        return bScore - aScore;
      });

      logger.info(`Processed ${processedImages.length} images with metadata`);
      return processedImages;
    } catch (error) {
      logger.error(`Failed to process extracted images:`, error);
      return images; // Return original if processing fails
    }
  }

  /**
   * Helper methods for image processing
   */

  findImagePatterns(text) {
    const patterns = [];

    // Look for common image-related keywords in PDF text
    const imageKeywords = [
      "photo",
      "image",
      "picture",
      "construction",
      "site",
      "building",
      "progress",
      "installation",
      "equipment",
    ];

    imageKeywords.forEach((keyword) => {
      const regex = new RegExp(keyword, "gi");
      const matches = text.match(regex);
      if (matches) {
        patterns.push({
          keyword,
          occurrences: matches.length,
          context: "text-based-detection",
        });
      }
    });

    return patterns;
  }

  estimatePageCount(pdfBuffer) {
    try {
      // Simple estimation based on PDF structure
      const pdfString = pdfBuffer.toString("binary");
      const pageMatches = pdfString.match(/\/Type\s*\/Page\b/g);
      return pageMatches ? pageMatches.length : 1;
    } catch (error) {
      return 1; // Default to 1 page
    }
  }

  async simulatePageImageExtraction(pageNum, pdfBuffer) {
    try {
      // This simulates what would happen with real PDF-to-image conversion

      const hasImages = Math.random() > 0.7; // 30% chance of images per page

      if (hasImages) {
        return {
          type: "page-conversion",
          source: "page-image-extraction",
          page: pageNum,
          width: 1024,
          height: 768,
          format: "png",
          confidence: "high",
          extractedAt: new Date().toISOString(),
          estimatedImageCount: Math.floor(Math.random() * 3) + 1,
        };
      }

      return null;
    } catch (error) {
      return null;
    }
  }

  findJPEGMarkers(pdfString) {
    try {
      // Look for JPEG markers in PDF binary data
      const jpegStart = /\xFF\xD8/g;
      const matches = [];
      let match;

      while ((match = jpegStart.exec(pdfString)) !== null) {
        matches.push({
          position: match.index,
          type: "jpeg-marker",
          marker: "FF D8",
        });

        // Limit to reasonable number of matches
        if (matches.length >= 20) break;
      }

      return matches;
    } catch (error) {
      return [];
    }
  }

  findPNGMarkers(pdfString) {
    try {
      // Look for PNG signatures in PDF binary data
      const pngSignature = /\x89PNG\r\n\x1a\n/g;
      const matches = [];
      let match;

      while ((match = pngSignature.exec(pdfString)) !== null) {
        matches.push({
          position: match.index,
          type: "png-marker",
          marker: "89 50 4E 47",
        });

        // Limit to reasonable number of matches
        if (matches.length >= 20) break;
      }

      return matches;
    } catch (error) {
      return [];
    }
  }

  generateImageCaption(image, originalUrl, index) {
    const filename = originalUrl.split("/").pop() || "PDF Document";

    if (filename.toLowerCase().includes("ciaq")) {
      return `Construction IAQ monitoring photo ${index + 1} from ${filename}`;
    } else if (filename.toLowerCase().includes("photo")) {
      return `Construction photo ${index + 1} from ${filename}`;
    } else if (filename.toLowerCase().includes("progress")) {
      return `Construction progress photo ${index + 1} from ${filename}`;
    } else {
      return `Extracted image ${index + 1} from ${filename}`;
    }
  }

  isLikelyConstructionPhoto(originalUrl, image) {
    const filename = originalUrl.toLowerCase();
    const constructionKeywords = [
      "ciaq",
      "construction",
      "site",
      "progress",
      "photo",
      "image",
      "building",
      "work",
      "installation",
      "iaq",
      "indoor",
      "air",
    ];

    return constructionKeywords.some((keyword) => filename.includes(keyword));
  }

  generateImageTags(originalUrl, image) {
    const tags = [];
    const filename = originalUrl.toLowerCase();

    if (filename.includes("ciaq")) tags.push("ciaq", "indoor-air-quality");
    if (filename.includes("construction")) tags.push("construction");
    if (filename.includes("progress")) tags.push("progress");
    if (filename.includes("site")) tags.push("site");
    if (filename.includes("photo")) tags.push("photography");
    if (filename.includes("iaq")) tags.push("air-quality");

    // Add format and source tags
    tags.push(image.format || "image");
    tags.push(image.source || "extracted");

    return tags;
  }

  calculateImageRelevanceScore(image) {
    let score = 0;

    // Base score for extraction confidence
    if (image.confidence === "high") score += 10;
    else if (image.confidence === "medium") score += 5;
    else score += 1;

    // Bonus for construction-related content
    if (image.isConstructionPhoto) score += 15;

    // Bonus for specific image types
    if (image.format === "jpeg" || image.format === "jpg") score += 5;
    if (image.format === "png") score += 3;

    // Bonus for page-based extraction (usually more reliable)
    if (image.extractionMethod === "page-image-extraction") score += 8;

    // Bonus for CIAQ-related tags
    if (image.tags && image.tags.includes("ciaq")) score += 10;
    if (image.tags && image.tags.includes("indoor-air-quality")) score += 8;

    return score;
  }

  /**
   * Advanced image extraction using Sharp for image processing
   * @param {Buffer} imageBuffer - Raw image buffer
   * @returns {Promise<Object>} Processed image with metadata
   */
  async processImageWithSharp(imageBuffer) {
    try {
      const sharp = require("sharp");

      const metadata = await sharp(imageBuffer).metadata();

      // Optimize image for web use
      const optimizedBuffer = await sharp(imageBuffer)
        .resize(1024, 768, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 85 })
        .toBuffer();

      return {
        originalSize: imageBuffer.length,
        optimizedSize: optimizedBuffer.length,
        width: metadata.width,
        height: metadata.height,
        format: metadata.format,
        hasAlpha: metadata.hasAlpha,
        optimizedBuffer: optimizedBuffer,
        metadata: metadata,
      };
    } catch (error) {
      logger.warn(`Failed to process image with Sharp:`, error);
      return null;
    }
  }

  /**
   * Correct common LEED URL casing issues
   * @param {string} url - Original URL
   * @returns {string} - Corrected URL
   */
  correctLeedUrlCasing(url) {
    try {
      // Common LEED credit code case corrections
      const caseCorrections = {
        // IEQ Prerequisites
        "/IEQpr1/": "/IEQPR1/",
        "/IEQpr2/": "/IEQPR2/",
        "/IEQpr3/": "/IEQPR3/",
        // IEQ Credits
        "/IEQcr1/": "/IEQCR1/",
        "/IEQcr2/": "/IEQCR2/",
        "/IEQcr3/": "/IEQCR3/",
        "/IEQcr4/": "/IEQCR4/",
        "/IEQcr5/": "/IEQCR5/",
        "/IEQcr6/": "/IEQCR6/",
        "/IEQcr7/": "/IEQCR7/",
        "/IEQcr8/": "/IEQCR8/",
        "/IEQcr9/": "/IEQCR9/",
        "/IEQcr10/": "/IEQCR10/",
        // Energy & Atmosphere
        "/EApr1/": "/EAPR1/",
        "/EApr2/": "/EAPR2/",
        "/EApr3/": "/EAPR3/",
        "/EAcr1/": "/EACR1/",
        "/EAcr2/": "/EACR2/",
        "/EAcr3/": "/EACR3/",
        // Water Efficiency
        "/WEpr1/": "/WEPR1/",
        "/WEcr1/": "/WECR1/",
        "/WEcr2/": "/WECR2/",
        "/WEcr3/": "/WECR3/",
        // Sustainable Sites
        "/SSpr1/": "/SSPR1/",
        "/SSpr2/": "/SSPR2/",
        "/SScr1/": "/SSCR1/",
        "/SScr2/": "/SSCR2/",
        "/SScr3/": "/SSCR3/",
        // Materials & Resources
        "/MRpr1/": "/MRPR1/",
        "/MRpr2/": "/MRPR2/",
        "/MRcr1/": "/MRCR1/",
        "/MRcr2/": "/MRCR2/",
        "/MRcr3/": "/MRCR3/",
        "/MRcr4/": "/MRCR4/",
        "/MRcr5/": "/MRCR5/",
        // Location & Transportation
        "/LTcr1/": "/LTCR1/",
        "/LTcr2/": "/LTCR2/",
        "/LTcr3/": "/LTCR3/",
        // Innovation
        "/INcr1/": "/INCR1/",
        "/INcr2/": "/INCR2/",
        // Regional Priority
        "/RPcr1/": "/RPCR1/",
      };

      let correctedUrl = url;

      // Apply case corrections
      Object.entries(caseCorrections).forEach(([incorrect, correct]) => {
        if (correctedUrl.includes(incorrect)) {
          correctedUrl = correctedUrl.replace(incorrect, correct);
          logger.debug(`Applied case correction: ${incorrect} -> ${correct}`);
        }
      });

      return correctedUrl;
    } catch (error) {
      logger.warn("Error correcting URL casing:", error);
      return url; // Return original URL if correction fails
    }
  }
}

module.exports = new PDFService();
