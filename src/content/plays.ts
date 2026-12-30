import type { Actor, Director } from '../game/director.ts';
import { newFriend } from '../sim/friend.ts';
import type { Vec } from '../sim/types.ts';

// The scenes along the way. Six words is a speech, and most of it is falling over.

type Play = (d: Director, at: Vec) => Promise<void>;

/** Comes down like a sack of olives. */
async function crash(d: Director, at: Vec, from: number, lean = 0): Promise<Actor> {
  const him = d.add('icarus', { x: at.x - lean, y: at.y }, lean < 0 ? -1 : 1);
  him.z = from;
  d.pose(him, ['icarus_fall_0', 'icarus_fall_1'], 14);
  d.sound('squawk', 0.4, 0.6);
  void d.move(him.at, { x: at.x }, 0.9);
  void d.move(him, { spin: 340 }, 0.9);
  await d.move(him, { z: 0 }, 0.9, 'in');
  him.spin = 0;
  d.pose(him, ['icarus_sit_0']);
  d.thump(at, 9);
  d.sound('fall', 0.9);
  d.sound('smash', 0.5);
  d.burst(at, 18, [0xffffff, 0xe8dcff], { speed: 70, up: 90, gravity: 40, life: 1.6, sprite: 'leaf' });
  await d.wait(0.7);
  return him;
}

async function runOff(d: Director, who: Actor, way: number, speed = 8): Promise<void> {
  d.sound('dash', 0.5);
  await d.walk(who, { x: who.at.x + way * 15, y: who.at.y - 1 }, speed, 4);
  d.drop(who);
}

/** Her dignity leaves first. */
async function flounce(d: Director, her: Actor, way: number): Promise<void> {
  d.sound('hiss', 0.6);
  await runOff(d, her, way, 9);
}

