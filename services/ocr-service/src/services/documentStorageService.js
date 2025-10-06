const Logger = require("@leed-ai/logger");
const {
  serviceCommunicator,
} = require("@leed-ai/event-bus/src/serviceCommunicator");
const axios = require("axios");
const FormData = require("form-data");
const {
  LEED_PROJECT_STRUCTURE,
} = require("@leed-ai/utils/src/LEED_PROJECT_STRUCTURE");
const { extractUserFromToken } = require("../utils/jwtUtils");

const logger = new Logger("document-storage-service");

class DocumentStorageService {
  constructor() {
    // Use Docker service name for inter-container communication
    this.documentServiceUrl =
      process.env.DOCUMENT_SERVICE_URL || "http://leed-document-service:3004";
  }

  async uploadGeneratedDocument(
    documentData,
    jobContext,
    creditCode,
    documentType = "submissions"
  ) {
    try {
      const { pdfBuffer, filename, name, content, templateData } = documentData;

      // Validate required parameters
      if (!documentData || !filename) {
        throw new Error("Document data and filename are required");
      }

      if (!jobContext || !jobContext.authToken) {
        throw new Error("Valid job context with auth token is required");
      }

      // Extract user information from JWT token
      let userInfo;
      let projectId = jobContext.projectId;
      let organizationId = jobContext.organizationId;

      try {
        userInfo = extractUserFromToken(jobContext.authToken);
        // Use organization ID from token if not provided in jobContext
        if (!organizationId) {
          organizationId = userInfo.organizationId;
        }
      } catch (tokenError) {
        logger.error("Failed to extract user info from token:", tokenError);
        throw new Error("Invalid authentication token");
      }

      // Validate projectId
      if (!projectId) {
        throw new Error("Project ID is required for document upload");
      }

      // Log the context for debugging
      logger.info("Document upload context", {
        filename,
        creditCode,
        documentType,
      });

      // Handle special cases for project-level documents
      let categoryCode;
      let normalizedCreditCode;

      if (
        creditCode === "PROJECT_SCORECARD" ||
        creditCode.startsWith("PROJECT_")
      ) {
        // Use PI (Project Information) category for project-level documents
        categoryCode = "PI";
        normalizedCreditCode = "PROJECT_SCORECARD"; // Use project scorecard credit for proper folder mapping
      } else {
        // Extract proper category code from credit code (e.g., "LTcr1" -> "LT")
        categoryCode = this.extractCategoryFromCreditCode(creditCode);
        // Normalize credit code to match LEED_PROJECT_STRUCTURE format
        normalizedCreditCode = this.normalizeCreditCode(creditCode);
      }

      // Generate folder path with normalized credit code
      const folderPath = this.getLeedFolderPath(
        normalizedCreditCode,
        documentType
      );

      logger.info(`Uploading document to LEED structure: ${folderPath}`, {
        filename,
        creditCode: normalizedCreditCode,
        documentType,
        projectId,
      });

      // Prepare form data for document service
      const formData = new FormData();

      // Create a buffer for the document
      let fileBuffer;
      let contentType;
      let actualFilename = filename;

      // Check for various document types based on available data
      if (pdfBuffer) {
        fileBuffer = pdfBuffer;
        contentType = "application/pdf";
        // Ensure PDF files have .pdf extension
        if (!actualFilename.endsWith(".pdf")) {
          actualFilename = actualFilename + ".pdf";
        }
      } else if (documentData.buffer) {
        // Handle DOCX or other binary document types
        fileBuffer = documentData.buffer;
        
        // Determine content type based on filename or document type
        if (actualFilename.endsWith(".docx") || documentData.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
          contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
          // Ensure DOCX files have .docx extension
          if (!actualFilename.endsWith(".docx")) {
            actualFilename = actualFilename + ".docx";
          }
        } else {
          contentType = documentData.type || "application/octet-stream";
        }
      } else {
        fileBuffer = Buffer.from(content, "utf-8");
        contentType = "text/markdown";
        // Ensure text files have .md extension
        if (!actualFilename.endsWith(".md")) {
          actualFilename = actualFilename + ".md";
        }
      }

      // Append file data to form (using 'files' field name for system-upload endpoint)
      formData.append("files", fileBuffer, {
        filename: actualFilename,
        contentType: contentType,
      });

      // Append metadata fields directly to form (not as JSON object)
      formData.append("projectId", projectId);
      formData.append("visibility", "private");
      formData.append("category", categoryCode);
      formData.append("credit", normalizedCreditCode);
      formData.append("folderPath", folderPath);
      formData.append("folderType", documentType);
      formData.append("overrideExisting", "true");

      
      const response = await axios.post(
        `${this.documentServiceUrl}/system-upload`,
        formData,
        {
          headers: {
            ...formData.getHeaders(), // This is crucial for form-data
            Authorization: `Bearer ${jobContext.authToken}`,
          },
          timeout: 30000, // 30 second timeout
        }
      );

      if (response.data.success) {
        // Handle different response formats from document service
        let documentId, documentUrl;

        // Single document upload response format
        if (response.data.data.document) {
          documentId = response.data.data.document.documentId;
          documentUrl = response.data.data.document.url;
        }
        // System multiple upload response format (first uploaded document)
        else if (
          response.data.data.uploadedDocuments &&
          response.data.data.uploadedDocuments.length > 0
        ) {
          const firstDoc = response.data.data.uploadedDocuments[0];
          documentId = firstDoc.documentId;
          documentUrl = firstDoc.url;
        }
        // Legacy format fallback
        else if (response.data.data.id) {
          documentId = response.data.data.id;
          documentUrl = response.data.data.downloadUrl;
        }

        logger.info(`Document uploaded successfully: ${filename}`, {
          documentId,
          folderPath,
        });

        // Generate the proper document service download URL
        const documentServiceDownloadUrl = documentId 
          ? `${process.env.API_GATEWAY_URL || 'http://localhost:3000'}/api/documents/${documentId}/download`
          : documentUrl;

        return {
          success: true,
          documentId,
          url: documentServiceDownloadUrl,
          originalUrl: documentUrl, // Keep original Azure URL as backup
          folderPath,
          filename,
          uploadedAt: new Date().toISOString(),
        };
      } else {
        throw new Error(`Document upload failed: ${response.data.error}`);
      }
    } catch (error) {
      logger.error("Failed to upload generated document:", {
        filename: documentData.filename,
        creditCode,
        error: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        url: `${this.documentServiceUrl}/system-upload`,
      });
      throw error;
    }
  }

