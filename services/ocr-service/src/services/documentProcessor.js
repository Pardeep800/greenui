const axios = require("axios");
const pdf = require("pdf-parse");
const Logger = require("@leed-ai/logger");
const {
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  StorageSharedKeyCredential,
} = require("@azure/storage-blob");

const logger = new Logger("document-processor");

class DocumentProcessor {
  constructor() {
    this.supportedFormats = [
      "pdf",
      "txt",
      "doc",
      "docx",
      "xlsx",
      "xlsm",
      "xls",
      "csv",
      "rtf",
      "jpg",
      "jpeg",
      "png",
      "bmp",
      "tiff",
      "tif",
    ];
    this.maxFileSize = 50 * 1024 * 1024;
  }

  generateSASUrlForBlob(blobUrl, expiresInHours = 24) {
    try {
      if (!blobUrl.includes("blob.core.windows.net")) {
        return blobUrl;
      }

      if (process.env.AZURE_STORAGE_SAS_TOKEN) {
        const separator = blobUrl.includes("?") ? "&" : "?";
        logger.info("Using environment SAS token for blob access");
        return `${blobUrl}${separator}${process.env.AZURE_STORAGE_SAS_TOKEN}`;
      }

      const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
      const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;

      if (!accountName || !accountKey) {
        logger.warn("Azure credentials not available for SAS generation");
        return blobUrl;
      }

      const urlParts = new URL(blobUrl);
      const pathParts = urlParts.pathname.split("/").filter((part) => part);

      if (pathParts.length < 2) {
        logger.warn("Unable to parse Azure blob URL structure");
        return blobUrl;
      }

      const containerName = pathParts[0];
      const blobName = pathParts.slice(1).join("/");

      const sharedKeyCredential = new StorageSharedKeyCredential(
        accountName,
        accountKey
      );

      const sasOptions = {
        containerName: containerName,
        blobName: blobName,
        permissions: BlobSASPermissions.parse("r"),
        startsOn: new Date(),
        expiresOn: new Date(
          new Date().valueOf() + expiresInHours * 3600 * 1000
        ),
        protocol: "https",
        version: "2022-11-02",
      };

      const sasToken = generateBlobSASQueryParameters(
        sasOptions,
        sharedKeyCredential
      );

      const sasUrl = `https://${accountName}.blob.core.windows.net/${containerName}/${blobName}?${sasToken}`;
      logger.info("Generated dynamic SAS URL for blob access");
      return sasUrl;
    } catch (error) {
      logger.error("Failed to generate SAS URL:", error);

      if (process.env.AZURE_STORAGE_SAS_TOKEN) {
        const separator = blobUrl.includes("?") ? "&" : "?";
        logger.info("Falling back to environment SAS token");
        return `${blobUrl}${separator}${process.env.AZURE_STORAGE_SAS_TOKEN}`;
      }
      return blobUrl;
    }
  }

