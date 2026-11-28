/**
 * LocalRater — question suggestion admin-notification Flow
 * -------------------------------------------------------------
 * Creates (or updates) a Directus Flow (event hook on lr_question_suggestions
 * item creation) that emails the admin via Directus's own configured SMTP
 * transport whenever a visitor suggests a new question OR an amendment to an
 * existing one. Idempotent by Flow name — converges the flow/operation
 * content on every run instead of only creating once. Only ever touches this
 * one flow — never any of this shared instance's other flows.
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
const OPERATION_KEY = 'notify_admin_question_suggestion';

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

const SUBJECT = 'LocalRater — Yeni soru önerisi/değişiklik / New question suggestion or amendment';

const EMAIL_BODY = `
<p>LocalRater'a yeni bir soru önerisi/değişiklik talebi geldi.</p>
<p><strong>Tür:</strong> {{$trigger.payload.kind}}</p>
<p><strong>Kategori:</strong> {{$trigger.payload.category_name_tr}} / {{$trigger.payload.category_name_en}}</p>
<p><strong>İlgili soru (varsa):</strong> {{$trigger.payload.question_label_tr}} / {{$trigger.payload.question_label_en}}</p>
<p><strong>Öneri:</strong> {{$trigger.payload.suggestion_text}}</p>
<p><strong>İletişim e-postası (varsa):</strong> {{$trigger.payload.contact_email}}</p>
<p><a href="${DIRECTUS_ADMIN_URL}">Directus admin'de görüntüle</a></p>
`.trim();

async function run() {
  let flow = await findFlow();

  if (!flow) {
    flow = (
      await api('/flows', {
        method: 'POST',
        body: JSON.stringify({
          name: FLOW_NAME,
          icon: 'lightbulb',
          description: 'Emails the admin when a new lr_question_suggestions row is created (new question or amendment).',
          status: 'active',
          trigger: 'event',
          accountability: 'all',
          options: {
            type: 'action',
            scope: ['items.create'],
            collections: ['lr_question_suggestions'],
          },
        }),
      })
    ).data;
    console.log(`+ created flow: ${FLOW_NAME} (${flow.id})`);
  } else {
    console.log(`= flow exists: ${FLOW_NAME} (${flow.id})`);
  }

  const operationBody = {
    to: [ADMIN_NOTIFY_EMAIL],
    subject: SUBJECT,
    type: 'wysiwyg',
    body: EMAIL_BODY,
  };

  if (!flow.operation) {
    const operation = await api('/operations', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Notify admin',
        key: OPERATION_KEY,
        type: 'mail',
        position_x: 19,
        position_y: 1,
        flow: flow.id,
        options: operationBody,
      }),
    });
    console.log(`+ created operation: ${OPERATION_KEY} (${operation.data.id})`);

    await api(`/flows/${flow.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ operation: operation.data.id }),
    });
    console.log('+ linked operation as flow entrypoint');
  } else {
    await api(`/operations/${flow.operation}`, {
      method: 'PATCH',
      body: JSON.stringify({ options: operationBody }),
    });
    console.log(`~ updated operation content: ${flow.operation}`);
  }

  console.log(`Flow apply complete. Notifications go to: ${ADMIN_NOTIFY_EMAIL}`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