  async checkExistingDocument(projectId, creditCode, documentType, filename) {
    try {
      // Normalize credit code to match LEED structure
      let normalizedCreditCode;
      if (
        creditCode === "PROJECT_SCORECARD" ||
        creditCode.startsWith("PROJECT_")
      ) {
        normalizedCreditCode = "PROJECT_SCORECARD";
      } else {
        normalizedCreditCode = this.normalizeCreditCode(creditCode);
      }

      const folderPath = this.getLeedFolderPath(
        normalizedCreditCode,
        documentType
      );

      const response = await axios.get(
        `${this.documentServiceUrl}/project/${projectId}`,
        {
          params: {
            folderPath,
            filename,
            includeArchived: false,
          },
          headers: {
            Authorization: `Bearer ${this.getServiceToken()}`,
          },
        }
      );

      if (response.data.success && response.data.data.length > 0) {
        return response.data.data[0]; // Return the existing document
      }

      return null;
    } catch (error) {
      logger.warn("Error checking for existing document:", error.message);
      return null;
    }
  }

  async archiveExistingDocument(documentId, newVersion) {
    try {
      const response = await axios.post(
        `${this.documentServiceUrl}/${documentId}/archive`,
        {
          reason: "New version generated",
          newVersion: newVersion,
        },
        {
          headers: {
            Authorization: `Bearer ${this.getServiceToken()}`,
          },
        }
      );

      if (response.data.success) {
        logger.info(`Document archived successfully: ${documentId}`);
        return true;
      } else {
        logger.warn(`Failed to archive document: ${response.data.error}`);
        return false;
      }
    } catch (error) {
      logger.error("Error archiving document:", error.message);
      return false;
    }
  }

