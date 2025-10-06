/**
 * Azure Communication Services (ACS) Email Sender
 *
 * - Uses @azure/communication-email to send emails (with optional attachments)
 * - Reads configuration from env: ACS_CONNECTION_STRING, ACS_SENDER_EMAIL
 * - Aggressive, structured logs without leaking secrets
 * - Provides actionable hints for common ACS errors like "Denied by the resource provider"
 *
 * Env:
 *   - ACS_CONNECTION_STRING: ACS resource connection string (Email enabled)
 *   - ACS_SENDER_EMAIL: Verified sender email on your ACS Email domain
 */
const { EmailClient } = require("@azure/communication-email");
const fs = require("fs");
const path = require("path");

class AcsEmailService {
  constructor(options = {}) {
    this.connectionString = options.connectionString || process.env.ACS_CONNECTION_STRING;
    this.senderEmail = options.senderEmail || process.env.ACS_SENDER_EMAIL;

    if (!this.connectionString) {
      throw new Error("ACS_CONNECTION_STRING is required");
    }
    if (!this.senderEmail) {
      throw new Error("ACS_SENDER_EMAIL is required");
    }

    this.client = new EmailClient(this.connectionString);

    const masked = this.maskAcsInfo(this.connectionString, this.senderEmail);
    console.info("[ACS] Initialized EmailClient", masked);
  }

  /**
   * Send an email via ACS
   * @param {Object} input
   * @param {Array<{address: string, displayName?: string}>|string[]} input.to
   * @param {Array<{address: string, displayName?: string}>|string[]} [input.cc]
   * @param {Array<{address: string, displayName?: string}>|string[]} [input.bcc]
   * @param {string} input.subject
   * @param {string} [input.text]
   * @param {string} [input.html]
   * @param {Array<{name: string, contentType: string, contentBase64: string}>} [input.attachments]
   * @param {string[]} [input.attachmentFilePaths] - convenience: file paths to read as base64
   * @param {Array<{email: string, displayName?: string}>} [input.replyTo]
   * @returns {Promise<{success: boolean, operationId?: string, status?: string, error?: string}>}
   */
  async send(input) {
    const startedAt = Date.now();
    try {
      const msg = await this.buildMessage(input);

      console.info("[ACS] Sending email", {
        toCount: msg.recipients?.to?.length || 0,
        ccCount: msg.recipients?.cc?.length || 0,
        bccCount: msg.recipients?.bcc?.length || 0,
        hasHtml: !!msg.content?.html,
        hasText: !!msg.content?.plainText,
        attachments: msg.attachments?.map((a) => a.name) || [],
      });

      const poller = await this.client.beginSend(msg);
      const response = await poller.pollUntilDone();

      if (!response || (response.status && response.status !== "Succeeded")) {
        throw new Error(
          `ACS send did not succeed${response?.status ? ` (status: ${response.status})` : ""}`
        );
      }

      console.info("[ACS] Email sent", {
        status: response.status,
        operationId: response.id || response.messageId || response.operationId || null,
        elapsedMs: Date.now() - startedAt,
      });

      return {
        success: true,
        status: response.status,
        operationId: response.id || response.messageId || response.operationId || undefined,
      };
    } catch (error) {
      const hint = this.getAcsErrorHint(error);
      const masked = this.maskAcsInfo(this.connectionString, this.senderEmail);
      console.warn("[ACS] Send failed", {
        error: error?.message,
        statusCode: error?.statusCode,
        ...masked,
        hint,
        elapsedMs: Date.now() - startedAt,
      });
      return { success: false, error: error?.message, status: error?.statusCode };
    }
  }

