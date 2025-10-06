const Logger = require("@leed-ai/logger");
const {
  CustomError,
  NotFoundError,
  ValidationError,
} = require("@leed-ai/errors");
const logoService = require("../services/logoService");
const Organization = require("../models/Organization");

const logger = new Logger("auth-service-logo-controller");

class LogoController {
  async uploadLogo(req, res, next) {
    try {
      const { organizationId } = req.params;
      const { logoType = "primary" } = req.body;
      const file = req.file;

      if (!file) {
        throw new ValidationError("Logo file is required");
      }

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      if (
        !req.user.hasPermission("manage_company_profile") &&
        !req.user.isCompanyAdmin &&
        organization.adminUserId.toString() !== req.user._id.toString()
      ) {
        throw new CustomError("Insufficient permissions to upload logo", 403);
      }

      const logoInfo = await logoService.uploadLogo(
        organizationId,
        file,
        logoType
      );

      const logoField =
        logoType === "primary" ? "primaryLogo" : "secondaryLogo";
      organization[logoField] = {
        url: logoInfo.url,
        filename: logoInfo.filename,
        size: logoInfo.size,
        mimeType: logoInfo.mimeType,
        uploadedAt: new Date(),
        uploadedBy: req.user._id,
      };

      await organization.save();

      logger.info("Logo uploaded successfully", {
        organizationId,
        logoType,
        filename: logoInfo.filename,
        userId: req.user._id,
      });

      res.json({
        success: true,
        message: "Logo uploaded successfully",
        data: {
          logo: {
            type: logoType,
            url: logoInfo.url,
            filename: logoInfo.filename,
            size: logoInfo.size,
            uploadedAt: organization[logoField].uploadedAt,
          },
        },
      });
    } catch (error) {
      logger.error("Logo upload failed:", error);
      next(error);
    }
  }

  async getLogo(req, res, next) {
    try {
      const { organizationId } = req.params;
      const { type = "primary" } = req.query;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      const logoField = type === "primary" ? "primaryLogo" : "secondaryLogo";
      const logo = organization[logoField];

      if (!logo) {
        throw new NotFoundError("Logo not found");
      }

      res.json({
        success: true,
        data: {
          logo: {
            type,
            url: logo.url,
            filename: logo.filename,
            size: logo.size,
            uploadedAt: logo.uploadedAt,
          },
        },
      });
    } catch (error) {
      logger.error("Get logo failed:", error);
      next(error);
    }
  }

  async deleteLogo(req, res, next) {
    try {
      const { organizationId } = req.params;
      const { type = "primary" } = req.body;

      const organization = await Organization.findOne({
        $or: [{ organizationId }],
      });

      if (!organization) {
        throw new NotFoundError("Organization not found");
      }

      if (
        !req.user.hasPermission("manage_company_profile") &&
        !req.user.isCompanyAdmin &&
        organization.adminUserId.toString() !== req.user._id.toString()
      ) {
        throw new CustomError("Insufficient permissions to delete logo", 403);
      }

      const logoField = type === "primary" ? "primaryLogo" : "secondaryLogo";
      const logo = organization[logoField];

      if (!logo) {
        throw new NotFoundError("Logo not found");
      }

      await logoService.deleteLogo(organizationId, logo.filename);

      organization[logoField] = undefined;
      await organization.save();

      logger.info("Logo deleted successfully", {
        organizationId,
        logoType: type,
        filename: logo.filename,
        userId: req.user._id,
      });

      res.json({
        success: true,
        message: "Logo deleted successfully",
      });
    } catch (error) {
      logger.error("Logo deletion failed:", error);
      next(error);
    }
  }
}

module.exports = new LogoController();
