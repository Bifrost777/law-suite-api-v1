import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

/**
 * Get the encryption key from environment variables.
 * Falls back to JWT_SECRET if ENCRYPTION_KEY is not set.
 * @returns {Buffer} 32-byte key
 */
const getEncryptionKey = () => {
  const key = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!key) {
    throw new Error(
      "ENCRYPTION_KEY or JWT_SECRET must be set in environment variables for credential encryption.",
    );
  }
  // Derive a consistent 32-byte key using SHA-256 hash
  return crypto.createHash("sha256").update(key).digest();
};

/**
 * Encrypt a plaintext string using AES-256-GCM.
 * Returns a combined string: iv:authTag:ciphertext (all hex encoded)
 *
 * @param {string} plaintext - The text to encrypt
 * @returns {string} Encrypted string in format iv:authTag:ciphertext
 */
export const encrypt = (plaintext) => {
  if (!plaintext) return plaintext;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
};

/**
 * Decrypt an AES-256-GCM encrypted string.
 *
 * @param {string} encryptedText - Encrypted string in format iv:authTag:ciphertext
 * @returns {string} Decrypted plaintext
 */
export const decrypt = (encryptedText) => {
  if (!encryptedText) return encryptedText;

  const key = getEncryptionKey();
  const parts = encryptedText.split(":");

  if (parts.length !== 3) {
    throw new Error("Invalid encrypted text format. Expected iv:authTag:ciphertext");
  }

  const [ivHex, authTagHex, ciphertext] = parts;

  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
};
