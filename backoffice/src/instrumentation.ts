export async function onRequestError() {
  // Required export — no-op
}

export async function register() {
  // Only run on the server (not edge)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const apiKey = process.env.CLOUDBEDS_API_KEY;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL;

    if (!apiKey || !appUrl) {
      console.log("[Cloudbeds Webhook] Skipped — missing CLOUDBEDS_API_KEY or NEXT_PUBLIC_APP_URL/VERCEL_URL");
      return;
    }

    const webhookUrl = `${appUrl.startsWith("http") ? appUrl : `https://${appUrl}`}/api/cloudbeds/webhook`;

    // Delay to let the server fully start
    setTimeout(async () => {
      try {
        const { subscribeCloudbeds } = await import("@/app/api/cloudbeds/subscribe/route");
        const result = await subscribeCloudbeds(webhookUrl);
        const success = result.subscriptions?.filter((s: any) => s.success).length || 0;
        const failed = result.subscriptions?.filter((s: any) => !s.success).length || 0;
        console.log(`[Cloudbeds Webhook] Subscribed to ${webhookUrl} — ${success} ok, ${failed} failed`);
      } catch (err) {
        console.error("[Cloudbeds Webhook] Auto-subscribe failed:", err);
      }
    }, 3000);
  }
}
