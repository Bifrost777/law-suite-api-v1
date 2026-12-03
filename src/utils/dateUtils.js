export const getExpiresInDays = (expiresAt) => {
  if (!expiresAt) {
    return null;
  }
  const now = new Date();
  const expiry = new Date(expiresAt);
  return Math.max(
    Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
    0,
  );
};

export const parseBoolean = (value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }
  return false;
};