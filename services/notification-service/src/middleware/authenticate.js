const axios = require("axios");
const { AuthenticationError } = require("@leed-ai/errors");

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AuthenticationError("Access token is required");
    }

    const token = authHeader.substring(7);

    const authServiceUrl =
      process.env.AUTH_SERVICE_URL || "http://auth-service:3001";

    try {
      const response = await axios.post(
        `${authServiceUrl}/verify-token`,
        {
          token,
        },
        {
          timeout: 5000,
        }
      );

      if (!response.data.success) {
        throw new AuthenticationError("Token verification failed");
      }

      req.user = response.data.data.user;
      req.token = token;
      next();
    } catch (axiosError) {
      if (axiosError.response?.data?.error) {
        throw new AuthenticationError(axiosError.response.data.error.message);
      } else if (axiosError.code === "ECONNREFUSED") {
        throw new AuthenticationError("Authentication service unavailable");
      }
      throw new AuthenticationError("Token verification failed");
    }
  } catch (error) {
    next(error);
  }
};

module.exports = authenticate;
