// Sends the rest-end notification to the user's devices.
// Called by the database (private.hand_over_rests) a few seconds before the end,
// with the id of the rest. The id is random and never leaves the server: whoever
// does not know it cannot send anything, so no login is needed here.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import * as webpush from 'npm:web-push@4.0.0';

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default,
  { auth: { persistSession: false } },
);

async function run<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// The key pair that identifies Forkout to Apple and Google. Created once.
async function pushKey() {
  const read = () => run(db.from('push_key').select('public_key, private_key').maybeSingle());
  const saved = await read();
  if (saved) return saved;
  const { publicKey, privateKey } = webpush.generateVAPIDKeys();
  await run(db.from('push_key').upsert({ only_row: true, public_key: publicKey, private_key: privateKey }, { ignoreDuplicates: true }));
  return (await read())!;
}

async function deliver(id: string) {
  const rest = await run(db.from('rest_alert').select('ends_at').eq('id', id).maybeSingle());
  if (!rest) return;
  const left = new Date(rest.ends_at).getTime() - Date.now();
  await new Promise(done => setTimeout(done, Math.min(Math.max(left, 0), 20000)));

  // skipped or changed in the meantime: the row is gone, or has another id
  const ended = await run(db.from('rest_alert').delete().eq('id', id).select('user_id, message').maybeSingle());
  if (!ended) return;

  const key = await pushKey();
  const devices = await run(db.from('push_subscription').select('endpoint, p256dh, auth').eq('user_id', ended.user_id));
  await Promise.all(devices!.map(async ({ endpoint, p256dh, auth }) => {
    const { headers, body } = webpush.generateRequestDetails(
      { endpoint, keys: { p256dh, auth } },
      JSON.stringify({ message: ended.message }),
      {
        vapidDetails: { subject: 'https://2prince7.github.io/forkout/', publicKey: key.public_key, privateKey: key.private_key },
        TTL: 60, // seconds: a late notification is of no use
        urgency: 'high',
      },
    );
    const answer = await fetch(endpoint, { method: 'POST', headers: headers as Record<string, string>, body });
    if (answer.status === 404 || answer.status === 410) await run(db.from('push_subscription').delete().eq('endpoint', endpoint)); // no longer valid
    else if (!answer.ok) console.error('Push refused', answer.status, await answer.text());
    else await answer.body?.cancel();
  }));
}

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const { id } = await request.json().catch(() => ({}));
  // without an id it only answers with the public key, which goes in js/config.js
  if (id === undefined) return Response.json({ publicKey: (await pushKey()).public_key });
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 400 });
  // answer at once and go on in the background: the database does not wait
  EdgeRuntime.waitUntil(deliver(id).catch(error => console.error(error)));
  return new Response(null, { status: 202 });
});
