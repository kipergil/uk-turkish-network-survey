/**
 * LocalRater — question suggestion admin-notification Flow
 * -------------------------------------------------------------
 * Creates a Directus Flow (event hook on lr_question_suggestions item
 * creation) that emails the admin via Directus's own configured SMTP
 * transport whenever a visitor suggests a new question. Idempotent by Flow
 * name. Only ever creates NEW flow/operation rows — never touches any of
 * this shared instance's existing flows.
 *
 * Requires DIRECTUS_ADMIN_TOKEN (Flows are a system collection outside the
 * LocalRater Service role's lr_*-only scope).
 *
 * Run: npx tsx directus/flows/question-suggestion-flow.ts
 */
import 'dotenv/config';

const DIRECTUS_URL = process.env.DIRECTUS_URL!;
const ADMIN_TOKEN = process.env.DIRECTUS_ADMIN_TOKEN!;
const ADMIN_NOTIFY_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || 'kipergil@gmail.com';
const DIRECTUS_ADMIN_URL = `${DIRECTUS_URL}/admin/content/lr_question_suggestions`;

const FLOW_NAME = 'LocalRater — notify admin of question suggestion';

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(`${DIRECTUS_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${ADMIN_TOKEN}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status}: ${body}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function findFlow() {
  const json = await api(`/flows?filter=${encodeURIComponent(JSON.stringify({ name: { _eq: FLOW_NAME } }))}&limit=1`);
  return json?.data?.[0] ?? null;
}

const EMAIL_BODY = `
<p>LocalRater'a yeni bir soru önerisi geldi.</p>
<p><strong>Kategori:</strong> {{$trigger.payload.category_name_tr}} / {{$trigger.payload.category_name_en}}</p>
<p><strong>Öneri:</strong> {{$trigger.payload.suggestion_text}}</p>
<p><strong>İletişim e-postası (varsa):</strong> {{$trigger.payload.contact_email}}</p>
<p><a href="${DIRECTUS_ADMIN_URL}">Directus admin'de görüntüle</a></p>
`.trim();

async function run() {
  const existing = await findFlow();
  if (existing) {
    console.log(`= flow exists: ${FLOW_NAME} (${existing.id})`);
    console.log('Delete it in Directus admin first if you want this script to recreate it with updated content.');
    return;
  }

  const flow = await api('/flows', {
    method: 'POST',
    body: JSON.stringify({
      name: FLOW_NAME,
      icon: 'lightbulb',
      description: 'Emails the admin when a new lr_question_suggestions row is created.',
      status: 'active',
      trigger: 'event',
      accountability: 'all',
      options: {
        type: 'action',
        scope: ['items.create'],
        collections: ['lr_question_suggestions'],
      },
    }),
  });
  console.log(`+ created flow: ${FLOW_NAME} (${flow.data.id})`);

  const operation = await api('/operations', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Notify admin',
      key: 'notify_admin_question_suggestion',
      type: 'mail',
      position_x: 19,
      position_y: 1,
      flow: flow.data.id,
      options: {
        to: [ADMIN_NOTIFY_EMAIL],
        subject: 'LocalRater — Yeni soru önerisi / New question suggestion',
        type: 'wysiwyg',
        body: EMAIL_BODY,
      },
    }),
  });
  console.log(`+ created operation: notify_admin_question_suggestion (${operation.data.id})`);

  await api(`/flows/${flow.data.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ operation: operation.data.id }),
  });
  console.log('+ linked operation as flow entrypoint');

  console.log(`Flow apply complete. Notifications go to: ${ADMIN_NOTIFY_EMAIL}`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
