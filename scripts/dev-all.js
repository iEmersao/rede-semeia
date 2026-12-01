import { spawn } from "node:child_process";
import process from "node:process";

const children = new Set();
let stopping = false;

function stopChild(child, signal) {
  if (!child.pid || child.exitCode !== null) return;

  if (process.platform === "win32") {
    const killer = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
      windowsHide: true,
    });
    killer.once("error", () => child.kill(signal));
    return;
  }

  child.kill(signal);
}

function stopAll(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  for (const child of children) stopChild(child, signal);
}

function startProcess(label, command, args, shell = false) {
  const child = spawn(command, args, {
    stdio: "inherit",
    env: process.env,
    shell,
    windowsHide: true,
  });

  children.add(child);

  child.once("error", (error) => {
    console.error("Não foi possível iniciar " + label + ": " + error.message);
    process.exitCode = 1;
    stopAll();
  });

  child.once("exit", (code, signal) => {
    children.delete(child);
    if (stopping) return;

    console.error(
      label +
        " encerrou (código " +
        (code ?? signal ?? "desconhecido") +
        "). Finalizando o outro processo.",
    );
    process.exitCode = code ?? 1;
    stopAll();
  });

  return child;
}

console.log("Iniciando Rede Semeia...");
console.log("API: http://localhost:3000");
console.log("Interface: http://localhost:5173");
console.log("Pressione Ctrl+C para encerrar os dois processos.");

startProcess("API", process.execPath, ["server/index.js"]);
startProcess("Interface", "vp", ["dev"], process.platform === "win32");

process.once("SIGINT", () => stopAll("SIGINT"));
process.once("SIGTERM", () => stopAll("SIGTERM"));
