/**
 * Recursively removes all undefined values from objects and arrays
 * while preserving Firestore FieldValue, Timestamp, Date, and primitive types.
 */
export function sanitizeFirestoreData<T>(data: T): T {
  if (data === undefined) {
    return null as unknown as T;
  }

  if (data === null || typeof data !== 'object') {
    return data;
  }

  // Preserve Date
  if (data instanceof Date) {
    return data;
  }

  // Preserve Firestore FieldValue or Timestamp (checking by presence of toMillis or isEqual or constructor name)
  const obj = data as Record<string, unknown>;
  if (
    typeof obj.toMillis === 'function' ||
    typeof obj.isEqual === 'function' ||
    obj._methodName !== undefined
  ) {
    return data;
  }

  // Arrays
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeFirestoreData(item)) as unknown as T;
  }

  // Plain objects
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = sanitizeFirestoreData(value);
    }
  }

  return result as T;
}