  async extractContent(fileUrl, filename) {
    try {
      logger.info(`Extracting content from: ${filename}`);

      const fileExtension = this.getFileExtension(filename);

      if (!this.supportedFormats.includes(fileExtension)) {
        throw new Error(`Unsupported file format: ${fileExtension}`);
      }

      const fileBuffer = await this.downloadFile(fileUrl);

      if (fileBuffer.length > this.maxFileSize) {
        throw new Error(
          `File size exceeds maximum limit of ${this.maxFileSize / (1024 * 1024)}MB`
        );
      }

      let content = "";

      switch (fileExtension) {
        case "pdf":
          content = await this.extractPdfContent(fileBuffer);
          break;
        case "txt":
        case "rtf":
          content = fileBuffer.toString("utf-8");
          break;
        case "csv":
          content = fileBuffer.toString("utf-8");
          break;
        case "doc":
        case "docx":
          content = await this.extractDocContent(fileBuffer);
          break;
        case "xlsx":
        case "xlsm":
        case "xls":
          content = await this.extractExcelContent(fileBuffer);
          break;
        case "jpg":
        case "jpeg":
        case "png":
        case "bmp":
        case "tiff":
        case "tif":
          content = await this.extractImageContent(fileBuffer);
          break;
        default:
          throw new Error(`Processing not implemented for: ${fileExtension}`);
      }

      if (!content || content.trim().length === 0) {
        // Check if this might be a floor plan document that requires special processing
        const isLikelyFloorPlan = this.isLikelyFloorPlan(filename);
        if (isLikelyFloorPlan) {
          throw new Error(
            "Document appears to be a floor plan - requires vision analysis"
          );
        }
        throw new Error("No readable content found in document");
      }

      const cleanContent = this.cleanContent(content);

      logger.info(`Content extracted successfully`, {
        filename,
        originalLength: content.length,
        cleanedLength: cleanContent.length,
      });

      return cleanContent;
    } catch (error) {
      logger.error(`Failed to extract content from ${filename}:`, {
        message: error.message,
        stack: error.stack,
        code: error.code,
        status: error.status,
      });
      throw error;
    }
  }

  async findFileInCreditFolder(folderUrl, creditCode) {
    try {
      const {
        BlobServiceClient,
        StorageSharedKeyCredential,
      } = require("@azure/storage-blob");

      const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
      const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;

      if (!accountName || !accountKey) {
        logger.warn("Azure credentials not available for folder exploration");
        return null;
      }

      const urlParts = new URL(folderUrl);
      const pathParts = urlParts.pathname.split("/").filter((part) => part);

      if (pathParts.length < 2) {
        logger.warn(
          "Unable to parse Azure blob URL structure for folder exploration"
        );
        return null;
      }

      const containerName = pathParts[0];
      const folderPrefix = pathParts.slice(1).join("/");

      logger.info(
        `🔍 Exploring Azure folder: container=${containerName}, prefix=${folderPrefix}`
      );

      const sharedKeyCredential = new StorageSharedKeyCredential(
        accountName,
        accountKey
      );
      const blobServiceClient = new BlobServiceClient(
        `https://${accountName}.blob.core.windows.net`,
        sharedKeyCredential
      );

      const containerClient =
        blobServiceClient.getContainerClient(containerName);

      const prefixesToTry = [folderPrefix + "/", folderPrefix];
      const allBlobs = [];

      for (const prefix of prefixesToTry) {
        logger.info(`🔍 Searching with prefix: "${prefix}"`);
        try {
          for await (const blob of containerClient.listBlobsFlat({ prefix })) {
            if (
              !blob.name.endsWith("/") &&
              blob.name !== prefix.replace(/\/$/, "")
            ) {
              allBlobs.push(blob);
              logger.info(`📄 Found blob: ${blob.name}`);
            }
          }
        } catch (listError) {
          logger.warn(
            `Error listing blobs with prefix "${prefix}":`,
            listError.message
          );
        }
      }

      const uniqueBlobs = allBlobs.filter(
        (blob, index, self) =>
          index === self.findIndex((b) => b.name === blob.name)
      );

      logger.info(`📊 Total unique files found: ${uniqueBlobs.length}`);

      if (uniqueBlobs.length === 1) {
        const actualBlobName = uniqueBlobs[0].name;
        const baseUrl = folderUrl.substring(0, folderUrl.lastIndexOf("/"));

        const fileName = actualBlobName.substring(
          actualBlobName.lastIndexOf("/") + 1
        );
        const correctedUrl = `${baseUrl}/${fileName}`;
        logger.info(
          `✅ Found single file in credit folder: ${actualBlobName} -> ${correctedUrl}`
        );
        return correctedUrl;
      }

      if (uniqueBlobs.length > 1) {
        logger.info(
          `📝 Found ${uniqueBlobs.length} files in credit folder, selecting best match`
        );

        const pdfBlobs = uniqueBlobs.filter((blob) =>
          blob.name.toLowerCase().endsWith(".pdf")
        );
        if (pdfBlobs.length > 0) {
          const actualBlobName = pdfBlobs[0].name;
          const baseUrl = folderUrl.substring(0, folderUrl.lastIndexOf("/"));
          const fileName = actualBlobName.substring(
            actualBlobName.lastIndexOf("/") + 1
          );
          const correctedUrl = `${baseUrl}/${fileName}`;
          logger.info(
            `✅ Selected PDF file from credit folder: ${actualBlobName} -> ${correctedUrl}`
          );
          return correctedUrl;
        }

        const actualBlobName = uniqueBlobs[0].name;
        const baseUrl = folderUrl.substring(0, folderUrl.lastIndexOf("/"));
        const fileName = actualBlobName.substring(
          actualBlobName.lastIndexOf("/") + 1
        );
        const correctedUrl = `${baseUrl}/${fileName}`;
        logger.info(
          `✅ Selected first file from credit folder: ${actualBlobName} -> ${correctedUrl}`
        );
        return correctedUrl;
      }

      logger.warn(`❌ No files found in credit folder: ${folderPrefix}`);
      return null;
    } catch (error) {
      logger.error(`💥 Error exploring credit folder ${folderUrl}:`, error);
      return null;
    }
  }

