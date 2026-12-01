import { entrar } from "../api.js";
import { mostrarMensagem } from "../ui.js";

export async function telaLogin(app) {
  app.innerHTML = [
    '<section class="login-pagina">',
    '  <div class="login-intro">',
    '    <span class="login-selo">Área restrita</span>',
    "    <h1>Acesso administrativo</h1>",
    "    <p>Entre com as credenciais de administrador para gerenciar doadores e doações da Rede Semeia.</p>",
    "  </div>",
    '  <form id="form-login" class="cartao login-cartao">',
    "    <label>E-mail administrativo",
    '      <input name="email" type="email" autocomplete="username" required maxlength="254" />',
    "    </label>",
    "    <label>Senha",
    '      <input name="password" type="password" autocomplete="current-password" required maxlength="1024" />',
    "    </label>",
    '    <button type="submit" class="login-submit">Entrar no painel</button>',
    '    <p id="msg-login" class="mensagem" role="status" aria-live="polite" hidden></p>',
    "  </form>",
    '  <p class="login-nota">Acesso permitido somente à conta administrativa autorizada.</p>',
    "</section>",
  ].join("");

  const form = app.querySelector("#form-login");
  const botao = form.querySelector('button[type="submit"]');
  const mensagem = app.querySelector("#msg-login");

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    botao.disabled = true;
    mensagem.hidden = true;

    const credenciais = Object.fromEntries(new FormData(form));
    try {
      await entrar(credenciais);
      form.reset();
      location.hash = "#/doadores";
    } catch (erro) {
      mostrarMensagem(mensagem, erro.message, "erro");
      form.elements.password.value = "";
      form.elements.password.focus();
    } finally {
      botao.disabled = false;
    }
  });

  form.elements.email.focus();
}
