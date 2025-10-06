const crypto = require("crypto");

// Generate random string
const generateRandomString = (length = 32) => {
  return crypto.randomBytes(length).toString("hex");
};

// Generate UUID v4
const generateUUID = () => {
  return crypto.randomUUID();
};

const generateTempPassword = () => {
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const numbers = "0123456789";
  const specialChars = "@#$%&*!";

  const getRandomChar = (str) => str[Math.floor(Math.random() * str.length)];

  const randomPart =
    getRandomChar(uppercase) +
    getRandomChar(numbers) +
    getRandomChar(specialChars) +
    getRandomChar(uppercase + numbers + specialChars) +
    getRandomChar(uppercase + numbers + specialChars);

  return `temp_${randomPart}`;
};

// Sleep function
const sleep = (ms) => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

// Deep clone object
const deepClone = (obj) => {
  if (obj === null || typeof obj !== "object") return obj;
  if (obj instanceof Date) return new Date(obj);
  if (obj instanceof Array) return obj.map((item) => deepClone(item));
  if (typeof obj === "object") {
    const clonedObj = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        clonedObj[key] = deepClone(obj[key]);
      }
    }
    return clonedObj;
  }
};

// Remove empty values from object
const removeEmpty = (obj) => {
  const cleaned = {};

  for (const key in obj) {
    const value = obj[key];

    if (value !== null && value !== undefined && value !== "") {
      if (typeof value === "object" && !Array.isArray(value)) {
        const nestedCleaned = removeEmpty(value);
        if (Object.keys(nestedCleaned).length > 0) {
          cleaned[key] = nestedCleaned;
        }
      } else if (Array.isArray(value) && value.length > 0) {
        cleaned[key] = value;
      } else if (typeof value !== "object") {
        cleaned[key] = value;
      }
    }
  }

  return cleaned;
};

// Capitalize first letter
const capitalize = (str) => {
  if (!str || typeof str !== "string") return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
};

// Convert to slug
const slugify = (str) => {
  if (!str || typeof str !== "string") return "";

  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

// Parse pagination parameters
const parsePaginationParams = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));
  const skip = (page - 1) * limit;

  return { page, limit, skip };
};

// Build sort object from query
const parseSortParams = (query) => {
  if (!query.sort) return { createdAt: -1 };

  const sortParams = {};
  const sortFields = query.sort.split(",");

  sortFields.forEach((field) => {
    if (field.startsWith("-")) {
      sortParams[field.substring(1)] = -1;
    } else {
      sortParams[field] = 1;
    }
  });

  return sortParams;
};

// Format file size
const formatFileSize = (bytes) => {
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

// Validate email format
const isValidEmail = (email) => {
  const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
  return emailRegex.test(email);
};

// Validate phone format
const isValidPhone = (phone) => {
  const phoneRegex = /^[\+]?[1-9][\d]{0,15}$/;
  return phoneRegex.test(phone);
};

// Validate URL format
const isValidUrl = (url) => {
  const urlRegex =
    /^https?:\/\/(?:[-\w.])+(?:\:[0-9]+)?(?:\/(?:[\w\/_.])*(?:\?(?:[\w&=%.])*)?(?:\#(?:[\w.])*)?)?$/;
  return urlRegex.test(url);
};

// Retry function with exponential backoff
const retry = async (fn, retries = 3, delay = 1000) => {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;

    await sleep(delay);
    return retry(fn, retries - 1, delay * 2);
  }
};

// Create success response
const createSuccessResponse = (data, message = "Success") => {
  return {
    success: true,
    message,
    data,
    timestamp: new Date().toISOString(),
  };
};

// Create error response
const createErrorResponse = (message, code = "ERROR", statusCode = 500) => {
  return {
    success: false,
    error: {
      message,
      code,
      statusCode,
    },
    timestamp: new Date().toISOString(),
  };
};

// Mask sensitive data
const maskSensitiveData = (data, fields = ["password", "token", "secret"]) => {
  const masked = deepClone(data);

  const maskValue = (obj) => {
    if (typeof obj !== "object" || obj === null) return obj;

    for (const key in obj) {
      if (
        fields.some((field) => key.toLowerCase().includes(field.toLowerCase()))
      ) {
        obj[key] = "***masked***";
      } else if (typeof obj[key] === "object") {
        maskValue(obj[key]);
      }
    }

    return obj;
  };

  return maskValue(masked);
};

module.exports = {
  generateRandomString,
  generateUUID,
  sleep,
  deepClone,
  removeEmpty,
  capitalize,
  slugify,
  parsePaginationParams,
  parseSortParams,
  formatFileSize,
  isValidEmail,
  isValidPhone,
  isValidUrl,
  retry,
  createSuccessResponse,
  createErrorResponse,
  maskSensitiveData,
  generateTempPassword,
};
