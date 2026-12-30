import type { BossKind, RealmId } from '../sim/types.ts';

/** Who has the bubble. A boss with more than one head can give each of them a turn. */
export type Speaker = 'tuna' | 'boss' | 'head2' | 'head3';
/** One bubble: who, what, and whether they're shouting. Six words is a speech. */
export type Beat = [Speaker, string, 'loud'?];

export const REALM_NAMES: Record<RealmId, string> = { ruins: '납토스', garden: '정원', below: '아래층', forge: '대장간', above: '위층' };

export const BOSSES_SAY: Record<BossKind, { name: string; before: Beat[]; after: Beat[] }> = {
  terry: { name: '테리', before: [['boss', '여기 출구야?'], ['tuna', '야옹.'], ['boss', '무례하군!', 'loud']], after: [['boss', '좋은 싸움이었어!'], ['tuna', '야옹.']] },
  maureen: { name: '모린', before: [['boss', '내 머리카락!', 'loud'], ['tuna', '야옹.'], ['boss', '나를 봐.']], after: [['boss', '투구 잘 어울려.'], ['tuna', '야옹.']] },
  gravy: { name: '그레이비', before: [['boss', '침입자다!', 'loud'], ['head2', '고양이!'], ['head3', '낮잠?']], after: [['head2', '최고의 날!', 'loud'], ['head3', '낮잠?']] },
  colin: { name: '콜린', before: [['boss', '내 렌즈 봤어?'], ['tuna', '*오도독*'], ['boss', '방금 뭐였지', 'loud']], after: [['boss', '어. 고양이구나.'], ['tuna', '야옹.']] },
  duchess: { name: '더치스', before: [['boss', '너. 또 너.'], ['tuna', '야옹.'], ['boss', '털은 만지지 마.', 'loud']], after: [] },
  bronton: { name: '브론튼', before: [['boss', '쉿. 읽는 중이야.'], ['tuna', '야옹.'], ['boss', '고양이는 안 돼!', 'loud']], after: [['boss', '됐다! 아야. 허리야.'], ['boss', '...못 움직이겠는데.']] },
};

/** What she says the second time. */
export const REMATCH: Beat[] = [['boss', '나 따라다니는 거야?', 'loud'], ['tuna', '야옹.'], ['boss', '아무도 날 안 따라와.']];

export const CHATS: Record<string, string[]> = {
  phyllis: ['내 수프 그릇 조심해.', '우유나 갖다 줘.'],
  sharon: ['발밑 조심.', '뛰지 마.'],
  stavros: ['조금만 왼쪽.', '그녀는 보지 마.'],
  bolt: ['삐.', '뽀.'],
  doorman: ['명단에 없는데.', '그래도 안 돼.'],
};

/** The Chorus can't help itself, but it can be quick about it. */
export const REMARKS = {
  noFish: '물고기 없음. 비극.',
  nap: ['쉿.', '바쁘다.', '영웅적이다.'],
  wave: ['더 온다!', '친구들!', '조연들.'],
  vase: { 1: '유물이었는데.', 5: '그의 삼촌이었는데.', 12: '적이 아니야, 투나.', 25: '화병 스물다섯 개.', 50: '박물관에서 전화 왔어.', 80: '도자기를 싫어하나 봐.' } as Record<number, string>,
  last: '하나 남음. 쉿.',
  freed: ['야옹!', '작고 시끄러움.', '따라왔어.', '또 하나.', '본인은 부인 중.'],
  saved: '언제나 다시 일어섬.',
  stun: { terry: '벽. 지금!', maureen: '머리 손질 중. 지금!', gravy: '회의 중. 지금!', colin: '렌즈 잃음. 지금!', bronton: '졸림. 지금!', duchess: '그루밍 중. 지금!' } as Record<BossKind, string>,
};
