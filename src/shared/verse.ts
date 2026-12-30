import * as z from 'zod';

/**
 * The contract between whoever writes the Chorus's verse and the game. The writer can be a person (content/verses.ts)
 * or an AI model behind a server function. The game trusts neither: everything goes through parseVerse first.
 */

export const OMEN_KINDS = ['crowd', 'fog', 'grudges', 'feast', 'sunny'] as const;
export type OmenKind = (typeof OMEN_KINDS)[number];

export const LIMITS = { title: 60, verse: 620, line: 120, omens: 2 };
/** 한글은 같은 뜻을 더 짧게 쓴다. 한국어판에서는 최소 길이를 40자로 낮췄다. */
export const VERSE_MIN = 40;

/** Plain spoken text only. It gets shown on screen and may be read aloud, so no markup, links or control characters. */
const spoken = (min: number, max: number): z.ZodString =>
  z.string()
    .min(min)
    .max(max)
    .regex(/^[^<>{}[\]\\|`\p{Cc}]*$/u, 'has characters that cannot be read aloud')
    .regex(/^(?!.*(?:https?:|www\.|@\w)).*$/iu, 'has a link or a handle in it')
    .regex(/^\S(?:.*\S)?$/u, 'starts or ends with a space');

export const verseSchema = z.strictObject({
  title: spoken(4, LIMITS.title),
  verse: spoken(VERSE_MIN, LIMITS.verse),
  /** What changes in the next realm. */
  omens: z.array(z.strictObject({ kind: z.enum(OMEN_KINDS), line: spoken(8, LIMITS.line) })).min(1).max(LIMITS.omens),
});

export type Verse = z.infer<typeof verseSchema>;
export type Parsed = { ok: true; verse: Verse } | { ok: false; problems: string[] };

/** Accepts JSON text or an object. Anything unexpected is refused whole, never patched up. */
export function parseVerse(input: unknown): Parsed {
  let value = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, problems: ['not valid JSON'] };
    }
  }
  const checked = verseSchema.safeParse(value);
  if (!checked.success) return { ok: false, problems: checked.error.issues.map((i) => `${i.path.join('.') || 'verse'}: ${i.message}`) };
  const kinds = checked.data.omens.map((o) => o.kind);
  if (new Set(kinds).size !== kinds.length) return { ok: false, problems: ['omens: the same omen twice'] };
  return { ok: true, verse: checked.data };
}
