import webPush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
const subject = Deno.env.get("VAPID_SUBJECT");
const cronSecret = Deno.env.get("VOCAB_PUSH_CRON_SECRET");
const allowedEndpoint = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com)\/[^\s#]+$/;

Deno.serve(async (request) => {
  if (request.method === "GET") {
    return Response.json({ publicKey: publicKey || null }, {
      status: publicKey && privateKey && subject && cronSecret ? 200 : 503,
      headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" }
    });
  }
  if (request.method !== "POST" || !cronSecret || request.headers.get("X-Vocab-Push-Secret") !== cronSecret) {
    return new Response(null, { status: 403 });
  }
  if (!subject || !publicKey || !privateKey) return new Response(null, { status: 503 });

  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await client.rpc("vocab_claim_push_reminders");
  if (error) return Response.json({ error: "Could not load due reminders" }, { status: 500 });
  let sent = 0;
  let failed = 0;
  let expired = 0;
  for (let index = 0; index < data.length; index += 20) {
    await Promise.all(data.slice(index, index + 20).map(async ({ endpoint, subscription }) => {
      if (!allowedEndpoint.test(endpoint) || subscription.endpoint !== endpoint) { failed++; return; }
      try {
        await webPush.sendNotification(subscription, JSON.stringify({ type: "daily-review" }), {
          TTL: 1800, timeout: 5000, vapidDetails: { subject, publicKey, privateKey }
        });
        sent++;
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          const result = await client.rpc("vocab_delete_push_reminder", { push_endpoint: endpoint });
          if (result.error) failed++;
          else expired++;
        } else failed++;
      }
    }));
  }
  console.log(JSON.stringify({ sent, expired, failed }));
  return Response.json({ sent, expired, failed });
});
