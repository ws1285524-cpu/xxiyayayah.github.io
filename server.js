const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

const colors = ["#22d3ee", "#f472b6", "#a3e635", "#fbbf24", "#c084fc", "#38bdf8"];
const users = new Map();

function getUserList() {
  return Array.from(users.values());
}

function nowTime() {
  return new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

io.on("connection", (socket) => {
  const user = {
    id: socket.id,
    name: `User_${socket.id.slice(0, 4)}`,
    mood: "Lagi gabut & cari teman",
    color: colors[Math.floor(Math.random() * colors.length)]
  };

  users.set(socket.id, user);

  // Kirim info diri sendiri + daftar user online saat ini
  socket.emit("welcome", {
    self: user,
    users: getUserList()
  });

  // Beri tahu semua orang ada user baru & perbarui daftar online
  socket.broadcast.emit("systemPublic", `${user.name} bergabung ke lounge.`);
  io.emit("usersUpdated", getUserList());

  // Perbarui nama dan status/mood
  socket.on("updateProfile", (payload) => {
    if (!payload) return;
    const nextName = String(payload.name || "").trim().slice(0, 18);
    const nextMood = String(payload.mood || "").trim().slice(0, 40);

    if (nextName) user.name = nextName;
    if (nextMood) user.mood = nextMood;

    io.emit("usersUpdated", getUserList());
    socket.emit("profileSaved", user);
  });

  // Pesan publik (tidak pribadi)
  socket.on("publicMessage", (rawText) => {
    const text = String(rawText || "").trim().slice(0, 300);
    if (!text) return;

    io.emit("publicMessage", {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromId: socket.id,
      fromName: user.name,
      color: user.color,
      text,
      time: nowTime()
    });
  });

  // Pesan pribadi (DM ke targetId)
  socket.on("privateMessage", (payload) => {
    if (!payload) return;
    const toId = String(payload.toId || "");
    const text = String(payload.text || "").trim().slice(0, 300);
    if (!toId || !text) return;

    const targetUser = users.get(toId);
    if (!targetUser) {
      socket.emit("dmError", "Pengguna tujuan sudah tidak online.");
      return;
    }

    const msgData = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromId: socket.id,
      fromName: user.name,
      toId: targetUser.id,
      toName: targetUser.name,
      color: user.color,
      text,
      time: nowTime()
    };

    // Kirim ke penerima dan kembalikan konfirmasi ke pengirim
    io.to(toId).emit("privateMessage", msgData);
    socket.emit("privateMessage", msgData);
  });

  socket.on("disconnect", () => {
    const leaving = users.get(socket.id);
    users.delete(socket.id);
    io.emit("usersUpdated", getUserList());
    if (leaving) {
      io.emit("systemPublic", `${leaving.name} keluar dari lounge.`);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});