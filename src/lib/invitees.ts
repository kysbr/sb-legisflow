/**
 * Outside guests (resource persons, offices) typed one per line as
 * "Name <email>" or just "email". No imports, so it can be unit-tested.
 * Returns the guests, or a sentence saying which line is wrong.
 */
export function parseInvitees(text: string): { name: string; email: string }[] | string {
  const out: { name: string; email: string }[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.*?)\s*<\s*([^<>\s]+)\s*>$/) ?? line.match(/^()(\S+)$/);
    const email = m?.[2]?.toLowerCase();
    if (!m || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return `"${line}" is not an email address. Write one guest per line, like: Juan dela Cruz <juan@example.com>`;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    out.push({ name: m[1].replace(/^["']|["']$/g, "").trim(), email });
  }
  return out;
}

/** The reverse, for editing: one "Name <email>" per line. */
export function formatInvitees(list: { name: string | null; email: string | null }[]): string {
  return list
    .filter((g) => g.email)
    .map((g) => (g.name ? `${g.name} <${g.email}>` : String(g.email)))
    .join("\n");
}
