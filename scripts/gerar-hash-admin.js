import { randomBytes, scryptSync } from "node:crypto";
import { stdin, stdout } from "node:process";

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Execute este script em um terminal interativo."));
      return;
    }

    let value = "";
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();

    function finish(error) {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    }

    function onData(chunk) {
      const input = chunk.toString("utf8");
      if (input === "\u0003") {
        finish(new Error("Operação cancelada."));
        return;
      }
      if (input === "\r" || input === "\n") {
        finish();
        return;
      }
      if (input === "\u007f" || input === "\b") {
        value = value.slice(0, -1);
        return;
      }
      if (input >= " " && input !== "\u007f") {
        value += input;
      }
    }

    stdin.on("data", onData);
  });
}

try {
  const password = await readHidden("Nova senha administrativa (mínimo 12 caracteres): ");
  if (password.length < 12) {
    throw new Error("A senha precisa ter pelo menos 12 caracteres.");
  }

  const salt = randomBytes(16);
  const digest = scryptSync(password, salt, 64);
  const hash = salt.toString("hex") + ":" + digest.toString("hex");
  const secret = randomBytes(48).toString("hex");

  stdout.write("\nAdicione estas variáveis ao painel de hospedagem ou ao .env local:\n");
  stdout.write("ADMIN_PASSWORD_HASH=" + hash + "\n");
  stdout.write("JWT_SECRET=" + secret + "\n");
  stdout.write(
    "\nGuarde esses valores em um gerenciador de senhas. Eles não devem ir para o GitHub.\n",
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