  async uploadWithVersioning(
    documentData,
    jobContext,
    creditCode,
    documentType = "submissions"
  ) {
    try {
      const projectId = jobContext.projectId;
      const baseFilename = documentData.filename;

      // Check for existing document
      const existingDoc = await this.checkExistingDocument(
        projectId,
        creditCode,
        documentType,
        baseFilename
      );

      if (existingDoc) {
        logger.info(
          `Existing document found, will create versioned upload: ${baseFilename}`
        );

        // Generate versioned filename
        const version =
          this.extractVersionFromFilename(existingDoc.filename) + 1;
        const versionedFilename = this.addVersionToFilename(
          baseFilename,
          version
        );

        // Archive the existing document
        await this.archiveExistingDocument(existingDoc.id, version);

        // Upload new document with original filename (it becomes the latest)
        const uploadResult = await this.uploadGeneratedDocument(
          documentData,
          jobContext,
          creditCode,
          documentType
        );

        return {
          ...uploadResult,
          isVersioned: true,
          previousVersion: existingDoc.filename,
          currentVersion: baseFilename,
        };
      } else {
        // First time upload
        const uploadResult = await this.uploadGeneratedDocument(
          documentData,
          jobContext,
          creditCode,
          documentType
        );

        return {
          ...uploadResult,
          isVersioned: false,
          currentVersion: baseFilename,
        };
      }
    } catch (error) {
      logger.error("Failed to upload with versioning:", error);
      throw error;
    }
  }

  getLeedFolderPath(creditCode, documentType) {
    // Map document types to LEED structure subfolders
    const typeMapping = {
      submissions: "Output", // Changed from "Upload" to "Output" for generated documents
      output: "Output",
      gaps: "Output", // Changed from "Analysis" to "Output" for generated documents
      suggestions: "Output", // Changed from "Analysis" to "Output" for generated documents
      scorecard: "Output",
      forms: "Output",
    };

    const subfolder = typeMapping[documentType] || "Upload";

    // Handle special case for project scorecard
    if (creditCode === "PROJECT_SCORECARD") {
      return `Project Information/Upload/${subfolder}`;
    }

    // Find the credit in LEED structure
    for (const [categoryCode, categoryData] of Object.entries(
      LEED_PROJECT_STRUCTURE
    )) {
      if (categoryData.subfolders) {
        for (const [subCreditCode, subCreditData] of Object.entries(
          categoryData.subfolders
        )) {
          if (
            subCreditCode.includes(creditCode) ||
            creditCode.includes(subCreditCode)
          ) {
            if (typeof subCreditData === "object" && subCreditData.subfolders) {
              // Credit has its own subfolders
              return `${categoryData.name}/${subCreditData.name}/${subfolder}`;
            } else {
              // Credit doesn't have subfolders, use category level
              return `${categoryData.name}/${subCreditCode}/${subfolder}`;
            }
          }
        }
      }
    }

    // Fallback: try to match by category prefix
    const categoryPrefix = creditCode.substring(0, 2);
    for (const [categoryCode, categoryData] of Object.entries(
      LEED_PROJECT_STRUCTURE
    )) {
      if (categoryCode === categoryPrefix) {
        return `${categoryData.name}/${creditCode}/${subfolder}`;
      }
    }

    // Ultimate fallback
    return `Generated Documents/${creditCode}/${subfolder}`;
  }

  extractVersionFromFilename(filename) {
    const versionMatch = filename.match(/_v(\d+)\.pdf$/i);
    return versionMatch ? parseInt(versionMatch[1]) : 1;
  }

