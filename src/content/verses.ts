import type { Verse } from '../shared/verse.ts';
import { favourite, totalFelled, type Deeds } from '../sim/deeds.ts';
import type { OmenKind, RealmId, WeaponId } from '../sim/types.ts';

const OMENS: Record<OmenKind, string> = {
  crowd: '더 많이 몰려온다.',
  fog: '안개가 몰려온다.',
  grudges: '더 세게 때린다.',
  feast: '물고기가 넉넉하다.',
  sunny: '더 빨리 배운다.',
};

const TITLES: Record<RealmId, string> = { ruins: '황소를 이긴 방법', garden: '그녀와 눈을 맞춘 방법', below: '죽음을 지나간 방법', forge: '렌즈를 찾은 방법', above: '신 위에 앉은 방법' };
const WEAPON_WORDS: Record<WeaponId, string> = { opener: '서류 개봉 칼로', herring: '청어로', pan: '프라이팬으로', yarn: '털실로', fork: '토스트 포크로', bow: '고무줄로', wand: '깃털 달린 막대기로' };

/** The easier you found it, the worse the weather gets. Struggle, and the gods lose interest. */
export function omensFor(d: Deeds): OmenKind[] {
  const out: OmenKind[] = [];
  if (d.deaths >= 2) out.push('feast', 'sunny');
  else if (d.hitsTaken <= 8) out.push('crowd');
  else out.push(d.vases >= 8 ? 'grudges' : 'fog');
  if (out.length < 2 && d.napSeconds > 8) out.push('sunny');
  return out.slice(0, 2);
}

/** The worst thing he did, for the second line. */
function confession(d: Deeds): string {
  if (d.vases >= 8) return `게다가 화병 ${d.vases}개를 깼다. 그 화병들은 아무 잘못도 없었다.`;
  if (d.napSeconds > 5) return `그 와중에 ${Math.round(d.napSeconds)}초 동안 잠들었다. 아무도 보지 못했다.`;
  if (d.deaths > 0) return `죽은 횟수는 ${d.deaths}번. 우리는 그 일을 입에 올리지 않는다.`;
  if (d.specials > 5) return `화를 낸 횟수는 ${d.specials}번. 장관이었다.`;
  return '한 번도 죽지 않았다. 그는 그 이야기를 계속 꺼낸다.';
}

/** Written by hand, for when there is no AI to ask. The facts come from the deeds, so it's still about what you did. */
export function writtenVerse(d: Deeds): Verse {
  const first = `그는 적 ${totalFelled(d)}마리를 쓰러뜨렸다. 주로 ${WEAPON_WORDS[favourite(d)]} 싸웠다.`;
  return { title: TITLES[d.realm], verse: `${first} ${confession(d)}`, omens: omensFor(d).map((kind) => ({ kind, line: OMENS[kind] })) };
}
