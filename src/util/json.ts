/**
 * Parses a single JSON document, or newline-delimited JSON (JSONL) when the
 * whole text is not one valid document. Throws if neither form is valid.
 */
export function parseJsonOrJsonl(text: string): unknown[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  try {
    return [JSON.parse(trimmed)];
  } catch {
    return trimmed
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }
}
