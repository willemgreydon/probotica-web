import { NextResponse } from 'next/server';
import { z } from 'zod';
import { openai, isAiAuthorized, runStructuredAI } from '@/lib/ai/openai';

export const InputSchema = z.object({
  input: z.string().trim().min(1).max(6000),
});

export function noStoreJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

const AI_DEMO_DATA = { summary: 'Demo mode active. Set PROBOTICA_AI_SECRET to enable live inference.', nextSteps: [], recommendations: [], risks: [], estimatedImpact: 'N/A' };

export async function handleAiRoute(scenario: string, systemPrompt: string, req: Request) {
  const parsed = InputSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return noStoreJson({ ok: false, error: 'Invalid request payload.' }, 400);
  }

  // fail-closed: live key present but no valid auth → demo response, never real inference
  if (openai && !isAiAuthorized(req)) {
    return noStoreJson({ scenario, ok: true, fallback: true, data: AI_DEMO_DATA });
  }

  try {
    const result = await runStructuredAI(systemPrompt, parsed.data.input);
    return noStoreJson({ scenario, ...result });
  } catch {
    return noStoreJson({ ok: false, error: 'AI processing failed.' }, 500);
  }
}
