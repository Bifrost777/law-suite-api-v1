/**
 * Default file extension categories matching UI specifications:
 * - Office: doc, docx, ppt, pptx, xls, xlsx, csv
 * - Pdf: pdf
 * - Image: png, jpg, jpge, gif, bmp, tiff, tif, svg, webp, ico, heif, heic, avif, apng, jfif, pjpeg, pjp, svgz, wmf, emf, djv, djvu, eps, ps, ai, indd, idml, psd, tga, dds
 * - Text: txt
 * - Audio: 3gp, aa, aac, aax, act, aiff, alac, amr, ape, au, awb, dss, dvf, flac, gsm, iklx, ivs, m4a, m4b, m4p, mmf, mp3, mpc, msv, nmf, ogg, oga, mogg, opus, org, ra, rm, raw, rf64, sln, tta, voc, vox, wav, wma, wv
 * - Video: webm, flv, vob, ogv, ogg, drc, avi, mts, m2ts, wmv, yuv, viv, mp4, m4p, 3pg, f4v, f4a
 * - Other: zip
 */

export const DEFAULT_EXTENSION_CATEGORIES = [
  {
    type: "Office",
    extensions: ["doc", "docx", "ppt", "pptx", "xls", "xlsx", "csv"],
  },
  {
    type: "Pdf",
    extensions: ["pdf"],
  },
  {
    type: "Image",
    extensions: [
      "png",
      "jpg",
      "jpeg",
      "jpge",
      "gif",
      "bmp",
      "tiff",
      "tif",
      "svg",
      "webp",
      "ico",
      "heif",
      "heic",
      "avif",
      "apng",
      "jfif",
      "pjpeg",
      "pjp",
      "svgz",
      "wmf",
      "emf",
      "djv",
      "djvu",
      "eps",
      "ps",
      "ai",
      "indd",
      "idml",
      "psd",
      "tga",
      "dds",
    ],
  },
  {
    type: "Text",
    extensions: ["txt"],
  },
  {
    type: "Audio",
    extensions: [
      "3gp",
      "aa",
      "aac",
      "aax",
      "act",
      "aiff",
      "alac",
      "amr",
      "ape",
      "au",
      "awb",
      "dss",
      "dvf",
      "flac",
      "gsm",
      "iklx",
      "ivs",
      "m4a",
      "m4b",
      "m4p",
      "mmf",
      "mp3",
      "mpc",
      "msv",
      "nmf",
      "ogg",
      "oga",
      "mogg",
      "opus",
      "org",
      "ra",
      "rm",
      "raw",
      "rf64",
      "sln",
      "tta",
      "voc",
      "vox",
      "wav",
      "wma",
      "wv",
    ],
  },
  {
    type: "Video",
    extensions: [
      "webm",
      "flv",
      "vob",
      "ogv",
      "ogg",
      "drc",
      "avi",
      "mts",
      "m2ts",
      "wmv",
      "yuv",
      "viv",
      "mp4",
      "m4p",
      "3pg",
      "f4v",
      "f4a",
    ],
  },
  {
    type: "Other",
    extensions: ["zip", "rar"],
  },
];

/**
 * Format active extensions array from DB into category structure for response.
 * Extensions not found in any default category are placed into "Other".
 */
export const buildCategoryResponse = (activeExtensions = []) => {
  const activeSet = new Set(
    (activeExtensions || []).map((ext) => ext.toLowerCase().trim())
  );

  // If no custom activeExtensions present, use all default category extensions
  const isDefault = !activeExtensions || activeExtensions.length === 0;

  if (isDefault) {
    return DEFAULT_EXTENSION_CATEGORIES.map((cat) => ({
      type: cat.type,
      extensions: [...cat.extensions],
    }));
  }

  // Track which extensions are matched to a default category
  const matchedSet = new Set();

  const categories = DEFAULT_EXTENSION_CATEGORIES.map((cat) => {
    const matched = cat.extensions.filter((ext) => {
      const lower = ext.toLowerCase();
      if (activeSet.has(lower)) {
        matchedSet.add(lower);
        return true;
      }
      return false;
    });
    return {
      type: cat.type,
      extensions: matched,
    };
  });

  // Collect unmatched extensions and append to "Other"
  const unmatched = [];
  activeSet.forEach((ext) => {
    if (!matchedSet.has(ext)) {
      unmatched.push(ext);
    }
  });

  if (unmatched.length > 0) {
    const otherCat = categories.find((c) => c.type === "Other");
    if (otherCat) {
      unmatched.forEach((ext) => {
        if (!otherCat.extensions.includes(ext)) {
          otherCat.extensions.push(ext);
        }
      });
    }
  }

  return categories;
};

/**
 * Safely extract flat string list of extensions regardless of whether input is flat array or category array
 */
export const extractFlatExtensions = (rawExtensions) => {
  if (!rawExtensions || !Array.isArray(rawExtensions)) return [];

  const result = new Set();
  rawExtensions.forEach((item) => {
    if (typeof item === "string") {
      result.add(item.replace(/^\./, "").trim().toLowerCase());
    } else if (item && typeof item === "object" && Array.isArray(item.extensions)) {
      item.extensions.forEach((ext) => {
        if (typeof ext === "string") {
          result.add(ext.replace(/^\./, "").trim().toLowerCase());
        }
      });
    }
  });

  return Array.from(result);
};

/**
 * Merge updated category input with current DB extensions and flatten to String[].
 * Only includes categories the user explicitly sends; does NOT auto-fill from defaults.
 */
export const mergeAndFlattenCategoryExtensions = (
  inputPayload,
  currentActiveExtensions = []
) => {
  // Start from what's currently in DB (NOT from defaults)
  const currentSet = new Set(
    (currentActiveExtensions || []).map((ext) => ext.toLowerCase().trim())
  );

  // Build a map of current DB extensions grouped by default categories
  const updatedMap = new Map();
  DEFAULT_EXTENSION_CATEGORIES.forEach((cat) => {
    const matched = cat.extensions.filter((ext) =>
      currentSet.has(ext.toLowerCase())
    );
    if (matched.length > 0) {
      updatedMap.set(cat.type.toLowerCase(), matched);
    }
  });

  // Collect any current DB extensions not in any default category -> "other"
  const allDefaultExts = new Set();
  DEFAULT_EXTENSION_CATEGORIES.forEach((cat) => {
    cat.extensions.forEach((ext) => allDefaultExts.add(ext.toLowerCase()));
  });
  const unmatchedCurrent = [];
  currentSet.forEach((ext) => {
    if (!allDefaultExts.has(ext)) {
      unmatchedCurrent.push(ext);
    }
  });
  if (unmatchedCurrent.length > 0) {
    const existing = updatedMap.get("other") || [];
    updatedMap.set("other", [...existing, ...unmatchedCurrent]);
  }

  // Apply user's input updates (replace entire category)
  const updates = Array.isArray(inputPayload) ? inputPayload : [inputPayload];

  updates.forEach((update) => {
    if (update && update.type && Array.isArray(update.extensions)) {
      const normalizedType = update.type.toLowerCase();
      const cleanedExtensions = update.extensions
        .map((ext) => ext.replace(/^\./, "").trim().toLowerCase())
        .filter(Boolean);

      updatedMap.set(normalizedType, cleanedExtensions);
    }
  });

  // Flatten all categories to a unique array of extensions
  const allExtensionsSet = new Set();
  updatedMap.forEach((extList) => {
    extList.forEach((ext) => allExtensionsSet.add(ext));
  });

  return Array.from(allExtensionsSet);
};

