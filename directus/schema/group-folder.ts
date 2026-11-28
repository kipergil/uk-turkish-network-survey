/**
 * LocalRater — group all lr_* collections under a "Local Rater" folder
 * -------------------------------------------------------------
 * A Directus "folder" is a directus_collections row with schema: null (no
 * physical table) — purely a visual grouping node in the admin's Data Model
 * sidebar. This creates exactly one such folder and points every lr_*
 * collection's meta.group at it. Idempotent; touches nothing outside lr_*
 * plus the one new folder row.
 *
 * Run: npx tsx directus/schema/group-folder.ts
 */
import 'dotenv/config';
import { col } from '../lib/client.js';

const DIRECTUS_URL = process.env.DIRECTUS_URL!;
const ADMIN_TOKEN = process.env.DIRECTUS_ADMIN_TOKEN!;

const FOLDER_KEY = 'local_rater';

const LR_COLLECTIONS = [
  'countries', 'survey_editions', 'categories', 'questions', 'question_options',
  'regions', 'submissions', 'answers', 'subscribers', 'recovery_codes', 'recovery_emails',
  'question_suggestions',
].map(col);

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

async function ensureFolder(): Promise<void> {
  const existing = await api(`/collections/${FOLDER_KEY}`).catch(() => null);
  if (existing) {
    console.log(`= folder exists: ${FOLDER_KEY}`);
    return;
  }
  await api('/collections', {
    method: 'POST',
    body: JSON.stringify({
      collection: FOLDER_KEY,
      schema: null,
      meta: {
        icon: 'poll',
        note: 'LocalRater — survey app collections (lr_*) live here',
      },
    }),
  });
  console.log(`+ created folder: ${FOLDER_KEY}`);
}

async function ensureGrouped(collection: string): Promise<void> {
  const current = await api(`/collections/${collection}`);
  if (current.data.meta?.group === FOLDER_KEY) {
    console.log(`= already grouped: ${collection}`);
    return;
  }
  await api(`/collections/${collection}`, {
    method: 'PATCH',
    body: JSON.stringify({ meta: { group: FOLDER_KEY } }),
  });
  console.log(`~ grouped ${collection} under ${FOLDER_KEY}`);
}

async function run() {
  await ensureFolder();
  for (const collection of LR_COLLECTIONS) {
    await ensureGrouped(collection);
  }
  console.log('Group folder apply complete.');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
