/**
 * Utility to parse Express request User-Agent string and Client Hints headers
 * to detect Browser, OS, and Device Type.
 */

export const parseUserAgent = (req) => {
  if (!req) {
    return {
      browser: "Unknown",
      os: "Unknown",
      device_type: "Unknown",
      raw_user_agent: null,
    };
  }

  const ua = req.headers ? req.headers["user-agent"] || "" : "";
  const secChUa = req.headers ? req.headers["sec-ch-ua"] || "" : "";

  // 1. Detect Browser
  let browser = "Unknown Browser";

  // Check Sec-CH-UA for Brave or specific brand hints
  if (secChUa.includes("Brave") || req.headers["gpc"] === "1") {
    browser = "Brave";
  } else if (secChUa.includes("Edg") || /Edg(e|A|iOS)?\//i.test(ua)) {
    browser = "Edge";
  } else if (secChUa.includes("OPR") || /OPR\/|Opera/i.test(ua)) {
    browser = "Opera";
  } else if (/Vivaldi/i.test(ua)) {
    browser = "Vivaldi";
  } else if (/Brave/i.test(ua)) {
    browser = "Brave";
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = "Firefox";
  } else if (/CriOS|Chrome/i.test(ua)) {
    // Standard Chrome user-agent string is also shared by Brave unless sec-ch-ua is checked
    browser = "Chrome";
  } else if (/Safari/i.test(ua) && !/Chrome|CriOS/i.test(ua)) {
    browser = "Safari";
  } else if (/MSIE|Trident/i.test(ua)) {
    browser = "Internet Explorer";
  }

  // 2. Detect Operating System
  let os = "Unknown OS";
  if (/Windows NT 10\.0/i.test(ua)) os = "Windows 10/11";
  else if (/Windows NT 6\.3/i.test(ua)) os = "Windows 8.1";
  else if (/Windows NT 6\.2/i.test(ua)) os = "Windows 8";
  else if (/Windows NT 6\.1/i.test(ua)) os = "Windows 7";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Linux/i.test(ua)) os = "Linux";
  else if (/CrOS/i.test(ua)) os = "Chrome OS";

  // 3. Detect Device Type
  let device_type = "Desktop";
  if (/iPad|Tablet/i.test(ua)) {
    device_type = "Tablet";
  } else if (/Mobile|iPhone|Android/i.test(ua)) {
    device_type = "Mobile";
  }

  return {
    browser,
    os,
    device_type,
    raw_user_agent: ua || null,
  };
};
