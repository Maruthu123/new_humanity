import dotenv from "dotenv";
import { SignOptions } from "jsonwebtoken";

dotenv.config();

/**
 * Ensure required environment variables exist
 */
function required(name: string, value?: string): string {
  if (!value) {
    throw new Error(`❌ Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  /** Server */
  port: Number(process.env.PORT) || 3001,
  nodeEnv: process.env.NODE_ENV || "development",

  /** Frontend */
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",

  /** JWT */
  jwt: {
    secret: required("JWT_SECRET", process.env.JWT_SECRET),

    // ⭐ Correct TypeScript type for jsonwebtoken
    expiresIn: (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"],
  },

  /** Email (Nodemailer) */
  email: {
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
  },

  /** Twilio SMS */
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || "",
    authToken: process.env.TWILIO_AUTH_TOKEN || "",
    phoneNumber: process.env.TWILIO_PHONE_NUMBER || "",
  },

  /** Encryption key (must be 32 chars for AES-256) */
  encryptionKey: (() => {
    const key = required("ENCRYPTION_KEY", process.env.ENCRYPTION_KEY);

    if (key.length !== 32) {
      throw new Error("❌ ENCRYPTION_KEY must be exactly 32 characters long");
    }

    return key;
  })(),
};
