/** "Ada Lovelace" -> "AL", "ada" -> "A". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}
