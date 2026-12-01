import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import process from "node:process";

const baseUrl = "http://127.0.0.1:5173";
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const solicitar = (url, options = {}) =>
  fetch(url, { ...options, signal: AbortSignal.timeout(8000) });

const server = spawn(process.execPath, ["scripts/dev-all.js"], {
  stdio: "inherit",
  env: process.env,
});
let serverExit = null;
server.once("exit", (code, signal) => {
  serverExit = code ?? signal ?? "desconhecido";
});

async function aguardarResposta(nome, url, timeoutMs = 45000) {
  const limite = Date.now() + timeoutMs;
  let ultimoErro = "sem resposta";

  while (Date.now() < limite) {
    if (serverExit !== null) {
      throw new Error("Os servidores encerraram antes do teste: " + serverExit);
    }

    try {
      const resposta = await solicitar(url);
      if (resposta.ok) return resposta;
      ultimoErro = "HTTP " + resposta.status;
    } catch (erro) {
      ultimoErro = erro.message;
    }

    await delay(400);
  }

  throw new Error(nome + " não iniciou. Último resultado: " + ultimoErro);
}

async function executarSmokeTest() {
  const pagina = await aguardarResposta("Interface", baseUrl + "/");
  const html = await pagina.text();
  assert.match(html, /Rede Semeia/, "A página inicial deve carregar o HTML da aplicação.");

  const healthResponse = await aguardarResposta("API", baseUrl + "/api/health");
  const health = await healthResponse.json();
  assert.equal(health.status, "ok", "A API deve responder com status ok.");
  assert.equal(health.banco, "ok", "A conexão com o MySQL deve responder.");

  const login = await solicitar(baseUrl + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: baseUrl,
    },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL,
      password: process.env.SMOKE_ADMIN_PASSWORD,
    }),
  });
  const loginBody = await login.text();
  assert.equal(login.status, 200, "O login administrativo deve funcionar: " + loginBody);
  const setCookie = login.headers.get("set-cookie");
  assert.ok(setCookie, "O login deve devolver o cookie de sessão.");
  assert.match(setCookie, /HttpOnly/, "O cookie deve ser HttpOnly.");
  assert.match(setCookie, /SameSite=Strict/, "O cookie deve usar SameSite=Strict.");
  const cookie = setCookie.split(";")[0];

  const sessao = await solicitar(baseUrl + "/api/admin/me", {
    headers: { Cookie: cookie },
  });
  assert.equal(sessao.status, 200, "A sessão administrativa deve ser reconhecida.");

  const doadores = await solicitar(baseUrl + "/api/doadores", {
    headers: { Cookie: cookie },
  });
  assert.equal(doadores.status, 200, "A rota protegida de doadores deve aceitar a sessão.");
  const listaDoadores = await doadores.json();
  assert.ok(
    Array.isArray(listaDoadores) && listaDoadores.length > 0,
    "O seed deve fornecer doadores.",
  );

  const itens = await solicitar(baseUrl + "/api/itens", {
    headers: { Cookie: cookie },
  });
  assert.equal(itens.status, 200, "O catálogo de itens deve carregar após autenticação.");
  const listaItens = await itens.json();
  assert.ok(Array.isArray(listaItens) && listaItens.length > 0, "O seed deve fornecer itens.");

  const semSessao = await solicitar(baseUrl + "/api/doacoes");
  assert.equal(semSessao.status, 401, "A rota de doações deve rejeitar usuários sem sessão.");

  console.log("Smoke test aprovado: interface, API, MySQL, login, cookie e rotas protegidas.");
}

try {
  await executarSmokeTest();
} finally {
  if (server.exitCode === null) {
    server.kill("SIGTERM");
    await Promise.race([new Promise((resolve) => server.once("exit", resolve)), delay(3000)]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
}
