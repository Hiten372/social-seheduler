import crypto from "node:crypto";

const encodedKey = process.env.TOKEN_ENCRYPTION_KEY?.trim();
if (!encodedKey) {
  throw new Error("TOKEN_ENCRYPTION_KEY is missing. Set it in the server environment before starting.");
}

const key = Buffer.from(encodedKey, "base64");
if (key.length !== 32) {
  throw new Error("TOKEN_ENCRYPTION_KEY must be a Base64-encoded 32-byte key.");
}

export const encryptToken = (token: string) => {
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    key,
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
};

export const decryptToken = (value: string) => {
  const [iv, tag, encrypted] = value.split(":");

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64")
  );

  decipher.setAuthTag(Buffer.from(tag, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64")),
    decipher.final(),
  ]).toString("utf8");
};
