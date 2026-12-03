export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __grievanceScheduler?: NodeJS.Timeout };
  if (g.__grievanceScheduler) return;

  const { runScheduledChecks } = await import("./lib/grievance-service");
  const run = async () => {
    try {
      await runScheduledChecks();
    } catch (e) {
      console.error("[scheduler] error", e);
    }
  };

  // Run on startup (survive restart)
  void run();
  g.__grievanceScheduler = setInterval(run, 30_000);
}