  /**
   * Build ACS message from inputs (supports file path attachments)
   */
  async buildMessage(input) {
    if (!input) throw new Error("send input is required");

    const normalizeRecipients = (list) => {
      if (!list) return undefined;
      return list.map((r) => {
        if (typeof r === "string") {
          return { address: r };
        }
        return { address: r.address || r.email, displayName: r.displayName || r.name || "" };
      });
    };

    const toList = normalizeRecipients(input.to);
    if (!toList || toList.length === 0) {
      throw new Error('At least one recipient in "to" is required');
    }

    const ccList = normalizeRecipients(input.cc);
    const bccList = normalizeRecipients(input.bcc);

    const content = {
      subject: input.subject || "(no subject)",
      plainText: input.text,
      html: input.html,
    };

    const attachments = [];
    if (Array.isArray(input.attachments)) {
      for (const a of input.attachments) {
        if (!a?.name || !a?.contentType || !a?.contentBase64) {
          console.warn(
            "[ACS] Skipping malformed attachment (requires name, contentType, contentBase64)"
          );
          continue;
        }
        attachments.push({
          name: a.name,
          contentType: a.contentType,
          contentInBase64: a.contentBase64,
        });
      }
    }

    if (Array.isArray(input.attachmentFilePaths)) {
      for (const filePath of input.attachmentFilePaths) {
        try {
          const full = path.resolve(filePath);
          const contentBase64 = fs.readFileSync(full, "base64");
          attachments.push({
            name: path.basename(full),
            contentType: this.detectMimeByExt(path.extname(full)),
            contentInBase64: contentBase64,
          });
        } catch (e) {
          console.warn("[ACS] Failed reading attachment file; skipping", { filePath, error: e?.message });
        }
      }
    }

    const message = {
      senderAddress: this.senderEmail,
      content,
      recipients: {
        to: toList,
        ...(ccList && ccList.length ? { cc: ccList } : {}),
        ...(bccList && bccList.length ? { bcc: bccList } : {}),
      },
      ...(attachments.length ? { attachments } : {}),
    };

    if (Array.isArray(input.replyTo) && input.replyTo.length) {
      message.replyTo = input.replyTo.map((r) => ({
        address: r.email || r.address,
        displayName: r.displayName || r.name || "",
      }));
    }

    return message;
  }

  detectMimeByExt(ext) {
    const e = (ext || "").toLowerCase();
    if (e === ".txt") return "text/plain";
    if (e === ".html" || e === ".htm") return "text/html";
    if (e === ".pdf") return "application/pdf";
    if (e === ".png") return "image/png";
    if (e === ".jpg" || e === ".jpeg") return "image/jpeg";
    if (e === ".csv") return "text/csv";
    if (e === ".json") return "application/json";
    return "application/octet-stream";
  }

  maskAcsInfo(connectionString, senderEmail) {
    try {
      let endpointHost = undefined;
      if (connectionString && typeof connectionString === "string") {
        const parts = connectionString.split(";").map((p) => p.trim());
        const endpointPart = parts.find((p) => p.toLowerCase().startsWith("endpoint="));
        if (endpointPart) {
          const endpointValue = endpointPart.split("=")[1];
          try {
            const url = new URL(endpointValue);
            endpointHost = url.host;
          } catch (_) {
            endpointHost = endpointValue.replace("endpoint=", "");
          }
        }
      }
      let domain = undefined;
      if (senderEmail && typeof senderEmail === "string" && senderEmail.includes("@")) {
        domain = senderEmail.split("@")[1];
      }
      return { acsEndpoint: endpointHost, acsSenderDomain: domain };
    } catch (_) {
      return {};
    }
  }

  getAcsErrorHint(error) {
    const message = (error && (error.message || String(error))) || "";
    const status = error && error.statusCode;
    if (/denied by the resource provider/i.test(message)) {
      return [
        "Enable Email on the ACS resource",
        "Verify domain and create a Verified Sender; use it in ACS_SENDER_EMAIL",
        "Ensure the resource/region supports ACS Email and is in production (not sandbox)",
        "Use a connection string from the same ACS resource where Email is configured",
      ].join(" | ");
    }
    if (status === 403) return "Forbidden: validate ACS key permissions and resource state";
    if (status === 401) return "Unauthorized: the ACS connection string may be invalid or revoked";
    return "Review ACS Email setup (domain/sender verification, resource state) and connection string";
  }
}

module.exports = { AcsEmailService };


