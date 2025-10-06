const winston = require("winston");
const DailyRotateFile = require("winston-daily-rotate-file");

const { combine, timestamp, errors, json, printf, colorize } = winston.format;

// Safe JSON stringify function to handle circular references
const safeStringify = (obj) => {
  const seen = new WeakSet();
  return JSON.stringify(
    obj,
    (key, val) => {
      if (val != null && typeof val === "object") {
        if (seen.has(val)) return "[Circular]";
        seen.add(val);
      }
      return val;
    },
    2
  );
};

// Custom format for console logging
const consoleFormat = printf(
  ({ level, message, timestamp, service, ...meta }) => {
    const metaStr = Object.keys(meta).length ? safeStringify(meta) : "";
    return `${timestamp} [${service || "APP"}] ${level}: ${message} ${metaStr}`;
  }
);

class Logger {
  constructor(serviceName = "unknown") {
    this.serviceName = serviceName;
    this.logger = this.createLogger();
  }

  createLogger() {
    const transports = [];

    // Console transport
    if (process.env.NODE_ENV !== "production") {
      transports.push(
        new winston.transports.Console({
          format: combine(colorize(), timestamp(), consoleFormat),
        })
      );
    }

    // File transport for errors
    transports.push(
      new DailyRotateFile({
        filename: `logs/${this.serviceName}-error-%DATE%.log`,
        datePattern: "YYYY-MM-DD",
        level: "error",
        maxSize: "2m",
        maxFiles: "1d",
        format: combine(timestamp(), errors({ stack: true }), json()),
      })
    );

    // File transport for all logs
    transports.push(
      new DailyRotateFile({
        filename: `logs/${this.serviceName}-%DATE%.log`,
        datePattern: "YYYY-MM-DD",
        maxSize: "2m",
        maxFiles: "1d",
        format: combine(timestamp(), errors({ stack: true }), json()),
      })
    );

    return winston.createLogger({
      level: process.env.LOG_LEVEL || "info",
      format: combine(
        timestamp(),
        errors({ stack: true }),
        winston.format.metadata(),
        winston.format.splat(),
        winston.format.simple()
      ),
      defaultMeta: { service: this.serviceName },
      transports,
      exitOnError: false,
    });
  }

  info(message, meta = {}) {
    this.logger.info(message, meta);
  }

  error(message, meta = {}) {
    this.logger.error(message, meta);
  }

  warn(message, meta = {}) {
    this.logger.warn(message, meta);
  }

  debug(message, meta = {}) {
    this.logger.debug(message, meta);
  }

  http(message, meta = {}) {
    this.logger.http(message, meta);
  }
}

module.exports = Logger;
