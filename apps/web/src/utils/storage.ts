/** localStorage tolerante a entornos sin DOM (tests/node). */
export function getStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
