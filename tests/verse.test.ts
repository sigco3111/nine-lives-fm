import { describe, expect, it } from 'vitest';
import { writtenVerse } from '../src/content/verses.ts';
import { LIMITS, parseVerse, type Verse } from '../src/shared/verse.ts';
import { newDeeds, type Deeds } from '../src/sim/deeds.ts';

const good = (): Verse => ({ title: 'How he beat the bull', verse: 'He came, he saw, he sat on it. The Chorus has seen worse, though not this week.', omens: [{ kind: 'fog', line: 'A fog is coming in.' }] });
const problems = (value: unknown): string => { const r = parseVerse(value); return r.ok ? '' : r.problems.join('; '); };

describe('parseVerse accepts', () => {
  it('a correct verse, as an object or as JSON text', () => {
    expect(parseVerse(good())).toEqual({ ok: true, verse: good() });
    expect(parseVerse(JSON.stringify(good()))).toEqual({ ok: true, verse: good() });
  });
  it('two different omens, and the punctuation people really use', () => {
    expect(problems({ ...good(), title: 'Café owner: “not my vase” – it was', omens: [...good().omens, { kind: 'feast', line: 'More fish ahead.' }] })).toBe('');
  });
});

describe('parseVerse refuses', () => {
  const cases: [string, unknown, RegExp][] = [
    ['text that is not JSON', 'Sing, O Muse!', /not valid JSON/],
    ['JSON wrapped in a code fence', `\`\`\`json\n${JSON.stringify(good())}\n\`\`\``, /not valid JSON/],
    ['JSON with chatter after it', `${JSON.stringify(good())} Hope that helps!`, /not valid JSON/],
    ['null', null, /expected object/],
    ['a missing title', { ...good(), title: undefined }, /title/],
    ['an extra field', { ...good(), lives: 99 }, /lives|unrecognized/i],
    ['an extra field inside an omen', { ...good(), omens: [{ ...good().omens[0], damage: 5 }] }, /damage|unrecognized/i],
    ['no omens', { ...good(), omens: [] }, /omens/],
    ['three omens', { ...good(), omens: [1, 2, 3].map(() => good().omens[0]) }, /omens/],
    ['an omen that is not on the list', { ...good(), omens: [{ kind: 'release_kraken', line: 'There is a kraken now.' }] }, /omens\.0\.kind/],
    ['the same omen twice', { ...good(), omens: [good().omens[0], good().omens[0]] }, /twice/],
    ['a verse that is too long', { ...good(), verse: 'a'.repeat(LIMITS.verse + 1) }, /verse/],
    ['a verse that is barely there', { ...good(), verse: 'Meow.' }, /verse/],
    ['HTML', { ...good(), title: '<img src=x onerror=alert(1)>' }, /read aloud/],
    ['a link', { ...good(), verse: `${good().verse} Visit https://example.com now.` }, /link/],
    ['line breaks', { ...good(), title: 'How he\nbeat it' }, /read aloud/],
  ];
  it.each(cases)('%s', (_name, value, reason) => expect(problems(value)).toMatch(reason));
});

describe('the written verse', () => {
  it('passes the same checks as an AI one, whatever happened', () => {
    for (const realm of ['ruins', 'garden', 'below', 'forge', 'above'] as const) for (const deaths of [0, 1, 2, 7]) for (const vases of [0, 1, 40]) for (const napSeconds of [0, 30]) for (const hitsTaken of [0, 20]) {
      const d: Deeds = { ...newDeeds(realm), deaths, vases, napSeconds, hitsTaken, lastKiller: deaths ? 'a hairdo' : null, felled: { pot: 3 }, sardines: 4 };
      expect(problems(writtenVerse(d))).toBe('');
    }
  });
  it('is about what really happened', () => {
    const v = writtenVerse({ ...newDeeds('below'), felled: { bones: 4, gravy: 1 }, deaths: 2, lastKiller: 'a ghost', vases: 1, swings: { opener: 3, herring: 40, yarn: 0, pan: 0, fork: 0, bow: 0, wand: 0 } });
    expect(v.verse).toContain('그는 적 5마리를 쓰러뜨렸다. 주로 청어로 싸웠다.');
    expect(v.verse).toContain('죽은 횟수는 2번.');
    expect(writtenVerse({ ...newDeeds('garden'), vases: 9 }).verse).toContain('화병 9개를 깼다');
  });
  it('is kind to people having a hard time', () => {
    expect(writtenVerse({ ...newDeeds('ruins'), deaths: 5 }).omens.map((o) => o.kind)).toEqual(['feast', 'sunny']);
    expect(writtenVerse({ ...newDeeds('ruins'), hitsTaken: 2 }).omens.map((o) => o.kind)).toContain('crowd');
  });
});
