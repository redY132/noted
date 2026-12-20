import type { Attempt } from './assessment.ts'
// Submission time is immutable. A later challenge can revise a mark without creating a new attempt.
export function mergeAttempts(preferred: Attempt[], other: Attempt[]) {
  const values = new Map<string, Attempt>()
  for (const attempt of [...other, ...preferred]) {
    const previous = values.get(attempt.id)
    if (!previous || (previous.updated ?? previous.at) <= (attempt.updated ?? attempt.at))
      values.set(attempt.id, attempt)
  }
  return [...values.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
}
