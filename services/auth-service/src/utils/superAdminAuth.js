const crypto = require("crypto");

class SuperAdminAuth {
  constructor(secret) {
    this.secret = secret || process.env.SUPER_ADMIN_SECRET;
    if (!this.secret) {
      throw new Error("SUPER_ADMIN_SECRET is required");
    }
  }

  generateHeaders(method, url, body = {}) {
    const secretKey = crypto.randomBytes(16).toString("hex");
    const bodyString = JSON.stringify(body);

    const signature = crypto
      .createHmac("sha256", this.secret)
      .update(secretKey + method + url + bodyString)
      .digest("hex");

    return {
      "X-Super-Admin-Key": secretKey,
      "X-Request-Signature": signature,
    };
  }

  generateCurlCommand(baseUrl, token, method, endpoint, body = {}) {
    const headers = this.generateHeaders(method, endpoint, body);

    let curlCommand = `curl -X ${method} "${baseUrl}${endpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${token}" \\
  -H "X-Super-Admin-Key: ${headers["X-Super-Admin-Key"]}" \\
  -H "X-Request-Signature: ${headers["X-Request-Signature"]}"`;

    if (method !== "GET" && Object.keys(body).length > 0) {
      curlCommand += ` \\
  -d '${JSON.stringify(body)}'`;
    }

    return curlCommand;
  }
}

module.exports = SuperAdminAuth;
