import { Router } from "express";
import {
  ADMIN_TOKEN_TTL_SECONDS,
  adminCookie,
  authenticateAdmin,
  clearAdminCookie,
  clearFailedLogins,
  createAdminToken,
  getLoginAvailability,
  isAuthConfigured,
  recordFailedLogin,
  requireAdmin,
  requireSameOrigin,
} from "../auth.js";

const router = Router();

router.post("/login", requireSameOrigin, async (req, res, next) => {
  if (!isAuthConfigured()) {
    return res.status(503).json({
      erro: "Login administrativo não configurado. Configure as variáveis do ambiente.",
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
    const body = req.body ?? {};
    const valid = await authenticateAdmin(body.email, body.password);

    if (!valid) {
      recordFailedLogin(ip);
      return res.status(401).json({ erro: "E-mail ou senha inválidos." });
    }

    clearFailedLogins(ip);
    res.set("Set-Cookie", adminCookie(createAdminToken()));
    res.set("Cache-Control", "no-store");
    return res.json({
      expiresIn: ADMIN_TOKEN_TTL_SECONDS,
      user: { email: process.env.ADMIN_EMAIL.trim().toLowerCase(), role: "admin" },
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAdmin, (req, res) => {
  res.set("Cache-Control", "no-store");
  return res.json({
    user: { email: req.admin.email, role: req.admin.role },
    expiresAt: req.admin.expiresAt,
  });
});

router.post("/logout", requireSameOrigin, (_req, res) => {
  res.set("Set-Cookie", clearAdminCookie());
  res.set("Cache-Control", "no-store");
  return res.status(204).end();
});

export default router;
