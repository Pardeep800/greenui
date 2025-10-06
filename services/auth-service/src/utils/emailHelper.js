const axios = require("axios");

class EmailHelper {
  constructor() {
    this.notificationServiceUrl =
      process.env.NOTIFICATION_SERVICE_URL ||
      "http://notification-service:3005";
  }

  async sendWelcomeEmail(user) {
    try {
      const response = await axios.post(`${this.notificationServiceUrl}/send`, {
        to: {
          email: user.email,
          name: user.fullName,
          userId: user._id,
        },
        template: "welcome",
        data: {
          fullName: user.fullName,
          email: user.email,
          loginUrl: `${process.env.FRONTEND_URL}/login`,
        },
        category: "auth",
        tags: ["welcome", "new-user"],
      });

      return response.data;
    } catch (error) {
      console.error("Failed to send welcome email:", error.message);
    }
  }

  async sendPasswordResetEmail(user, resetToken) {
    try {
      const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

      const response = await axios.post(`${this.notificationServiceUrl}/send`, {
        to: user.email,
        template: "password-reset",
        data: {
          fullName: user.fullName,
          resetUrl,
          expiryHours: 24,
        },
        category: "auth",
        tags: ["password-reset"],
        priority: "high",
      });

      return response.data;
    } catch (error) {
      console.error("Failed to send password reset email:", error.message);
      throw error;
    }
  }
}

module.exports = new EmailHelper();
