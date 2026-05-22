require("dotenv").config();
const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors    = require("cors");
const bcrypt  = require("bcrypt");

const app  = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

/* ── BANCO DE DADOS ── */
const db = new sqlite3.Database("./database.db");

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email    TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);

  // Migração segura: adiciona coluna email se não existir (bancos já criados sem ela)
  db.run(`ALTER TABLE users ADD COLUMN email TEXT`, () => {});

  db.run(`
    CREATE TABLE IF NOT EXISTS conversions (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id   INTEGER,
      moeda     TEXT,
      valor     REAL,
      resultado REAL,
      data      TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
});

console.log("✅ Banco de dados conectado");

/* ── ROTAS ── */

app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});

/* Cadastro */
app.post("/register", async (req, res) => {
  const { username, email, password } = req.body;

  if (!username || !email || !password) {
    return res.json({ success: false, message: "Preencha todos os campos." });
  }

  // Validação básica de e-mail no servidor
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.json({ success: false, message: "E-mail inválido." });
  }

  if (password.length < 6) {
    return res.json({ success: false, message: "A senha deve ter ao menos 6 caracteres." });
  }

  try {
    const hash = await bcrypt.hash(password, 10);

    db.run(
      "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
      [username.trim(), email.trim().toLowerCase(), hash],
      function (err) {
        if (err) {
          // Verifica qual coluna causou conflito UNIQUE
          if (err.message.includes("username")) {
            return res.json({ success: false, message: "Nome de usuário já em uso." });
          }
          if (err.message.includes("email")) {
            return res.json({ success: false, message: "E-mail já cadastrado." });
          }
          return res.json({ success: false, message: "Erro ao criar conta." });
        }
        res.json({ success: true });
      }
    );
  } catch {
    res.json({ success: false, message: "Erro interno ao registrar." });
  }
});

/* Login — aceita username OU e-mail */
app.post("/login", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.json({ success: false, message: "Preencha todos os campos." });
  }

  const input = username.trim().toLowerCase();

  // Tenta encontrar pelo username ou pelo email
  db.get(
    "SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?",
    [input, input],
    async (err, user) => {
      if (err || !user) {
        return res.json({ success: false, message: "Usuário ou senha incorretos." });
      }

      const match = await bcrypt.compare(password, user.password);
      if (!match) {
        return res.json({ success: false, message: "Usuário ou senha incorretos." });
      }

      res.json({ success: true, userId: user.id, username: user.username });
    }
  );
});

/* Salvar conversão */
app.post("/save-conversion", (req, res) => {
  const { userId, moeda, valor, resultado } = req.body;

  db.run(
    "INSERT INTO conversions (user_id, moeda, valor, resultado) VALUES (?, ?, ?, ?)",
    [userId, moeda, valor, resultado],
    (err) => {
      if (err) return res.json({ success: false });
      res.json({ success: true });
    }
  );
});

/* Histórico */
app.get("/history/:id", (req, res) => {
  db.all(
    "SELECT * FROM conversions WHERE user_id = ? ORDER BY id DESC LIMIT 50",
    [req.params.id],
    (err, rows) => {
      if (err) return res.json([]);
      res.json(rows);
    }
  );
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
});