  addVersionToFilename(filename, version) {
    const extensionIndex = filename.lastIndexOf(".");
    if (extensionIndex === -1) {
      return `${filename}_v${version}`;
    }

    const name = filename.substring(0, extensionIndex);
    const extension = filename.substring(extensionIndex);
    return `${name}_v${version}${extension}`;
  }

  removeVersionFromFilename(filename) {
    return filename.replace(/_v\d+\.pdf$/i, ".pdf");
  }

  getServiceToken() {
    // For service-to-service calls, we'll use a simple shared secret or no auth for now
    // TODO: Implement proper service-to-service JWT authentication
    return process.env.SERVICE_TO_SERVICE_TOKEN || "";
  }

  async updateProjectScorecard(projectId, scorecardData, jobContext) {
    try {
      logger.info(`Updating project scorecard for project: ${projectId}`);

      const documentType = "scorecard";
      const creditCode = "PROJECT_SCORECARD";

      // Use the versioning upload for scorecard as well
      const uploadResult = await this.uploadWithVersioning(
        scorecardData,
        jobContext,
        creditCode,
        documentType
      );

      logger.info("Project scorecard updated successfully", {
        projectId,
        documentId: uploadResult.documentId,
      });

      return uploadResult;
    } catch (error) {
      logger.error("Failed to update project scorecard:", error);
      throw error;
    }
  }

  extractCategoryFromCreditCode(creditCode) {
    // Extract category prefix from credit codes like "LTcr1", "SSpreq1", "WEPr1", etc.
    // Valid categories: PI, IP, LT, SS, WE, EA, MR, IEQ, IN

    // Try to match standard patterns
    let match = creditCode.match(/^([A-Z]{2,3})(cr|pr|Pr|c|preq)/i);
    if (match) {
      const category = match[1].toUpperCase();
      // Validate against known categories
      const validCategories = [
        "PI",
        "IP",
        "LT",
        "SS",
        "WE",
        "EA",
        "MR",
        "IEQ",
        "IN",
      ];
      if (validCategories.includes(category)) {
        return category;
      }
    }

    // Fallback: try to match just the prefix
    match = creditCode.match(/^([A-Z]{2,3})/);
    if (match) {
      const category = match[1].toUpperCase();
      const validCategories = [
        "PI",
        "IP",
        "LT",
        "SS",
        "WE",
        "EA",
        "MR",
        "IEQ",
        "IN",
      ];
      if (validCategories.includes(category)) {
        return category;
      }
    }

    // Fallback for unknown patterns - map to General category
    return "GEN"; // General category
  }

  normalizeCreditCode(creditCode) {
    // Normalize credit codes to match LEED_PROJECT_STRUCTURE format
    // Examples: IEQPR3 -> IEQpr3, IEQCR3 -> IEQc3, IEQCR4 -> IEQc4

    // Handle IEQ prerequisites (IEQPR -> IEQpr)
    let normalized = creditCode.replace(/^IEQ[Pp][Rr](\d+)$/i, "IEQpr$1");

    // Handle IEQ credits (IEQCR -> IEQc)
    normalized = normalized.replace(/^IEQ[Cc][Rr](\d+)$/i, "IEQc$1");

    // Handle other category prerequisites (e.g., SSPR -> SSpr, WEPR -> WEpr)
    normalized = normalized.replace(/^([A-Z]{2,3})[Pp][Rr](\d+)$/i, "$1pr$2");

    // Handle other category credits (e.g., SSCR -> SSc, WECR -> WEc)
    normalized = normalized.replace(/^([A-Z]{2,3})[Cc][Rr](\d+)$/i, "$1c$2");

    // Handle prerequisite variations (PREQ -> preq)
    normalized = normalized.replace(
      /^([A-Z]{2,3})[Pp][Rr][Ee][Qq](\d+)$/i,
      "$1preq$2"
    );

    // If no transformation applied, return original
    return normalized;
  }
}

module.exports = new DocumentStorageService();
