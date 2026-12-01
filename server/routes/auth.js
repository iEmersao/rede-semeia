import { Router } from "express";
import {
  ADMIN_TOKEN_TTL_SECONDS,
  authenticateAdmin,
  clearFailedLogins,
  createAdminToken,
  getLoginAvailability,
  isAuthConfigured,
  recordFailedLogin,
  requireAdmin,
} from "../auth.js";

const router = Router();

router.post("/login", async (req, res, next) => {
  if (!isAuthConfigured()) {
    return res.status(503).json({
      erro: "Login administrativo não configurado. Configure as variáveis do arquivo .env.",
    });
  }

  const ip = req.ip || req.socket.remoteAddress || "desconhecido";
  const availability = getLoginAvailability(ip);
  if (availability.blocked) {
    res.set("Retry-After", String(availability.retryAfter));
    return res.status(429).json({
      erro: "Muitas tentativas de acesso. Aguarde 15 minutos antes de tentar novamente.",
    });
  }

  try {
    const { email, password } = req.body ?? {};
    const valid = await authenticateAdmin(email, password);

    if (!valid) {
      recordFailedLogin(ip);
      return res.status(401).json({ erro: "E-mail ou senha inválidos." });
    }

    clearFailedLogins(ip);
    return res.json({
      token: createAdminToken(),
      tokenType: "Bearer",
      expiresIn: ADMIN_TOKEN_TTL_SECONDS,
      user: { email: process.env.ADMIN_EMAIL.trim(), role: "admin" },
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAdmin, (req, res) => {
  return res.json({
    user: { email: req.admin.email, role: req.admin.role },
    expiresAt: req.admin.expiresAt,
  });
});

export default router;
