import { spawn } from "node:child_process";
import path from "node:path";

const root = path.resolve(".");
const serverDir = path.join(root, "server");
const clientDir = path.join(root, "client");

const serverProc = spawn("npm.cmd", ["run", "dev"], {
  cwd: serverDir,
  detached: true,
  stdio: "ignore",
  shell: true,
});
serverProc.unref();

const clientProc = spawn("npm.cmd", ["run", "dev"], {
  cwd: clientDir,
  detached: true,
  stdio: "ignore",
  shell: true,
});
clientProc.unref();

console.log("Spawned detached servers successfully.");
process.exit(0);
