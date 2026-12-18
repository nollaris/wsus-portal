export function findDuplicateKeys<T>(
  items: T[],
  getKey: (item: T) => string
): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const item of items) {
    const key = getKey(item);
    if (seen.has(key)) {
      duplicates.add(key);
    }
    seen.add(key);
  }

  return [...duplicates];
}

export function warnOnDuplicateKeysInDev<T>(
  context: string,
  items: T[],
  getKey: (item: T) => string
): void {
  if (process.env.NODE_ENV === "production") return;
  const duplicates = findDuplicateKeys(items, getKey);
  if (duplicates.length > 0) {
    console.warn(
      `[key-validation] Duplicate keys detected in ${context}: ${duplicates.join(", ")}`
    );
  }
}
