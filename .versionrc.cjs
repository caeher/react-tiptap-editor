/** @type {import("standard-version").Configuration} */
module.exports = {
  header: `# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/) y [Semantic Versioning](https://semver.org/lang/es/).

`,
  types: [
    { type: "feat", section: "Features" },
    { type: "fix", section: "Correcciones" },
    { type: "perf", section: "Rendimiento" },
    { type: "revert", section: "Reverts" },
    { type: "docs", section: "Documentación" },
    { type: "test", section: "Tests" },
    { type: "build", section: "Build", hidden: true },
    { type: "chore", section: "Mantenimiento", hidden: true },
    { type: "refactor", section: "Refactors", hidden: true },
    { type: "style", section: "Estilos", hidden: true },
    { type: "ci", section: "CI", hidden: true },
  ],
  releaseCommitMessageFormat: "chore(release): {{currentTag}}",
  skip: { commit: false, tag: false },
  bumpFiles: [{ filename: "package.json", type: "json" }],
};