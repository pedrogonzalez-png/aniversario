import "dotenv/config";
import express from "express";
import sqlite3 from "sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";
import { Server as SocketIOServer } from "socket.io";
import cookieParser from "cookie-parser";
import cors from "cors";
import nodemailer from "nodemailer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.ORIGIN?.split(",") || "*",
    methods: ["GET", "POST"],
  },
});

const db = new sqlite3.Database(path.join(__dirname, "data.sqlite"));

// ---- Middlewares
app.use(express.json());
app.use(cookieParser());
app.use(
  cors({ origin: process.env.ORIGIN?.split(",") || "*", credentials: true })
);
app.use(express.static(path.join(__dirname, "public")));

// ---- E-mail
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: String(process.env.SMTP_SECURE || "true") === "true",
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

async function sendMail({ subject, html }) {
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: process.env.EMAIL_TO,
    subject,
    html,
  });
  return info.messageId;
}

// ---- Helpers DB
const all = (sql, params = []) =>
  new Promise((res, rej) =>
    db.all(sql, params, (e, r) => (e ? rej(e) : res(r)))
  );
const get = (sql, params = []) =>
  new Promise((res, rej) =>
    db.get(sql, params, (e, r) => (e ? rej(e) : res(r)))
  );
const run = (sql, params = []) =>
  new Promise((res, rej) =>
    db.run(sql, params, function (e) {
      e ? rej(e) : res(this);
    })
  );

// ---- Rotas

// Identificação simples: salva/pega cookie com userId
app.post("/api/identify", async (req, res) => {
  const { name, email } = req.body || {};
  if (!name || String(name).trim().length < 2)
    return res.status(400).json({ error: "Nome inválido" });
  try {
    const existing = await get(
      'SELECT id FROM users WHERE name = ? AND ifnull(email,"") = ifnull(?, "") ORDER BY id DESC LIMIT 1',
      [name.trim(), email?.trim() || null]
    );
    let userId;
    if (existing?.id) {
      userId = existing.id;
    } else {
      const r = await run("INSERT INTO users (name, email) VALUES (?, ?)", [
        name.trim(),
        email?.trim() || null,
      ]);
      userId = r.lastID;
    }
    res.cookie("uid", String(userId), { httpOnly: true, sameSite: "lax" });
    res.json({ ok: true, userId });
  } catch (e) {
    res.status(500).json({ error: "Falha ao identificar" });
  }
});

// Lista produtos disponíveis (não escolhidos)
app.get("/api/products", async (req, res) => {
  try {
    const rows = await all(
      "SELECT id, title, description FROM products WHERE chosen_by_user_id IS NULL ORDER BY id"
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: "Falha ao listar produtos" });
  }
});

// Confirmar um produto
app.post("/api/products/:id/confirm", async (req, res) => {
  try {
    const userId = Number(req.cookies.uid || 0);
    if (!userId)
      return res.status(401).json({ error: "Usuário não identificado" });

    const id = Number(req.params.id);
    const prod = await get("SELECT * FROM products WHERE id = ?", [id]);
    if (!prod) return res.status(404).json({ error: "Produto não encontrado" });
    if (prod.chosen_by_user_id)
      return res.status(409).json({ error: "Produto já escolhido" });

    await run(
      "UPDATE products SET chosen_by_user_id = ?, chosen_at = CURRENT_TIMESTAMP WHERE id = ? AND chosen_by_user_id IS NULL",
      [userId, id]
    );

    // Notificar em tempo real todos os clientes para remover o item
    io.emit("product-confirmed", { id, title: prod.title });

    // E-mail
    const user = await get("SELECT * FROM users WHERE id = ?", [userId]);
    const subject = `Produto confirmado: ${prod.title}`;
    const html = `
      <h2>Produto confirmado</h2>
      <p><b>Produto:</b> ${prod.title}</p>
      <p><b>Descrição:</b> ${prod.description || "-"} </p>
      <p><b>Por:</b> ${user.name} ${
      user.email ? "(" + user.email + ")" : ""
    }</p>
      <p><b>Data/Hora:</b> ${new Date().toLocaleString()}</p>
    `;
    try {
      await sendMail({ subject, html });
    } catch (e) {
      console.error("Falha e-mail:", e.message);
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "Falha ao confirmar" });
  }
});

// (Opcional) reset para testes
app.post("/api/reset", async (req, res) => {
  try {
    await run("UPDATE products SET chosen_by_user_id = NULL, chosen_at = NULL");
    io.emit("reset");
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "Falha ao resetar" });
  }
});

io.on("connection", (socket) => {
  console.log("Cliente conectado");
});

const PORT = Number(process.env.PORT || 3000);
server.listen(PORT, () => console.log("Servidor on port", PORT));
