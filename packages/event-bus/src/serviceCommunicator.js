const axios = require("axios");

class ServiceCommunicator {
  constructor(options = {}) {
    this.baseConfig = {
      timeout: options.timeout || 30000,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    };

    this.serviceUrls = {
      "auth-service":
        process.env.AUTH_SERVICE_URL || "http://auth-service:3001",
      "project-service":
        process.env.PROJECT_SERVICE_URL || "http://project-service:3003",
      "document-service":
        process.env.DOCUMENT_SERVICE_URL || "http://document-service:3004",
      "notification-service":
        process.env.NOTIFICATION_SERVICE_URL ||
        "http://notification-service:3005",
      "audit-service":
        process.env.AUDIT_SERVICE_URL || "http://audit-service:3007",
      "config-service":
        process.env.CONFIG_SERVICE_URL || "http://config-service:3008",
      ...options.customUrls,
    };

    this.client = axios.create(this.baseConfig);
  }

  async request({
    service,
    endpoint,
    method = "GET",
    payload,
    headers = {},
    token,
    params,
    timeout,
  }) {
    try {
      if (!this.serviceUrls[service]) {
        throw new Error(
          `Unknown service: ${service}. Available services: ${Object.keys(this.serviceUrls).join(", ")}`
        );
      }

      const baseUrl = this.serviceUrls[service];
      const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : "/" + endpoint}`;

      const requestHeaders = { ...headers };

      if (token) {
        requestHeaders.Authorization = `Bearer ${token}`;
      }

      if (!requestHeaders["x-correlation-id"]) {
        requestHeaders["x-correlation-id"] = this.generateCorrelationId();
      }

      const config = {
        method: method.toUpperCase(),
        url,
        headers: requestHeaders,
        timeout: timeout || this.baseConfig.timeout,
      };

      if (["POST", "PUT", "PATCH"].includes(config.method) && payload) {
        config.data = payload;
      }

      if (params) {
        config.params = params;
      }

      const response = await this.client(config);

      return {
        success: true,
        data: response.data,
        status: response.status,
        headers: response.headers,
      };
    } catch (error) {
      return this.handleError(error, service, endpoint);
    }
  }

  async get({ service, endpoint, token, params, headers, timeout }) {
    return this.request({
      service,
      endpoint,
      method: "GET",
      token,
      params,
      headers,
      timeout,
    });
  }

  async post({ service, endpoint, payload, token, headers, timeout }) {
    return this.request({
      service,
      endpoint,
      method: "POST",
      payload,
      token,
      headers,
      timeout,
    });
  }

  async put({ service, endpoint, payload, token, headers, timeout }) {
    return this.request({
      service,
      endpoint,
      method: "PUT",
      payload,
      token,
      headers,
      timeout,
    });
  }

  async delete({ service, endpoint, token, headers, timeout }) {
    return this.request({
      service,
      endpoint,
      method: "DELETE",
      token,
      headers,
      timeout,
    });
  }

  async getUserData(token, userId = null) {
    const endpoint = userId ? `/users/${userId}` : "/users/me";
    return this.get({
      service: "auth-service",
      endpoint,
      token,
    });
  }

  async verifyToken(token) {
    return this.post({
      service: "auth-service",
      endpoint: "/verify-token",
      payload: { token },
    });
  }

  handleError(error, service, endpoint) {
    const errorResponse = {
      success: false,
      error: {
        message: "Service communication failed",
        service,
        endpoint,
        code: "SERVICE_COMMUNICATION_ERROR",
      },
    };

    if (error.response) {
      errorResponse.error = {
        ...errorResponse.error,
        message:
          error.response.data?.error?.message ||
          error.response.data?.message ||
          "Service error",
        status: error.response.status,
        code: error.response.data?.error?.code || "SERVICE_ERROR",
        details: error.response.data,
      };
    } else if (error.request) {
      errorResponse.error = {
        ...errorResponse.error,
        message: `Service ${service} is not responding`,
        code: "SERVICE_UNAVAILABLE",
      };
    } else {
      errorResponse.error = {
        ...errorResponse.error,
        message: error.message,
        code: "REQUEST_SETUP_ERROR",
      };
    }

    return errorResponse;
  }

  generateCorrelationId() {
    const { v4: uuidv4 } = require("uuid");
    return uuidv4();
  }

  async healthCheck(service) {
    return this.get({
      service,
      endpoint: "/health",
      timeout: 5000,
    });
  }

  async getServicesStatus() {
    const services = Object.keys(this.serviceUrls);
    const statusPromises = services.map(async (service) => {
      try {
        const result = await this.healthCheck(service);
        return {
          service,
          status: result.success ? "healthy" : "unhealthy",
          url: this.serviceUrls[service],
          response: result,
        };
      } catch (error) {
        return {
          service,
          status: "unhealthy",
          url: this.serviceUrls[service],
          error: error.message,
        };
      }
    });

    const results = await Promise.allSettled(statusPromises);
    return results.map(
      (result) => result.value || { status: "error", error: result.reason }
    );
  }
}

const serviceCommunicator = new ServiceCommunicator();

module.exports = {
  ServiceCommunicator,
  serviceCommunicator,
};