  async findVersionedFile(originalUrl) {
    try {
      const {
        BlobServiceClient,
        StorageSharedKeyCredential,
      } = require("@azure/storage-blob");

      const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
      const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;

      if (!accountName || !accountKey) {
        logger.warn(
          "Azure credentials not available for versioned file search"
        );
        return null;
      }

      // Parse the URL to extract container and blob path
      const urlParts = new URL(originalUrl);
      const pathParts = urlParts.pathname.split("/").filter((part) => part);

      if (pathParts.length < 2) {
        logger.warn(
          "Unable to parse Azure blob URL structure for versioned file search"
        );
        return null;
      }

      const containerName = pathParts[0];
      const originalBlobPath = pathParts.slice(1).join("/");
      const decodedBlobPath = decodeURIComponent(originalBlobPath);

      logger.info(`🔍 Searching for versioned files of: ${decodedBlobPath}`);

      const sharedKeyCredential = new StorageSharedKeyCredential(
        accountName,
        accountKey
      );
      const blobServiceClient = new BlobServiceClient(
        `https://${accountName}.blob.core.windows.net`,
        sharedKeyCredential
      );

      const containerClient =
        blobServiceClient.getContainerClient(containerName);

      // Extract file name and extension
      const lastSlashIndex = decodedBlobPath.lastIndexOf("/");
      const folderPath =
        lastSlashIndex >= 0 ? decodedBlobPath.substring(0, lastSlashIndex) : "";
      const fileName =
        lastSlashIndex >= 0
          ? decodedBlobPath.substring(lastSlashIndex + 1)
          : decodedBlobPath;

      const lastDotIndex = fileName.lastIndexOf(".");
      const baseName =
        lastDotIndex >= 0 ? fileName.substring(0, lastDotIndex) : fileName;
      const extension =
        lastDotIndex >= 0 ? fileName.substring(lastDotIndex) : "";

      // Create search patterns for versioned files
      const searchPrefix = folderPath ? `${folderPath}/` : "";
      const versionPatterns = [
        `${baseName}_v1${extension}`,
        `${baseName}_v2${extension}`,
        `${baseName}_v3${extension}`,
        `${baseName}_v4${extension}`,
        `${baseName}_v5${extension}`,
        `${baseName} v1${extension}`,
        `${baseName} v2${extension}`,
        `${baseName} v3${extension}`,
        `${baseName} (1)${extension}`,
        `${baseName} (2)${extension}`,
        `${baseName} (3)${extension}`,
        `${baseName}.1${extension}`,
        `${baseName}.2${extension}`,
        `${baseName}_1${extension}`,
        `${baseName}_2${extension}`,
        `${baseName} - Copy${extension}`,
        `${baseName} - Copy (1)${extension}`,
        `${baseName} - Copy (2)${extension}`,
      ];

      logger.info(
        `🔍 Searching for versioned files with prefix: ${searchPrefix}`
      );

      // List blobs that match potential versioned names
      const foundVersions = [];
      for await (const blob of containerClient.listBlobsFlat({
        prefix: searchPrefix,
      })) {
        const blobFileName = blob.name.substring(searchPrefix.length);

        // Check if this blob matches any of our version patterns
        if (versionPatterns.includes(blobFileName)) {
          foundVersions.push({
            name: blob.name,
            lastModified: blob.properties.lastModified,
            pattern: blobFileName,
          });
          logger.info(`📄 Found versioned file: ${blob.name}`);
        }
      }

      if (foundVersions.length === 0) {
        logger.warn(`❌ No versioned files found for: ${fileName}`);
        return null;
      }

      // Sort by last modified date (newest first) and prefer specific patterns
      foundVersions.sort((a, b) => {
        // Prefer _v patterns over others
        const aIsV = a.pattern.includes("_v");
        const bIsV = b.pattern.includes("_v");
        if (aIsV && !bIsV) return -1;
        if (!aIsV && bIsV) return 1;

        // Then sort by modification date (newest first)
        return new Date(b.lastModified) - new Date(a.lastModified);
      });

      const selectedVersion = foundVersions[0];
      const versionedUrl = originalUrl.replace(
        originalBlobPath,
        encodeURIComponent(selectedVersion.name)
      );

      logger.info(
        `✅ Selected versioned file: ${selectedVersion.name} (modified: ${selectedVersion.lastModified})`
      );
      return versionedUrl;
    } catch (error) {
      logger.error(`💥 Error searching for versioned files:`, error);
      return null;
    }
  }

