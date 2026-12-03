/**
 * slug generate
 */

export const slugBuilder = (str) => {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-") // convert spaces + underscores → hyphen
    .replace(/[^a-z0-9-]+/g, "") // allow only alphanumeric + hyphen
    .replace(/-+/g, "-") // collapse multiple hyphens
    .replace(/^-+|-+$/g, ""); // trim hyphens
};

/**
 * Normalize a  string  for consistent storage/comparison
 * @param {string} input
 * @returns {string}
 */

export const normalize = (input) => {
  if (typeof input !== "string") {
    throw new TypeError("Input must be a string");
  }
  return input
    .trim() // remove leading/trailing spaces
    .replace(/\s+/g, " "); // collapse multiple spaces into one
};

