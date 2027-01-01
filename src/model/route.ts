const JOBS: Record<string, string> = { code: 'code', reason: 'step-by-step thinking', reasoning: 'step-by-step thinking' }
const POLICY: Record<string, string> = {
  cost: 'Sent to the cheapest engine, because it is set to Lowest cost',
  quality: 'Sent to the strongest engine, because it is set to Best quality',
}
/** Why Inferstack chose an engine, in plain words. Null for a reason we don't know, so the page shows only the raw value. */
export function routeWords(route: string): string | null {
  const [what, why = ''] = route.split(':')
  if (why === 'context_upgrade') return 'Moved to an engine with more room, because the text was too long for the first one'
  if (what === 'session_sticky') return 'Stayed on the same engine, so what it had already read was used again'
  if (what === 'escalated') return `Moved to the stronger model, because the job needs ${JOBS[why] ?? why}`
  if (what === 'new_session') return JOBS[why] ? `Sent to the stronger model, because the job needs ${JOBS[why]}` : 'Sent to the smaller model first, which is enough for this kind of job'
  return what === 'policy' ? (POLICY[why] ?? null) : null
}
