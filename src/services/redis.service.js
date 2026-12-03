import redisClient from "../config/redisClientConfig.js";

class RedisService {
  async set(key, value, expireSeconds = null) {
    try {
      if (expireSeconds) {
        await redisClient.set(key, value, "EX", expireSeconds);
      } else {
        await redisClient.set(key, value);
      }

      return true;
    } catch (error) {
      console.error("Redis SET failed:", error.message);
      throw new Error("Session service unavailable");
    }
  }

  async get(key) {
    try {
      return await redisClient.get(key);
    } catch (error) {
      console.error("Redis GET failed:", error.message);
      throw new Error("Session service unavailable");
    }
  }

  async delete(key) {
    try {
      const result = await redisClient.del(key);
      return result === 1; // true if deleted
    } catch (error) {
      console.error("Redis DEL failed:", error.message);
      throw new Error("Session service unavailable");
    }
  }

  async sadd(key, member) {
    try {
      return await redisClient.sadd(key, member);
    } catch (error) {
      console.error("Redis SADD failed:", error.message);
      throw new Error("Session service unavailable");
    }
  }

  async smembers(key) {
    try {
      return await redisClient.smembers(key);
    } catch (error) {
      console.error("Redis SMEMBERS failed:", error.message);
      throw new Error("Session service unavailable");
    }
  }

  async srem(key, member) {
    try {
      return await redisClient.srem(key, member);
    } catch (error) {
      console.error("Redis SREM failed:", error.message);
      throw new Error("Session service unavailable");
    }
  }
}

export default new RedisService();
