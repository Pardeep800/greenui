const multer = require("multer");
const { CustomError } = require("@leed-ai/errors");

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/webp",
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new CustomError("Invalid file type. Only image files are allowed.", 400),
      false
    );
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: fileFilter,
});

const uploadProfilePhoto = upload.single("profilePhoto");

const handleUploadErrors = (req, res, next) => {
  uploadProfilePhoto(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return next(
          new CustomError(
            "File size too large. Maximum allowed size is 5MB.",
            400
          )
        );
      }
      if (error.code === "LIMIT_UNEXPECTED_FILE") {
        return next(
          new CustomError(
            "Unexpected field name. Use 'profilePhoto' as field name.",
            400
          )
        );
      }
      return next(new CustomError("File upload error.", 400));
    }

    if (error) {
      return next(error);
    }

    next();
  });
};

module.exports = {
  uploadProfilePhoto: handleUploadErrors,
};
