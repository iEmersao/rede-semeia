import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import test from "node:test";

const senhaCorreta = "Senha-forte-de-teste-2026!";
const salt = randomBytes(16);
process.env.ADMIN_EMAIL = "admin@rede-semeia.test";
process.env.ADMIN_PASSWORD_HASH =
  salt.toString("hex") + ":" + scryptSync(senhaCorreta, salt, 64).toString("hex");
process.env.JWT_SECRET = randomBytes(48).toString("hex");
process.env.NODE_ENV = "test";

const auth = await import("./auth.js");

function responseFake() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("reconhece configuração administrativa válida", () => {
  assert.equal(auth.isAuthConfigured(), true);
});

test("autentica somente e-mail e senha corretos", async () => {
  assert.equal(await auth.authenticateAdmin("admin@rede-semeia.test", senhaCorreta), true);
  assert.equal(await auth.authenticateAdmin("outro@rede-semeia.test", senhaCorreta), false);
  assert.equal(await auth.authenticateAdmin("admin@rede-semeia.test", "senha-incorreta"), false);
});

test("aceita cookie de sessão assinado e associa papel de administrador", () => {
  const token = auth.createAdminToken();
  const req = {
    headers: { cookie: auth.ADMIN_COOKIE_NAME + "=" + encodeURIComponent(token) },
    get(name) {
      return name.toLowerCase() === "authorization" ? "" : undefined;
    },
  };
  const res = responseFake();
  let passou = false;

  auth.requireAdmin(req, res, () => {
    passou = true;
  });

  assert.equal(passou, true);
  assert.equal(req.admin.email, "admin@rede-semeia.test");
  assert.equal(req.admin.role, "admin");
});

test("rejeita cookie com token adulterado", () => {
  const token = auth.createAdminToken() + "adulterado";
  const req = {
    headers: { cookie: auth.ADMIN_COOKIE_NAME + "=" + token },
    get: () => "",
  };
  const res = responseFake();

  auth.requireAdmin(req, res, () => assert.fail("Token adulterado não pode passar"));

  assert.equal(res.statusCode, 401);
  assert.match(res.body.erro, /inválida ou expirada/);
});

test("bloqueia login após cinco tentativas inválidas", () => {
  const ip = "192.0.2.100";
  for (let tentativa = 0; tentativa < 5; tentativa += 1) {
    auth.recordFailedLogin(ip);
  }
  const disponibilidade = auth.getLoginAvailability(ip);
  assert.equal(disponibilidade.blocked, true);
  assert.ok(disponibilidade.retryAfter > 0);
  auth.clearFailedLogins(ip);
  assert.equal(auth.getLoginAvailability(ip).blocked, false);
});

test("rejeita origem diferente do host da aplicação", () => {
  const req = {
    protocol: "https",
    get(name) {
      const header = name.toLowerCase();
      if (header === "origin") return "https://site-malicioso.example";
      if (header === "host") return "rede-semeia.example";
      return undefined;
    },
  };
  const res = responseFake();

  auth.requireSameOrigin(req, res, () => assert.fail("Origem externa não pode passar"));

  assert.equal(res.statusCode, 403);
});

test("gera cookie HttpOnly com SameSite Strict e caminho restrito à API", () => {
  const cookie = auth.adminCookie(auth.createAdminToken());
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\/api/);
  assert.match(auth.clearAdminCookie(), /Max-Age=0/);
});
