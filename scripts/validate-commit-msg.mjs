import { readFileSync } from "node:fs";

const messageFile = process.argv[2];
if (!messageFile) {
  console.error("Uso: node scripts/validate-commit-msg.mjs <archivo-mensaje>");
  process.exit(2);
}

const message = readFileSync(messageFile, "utf8")
  .split(/\r?\n/)
  .find((line) => line.trim() && !line.startsWith("#"));

const conventionalCommit =
  /^(feat|fix|docs|style|refactor|test|chore|perf|build|ci|revert)(\([a-z0-9][a-z0-9._/-]*\))?(!)?: .{1,}/;

if (!message || !conventionalCommit.test(message)) {
  console.error("Mensaje inválido. Usa: tipo(alcance opcional): descripción");
  console.error(
    "Tipos: feat, fix, docs, style, refactor, test, chore, perf, build, ci, revert",
  );
  process.exit(1);
}