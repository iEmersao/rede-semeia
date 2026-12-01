import "./style.css";
import { encerrarSessao, verificarSaude, verificarSessao } from "./api.js";
import { telaDoacoes, telaNovaDoacao } from "./pages/doacoes.js";
import { telaDoadores } from "./pages/doadores.js";
import { telaLogin } from "./pages/login.js";

const app = document.querySelector("#app");
const statusApi = document.querySelector("#status-api");
const statusBanco = document.querySelector("#status-banco");
const statusHora = document.querySelector("#status-hora");
const menu = document.querySelector("#menu-principal");
const linkEntrar = document.querySelector("#link-entrar");
const botaoSair = document.querySelector("#botao-sair");

const formatarHorario = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
});

const rotas = {
  "#/doadores": telaDoadores,
  "#/doacoes/nova": telaNovaDoacao,
  "#/doacoes": telaDoacoes,
};

let navegacaoAtual = 0;

function atualizarMenu(autenticado) {
  menu.hidden = !autenticado;
  linkEntrar.hidden = autenticado;
  botaoSair.hidden = !autenticado;
}

async function navegar() {
  const idNavegacao = ++navegacaoAtual;
  const rotaSolicitada = location.hash || "#/login";

  if (rotaSolicitada === "#/login") {
    try {
      await verificarSessao();
      if (idNavegacao !== navegacaoAtual) return;
      atualizarMenu(true);
      location.hash = "#/doadores";
      return;
    } catch {
      if (idNavegacao !== navegacaoAtual) return;
      atualizarMenu(false);
      await telaLogin(app);
      return;
    }
  }

  try {
    await verificarSessao();
  } catch {
    if (idNavegacao !== navegacaoAtual) return;
    atualizarMenu(false);
    location.hash = "#/login";
    return;
  }

  if (idNavegacao !== navegacaoAtual) return;
  atualizarMenu(true);

  const rota = rotas[rotaSolicitada] ? rotaSolicitada : "#/doadores";
  for (const link of menu.querySelectorAll("a")) {
    if (link.getAttribute("href") === rota) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  await rotas[rota](app);
}

async function atualizarSaude() {
  try {
    const saude = await verificarSaude();
    statusApi.textContent = "Status da API: " + saude.status;
    statusBanco.textContent = "Banco: " + saude.banco;
    statusHora.textContent = "Verificado às " + formatarHorario.format(new Date(saude.hora));
    statusHora.dateTime = saude.hora;
    statusApi.classList.toggle("is-ok", saude.status === "ok");
    statusBanco.classList.toggle("is-ok", saude.banco === "ok");
    statusBanco.classList.toggle("is-error", saude.banco !== "ok");
  } catch {
    statusApi.textContent = "Status da API: fora do ar";
    statusBanco.textContent = "Banco: sem resposta";
    statusHora.textContent = "Verificado às " + formatarHorario.format(new Date());
    statusApi.classList.add("is-error");
    statusBanco.classList.add("is-error");
  }
}

botaoSair.addEventListener("click", async () => {
  botaoSair.disabled = true;
  try {
    await encerrarSessao();
  } catch {
    // Mesmo sem resposta do servidor, remove a interface autenticada e volta ao login.
  } finally {
    atualizarMenu(false);
    location.hash = "#/login";
    botaoSair.disabled = false;
  }
});

window.addEventListener("hashchange", () => void navegar());
if (!location.hash) location.hash = "#/login";
void navegar();
void atualizarSaude();
