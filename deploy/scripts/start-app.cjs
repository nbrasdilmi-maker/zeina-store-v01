#!/usr/bin/env node
/**
 * زينة ستور — مُشغّل التطبيق (Node launcher)
 * PM2 cluster يمرّر معاملات إضافية إلى السكربت، لذلك نشغّل Next.js
 * في عملية فرعية بأمر نظيف تماماً (start -p 3000 -H 0.0.0.0)
 */
const { spawn } = require("node:child_process");

const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: process.env.PORT || "3000",
  HOSTNAME: "0.0.0.0",
};

const nextBin = "/app/node_modules/next/dist/bin/next";

const child = spawn(process.execPath, [nextBin, "start", "-p", env.PORT, "-H", env.HOSTNAME], {
  cwd: "/app",
  env,
  stdio: "inherit",
});

const forward = (signal) => {
  try {
    child.kill(signal);
  } catch {
    /* تجاهل */
  }
};

process.on("SIGINT", () => forward("SIGINT"));
process.on("SIGTERM", () => forward("SIGTERM"));

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
