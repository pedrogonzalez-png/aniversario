import sqlite3 from "sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbFile = path.join(__dirname, "data.sqlite");
const schemaFile = path.join(__dirname, "schema.sql");

const db = new sqlite3.Database(dbFile);

const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
const exec = (sql) =>
  new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });

(async () => {
  try {
    const schema = fs.readFileSync(schemaFile, "utf8");
    await exec(schema);

    // Limpa e popula produtos de exemplo
    await run("DELETE FROM products");
    const sample = [
      ["Ryzen 5 5600", "CPU 6c/12t Zen 3"],
      ["Ryzen 7 5700X", "CPU 8c/16t Zen 3"],
      ["RX 6600", "GPU 8GB GDDR6"],
      ["RX 7600 XT", "GPU 16GB GDDR6"],
      ["B550 Motherboard", "Placa-mãe AM4"],
      ["SSD NVMe 1TB", "Leitura 5000MB/s"],
    ];
    for (const [title, description] of sample) {
      await run("INSERT INTO products (title, description) VALUES (?, ?)", [
        title,
        description,
      ]);
    }

    console.log("Banco criado e populado com sucesso ->", dbFile);
    db.close();
  } catch (e) {
    console.error(e);
    db.close();
    process.exit(1);
  }
})();
