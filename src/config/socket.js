import { Server } from "socket.io";
import jwt from "jsonwebtoken";

let io = null;

/**
 * Initialize Socket.io server wrapped around the HTTP/HTTPS server.
 * @param {import("http").Server | import("https").Server} server
 */
export const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    },
  });

  // Socket JWT authentication middleware
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace("Bearer ", "");

      if (!token) {
        return next(new Error("Authentication error: Token not provided"));
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || "default_jwt_secret"
      );

      socket.user = decoded;
      next();
    } catch (err) {
      console.error("[Socket.io] Auth error:", err.message);
      return next(new Error("Authentication error: Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.user?.id || socket.user?.userId;
    const orgId = socket.user?.organizationId;

    if (userId) {
      const userRoom = `user:${userId}`;
      socket.join(userRoom);
      console.log(`[Socket.io] User '${userId}' connected and joined room: ${userRoom}`);
    }

    if (orgId) {
      const orgRoom = `org:${orgId}`;
      socket.join(orgRoom);
      console.log(`[Socket.io] User '${userId}' joined organization room: ${orgRoom}`);
    }

    socket.on("disconnect", (reason) => {
      console.log(`[Socket.io] User '${userId}' disconnected: ${reason}`);
    });
  });

  return io;
};

/**
 * Get active Socket.io instance
 * @returns {Server | null}
 */
export const getIO = () => io;
