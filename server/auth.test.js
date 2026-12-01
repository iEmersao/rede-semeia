import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import express from "express";
import { once } from "node:events";
import test from "node:test";

const senhaCorreta = "Senha-forte-de-teste-2026!";
const salt = randomBytes(16);
process.env.ADMIN_EMAIL = "admin@rede-semeia.test";
process.env.ADMIN_PASSWORD_HASH =
  salt.toString("hex") + ":" + scryptSync(senhaCorreta, salt, 64).toString("hex");
process.env.JWT_SECRET = randomBytes(48).toString("hex");
process.env.NODE_ENV = "test";

const auth = await import("./auth.js");
const authRoutes = (await import("./routes/auth.js")).default;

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

void test("reconhece configuração administrativa válida", () => {
  assert.equal(auth.isAuthConfigured(), true);
});

void test("autentica somente e-mail e senha corretos", async () => {
  assert.equal(await auth.authenticateAdmin("admin@rede-semeia.test", senhaCorreta), true);
  assert.equal(await auth.authenticateAdmin("outro@rede-semeia.test", senhaCorreta), false);
  assert.equal(await auth.authenticateAdmin("admin@rede-semeia.test", "senha-incorreta"), false);
});

void test("aceita cookie de sessão assinado e associa papel de administrador", () => {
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

void test("rejeita cookie com token adulterado", () => {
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

void test("bloqueia login após cinco tentativas inválidas", () => {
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

void test("aceita a origem local permitida quando a API está atrás do proxy do frontend", () => {
  const configuracaoAnterior = process.env.APP_ORIGIN;
  process.env.APP_ORIGIN = "http://127.0.0.1:5173,http://localhost:5173";
  const req = {
    protocol: "http",
    get(name) {
      const header = name.toLowerCase();
      if (header === "origin") return "http://127.0.0.1:5173";
      if (header === "host") return "127.0.0.1:3000";
      return undefined;
    },
  };
  const res = responseFake();
  let passou = false;

  try {
    auth.requireSameOrigin(req, res, () => {
      passou = true;
    });
    assert.equal(passou, true);
    assert.equal(res.statusCode, 200);
  } finally {
    if (configuracaoAnterior === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = configuracaoAnterior;
  }
});

void test("rejeita origem diferente do host da aplicação", () => {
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

void test("gera cookie HttpOnly com SameSite Strict e caminho restrito à API", () => {
  const cookie = auth.adminCookie(auth.createAdminToken());
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\/api/);
  assert.match(auth.clearAdminCookie(), /Max-Age=0/);
});

void test("fluxo HTTP de login, cookie de sessão, rota protegida e logout", async (t) => {
  const app = express();
  app.use(express.json());
  app.use("/api/admin", authRoutes);
  app.get("/api/protegido", auth.requireAdmin, (_req, res) => {
    res.json({ protegido: true });
  });

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((erro) => (erro ? reject(erro) : resolve()));
      }),
  );

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const login = await fetch(`${baseUrl}/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@rede-semeia.test",
      password: senhaCorreta,
    }),
  });

  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  const cookie = setCookie.split(";")[0];

  const sessao = await fetch(`${baseUrl}/admin/me`, {
    headers: { Cookie: cookie },
  });
  assert.equal(sessao.status, 200);
  assert.deepEqual((await sessao.json()).user, {
    email: "admin@rede-semeia.test",
    role: "admin",
  });

  const protegido = await fetch(`${baseUrl}/protegido`, {
    headers: { Cookie: cookie },
  });
  assert.equal(protegido.status, 200);

  const semSessao = await fetch(`${baseUrl}/protegido`);
  assert.equal(semSessao.status, 401);

  const logout = await fetch(`${baseUrl}/admin/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
});
