/** "Ada Lovelace" -> "AL", "ada" -> "A". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return (
    letters
      // The first character, not the first UTF-16 unit: "𠮷" is two units.
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toUpperCase()
  );
}