  // URL case correction for LEED credit codes
  correctLeedUrlCasing(url) {
    const caseCorrectionMap = {
      "/IEQpr1/": "/IEQPR1/",
      "/IEQpr2/": "/IEQPR2/",
      "/IEQpr3/": "/IEQPR3/",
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
      "/EApr1/": "/EAPR1/",
      "/EApr2/": "/EAPR2/",
      "/EApr3/": "/EAPR3/",
      "/EAcr1/": "/EACR1/",
      "/EAcr2/": "/EACR2/",
      "/EAcr3/": "/EACR3/",
      "/EAcr4/": "/EACR4/",
      "/EAcr5/": "/EACR5/",
      "/EAcr6/": "/EACR6/",
      "/EAcr7/": "/EACR7/",
      "/EAcr8/": "/EACR8/",
      "/EAcr9/": "/EACR9/",
      "/EAcr10/": "/EACR10/",
      "/WEpr1/": "/WEPR1/",
      "/WEpr2/": "/WEPR2/",
      "/WEpr3/": "/WEPR3/",
      "/WEcr1/": "/WECR1/",
      "/WEcr2/": "/WECR2/",
      "/WEcr3/": "/WECR3/",
      "/WEcr4/": "/WECR4/",
      "/WEcr5/": "/WECR5/",
      "/WEcr6/": "/WECR6/",
      "/WEcr7/": "/WECR7/",
      "/WEcr8/": "/WECR8/",
      "/WEcr9/": "/WECR9/",
      "/WEcr10/": "/WECR10/",
      "/SSpr1/": "/SSPR1/",
      "/SSpr2/": "/SSPR2/",
      "/SSpr3/": "/SSPR3/",
      "/SScr1/": "/SSCR1/",
      "/SScr2/": "/SSCR2/",
      "/SScr3/": "/SSCR3/",
      "/SScr4/": "/SSCR4/",
      "/SScr5/": "/SSCR5/",
      "/SScr6/": "/SSCR6/",
      "/SScr7/": "/SSCR7/",
      "/SScr8/": "/SSCR8/",
      "/SScr9/": "/SSCR9/",
      "/SScr10/": "/SSCR10/",
      "/MRpr1/": "/MRPR1/",
      "/MRpr2/": "/MRPR2/",
      "/MRpr3/": "/MRPR3/",
      "/MRcr1/": "/MRCR1/",
      "/MRcr2/": "/MRCR2/",
      "/MRcr3/": "/MRCR3/",
      "/MRcr4/": "/MRCR4/",
      "/MRcr5/": "/MRCR5/",
      "/MRcr6/": "/MRCR6/",
      "/MRcr7/": "/MRCR7/",
      "/MRcr8/": "/MRCR8/",
      "/MRcr9/": "/MRCR9/",
      "/MRcr10/": "/MRCR10/",
      "/LTpr1/": "/LTPR1/",
      "/LTpr2/": "/LTPR2/",
      "/LTpr3/": "/LTPR3/",
      "/LTcr1/": "/LTCR1/",
      "/LTcr2/": "/LTCR2/",
      "/LTcr3/": "/LTCR3/",
      "/LTcr4/": "/LTCR4/",
      "/LTcr5/": "/LTCR5/",
      "/LTcr6/": "/LTCR6/",
      "/LTcr7/": "/LTCR7/",
      "/LTcr8/": "/LTCR8/",
      "/LTcr9/": "/LTCR9/",
      "/LTcr10/": "/LTCR10/",
      "/INpr1/": "/INPR1/",
      "/INpr2/": "/INPR2/",
      "/INpr3/": "/INPR3/",
      "/INcr1/": "/INCR1/",
      "/INcr2/": "/INCR2/",
      "/INcr3/": "/INCR3/",
      "/INcr4/": "/INCR4/",
      "/INcr5/": "/INCR5/",
      "/RPpr1/": "/RPPR1/",
      "/RPpr2/": "/RPPR2/",
      "/RPpr3/": "/RPPR3/",
      "/RPcr1/": "/RPCR1/",
      "/RPcr2/": "/RPCR2/",
      "/RPcr3/": "/RPCR3/",
      "/RPcr4/": "/RPCR4/",
      "/RPcr5/": "/RPCR5/",
    };

    let correctedUrl = url;
    for (const [incorrectCase, correctCase] of Object.entries(
      caseCorrectionMap
    )) {
      if (url.includes(incorrectCase)) {
        correctedUrl = url.replace(incorrectCase, correctCase);
        logger.info(
          `🔧 DocumentProcessor: Correcting URL case ${incorrectCase} → ${correctCase}`
        );
        break;
      }
    }
    return correctedUrl;
  }

