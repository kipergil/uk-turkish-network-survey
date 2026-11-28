import { Router } from 'express';
import { z } from 'zod';
import { col, createItem, directus, readItems } from '../lib/directus.js';
import { writeRateLimiter } from '../middleware/rateLimit.js';
import type { SuggestQuestionRequest } from '../../../shared/api-types.js';
import type { Category, Question } from '../../../shared/types.js';

export const questionSuggestionsRouter = Router();

const suggestSchema = z.object({
  categoryId: z.string().uuid(),
  editionId: z.string().uuid(),
  suggestionText: z.string().trim().min(5).max(1000),
  contactEmail: z.string().email().optional(),
  questionId: z.string().uuid().optional(),
});

questionSuggestionsRouter.post('/', writeRateLimiter({ limit: 5 }), async (req, res) => {
  const parsed = suggestSchema.safeParse(req.body as SuggestQuestionRequest);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
  const { categoryId, editionId, suggestionText, contactEmail, questionId } = parsed.data;

  const categories = (await directus.request(
    readItems(col('categories') as any, { filter: { id: { _eq: categoryId } }, limit: 1 }),
  )) as Category[];
  const category = categories[0];
  if (!category) return res.status(404).json({ error: 'Category not found' });

  let question: Question | undefined;
  if (questionId) {
    const questions = (await directus.request(
      readItems(col('questions') as any, { filter: { id: { _eq: questionId } }, limit: 1 }),
    )) as Question[];
    question = questions[0];
    if (!question) return res.status(404).json({ error: 'Question not found' });
  }

  // Creating this row is the event a Directus Flow listens on to notify the
  // admin by email (see directus/flows/question-suggestion-flow.ts). `kind`
  // is derived here, never trusted from the client.
  await directus.request(
    createItem(col('question_suggestions') as any, {
      kind: question ? 'amend_question' : 'new_question',
      category_id: categoryId,
      edition_id: editionId,
      question_id: question?.id ?? null,
      category_name_tr: category.name_tr,
      category_name_en: category.name_en,
      question_label_tr: question?.label_tr ?? null,
      question_label_en: question?.label_en ?? null,
      suggestion_text: suggestionText,
      contact_email: contactEmail ?? null,
      status: 'new',
    } as any),
  );

  res.json({ ok: true });
});
