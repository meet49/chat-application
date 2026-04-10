require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
app.use(cors());
const PORT = process.env.PORT || 3001;
// DB Configuration
const pool = new Pool({
  connectionString: process.env.DATABASE_URL, 
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
  user: process.env.DB_USER || "postgres",
  host: process.env.DB_HOST || "localhost",
  database: process.env.DB_NAME || "testdb",
  password: process.env.DB_PASSWORD || "meet2002",
  port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 5432,
});

// ऑटोमैटिक टेबल क्रिएशन
async function initDB() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id SERIAL PRIMARY KEY,
        sender VARCHAR(255),
        recipient VARCHAR(255),
        room VARCHAR(255),
        message TEXT,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("✅ Database Table Verified/Created");
  } catch (err) {
    console.error("❌ DB Initialization Error:", err.message);
  }
}
initDB();

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const users = new Map(); // userId -> socketId
const activeRooms = new Set(["General", "Developer", "Announcements"]);

io.on("connection", async (socket) => {
  console.log(`[SERVER] Connected: ${socket.id}`);

  // Send initial data immediately
  socket.emit("room_list", Array.from(activeRooms));
  socket.emit("user_list", Array.from(users.keys()));

  // 1. REGISTER & FETCH HISTORY
  socket.on("register", async (userId) => {
    const cleanId = userId.trim();
    users.set(cleanId, socket.id);
    console.log(`[SERVER] User registered: "${cleanId}"`);

    try {
      // Fetch history (Room messages + private messages involving this user)
      const history = await pool.query(
        `SELECT id, sender, recipient, room, message, timestamp 
         FROM chat_messages 
         WHERE room IS NOT NULL 
         OR sender = $1 OR recipient = $1
         ORDER BY timestamp ASC LIMIT 200`,
        [cleanId]
      );
      
      const mappedHistory = history.rows.map(row => ({
        sender: row.sender,
        recipientId: row.recipient, // Map to client's preferred key
        room: row.room,
        message: row.message,
        timestamp: row.timestamp,
        type: row.room ? "room" : "private"
      }));

      socket.emit("message_history", mappedHistory);
    } catch (err) {
      console.error("[DB ERROR] Error fetching history:", err.message);
      // Even if history fails, we still allow the user to join
      socket.emit("message_history", []); 
    }

    // Sync everyone
    io.emit("user_list", Array.from(users.keys()));
    io.emit("user_status", { userId: cleanId, status: "online" });
    socket.emit("room_list", Array.from(activeRooms)); // Redundant but safe
  });

  // 2. JOIN ROOM
  socket.on("join_room", (room) => {
    socket.join(room);
    console.log(`[SERVER] ${socket.id} joined room: ${room}`);
  });

  // 3. ROOM MESSAGE
  socket.on("send_room_message", async (data) => {
    const { room, message, sender } = data;
    console.log(`[ROOM] ${sender} -> ${room}: ${message}`);

    // Emit immediately for real-time feel
    io.to(room).emit("receive_message", {
      sender,
      message,
      room,
      timestamp: new Date().toISOString()
    });

    try {
      await pool.query(
        "INSERT INTO chat_messages (sender, room, message, timestamp) VALUES ($1, $2, $3, NOW())",
        [sender, room, message]
      );
    } catch (err) {
      console.error("[DB ERROR] Save room message failed:", err.message);
    }
  });

  // 4. PRIVATE MESSAGE (1-1)
  socket.on("send_private_message", async (data) => {
    const { recipientId, message, sender } = data;
    console.log(`[PRIVATE] ${sender} -> ${recipientId}: ${message}`);

    // Emit to recipient immediately
    const recipientSocketId = users.get(recipientId);
    if (recipientSocketId) {
      io.to(recipientSocketId).emit("receive_private_message", {
        sender,
        recipientId,
        message,
        timestamp: new Date().toISOString()
      });
    }

    try {
      await pool.query(
        "INSERT INTO chat_messages (sender, recipient, message, timestamp) VALUES ($1, $2, $3, NOW())",
        [sender, recipientId, message]
      );
    } catch (err) {
      console.error("[DB ERROR] Save private message failed:", err.message);
    }
  });

  // 5. CREATE ROOM
  socket.on("create_room", (roomName) => {
    const cleanRoom = roomName.trim();
    if (cleanRoom && !activeRooms.has(cleanRoom)) {
      activeRooms.add(cleanRoom);
      io.emit("room_created", cleanRoom);
    }
  });

  // 6. TYPING INDICATORS
  socket.on("typing", (data) => {
    const { targetId, isRoom, sender } = data;
    if (isRoom) {
      socket.to(targetId).emit("user_typing", { sender, targetId, isRoom: true });
    } else {
      const recipientSocketId = users.get(targetId);
      if (recipientSocketId) {
        io.to(recipientSocketId).emit("user_typing", { sender, targetId: sender, isRoom: false });
      }
    }
  });

  socket.on("stop_typing", (data) => {
    const { targetId, isRoom, sender } = data;
    if (isRoom) {
      socket.to(targetId).emit("user_stop_typing", { sender, targetId, isRoom: true });
    } else {
      const recipientSocketId = users.get(targetId);
      if (recipientSocketId) {
        io.to(recipientSocketId).emit("user_stop_typing", { sender, targetId: sender, isRoom: false });
      }
    }
  });

  socket.on("disconnect", () => {
    for (let [userId, socketId] of users.entries()) {
      if (socketId === socket.id) {
        users.delete(userId);
        io.emit("user_list", Array.from(users.keys()));
        io.emit("user_status", { userId, status: "offline" });
        break;
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`SOCKET SERVER RUNNING ON PORT ${PORT}`);
});