export const PLAYS: Record<string, Play> = {
  /** A vase with somewhere to be. */
  async crumb(d, at) {
    const { tuna, world } = d;
    const spot = d.clear({ x: tuna.at.x + 3.2, y: at.y });
    d.look({ x: (tuna.at.x + spot.x) / 2 + 0.6, y: spot.y });
    const vase = d.add('vase', { x: spot.x + 7, y: spot.y });
    for (let i = 0; i < 4; i++) {
      d.sound('tick', 0.7, 0.7);
      await d.walk(vase, { x: vase.at.x - 1.75, y: spot.y }, 5, 5);
      await d.wait(0.16);
    }
    d.face(tuna, vase.at);
    await d.wait(0.5);
    await d.say(tuna, '?');
    await d.walk(vase, { x: vase.at.x + 0.4, y: vase.at.y }, 1.2, 3);
    const crumb = d.add('crumb', vase.at, -1);
    vase.at.y += 0.01;
    d.sound('pop', 0.7, 1.3);
    await d.move(vase, { z: 13 }, 0.25, 'out');
    await d.say(crumb, '제발 하지 마.');
    await d.say(tuna, 'Meow.');
    await d.say(crumb, '종자? 내가?');
    d.drop(vase);
    d.sound('smash', 0.8);
    d.burst(crumb.at, 18, [0xc86a3c, 0xec9558, 0x3f8a96], { speed: 120, up: 90, gravity: 300, life: 0.8, sprite: 'shard' });
    d.pose(crumb, ['crumb_clash_0', 'crumb_idle_0'], 7);
    d.sound('pan', 0.9, 1.5);
    d.show('ring', crumb.at, { life: 0.35, scale: 1, tint: 0xffe08a, lift: 10 });
    d.hearts(crumb.at);
    await d.wait(1);
    for (const h of world.heroes) h.friend = true;
    world.friend = { ...newFriend(crumb.at), at: { ...crumb.at }, prev: { ...crumb.at }, heading: Math.PI };
    d.drop(crumb);
  },

  async icarus1(d, at) {
    const spot = d.clear({ x: d.tuna.at.x + 3.4, y: at.y });
    d.look({ x: spot.x - 1, y: spot.y - 1 });
    await d.wait(0.4);
    const him = await crash(d, spot, 260, 3);
    d.face(d.tuna, spot);
    await d.say(him, "난 괜찮아!");
    d.fish(spot, 2);
    await runOff(d, him, 1);
  },

  /** She has his sunbeam. She isn't even using it properly. */
  async rival(d, at) {
    const { tuna } = d;
    const spot = d.clear({ x: at.x - 1, y: at.y - 1 }, 0.9);
    const beam = d.beam(spot, 0, 1.4);
    const cushion = d.add('cushion', spot);
    const her = d.add('duchess', { x: spot.x, y: spot.y + 0.02 });
    her.z = 7;
    d.pose(her, ['duchess_stun_0'], 1);
    d.look({ x: spot.x + 1, y: spot.y });
    await d.walk(tuna, d.clear({ x: spot.x + 3.4, y: spot.y + 0.8 }), 4.5);
    d.face(tuna, spot);
    await d.wait(0.6);
    await d.say(tuna, '야아옹!', true);
    d.pose(her, ['duchess_sit_0', 'duchess_sit_1']);
    d.face(her, tuna.at);
    await d.wait(0.4);
    await d.say(her, '윽. 길고양이잖아.');
    await d.say(her, '이 햇살은 이제 내 거야.');
    // The help arrives.
    const hand = d.add('hand', { x: spot.x + 0.4, y: spot.y + 0.1 });
    hand.z = 300;
    d.sound('boom', 0.5, 0.6);
    await d.move(hand, { z: 4 }, 0.7, 'in');
    d.pose(hand, ['hand_shut']);
    d.thump(spot, 8);
    d.sound('chest', 0.8);
    beam.destroy();
    await d.wait(0.25);
    d.sound('dash', 0.7, 0.6);
    void d.move(her, { z: 337 }, 0.8, 'in');
    void d.move(cushion, { z: 330 }, 0.8, 'in');
    await d.move(hand, { z: 334 }, 0.8, 'in');
    d.drop(hand);
    d.drop(her);
    d.drop(cushion);
    await d.wait(0.35);
    await d.say(tuna, '...');
  },

  async stavros(d) {
    const { tuna, world } = d;
    const him = d.person('stavros', 62);
    d.look({ x: him.at.x, y: him.at.y + 1 });
    await d.walk(tuna, { x: him.at.x + 1.5, y: him.at.y + 1.1 }, 5);
    d.face(tuna, him.at);
    await d.say(him, '코 좀 긁어줄래?');
    await d.say(tuna, 'Meow?');
    for (let i = 0; i < 3; i++) {
      d.sound('scratch', 0.6, 1.1);
      d.burst(him.at, 5, [0xffffff, 0xffe08a], { speed: 60, lift: 50, life: 0.4, sprite: 'star', add: true });
      await d.wait(0.28);
    }
    d.hearts({ x: him.at.x, y: him.at.y - 2 }, 9);
    await d.say(him, '아아아.', true);
    for (const h of world.heroes) h.hp = h.maxHp;
    d.fish({ x: him.at.x, y: him.at.y + 1.6 }, 2);
  },

  /** He isn't stopping. */
  async icarus2(d) {
    const { x, y } = d.tuna.at;
    const him = d.add('icarus', { x: x - 15, y: y + 0.4 });
    him.z = 58;
    d.pose(him, ['icarus_fly_0', 'icarus_fly_1'], 12);
    d.look({ x, y: y - 1.5 });
    void d.move(him, { z: 34 }, 1.9);
    void d.move(him.at, { x: x - 1 }, 1.9, 'out');
    d.sound('squawk', 0.4, 0.8);
    await d.wait(1.9);
    d.face(d.tuna, him.at);
    await d.say(him, '거의 다 왔는데!');
    void d.move(him, { z: 6, spin: 60 }, 0.8, 'in');
    await d.move(him.at, { x: x + 14 }, 0.8, 'in');
    d.drop(him);
    d.stage.jolt(d.hurry ? 0 : 10);
    d.sound('fall', 1);
    d.sound('smash', 0.8);
    await d.wait(0.4);
    d.fish(d.clear({ x: x + 2, y }), 2);
    await d.say(d.tuna, 'Meow.');
  },

  /** You'd need a very good reason to be down here. */
  async icarus3(d) {
    const { tuna } = d;
    const at = d.clear({ x: tuna.at.x + 2.6, y: tuna.at.y - 0.6 });
    d.look({ x: tuna.at.x + 1, y: tuna.at.y });
    d.thump(at, 5);
    d.sound('rubble', 0.8);
    await d.wait(0.7);
    d.thump(at, 8);
    d.sound('smash', 0.9);
    const him = d.add('icarus', at, -1);
    him.z = -6;
    d.pose(him, ['icarus_fall_0', 'icarus_fall_1'], 10);
    await d.move(him, { z: 60 }, 0.28, 'out');
    await d.move(him, { z: 0 }, 0.24, 'in');
    d.pose(him, ['icarus_sit_0']);
    d.thump(at, 5);
    await d.say(him, '반대쪽이야!');
    d.fish(at, 2);
    await runOff(d, him, -1, 9);
    await d.wait(0.5);
    const again = d.add('icarus', { x: tuna.at.x - 14, y: at.y + 0.6 });
    void d.wait(0.9).then(() => d.say(again, '반대쪽이야!', true));
    d.sound('ghost', 0.8);
    await d.walk(again, { x: tuna.at.x + 14, y: at.y + 0.2 }, 10, 5);
    d.drop(again);
  },

  async ferry(d) {
    const { tuna } = d;
    const her = d.person('sharon', 58);
    d.look({ x: her.at.x - 1, y: her.at.y + 0.6 });
    await d.walk(tuna, d.clear({ x: her.at.x - 2.2, y: her.at.y + 1 }), 5);
    d.face(tuna, her.at);
    await d.say(her, '표는?');
    await d.say(tuna, 'Meow.');
    await d.wait(0.5);
    d.sound('slap', 0.7);
    d.burst({ x: her.at.x - 0.8, y: her.at.y }, 9, [0xa8e4f4, 0xffffff], { speed: 60, life: 0.5, sprite: 'star' });
    await d.say(her, '청어 한 마리. 유효해.');
    d.sound('bell', 0.8);
    await d.say(her, '다 탔습니다!', true);
  },

  async bolt(d) {
    const { tuna } = d;
    const it = d.person('bolt', 34);
    d.look({ x: it.at.x, y: it.at.y + 0.4 });
    await d.walk(tuna, d.clear({ x: it.at.x - 1.8, y: it.at.y + 0.5 }), 5);
    d.face(tuna, it.at);
    d.sound('tick', 0.9, 1.6);
    await d.say(it, '삐?');
    await d.say(tuna, 'Meow.');
    d.sound('bell', 0.7, 1.6);
    d.hearts({ x: it.at.x, y: it.at.y - 0.6 }, 10);
    await d.say(it, '삐이!', true);
    d.sound('riches', 0.5, 1.3);
    d.fish({ x: it.at.x - 0.6, y: it.at.y + 1.2 }, 3);
    await d.wait(0.4);
  },

  /** He was only going to have a quick look. */
  async icarus4(d) {
    const { tuna, stage } = d;
    const at = d.clear({ x: tuna.at.x - 2.6, y: tuna.at.y + 1.4 });
    d.look(at);
    const him = d.add('icarus', { x: at.x - 9, y: at.y });
    void d.wait(0.7).then(() => d.say(him, '뜨거워 뜨거워!', true));
    d.sound('fire', 0.8);
    const loop: [number, number][] = [[0, 0], [2.4, -1], [3.8, 0.6], [1.6, 1.8], [-1.4, 1], [0, 0]];
    for (const [dx, dy] of loop) {
      if (!d.hurry) for (let k = 0; k < 4; k++) stage.time.delayedCall(k * 70, () => { if (him.image) d.show('flame', him.at, { life: 0.45, scale: 0.8, lift: 22 }); });
      await d.walk(him, { x: at.x + dx, y: at.y + dy }, 10, 6);
    }
    d.fish(at, 3);
    await runOff(d, him, 1, 11);
  },

  /** Rules are rules, until there's a cymbal in your ear. */
  async list(d) {
    const { tuna, world } = d;
    const him = d.person('doorman', 56);
    d.look({ x: him.at.x - 0.8, y: him.at.y + 0.6 });
    await d.walk(tuna, d.clear({ x: him.at.x - 2.4, y: him.at.y + 1 }), 5);
    d.face(tuna, him.at);
    await d.say(him, '이름?');
    await d.say(tuna, 'Meow.');
    d.sound('page', 0.7);
    await d.wait(0.5);
    await d.say(him, '명단에 없는데.');
    if (!world.friend) return;
    const crumb = d.add('crumb', { x: him.at.x - 0.9, y: him.at.y + 0.5 });
    d.pose(crumb, ['crumb_clash_0', 'crumb_idle_0'], 8);
    for (let i = 0; i < 3; i++) {
      d.sound('pan', 0.9, 1.4);
      d.show('ring', { x: him.at.x, y: him.at.y - 1 }, { life: 0.3, scale: 1.2, tint: 0xffe08a });
      d.stage.jolt(d.hurry ? 0 : 4);
      await d.wait(0.26);
    }
    d.sound('dizzy', 0.8);
    await d.say(him, '이쪽으로 오세요.');
    d.drop(crumb);
  },

  /** For about four seconds, it works. */
  async icarus5(d) {
    const { tuna } = d;
    const { x, y } = tuna.at;
    const him = d.add('icarus', { x: x - 13, y });
    him.z = 60;
    d.pose(him, ['icarus_fly_0', 'icarus_fly_1'], 9);
    d.look({ x, y: y - 2.4 });
    d.beam({ x: x + 1, y: y - 0.4 }, 0.6, 1.2);
    d.sound('level', 0.7, 0.8);
    void d.move(him, { z: 78 }, 1.6, 'out');
    await d.move(him.at, { x: x + 1 }, 1.6, 'out');
    d.burst({ x: x + 1, y: y - 4 }, 24, [0xffe08a, 0xffffff], { speed: 80, up: 40, gravity: 20, life: 1.2, sprite: 'star', add: true });
    await d.say(him, '해냈다!', true);
    d.sound('riches', 0.6);
    await d.wait(0.35);
    d.pose(him, ['icarus_fall_0'], 1);
    d.sound('pop', 0.9, 0.6);
    d.burst({ x: x + 1, y: y - 4.5 }, 22, [0xffffff, 0xf0e8ff], { speed: 60, up: 20, gravity: 50, life: 1.6, sprite: 'leaf' });
    await d.say(him, '아, 안 돼.');
    d.sound('squawk', 0.5, 0.5);
    void d.move(him, { spin: 720 }, 1);
    await d.move(him, { z: -30 }, 0.9, 'in');
    d.thump({ x: x + 1, y }, 9);
    d.sound('fall', 1);
    d.drop(him);
    d.fish(d.clear({ x: x + 1, y: y + 0.6 }), 3);
    await d.wait(0.5);
  },

  /** It turns out a sunbeam is only half of it. */
  async truce(d, at) {
    const { tuna } = d;
    const spot = d.clear({ x: at.x - 3, y: at.y - 1 });
    const her = d.add('duchess', spot);
    d.look({ x: at.x - 0.6, y: spot.y + 0.4 });
    await d.walk(tuna, d.clear({ x: spot.x + 2.6, y: spot.y + 0.4 }), 4);
    d.face(tuna, spot);
    await d.wait(0.5);
    await d.say(her, '이거 다시 가져가.');
    await d.say(tuna, 'Meow?');
    d.face(her, { x: spot.x - 5, y: spot.y });
    await d.say(her, '여긴 너무 조용해.');
    await d.walk(tuna, { x: spot.x + 1, y: spot.y + 0.1 }, 2);
    d.hearts({ x: spot.x + 0.5, y: spot.y - 0.4 }, 9);
    d.sound('bell', 0.5, 0.8);
    await d.wait(0.9);
    d.face(her, tuna.at);
    await d.say(her, '으. ...한 번 더.');
    d.fish({ x: spot.x + 0.4, y: spot.y + 1.4 }, 3);
    await runOff(d, her, 1, 6);
  },

  async wonGarden(d, at) {
    const her = d.add('duchess', at, -1);
    d.pose(her, ['duchess_stun_0', 'duchess_stun_1'], 7);
    d.look({ x: at.x, y: at.y - 0.5 });
    await d.wait(0.6);
    d.burst(at, 16, [0xffffff, 0xe8dcff], { speed: 60, up: 60, gravity: 30, life: 1.4, sprite: ['puff_1', 'puff_2'] });
    await d.say(her, '내 털!', true);
    d.fish(d.clear(at), 3);
    await flounce(d, her, -1);
  },

  async wonForge(d, at) {
    const her = d.add('duchess', at, d.tuna.at.x < at.x ? -1 : 1);
    d.pose(her, ['duchess_stun_0', 'duchess_stun_1'], 7);
    d.look({ x: at.x, y: at.y - 0.5 });
    await d.wait(0.7);
    await d.say(her, '아무도 날 보러 안 와.');
    d.pose(her, ['duchess_sit_0', 'duchess_sit_1']);
    await d.say(d.tuna, 'Meow?');
    await d.say(her, '흥.');
    d.fish(d.clear(at), 3);
    await flounce(d, her, 1);
  },
};