  async downloadFile(url) {
    // First, correct URL casing for LEED credit codes
    let finalUrl = this.correctLeedUrlCasing(url);

    logger.info(`🔍 DOWNLOAD DEBUG - Original URL: ${url}`);
    if (finalUrl !== url) {
      logger.info(`🔧 DOWNLOAD DEBUG - Corrected URL: ${finalUrl}`);
    }

    try {
      const urlParts = finalUrl.split("/");
      const lastPart = urlParts[urlParts.length - 1];

      const creditCodePattern =
        /^(IEQ|EA|WE|SS|LT|MR|IN|PI|IP)(pr|cr|PR|CR)?\d+$/i;
      if (creditCodePattern.test(lastPart)) {
        logger.warn(
          `⚠️ URL ends with credit code: ${url} - attempting to find actual file in this folder`
        );

        const correctedUrl = await this.findFileInCreditFolder(url, lastPart);
        if (correctedUrl) {
          logger.info(`✅ Found actual file: ${correctedUrl}`);
          finalUrl = correctedUrl;
        } else {
          const fallbackUrls = [
            url + ".pdf",
            url + ".PDF",
            url + ".doc",
            url + ".docx",
            url + ".xlsx",
          ];

          logger.warn(
            `🔄 No files found in folder, trying fallback direct file access...`
          );
          let foundFallback = false;

          for (const fallbackUrl of fallbackUrls) {
            try {
              logger.info(`🔍 Trying fallback URL: ${fallbackUrl}`);
              const testUrl = this.generateSASUrlForBlob(fallbackUrl);

              const headResponse = await axios.head(testUrl, {
                timeout: 10000,
              });
              if (headResponse.status === 200) {
                logger.info(`✅ Found file using fallback: ${fallbackUrl}`);
                finalUrl = fallbackUrl;
                foundFallback = true;
                break;
              }
            } catch (headError) {
              logger.debug(
                `❌ Fallback failed for ${fallbackUrl}: ${headError.message}`
              );
            }
          }

          if (!foundFallback) {
            throw new Error(
              `Invalid file URL: URL ends with credit code '${lastPart}' instead of filename. This file was not uploaded correctly.`
            );
          }
        }
      }

      if (finalUrl.includes("blob.core.windows.net")) {
        finalUrl = this.generateSASUrlForBlob(finalUrl);
        logger.info("Generated authenticated URL for Azure blob access");
        logger.info(
          `🔍 DOWNLOAD DEBUG - Final URL (with auth): ${finalUrl.replace(process.env.AZURE_STORAGE_SAS_TOKEN || "", "[SAS_TOKEN]")}`
        );
      }

      const response = await axios.get(finalUrl, {
        responseType: "arraybuffer",
        timeout: 60000,
        maxContentLength: this.maxFileSize,
      });

      logger.info(
        `Successfully downloaded file, size: ${response.data.byteLength} bytes`
      );
      return Buffer.from(response.data);
    } catch (error) {
      if (error.response?.status === 404) {
        logger.warn(
          `File not found (404) - attempting to find versioned file`,
          {
            originalUrl: url,
            finalUrl: finalUrl.replace(
              process.env.AZURE_STORAGE_SAS_TOKEN || "",
              "[SAS_TOKEN]"
            ),
            status: error.response?.status,
          }
        );

        // Try to find versioned files when original returns 404
        const versionedUrl = await this.findVersionedFile(url);
        if (versionedUrl) {
          logger.info(`✅ Found versioned file: ${versionedUrl}`);
          const versionedSASUrl = this.generateSASUrlForBlob(versionedUrl);
          try {
            const versionedResponse = await axios.get(versionedSASUrl, {
              responseType: "arraybuffer",
              timeout: 60000,
              maxContentLength: this.maxFileSize,
            });
            logger.info(
              `Successfully downloaded versioned file, size: ${versionedResponse.data.byteLength} bytes`
            );
            return Buffer.from(versionedResponse.data);
          } catch (versionError) {
            logger.error(
              `Failed to download versioned file: ${versionError.message}`
            );
          }
        }

        logger.error(
          `File not found and no versioned file available - this indicates the file does not exist in Azure storage`,
          {
            originalUrl: url,
            finalUrl: finalUrl.replace(
              process.env.AZURE_STORAGE_SAS_TOKEN || "",
              "[SAS_TOKEN]"
            ),
            message: error.message,
            status: error.response?.status,
            azureErrorCode: error.response?.headers?.["x-ms-error-code"],
          }
        );
      } else {
        logger.error(
          `Failed to download file from ${url.replace(process.env.AZURE_STORAGE_SAS_TOKEN || "", "[SAS_TOKEN]")}:`,
          {
            message: error.message,
            status: error.response?.status,
            statusText: error.response?.statusText,
            headers: error.response?.headers,
            config: {
              method: error.config?.method,
              url: error.config?.url?.replace(
                process.env.AZURE_STORAGE_SAS_TOKEN || "",
                "[SAS_TOKEN]"
              ),
              timeout: error.config?.timeout,
            },
          }
        );
      }
      throw new Error(`Failed to download file: ${error.message}`);
    }
  }

