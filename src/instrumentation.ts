export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Only run cron on nodejs server environment
    if (process.env.ENABLE_CRON !== "false") {
      try {
        const { startCronJob } = await import("@/lib/cron");
        startCronJob();
        console.log("[Instrumentation] Automated sync cronjob registered on server startup.");
      } catch (err) {
        console.error("[Instrumentation] Failed to auto-start cronjob:", err);
      }
    }
  }
}
