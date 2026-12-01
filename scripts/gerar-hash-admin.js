import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const terminal = createInterface({ input: stdin, output: stdout });

try {
  const password = await terminal.question("Digite a senha do administrador (mínimo 12 caracteres): ");
  if (password.length < 12) {
    throw new Error("A senha precisa ter pelo menos 12 caracteres.");
  }

  const salt = randomBytes(16);
  const digest = scryptSync(password, salt, 64);
  stdout.write("\nCopie este valor para ADMIN_PASSWORD_HASH no seu .env local:\n");
  stdout.write(salt.toString("hex") + ":" + digest.toString("hex") + "\n");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  terminal.close();
}
