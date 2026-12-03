import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const privateKey = fs.readFileSync(
  path.join(process.cwd(), "keys/private.key"),
  "utf8",
);

const publicKey = fs.readFileSync(
  path.join(process.cwd(), "keys/public.key"),
  "utf8",
);

// Generate Access Token
export const generateAccessToken = (payload) => {
  const jti = crypto.randomUUID();

  const token = jwt.sign({ ...payload, jti }, privateKey, {
    algorithm: "RS256",
    expiresIn: "15m",
  });

  return { token, jti };
};
// Verify Access Token
export const verifyAccessToken = (token) => {
  return jwt.verify(token, publicKey, {
    algorithms: ["RS256"],
  });
};
// Generate Refresh Token
export const generateRefreshToken = (payload) => {
  const jti = crypto.randomUUID();

  const token = jwt.sign({ ...payload, jti }, privateKey, {
    algorithm: "RS256",
    expiresIn: "7d",
  });

  return { token, jti };
};
// Verify Refresh Token
export const verifyRefreshToken = (token) => {
  return jwt.verify(token, publicKey, {
    algorithms: ["RS256"],
  });
};
