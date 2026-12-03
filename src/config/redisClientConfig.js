import Redis from "ioredis";

import dotenv from "dotenv";
dotenv.config({ path: `.env.${process.env.NODE_ENV}` });

const { REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } = process.env;

let retryCount = 0;
const MAX_RETRIES = 10;

const redisClient = new Redis({
  host: REDIS_HOST,
  port: REDIS_PORT,
  password: REDIS_PASSWORD,

  retryStrategy(times) {
    retryCount++;

    const delay = Math.min(times * 100, 2000);

    console.log(
      `Redis retrying connection attempt #${times}, delay: ${delay}ms`,
    );

    if (retryCount >= MAX_RETRIES) {
      console.error(
        `Redis retry limit (${MAX_RETRIES}) reached. Redis disabled.`,
      );
      return null; // stop retrying
    }

    return delay;
  },
});

// Event listeners
redisClient.on("connect", () => {
  console.log("✅ Redis connected");
});

redisClient.on("ready", () => {
  console.log("🔥 Redis ready");
});

redisClient.on("error", (err) => {
  console.error("❌ Redis error:", err.message);
});

redisClient.on("end", () => {
  console.warn("⚠️ Redis connection closed");
});

export default redisClient;
