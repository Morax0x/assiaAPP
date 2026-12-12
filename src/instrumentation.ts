export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAlertsScheduler } = await import("./instrumentation-node");
    startAlertsScheduler();
    const { startTrashPurge } = await import("./lib/trash-purge");
    startTrashPurge();
  }
}