  async extractPdfContent(buffer) {
    try {
      const data = await pdf(buffer);
      return data.text;
    } catch (error) {
      logger.error("PDF extraction failed:", error);
      throw new Error(`PDF extraction failed: ${error.message}`);
    }
  }

  async extractDocContent(buffer) {
    try {
      const mammoth = require("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    } catch (error) {
      logger.error("DOC/DOCX extraction failed:", error);
      throw new Error(`DOC/DOCX extraction failed: ${error.message}`);
    }
  }

  async extractExcelContent(buffer) {
    try {
      const XLSX = require("xlsx");
      const workbook = XLSX.read(buffer, { type: "buffer" });
      let content = "";

      workbook.SheetNames.forEach((sheetName, index) => {
        const worksheet = workbook.Sheets[sheetName];
        const csvData = XLSX.utils.sheet_to_csv(worksheet);

        if (index > 0) {
          content += `\n\n--- Sheet: ${sheetName} ---\n`;
        } else {
          content += `--- Sheet: ${sheetName} ---\n`;
        }
        content += csvData;
      });

      return content;
    } catch (error) {
      logger.error("Excel extraction failed:", error);
      throw new Error(`Excel extraction failed: ${error.message}`);
    }
  }

  async extractImageContent(buffer) {
    try {
      const Tesseract = require("tesseract.js");
      const {
        data: { text },
      } = await Tesseract.recognize(buffer, "eng", {
        logger: (m) =>
          logger.info(
            `OCR Progress: ${m.status} ${Math.round(m.progress * 100)}%`
          ),
      });
      return text;
    } catch (error) {
      logger.error("Image OCR extraction failed:", error);
      throw new Error(`Image OCR extraction failed: ${error.message}`);
    }
  }

  cleanContent(content) {
    return content
      .replace(/\s+/g, " ")
      .replace(/\n\s*\n/g, "\n")
      .replace(/[^\x20-\x7E\n]/g, "")
      .trim();
  }

  getFileExtension(filename) {
    return filename.split(".").pop().toLowerCase();
  }

  async validateFile(fileUrl, filename) {
    try {
      const fileExtension = this.getFileExtension(filename);

      if (!this.supportedFormats.includes(fileExtension)) {
        return {
          valid: false,
          error: `Unsupported file format: ${fileExtension}`,
        };
      }

      const response = await axios.head(fileUrl, { timeout: 10000 });
      const fileSize = parseInt(response.headers["content-length"] || "0");

      if (fileSize > this.maxFileSize) {
        return {
          valid: false,
          error: `File size (${Math.round(fileSize / (1024 * 1024))}MB) exceeds maximum limit of ${this.maxFileSize / (1024 * 1024)}MB`,
        };
      }

      return {
        valid: true,
        fileSize,
        fileType: fileExtension,
      };
    } catch (error) {
      return {
        valid: false,
        error: `File validation failed: ${error.message}`,
      };
    }
  }

  async getFileMetadata(fileUrl, filename) {
    try {
      const response = await axios.head(fileUrl, { timeout: 10000 });

      return {
        filename,
        size: parseInt(response.headers["content-length"] || "0"),
        type: this.getFileExtension(filename),
        lastModified: response.headers["last-modified"],
        contentType: response.headers["content-type"],
      };
    } catch (error) {
      logger.error(`Failed to get metadata for ${filename}:`, error);
      return {
        filename,
        error: error.message,
      };
    }
  }

  isLikelyFloorPlan(filename) {
    if (!filename) return false;

    const lowerFilename = filename.toLowerCase();
    const floorPlanKeywords = [
      "floor plan",
      "floor plans",
      "floorplan",
      "floorplans",
      "site plan",
      "site plans",
      "layout",
      "blueprint",
      "blueprints",
      "architectural plan",
      "architectural plans",
      "building plan",
      "building plans",
      "space plan",
      "space plans",
      "plan view",
      "plan views",
    ];

    return floorPlanKeywords.some((keyword) => lowerFilename.includes(keyword));
  }
}

module.exports = DocumentProcessor;
