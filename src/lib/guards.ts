/** Small runtime guards for loose upstream/persisted payloads. */

/** Returns the value as an array, or an empty array for any malformed value. */
export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Returns a string for primitive values and common WordPress-style wrappers. */
export function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of ['rendered', 'text', 'value']) {
      if (typeof record[key] === 'string') return record[key] as string;
    }
  }
  return '';
}
