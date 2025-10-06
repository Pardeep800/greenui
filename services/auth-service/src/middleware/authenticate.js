const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { AuthenticationError } = require("@leed-ai/errors");

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AuthenticationError("Access token is required");
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      if (decoded.type !== "access") {
        throw new AuthenticationError("Invalid token type");
      }

      const user = await User.findOne({ userId: decoded.userId });

      if (!user) {
        throw new AuthenticationError("User not found");
      }

      if (!user.isActive) {
        throw new AuthenticationError("Account is deactivated");
      }

      req.user = user;
      next();
    } catch (jwtError) {
      if (jwtError.name === "TokenExpiredError") {
        throw new AuthenticationError("Token expired");
      } else if (jwtError.name === "JsonWebTokenError") {
        throw new AuthenticationError("Invalid token");
      }
      throw jwtError;
    }
  } catch (error) {
    next(error);
  }
};

module.exports = authenticate;
