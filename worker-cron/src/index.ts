export interface Env {
  CRON_SECRET: string;
  API_BASE_URL?: string;
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    const apiBase = env.API_BASE_URL || "https://api.yourapp.in";
    const res = await fetch(`${apiBase}/api/internal/cron/daily`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CRON_SECRET}`,
      },
    });
    if (!res.ok) {
      throw new Error(`Daily cron failed with status ${res.status}`);
    }
  },
};
