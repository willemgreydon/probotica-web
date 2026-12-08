import { handleAiRoute } from '../_lib/ai-handler';
export const runtime = 'nodejs';
export function POST(req: Request) {
  return handleAiRoute(
    'content-studio',
    'You are ProBotica AI. Return strict JSON with summary, recommendations, risks, nextSteps, estimatedImpact.',
    req,
  );
}
