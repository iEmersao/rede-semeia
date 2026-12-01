import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import db from "./db.js";
import { requireAdmin, requireSameOrigin } from "./auth.js";
import auth from "./routes/auth.js";
import doadores from "./routes/doadores.js";
import itens from "./routes/itens.js";
import doacoes from "./routes/doacoes.js";

const app = express();
const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const diretorioDist = path.resolve(diretorioServidor, "../dist");
const arquivoIndex = path.join(diretorioDist, "index.html");

app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (_req, res) => {
  let banco = "ok";
  try {
    await db.query("SELECT 1");
  } catch {
    banco = "sem conexão";
  }
  return res.json({
    status: "ok",
    banco,
    app: "Rede Semeia",
    hora: new Date().toISOString(),
  });
});

app.use("/api/admin", auth);
app.use("/api/doadores", requireSameOrigin, requireAdmin, doadores);
app.use("/api/itens", requireAdmin, itens);
app.use("/api/doacoes", requireSameOrigin, requireAdmin, doacoes);

app.use("/api", (_req, res) => {
  return res.status(404).json({ erro: "Rota da API não encontrada" });
});

// Em produção, o Express entrega o frontend compilado pelo Vite+.
app.use(express.static(diretorioDist));
app.use((req, res, next) => {
  if (req.method !== "GET") return next();
  return res.sendFile(arquivoIndex, (erro) => {
    if (erro) next(erro);
  });
});

app.use((erro, _req, res, _next) => {
  if (erro.type === "entity.parse.failed") {
    return res.status(400).json({ erro: "JSON inválido no corpo da requisição" });
  }
  console.error(erro);
  return res.status(500).json({ erro: "Erro interno no servidor" });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, "0.0.0.0", () => {
  console.log("Rede Semeia disponível na porta " + port);
});
