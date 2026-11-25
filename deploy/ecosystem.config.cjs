/* ==========================================================
 *  زينة ستور — إعداد PM2 داخل الحاوية (نفسه محلياً وعلى السيرفر)
 *  ملاحظة: نستخدم مُشغّل Node (start-app.cjs) لأن PM2 cluster يُمرّر
 *  معاملات إضافية تُربك واجهة Next.js في وضع production.
 * ========================================================== */
module.exports = {
  apps: [
    {
      name: "zeina-web",
      script: "/app/scripts/start-app.cjs",
      interpreter: "node",
      cwd: "/app",
      // عدد النسخ: 1 افتراضياً (مستقر مع كاش Next)، ويمكن رفعه من ملف .env
      instances: Number(process.env.PM2_INSTANCES || 1),
      exec_mode: "cluster",
      autorestart: true,
      max_memory_restart: "700M",
      kill_timeout: 8000,
      listen_timeout: 15000,
      time: true,
      merge_logs: true,
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        HOSTNAME: "0.0.0.0",
      },
      error_file: "/app/logs/pm2-error.log",
      out_file: "/app/logs/pm2-out.log",
    },
  ],
};
