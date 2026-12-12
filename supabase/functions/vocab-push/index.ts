import webPush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
const subject = Deno.env.get("VAPID_SUBJECT");
const cronSecret = Deno.env.get("VOCAB_PUSH_CRON_SECRET");
const allowedEndpoint = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com)\/[^\s#]+$/;
const vapid = () => ({ subject: subject!, publicKey: publicKey!, privateKey: privateKey! });

async function sendBatch(client: ReturnType<typeof createClient>, rows: { endpoint: string; subscription: any }[], payload: unknown) {
  let sent = 0;
  let failed = 0;
  let expired = 0;
  for (let index = 0; index < rows.length; index += 20) {
    await Promise.all(rows.slice(index, index + 20).map(async ({ endpoint, subscription }) => {
      if (!allowedEndpoint.test(endpoint) || subscription?.endpoint !== endpoint) { failed++; return; }
      try {
        await webPush.sendNotification(subscription, JSON.stringify(payload), {
          TTL: 1800, timeout: 5000, vapidDetails: vapid()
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
  return { sent, expired, failed };
}

async function notifyFriendMessage(client: ReturnType<typeof createClient>, payload: Record<string, unknown>) {
  const recipient = typeof payload.recipient === "string" ? payload.recipient : "";
  const sender = typeof payload.sender === "string" ? payload.sender : "";
  if (!/^[0-9a-f-]{36}$/i.test(recipient) || !/^[0-9a-f-]{36}$/i.test(sender) || recipient === sender) {
    return Response.json({ error: "Invalid message recipients" }, { status: 400 });
  }
  const senderName = typeof payload.sender_name === "string" && payload.sender_name.trim() ? payload.sender_name.trim().slice(0, 30) : "学习伙伴";
  const preview = String(payload.body || "").replace(/\s+/g, " ").trim().slice(0, 90);
  const messageId = typeof payload.message_id === "string" ? payload.message_id : "";
  const { data, error } = await client.rpc("vocab_claim_message_subscriptions", { target: recipient });
  if (error) return Response.json({ error: "Could not load push subscriptions" }, { status: 500 });
  const notification = {
    type: "friend-message",
    title: `${senderName} 发来一条消息`,
    body: preview || "打开应用查看新消息",
    url: "./?view=partners&tab=messages",
    tag: messageId ? `vocab-message-${messageId}` : "vocab-message",
    message_id: messageId
  };
  const result = await sendBatch(client, data || [], notification);
  console.log(JSON.stringify({ kind: "message", ...result }));
  return Response.json(result);
}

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

  const body = await request.json().catch(() => ({} as Record<string, unknown>));
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (body?.type === "message") return notifyFriendMessage(client, body);

  const { data, error } = await client.rpc("vocab_claim_push_reminders");
  if (error) return Response.json({ error: "Could not load due reminders" }, { status: 500 });
  const result = await sendBatch(client, data || [], { type: "daily-review" });
  console.log(JSON.stringify({ kind: "reminder", ...result }));
  return Response.json(result);
});
