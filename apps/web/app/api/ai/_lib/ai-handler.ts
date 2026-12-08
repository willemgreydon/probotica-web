import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runStructuredAI } from '@/lib/ai/openai';

export const InputSchema = z.object({
  input: z.string().trim().min(1).max(6000),
});

export function noStoreJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleAiRoute(scenario: string, systemPrompt: string, req: Request) {
  const parsed = InputSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return noStoreJson({ ok: false, error: 'Invalid request payload.' }, 400);
  }

  try {
    const result = await runStructuredAI(systemPrompt, parsed.data.input);
    return noStoreJson({ scenario, ...result });
  } catch {
    return noStoreJson({ ok: false, error: 'AI processing failed.' }, 500);
  }
}
