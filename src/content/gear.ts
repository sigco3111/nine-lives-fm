import type { IconName } from '../ui/icons.ts';
import type { BoonId, Difficulty, RelicId, Role, WeaponId } from '../sim/types.ts';

export const WEAPON_NAMES: Record<WeaponId, string> = { opener: '서류 개봉 칼', herring: '진실의 청어', pan: '프라이팬', yarn: '운명의 털실', fork: '토스트 포크', bow: '고무줄 활', wand: '깃털 지팡이' };

export const RELIC_NAMES: Record<RelicId, string> = { sandals: '빠른 샌들', comb: '행운의 빗', cape: '드라마의 망토', mitt: '오븐 장갑', helmet: '진짜 투구', bell: '화난 방울' };

/** What a gift is called, what it does in as few words as possible, and its picture. */
export const BOONS: Record<BoonId, { name: string; does: string; icon: IconName; color: string }> = {
  claws: { name: '발톱', does: '공격력 +15%', icon: 'claw', color: '#ffb06a' },
  fur: { name: '복슬복슬', does: '체력 +25', icon: 'heart', color: '#ff6a7a' },
  zoomies: { name: '우다다', does: '회피 강화', icon: 'dash', color: '#7fe8ff' },
  grudge: { name: '앙금', does: '분노가 빨리 참', icon: 'rage', color: '#ff7a3c' },
  snack: { name: '주머니', does: '정어리 +1', icon: 'fish', color: '#9ad4f0' },
  static: { name: '정전기', does: '회피에 감전', icon: 'bolt', color: '#ffe45c' },
  arms: { name: '쭉쭉', does: '사거리 증가', icon: 'reach', color: '#c8a0ff' },
  finish: { name: '삼연타', does: '마무리가 강해짐', icon: 'star', color: '#fff0a0' },
  feet: { name: '복스러운 발', does: '죽음을 모면', icon: 'paw', color: '#9affb0' },
};

export const ROLE_NAMES: Record<Role, string> = { sword: '검사', bow: '궁수', mage: '마법사' };

export const DIFFICULTY_NAMES: Record<Difficulty, string> = { house: '집고양이', alley: '길고양이', lion: '사자' };
