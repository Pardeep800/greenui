const fs = require('fs').promises;
const path = require('path');
const { BlobServiceClient } = require('@azure/storage-blob');
const { v4: uuidv4 } = require('uuid');
const Logger = require('@leed-ai/logger');

const logger = new Logger('image-storage-service');

class ImageStorageService {
  constructor() {
    this.blobServiceClient = null;
    this.containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'greenai-files';
    this.accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    this.accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    this.connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
    
    this.initializeAzure();
  }

  initializeAzure() {
    try {
      if (this.connectionString) {
        this.blobServiceClient = BlobServiceClient.fromConnectionString(this.connectionString);
        logger.info('Azure Blob Storage initialized with connection string');
      } else if (this.accountName && this.accountKey) {
        const credential = new StorageSharedKeyCredential(this.accountName, this.accountKey);
        this.blobServiceClient = new BlobServiceClient(
          `https://${this.accountName}.blob.core.windows.net`,
          credential
        );
        logger.info('Azure Blob Storage initialized with account credentials');
      } else {
        logger.warn('Azure Blob Storage not configured - images will only be stored temporarily');
      }
    } catch (error) {
      logger.error('Failed to initialize Azure Blob Storage:', error);
    }
  }

  async uploadImageToAzure(imageData, organizationId, projectId) {
    try {
      if (!this.blobServiceClient) {
        logger.warn('Azure Blob Storage not available, skipping upload');
        return null;
      }

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      
      // Create blob name with organized folder structure
      const blobName = `${organizationId}/${projectId}/extracted-images/${imageData.credit}/${imageData.imageId}_${imageData.fileName}`;
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);

      // Read image buffer from temp file
      const imageBuffer = await fs.readFile(imageData.filePath);

      // Upload with metadata
      const uploadOptions = {
        metadata: {
          originalName: imageData.originalName || '',
          credit: imageData.credit || '',
          sourceFileName: imageData.sourceFileName || '',
          pageIndex: imageData.pageIndex?.toString() || '0',
          classification: imageData.classification || 'unknown',
          confidence: imageData.confidence?.toString() || '0',
          extractedAt: imageData.extractedAt?.toISOString() || new Date().toISOString(),
          imageId: imageData.imageId,
          organizationId,
          projectId,
        },
        blobHTTPHeaders: {
          blobContentType: 'image/jpeg',
          blobCacheControl: 'public, max-age=31536000', // 1 year cache
        },
      };

      await blockBlobClient.upload(imageBuffer, imageBuffer.length, uploadOptions);

      const azureUrl = blockBlobClient.url;
      logger.info(`Image uploaded to Azure: ${blobName}`);

      return {
        azureUrl,
        blobName,
        containerName: this.containerName,
        uploadedAt: new Date(),
      };

    } catch (error) {
      logger.error(`Error uploading image ${imageData.fileName} to Azure:`, error);
      throw error;
    }
  }

  async uploadImages(images, organizationId, projectId) {
    try {
      logger.info(`Uploading ${images.length} images to Azure for project ${projectId}`);
      
      const uploadResults = [];
      const batchSize = 5; // Upload in small batches to avoid overwhelming the service

      for (let i = 0; i < images.length; i += batchSize) {
        const batch = images.slice(i, i + batchSize);
        logger.info(`Uploading batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(images.length / batchSize)}`);

        const batchPromises = batch.map(async (imageData) => {
          try {
            const uploadResult = await this.uploadImageToAzure(imageData, organizationId, projectId);
            return {
              imageId: imageData.imageId,
              fileName: imageData.fileName,
              success: true,
              uploadResult,
            };
          } catch (error) {
            logger.error(`Failed to upload image ${imageData.fileName}:`, error);
            return {
              imageId: imageData.imageId,
              fileName: imageData.fileName,
              success: false,
              error: error.message,
            };
          }
        });

        const batchResults = await Promise.allSettled(batchPromises);
        
        batchResults.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            uploadResults.push(result.value);
          } else {
            uploadResults.push({
              imageId: batch[index]?.imageId || 'unknown',
              fileName: batch[index]?.fileName || 'unknown',
              success: false,
              error: result.reason?.message || 'Unknown upload error',
            });
          }
        });

        // Small delay between batches
        if (i + batchSize < images.length) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      const successCount = uploadResults.filter(r => r.success).length;
      const failureCount = uploadResults.length - successCount;

      logger.info(`Image upload completed: ${successCount} successful, ${failureCount} failed`);

      return {
        total: uploadResults.length,
        successful: successCount,
        failed: failureCount,
        results: uploadResults,
      };

    } catch (error) {
      logger.error('Error in batch image upload:', error);
      throw error;
    }
  }

  async updateImagesWithAzureUrls(images, uploadResults) {
    try {
      const updatedImages = images.map(image => {
        const uploadResult = uploadResults.results.find(r => r.imageId === image.imageId);
        
        if (uploadResult && uploadResult.success && uploadResult.uploadResult) {
          return {
            ...image,
            azureUrl: uploadResult.uploadResult.azureUrl,
            blobName: uploadResult.uploadResult.blobName,
            uploadedAt: uploadResult.uploadResult.uploadedAt,
            storageStatus: 'azure_uploaded',
          };
        } else {
          return {
            ...image,
            storageStatus: 'temp_only',
            uploadError: uploadResult?.error || 'Upload not attempted',
          };
        }
      });

      return updatedImages;
    } catch (error) {
      logger.error('Error updating images with Azure URLs:', error);
      throw error;
    }
  }

  async deleteImageFromAzure(blobName) {
    try {
      if (!this.blobServiceClient) {
        logger.warn('Azure Blob Storage not available for deletion');
        return false;
      }

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlobClient(blobName);

      const deleteResponse = await blobClient.deleteIfExists();
      
      if (deleteResponse.succeeded) {
        logger.info(`Successfully deleted blob: ${blobName}`);
        return true;
      } else {
        logger.warn(`Blob not found or already deleted: ${blobName}`);
        return false;
      }

    } catch (error) {
      logger.error(`Error deleting blob ${blobName}:`, error);
      return false;
    }
  }

  async cleanupProjectImages(organizationId, projectId) {
    try {
      if (!this.blobServiceClient) {
        logger.warn('Azure Blob Storage not available for cleanup');
        return { deleted: 0, errors: 0 };
      }

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const prefix = `${organizationId}/${projectId}/extracted-images/`;
      
      logger.info(`Cleaning up Azure images with prefix: ${prefix}`);

      let deleted = 0;
      let errors = 0;

      // List all blobs with the prefix
      for await (const blob of containerClient.listBlobsFlat({ prefix })) {
        try {
          const blobClient = containerClient.getBlobClient(blob.name);
          await blobClient.deleteIfExists();
          deleted++;
          logger.debug(`Deleted blob: ${blob.name}`);
        } catch (error) {
          errors++;
          logger.error(`Error deleting blob ${blob.name}:`, error);
        }
      }

      logger.info(`Azure cleanup completed: ${deleted} deleted, ${errors} errors`);
      return { deleted, errors };

    } catch (error) {
      logger.error('Error during Azure cleanup:', error);
      return { deleted: 0, errors: 1 };
    }
  }

  async getImageFromAzure(blobName) {
    try {
      if (!this.blobServiceClient) {
        throw new Error('Azure Blob Storage not available');
      }

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlobClient(blobName);

      const downloadResponse = await blobClient.download();
      const downloadedContent = await this.streamToBuffer(downloadResponse.readableStreamBody);

      return downloadedContent;

    } catch (error) {
      logger.error(`Error downloading blob ${blobName}:`, error);
      throw error;
    }
  }

  async streamToBuffer(readableStream) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      readableStream.on('data', chunk => chunks.push(chunk));
      readableStream.on('end', () => resolve(Buffer.concat(chunks)));
      readableStream.on('error', reject);
    });
  }

  generateImageUrl(organizationId, projectId, credit, imageId, fileName) {
    if (!this.accountName) {
      return null;
    }

    const blobName = `${organizationId}/${projectId}/extracted-images/${credit}/${imageId}_${fileName}`;
    return `https://${this.accountName}.blob.core.windows.net/${this.containerName}/${blobName}`;
  }

  async getStorageStats(organizationId, projectId) {
    try {
      if (!this.blobServiceClient) {
        return { azureStats: null, error: 'Azure Blob Storage not available' };
      }

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const prefix = `${organizationId}/${projectId}/extracted-images/`;

      let count = 0;
      let totalSize = 0;

      for await (const blob of containerClient.listBlobsFlat({ prefix })) {
        count++;
        totalSize += blob.properties.contentLength || 0;
      }

      return {
        azureStats: {
          imageCount: count,
          totalSize,
          averageSize: count > 0 ? totalSize / count : 0,
          prefix,
        },
      };

    } catch (error) {
      logger.error('Error getting Azure storage stats:', error);
      return { azureStats: null, error: error.message };
    }
  }
}

module.exports = ImageStorageService;