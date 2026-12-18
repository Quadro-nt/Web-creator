/**
 * The AI assistant (editor "IA" tab, landing copy and /api/ai-suggest) is off unless
 * NEXT_PUBLIC_AI_ENABLED is 'true'. Next.js inlines NEXT_PUBLIC_* at build time,
 * so turning it on or off takes a new build.
 */
export function isAiEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AI_ENABLED === 'true'
}
