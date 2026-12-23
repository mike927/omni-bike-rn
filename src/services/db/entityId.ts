const RANDOM_RADIX = 36;
const RANDOM_ID_LENGTH = 8;

/** A row id that sorts by its kind and creation time, e.g. `session-1767225600000-k3x9a0qz`. */
export function createEntityId(prefix: string, nowMs: number): string {
  const randomPart = Math.random()
    .toString(RANDOM_RADIX)
    .slice(2, 2 + RANDOM_ID_LENGTH);
  return `${prefix}-${nowMs}-${randomPart}`;
}
