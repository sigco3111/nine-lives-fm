import { BOONS, DIFFICULTY_NAMES, RELIC_NAMES, ROLE_NAMES, WEAPON_NAMES } from '../content/gear.ts';
import { REALM_NAMES, type Beat, type Speaker } from '../content/story.ts';
import type { OmenKind, Verse } from '../shared/verse.ts';
import { pocketOf, type Hero } from '../sim/hero.ts';
import { HERO } from '../sim/tuning.ts';
import { CODE, tidyCode } from '../net/rooms.ts';
import { ROLES } from '../sim/tuning.ts';
import type { BoonId, Coat, Difficulty, RealmId, RelicId, Role, Vec, WeaponId } from '../sim/types.ts';
import type { Foe, World } from '../sim/world.ts';
import { button, clockText, el, setText } from './dom.ts';
import { icon, type IconName } from './icons.ts';
import { TitleScene } from './titleScene.ts';

const DIFFICULTIES: Difficulty[] = ['house', 'alley', 'lion'];
const ROLE_LIST: Role[] = ['sword', 'bow', 'mage'];
const OMEN_ICONS: Record<OmenKind, IconName> = { crowd: 'crowd', fog: 'fog', grudges: 'fist', feast: 'fish', sunny: 'book' };

export interface Totals {
  seconds: number;
  felled: number;
  deaths: number;
  vases: number;
  treats: number;
  kittens: number;
}

/** Where each place is on the painted map, in its own pixels. */
const SPOTS: Record<RealmId, [number, number]> = { ruins: [66, 222], garden: [190, 198], below: [300, 246], forge: [362, 180], above: [318, 45] };
const ROAD: RealmId[] = ['ruins', 'garden', 'below', 'forge', 'above'];
const MAP = { w: 480, h: 270 };
/** The same colours as the arrows over their heads. */
const PLAYER_COLORS = ['#ff6a5a', '#7fe05a', '#c08aff'];

type Place = (who: Speaker) => Vec;

export interface LobbyView {
  /** The word that lets friends in, once there is one. */
  code: string | null;
  /** Who's in each of the three seats. */
  seats: (Role | null)[];
  /** Which one is you. Nobody yet, if you're still knocking. */
  me: number;
  onRole: (role: Role) => void;
  /** Only the host can start. */
  onStart: (() => void) | null;
  onLeave: () => void;
}

/** Everything drawn with HTML: bars, bubbles and menus. It shows what it's told and reports button presses. */
export class Ui {
  onMute: () => void = () => {};
  onPause: () => void = () => {};
  onUse: () => void = () => {};
  onTick: () => void = () => {};
  onSpeak: (who: Speaker, loud: boolean) => void = () => {};
  touch = matchMedia('(pointer: coarse)').matches;
  private readonly root: HTMLElement;
  private readonly layer = el('div', 'layer');
  private readonly bubbles = el('div', 'bubbles');
  private readonly hp = el('i', 'fill');
  private readonly hpLag = el('i', 'lag');
  private readonly hpBar: HTMLElement;
  private readonly rage = el('i', 'fill');
  private readonly rageBar: HTMLElement;
  private readonly xp = el('i', 'fill');
  private readonly level = el('b', 'level');
  private readonly tin = el('div', 'tin');
  private readonly lives = el('div', 'lives');
  private readonly treats = el('div', 'treats');
  private readonly kittens = el('div', 'treats kittens');
  private readonly mates = el('div', 'mates');
  private readonly weapon = el('div', 'weapon');
  private readonly bossBar = el('div', 'boss');
  private readonly bossFill = el('i', 'fill');
  private readonly caption = el('p', 'caption');
  private readonly banner = el('div', 'banner');
  private readonly hints = el('div', 'hints');
  private readonly prompt: HTMLButtonElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly title = new TitleScene();
  private captionTimer = 0;
  private bannerTimer = 0;
  private live: { node: HTMLElement; at: () => Vec; until: number }[] = [];
  private advance: (() => void) | null = null;
  private stripTimer = 0;

  constructor(root: HTMLElement, touchPad: HTMLElement) {
    this.root = root;
    this.hpBar = el('div', 'bar hp', this.hpLag, this.hp);
    this.hpBar.setAttribute('role', 'meter');
    this.rageBar = el('div', 'bar rage', this.rage, el('kbd', '', 'K'));
    this.muteButton = button('tool', '', () => this.onMute());
    const pause = button('tool', '', () => this.onPause());
    pause.append(icon('pause'));
    pause.setAttribute('aria-label', '일시정지');
    this.prompt = button('prompt', '', () => this.onUse());
    this.caption.setAttribute('aria-live', 'polite');
    this.bubbles.setAttribute('aria-live', 'polite');
    this.bossBar.append(el('div', 'bar', this.bossFill));
    root.append(
      el('div', 'hud',
        el('div', 'vitals', el('div', 'badge', this.level, el('div', 'bar xp', this.xp)), el('div', 'bars', this.hpBar, this.rageBar, el('div', 'pockets', this.tin, this.lives), el('div', 'pockets', this.kittens, this.treats), this.mates)),
        this.bossBar, this.weapon,
      ),
      el('div', 'tools', this.muteButton, pause),
      this.prompt, this.hints, this.caption, this.banner, touchPad, el('i', 'letterbox'), this.bubbles, this.layer,
    );
    this.follow(this.touch);
    // A laptop with a touchscreen can be used either way, so follow whichever was used last.
    addEventListener('pointerdown', (e) => this.follow(e.pointerType === 'touch'), { capture: true });
    addEventListener('keydown', () => this.follow(false), { capture: true });
  }

  private follow(touch: boolean): void {
    this.touch = touch;
    this.root.classList.toggle('is-touch', touch);
  }

  setMuted(muted: boolean): void {
    this.muteButton.replaceChildren(icon(muted ? 'muted' : 'sound'));
    this.muteButton.setAttribute('aria-label', muted ? '소리 켜기' : '음소거');
  }

  private open(screen: string, content: HTMLElement | null, focus?: HTMLElement): void {
    this.close();
    this.root.dataset['screen'] = screen;
    this.layer.replaceChildren(...(content ? [content] : []));
    this.banner.classList.remove('shown');
    this.caption.classList.remove('shown');
    if (!this.touch) focus?.focus({ preventScroll: true });
  }

  private close(): void {
    clearTimeout(this.stripTimer);
    this.advance = null;
    this.title.stop();
    this.layer.replaceChildren();
    this.bubbles.replaceChildren();
    this.live = [];
    this.prompt.hidden = true;
  }

  play(): void {
    this.close();
    this.root.dataset['screen'] = 'play';
  }

  /** The key or tap that means "yes, go on". Returns false if nothing was waiting for it. */
  next(): boolean {
    if (!this.advance) return false;
    this.advance();
    return true;
  }

  // ---- bubbles

  /** Keeps every bubble over the head it belongs to, and always on the page. Called once a frame. */
  frame(): void {
    const now = performance.now();
    this.live = this.live.filter((b) => {
      if (now > b.until) { b.node.remove(); return false; }
      const { x, y } = b.at();
      const { offsetWidth, offsetHeight } = b.node.firstElementChild as HTMLElement;
      const [half, bars] = [offsetWidth / 2 + 8, this.root.dataset['screen'] === 'scene' ? innerHeight * 0.09 : 0];
      b.node.style.transform = `translate(${Math.round(Math.min(innerWidth - half, Math.max(half, x)))}px, ${Math.round(Math.min(innerHeight - bars - 26, Math.max(offsetHeight + 26 + bars, y)))}px)`;
      return true;
    });
  }

  bubble(text: string, at: () => Vec, seconds: number, loud = false): void {
    const node = el('div', `bubble${loud ? ' loud' : ''}`, el('span', '', text));
    this.bubbles.append(node);
    this.live.push({ node, at, until: performance.now() + seconds * 1000 });
    this.frame();
  }

  /** A comic strip: one bubble at a time, by itself or as fast as you press. */
  strip(beats: Beat[], place: Place, done: () => void): void {
    this.open('scene', null);
    this.layer.replaceChildren(el('div', 'tap'));
    let i = -1;
    const go = (): void => {
      clearTimeout(this.stripTimer);
      i += 1;
      const beat = beats[i];
      if (!beat) {
        this.advance = null;
        done();
        return;
      }
      const [who, text, loud] = beat;
      const seconds = 1.1 + text.length * 0.045;
      // Heads can talk over each other. Everybody else waits.
      if (!who.startsWith('head')) { this.bubbles.replaceChildren(); this.live = []; }
      this.bubble(text, () => place(who), seconds + 0.6, loud === 'loud');
      this.onSpeak(who, loud === 'loud');
      this.stripTimer = window.setTimeout(go, seconds * 1000);
    };
    this.advance = go;
    this.layer.firstElementChild!.addEventListener('pointerdown', () => this.next());
    go();
  }

  /** For scenes the stage acts out by itself. Any key moves on. */
  watch(onSkip: () => void): void {
    this.open('scene', el('div', 'tap'));
    this.advance = onSkip;
    this.layer.firstElementChild!.addEventListener('pointerdown', () => this.next());
  }

  // ---- while playing

  update(w: World, promptAt: Vec | null, boss: Foe | null): void {
    const { hero } = w;
    this.hp.style.width = `${(100 * hero.hp) / hero.maxHp}%`;
    this.hpLag.style.width = this.hp.style.width;
    this.hpBar.style.width = `${Math.min(112, 72 + hero.maxHp * 0.2)}%`;
    this.hpBar.setAttribute('aria-valuenow', String(Math.max(0, Math.ceil(hero.hp))));
    this.rage.style.width = `${(100 * hero.fury) / HERO.fury.max}%`;
    this.rageBar.classList.toggle('ready', hero.fury >= HERO.fury.cost);
    this.xp.style.width = `${(100 * hero.xp) / HERO.xpFor(hero.level)}%`;
    setText(this.level, String(hero.level));
    this.root.classList.toggle('low', hero.hp > 0 && hero.hp < hero.maxHp * 0.3);
    this.pockets(hero, w);
    this.friends(w);
    this.bossBar.hidden = !boss;
    if (boss) {
      this.bossFill.style.width = `${Math.max(0, (100 * boss.hp) / boss.maxHp)}%`;
      this.bossBar.classList.toggle('stunned', boss.mode === 'stun');
      if (this.bossBar.dataset['who'] !== boss.kind) {
        this.bossBar.dataset['who'] = boss.kind;
        this.bossBar.replaceChildren(this.picture(`talk_${boss.kind}`), el('div', 'bar', this.bossFill));
      }
    }
    this.prompt.hidden = !hero.prompt || !promptAt;
    if (!hero.prompt || !promptAt) return;
    const key = `${this.touch}${hero.prompt.do}`;
    if (this.prompt.dataset['key'] !== key) {
      this.prompt.dataset['key'] = key;
      this.prompt.setAttribute('aria-label', { open: '열기', talk: '말 걸기', scratch: '긁기', leave: '계속' }[hero.prompt.do]);
      this.prompt.replaceChildren(this.touch ? icon('claw') : el('kbd', '', 'E'));
    }
    this.prompt.style.transform = `translate(${Math.round(promptAt.x)}px, ${Math.round(promptAt.y)}px) translate(-50%, -100%)`;
  }

  private pockets(hero: Hero, w: World): void {
    const key = `${hero.sardines}/${pocketOf(hero)}/${hero.lives}/${hero.weapon}/${hero.weapons.length}/${w.treats.length}/${hero.freed.length}`;
    if (this.tin.dataset['key'] === key) return;
    this.tin.dataset['key'] = key;
    const row = (name: string, n: number, of: number): HTMLElement[] => Array.from({ length: of }, (_, i) => { const image = this.picture(name); image.classList.toggle('gone', i >= n); return image; });
    this.tin.replaceChildren(...row('sardine', hero.sardines, pocketOf(hero)), el('kbd', '', 'F'));
    this.tin.setAttribute('aria-label', `정어리 ${hero.sardines}마리`);
    this.lives.replaceChildren(icon('paw'), String(hero.lives));
    this.lives.setAttribute('aria-label', `목숨 ${hero.lives}`);
    const all = w.realm.treats.length;
    this.treats.replaceChildren(...row('treat', all - w.treats.length, all));
    this.treats.setAttribute('aria-label', `황금 정어리 ${all - w.treats.length}/${all}`);
    this.kittens.replaceChildren(...w.cages.map((c) => { const image = this.picture(`kit_${c.coat}`); image.classList.toggle('gone', c.solid.on); return image; }));
    this.kittens.setAttribute('aria-label', `새끼 고양이 ${w.cages.filter((c) => !c.solid.on).length}/${w.cages.length}`);
    this.weapon.replaceChildren(...hero.weapons.map((id) => { const image = this.picture(`w_${id}`); image.classList.toggle('held', id === hero.weapon); image.alt = WEAPON_NAMES[id]; return image; }), hero.weapons.length > 1 ? el('kbd', '', 'Q') : '');
  }

  /** How everybody else is getting on. */
  private friends(w: World): void {
    const others = w.heroes.filter((h) => h.id !== w.me && !h.gone);
    if (this.mates.childElementCount !== others.length) {
      this.mates.replaceChildren(...others.map((h) => { const node = el('div', 'mate', this.sprite(h.role), el('div', 'bar', el('i', 'fill'))); node.style.setProperty('--mine', PLAYER_COLORS[h.id]!); return node; }));
    }
    others.forEach((h, i) => {
      const node = this.mates.children[i] as HTMLElement;
      node.classList.toggle('floored', h.down);
      (node.querySelector('.fill') as HTMLElement).style.width = `${Math.max(0, (100 * h.hp) / h.maxHp)}%`;
    });
  }

  /** One of the three cats, breathing. */
  private sprite(role: Role): HTMLElement {
    const node = el('div', 'cat');
    node.style.backgroundImage = `url('art/idle_${role}.png')`;
    return node;
  }

  /** Something everyone should know, briefly. */
  notice(text: string): void {
    const node = el('p', 'notice', text);
    node.setAttribute('role', 'status');
    this.root.append(node);
    setTimeout(() => node.remove(), 4000);
  }

  /** Waiting for a friend to make up his mind. */
  wait(): void {
    this.open('wait', el('div', 'waiting', el('div', 'tuna-face asleep'), el('div', 'dots', el('i'), el('i'), el('i'))));
    this.layer.setAttribute('aria-label', '다른 고양이를 기다리는 중');
  }

  private picture(name: string): HTMLImageElement {
    const image = el('img', 'pic');
    image.src = `art/${name}.png`;
    image.alt = '';
    return image;
  }

  /** What to press, in keys rather than words. Goes away once you've got the idea. */
  hint(on: boolean): void {
    if (on) {
      const key = (label: string, name: IconName): HTMLElement => el('div', 'hint', el('kbd', '', label), icon(name));
      this.hints.replaceChildren(el('div', 'hint cross', el('kbd', '', 'W'), el('kbd', '', 'A'), el('kbd', '', 'S'), el('kbd', '', 'D')), key('J', 'claw'), key('Space', 'dash'));
      this.hints.setAttribute('aria-label', 'WASD 이동, J 공격, Space 회피');
    }
    this.hints.classList.toggle('shown', on && !this.touch);
  }

  /** A word from the Chorus. */
  remark(text: string, seconds = 2.6): void {
    clearTimeout(this.captionTimer);
    this.caption.replaceChildren(this.picture('talk_chorus'), text);
    this.caption.classList.add('shown');
    this.captionTimer = window.setTimeout(() => this.caption.classList.remove('shown'), seconds * 1000);
  }

  private announce(className: string, seconds: number, ...content: HTMLElement[]): void {
    clearTimeout(this.bannerTimer);
    this.banner.className = `banner ${className}`;
    this.banner.replaceChildren(...content);
    void this.banner.offsetWidth;
    this.banner.classList.add('shown');
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('shown'), seconds * 1000);
  }

  found(gives: { weapon: WeaponId } | { relic: RelicId }): void {
    const [pic, name] = 'weapon' in gives ? [`w_${gives.weapon}`, WEAPON_NAMES[gives.weapon]] : [`r_${gives.relic}`, RELIC_NAMES[gives.relic]];
    this.announce('find', 2.8, this.picture(pic), el('h2', '', name));
  }

  arrive(id: RealmId): void {
    this.announce('realm', 2.8, el('h2', '', REALM_NAMES[id]));
  }

  bossCard(name: string): void {
    this.announce('foe', 2, el('h2', '', name));
  }

  // ---- menus

  /** Three cats to choose from. Used on the front page and in the lobby. */
  private cats(chosen: Role, onRole: (role: Role) => void): HTMLElement {
    const cards = ROLE_LIST.map((role) => {
      const b = button(`cat-card ${role}`, '', () => choose(role));
      b.append(this.sprite(role), this.picture(`w_${ROLES[role].weapon}`), el('b', '', ROLE_NAMES[role]));
      b.setAttribute('role', 'radio');
      return b;
    });
    const mark = (role: Role): void => cards.forEach((b, i) => { b.classList.toggle('on', ROLE_LIST[i] === role); b.setAttribute('aria-checked', String(ROLE_LIST[i] === role)); });
    const choose = (role: Role): void => {
      mark(role);
      this.title.wear(role);
      this.onTick();
      onRole(role);
    };
    mark(chosen);
    const group = el('div', 'cats', ...cards);
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', '고양이 선택');
    return group;
  }

  showTitle(o: { role: Role; difficulty: Difficulty; canContinue: boolean; invited: string | null; onRole: (r: Role) => void; onStart: (d: Difficulty) => void; onContinue: () => void; onHost: (d: Difficulty) => void; onJoin: (code: string) => void }): void {
    let chosen = o.difficulty;
    const picks = DIFFICULTIES.map((d, i) => {
      const b = button('pick', '', () => { choose(d); this.onTick(); });
      b.append(el('span', 'claws', ...Array.from({ length: 3 }, (_, k) => { const claw = icon('claw'); claw.classList.toggle('off', k > i); return claw; })), DIFFICULTY_NAMES[d]);
      b.setAttribute('role', 'radio');
      return b;
    });
    const choose = (d: Difficulty): void => {
      chosen = d;
      picks.forEach((b, i) => { b.classList.toggle('on', DIFFICULTIES[i] === d); b.setAttribute('aria-checked', String(DIFFICULTIES[i] === d)); });
    };
    const levels = el('div', 'picks', ...picks);
    levels.setAttribute('role', 'radiogroup');
    levels.setAttribute('aria-label', '난이도');
    const start = button('big', '시작하기', () => o.onStart(chosen));
    const together = button('big quiet', '', () => { swap(true); if (!this.touch) code.focus(); });
    together.append(icon('crowd'), '함께 하기');
    const code = el('input', 'code');
    Object.assign(code, { maxLength: 4, placeholder: '코드', autocomplete: 'off', spellcheck: false, value: tidyCode(o.invited ?? '') });
    code.setAttribute('aria-label', '방 코드');
    const join = button('big', '참가', () => o.onJoin(code.value));
    const ready = (): void => { code.value = tidyCode(code.value); join.disabled = !CODE.test(code.value); };
    code.addEventListener('input', ready);
    code.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !join.disabled) join.click(); });
    ready();
    const friends = el('div', 'friends', button('big', '방 만들기', () => o.onHost(chosen)), code, join, button('plain', '뒤로', () => swap(false)));
    const alone = el('div', 'actions', start, together, o.canContinue && button('big quiet', '이어 하기', o.onContinue));
    const swap = (company: boolean): void => { friends.hidden = !company; alone.hidden = company; };
    swap(CODE.test(code.value));
    const menu = el('main', 'menu', el('h1', 'unseen', '투나의 분노: 낮잠에 관한 서사시'), el('p', 'kicker', '투나의 분노'), el('div', 'choices', this.cats(o.role, o.onRole), levels), alone, friends);
    this.open('title', el('div', 'title', this.title.canvas, menu), friends.hidden ? start : join);
    choose(chosen);
    this.title.wear(o.role, true);
    this.title.start();
  }

  /** Where friends gather. The word at the top is the whole invitation. */
  showLobby(v: LobbyView): void {
    const mine = v.me >= 0 ? v.seats[v.me] ?? null : null;
    const seats = v.seats.map((role, i) => {
      const node = el('div', `seat${role ? '' : ' empty'}${i === v.me ? ' you' : ''}`, this.sprite(role ?? ROLE_LIST[i]!));
      node.style.setProperty('--mine', PLAYER_COLORS[i]!);
      node.setAttribute('aria-label', role ? `${ROLE_NAMES[role]}${i === v.me ? ', 나' : ''}` : '빈자리');
      return node;
    });
    const copy = v.code && v.onStart ? button('big quiet', '링크 복사', () => {
      navigator.clipboard.writeText(`${location.origin}/?room=${v.code}`).then(() => { copy!.textContent = '복사됨'; }, () => { copy!.textContent = `/?room=${v.code}`; });
    }) : null;
    const start = v.onStart ? button('big', '시작', v.onStart) : null;
    const menu = el('main', 'menu lobby', el('h1', 'unseen', '방'), el('div', 'gather', v.code ? el('p', 'word', v.code) : el('div', 'dots', el('i'), el('i'), el('i')), el('div', 'seats', ...seats)), mine !== null && this.cats(mine, v.onRole), el('div', 'actions', start, copy, button('plain', '나가기', v.onLeave)));
    this.open('title', el('div', 'title', this.title.canvas, menu), start ?? undefined);
    if (mine) this.title.wear(mine, true);
    this.title.start();
  }

  showPause(w: World, onResume: () => void, onQuit: () => void): void {
    const { hero } = w;
    const go = button('big', '계속하기', onResume);
    const thing = (pic: string, name: string): HTMLElement => el('li', '', this.picture(pic), name);
    const boons = (Object.entries(hero.boons) as [BoonId, number][]).filter(([, n]) => n > 0).map(([b, n]) => { const li = el('li', '', icon(BOONS[b].icon), n > 1 ? `x${n}` : ''); li.style.color = BOONS[b].color; li.title = `${BOONS[b].name}: ${BOONS[b].does}`; return li; });
    const keys: [string, IconName][] = [['J', 'claw'], ['Space', 'dash'], ['K', 'rage'], ['F', 'fish'], ['Q', 'swap']];
    this.open('pause', el('div', 'sheet wide',
      el('ul', 'gear', ...hero.weapons.map((id) => thing(`w_${id}`, WEAPON_NAMES[id])), ...hero.relics.map((id) => thing(`r_${id}`, RELIC_NAMES[id]))),
      boons.length > 0 && el('ul', 'learned', ...boons),
      !this.touch && el('div', 'keys', ...keys.map(([k, name]) => el('span', '', el('kbd', '', k), icon(name)))),
      el('div', 'actions', go, button('plain', '그만두기', onQuit)),
    ), go);
  }

  showGifts(gifts: BoonId[], owned: Record<BoonId, number>, onPick: (b: BoonId) => void): void {
    const cards = gifts.map((b, i) => {
      const { name, does, icon: picture, color } = BOONS[b];
      const node = button('gift', '', () => onPick(b));
      node.style.setProperty('--glow', color);
      node.append(icon(picture), el('b', '', name), el('p', '', does), el('div', 'pips', ...Array.from({ length: 4 }, (_, k) => el('i', k < owned[b] ? 'had' : k === owned[b] ? 'new' : ''))), this.touch ? '' : el('kbd', '', String(i + 1)));
      return node;
    });
    const row = el('div', 'gifts', ...cards);
    this.open('gifts', row, cards[0]);
    row.addEventListener('keydown', (e) => { const card = cards[Number(e.key) - 1]; if (card) card.click(); });
  }

  /** The mountain, with a very small cat walking up it. */
  private map(from: RealmId, role: Role): HTMLElement {
    const [a, b] = [SPOTS[from], SPOTS[ROAD[ROAD.indexOf(from) + 1]!]];
    const steps = 15, bow = Math.abs(b[0] - a[0]) * 0.16;
    const way = Array.from({ length: steps + 1 }, (_, i): [number, number] => { const t = i / steps; return [a[0] + (b[0] - a[0]) * t + Math.sin(t * Math.PI) * (b[1] < a[1] - 60 ? 52 : 0), a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * bow]; });
    const at = ([x, y]: [number, number]): Record<'left' | 'top', string> => ({ left: `${(100 * x) / MAP.w}%`, top: `${(100 * y) / MAP.h}%` });
    const cat = el('div', 'walker');
    cat.style.backgroundImage = `url('art/walk_${role}.png')`;
    const board = el('div', 'map', ...way.map((p, i) => { const dot = el('i', 'step'); Object.assign(dot.style, at(p), { animationDelay: `${0.5 + i * 0.2}s` }); return dot; }), cat);
    cat.style.setProperty('--way', b[0] < a[0] ? '-1' : '1');
    Object.assign(cat.style, at(b));
    cat.animate(way.map(at), { duration: 3200, delay: 500, fill: 'backwards' });
    // On a narrow screen most of the map hangs off the sides, so keep the walk in the middle.
    const wide = Math.max(innerWidth, (innerHeight * MAP.w) / MAP.h);
    board.style.left = `${Math.min(0, Math.max(innerWidth - wide, innerWidth / 2 - (wide * (a[0] + b[0])) / 2 / MAP.w))}px`;
    return board;
  }

  /** Guests get dots instead of a button. The host turns the page for everyone. */
  showVerse(v: Verse, totals: Totals, from: RealmId, onNext: (() => void) | null): void {
    const go = onNext ? button('big', '계속', onNext) : el('div', 'dots', el('i'), el('i'), el('i'));
    const omens = v.omens.map((o) => el('div', 'omen', icon(OMEN_ICONS[o.kind]), o.line));
    this.open('verse', el('div', 'travel', this.map(from, this.title.role), el('div', 'tale', el('h2', '', v.title), el('p', 'lines', v.verse), this.facts(totals, 4), el('div', 'omens', ...omens), go)), go);
  }

  private facts(t: Totals, each: number): HTMLElement {
    const fact = (picture: Node, label: string, value: string): HTMLElement => { const node = el('div', '', picture, value); node.setAttribute('aria-label', `${label}: ${value}`); return node; };
    return el('div', 'facts', fact(icon('clock'), '시간', clockText(t.seconds)), fact(icon('skull'), '쓰러뜨림', String(t.felled)), fact(icon('paw'), '잃은 목숨', String(t.deaths)), fact(this.picture('vase_0'), '화병', String(t.vases)), fact(this.picture('kit_ginger'), '새끼 고양이', `${t.kittens}/${each}`), fact(this.picture('treat'), '황금 정어리', `${t.treats}/${each}`));
  }

  showOver(onRetry: (() => void) | null, onQuit: () => void): void {
    const go = onRetry ? button('big', '다시 하기', onRetry) : el('div', 'dots', el('i'), el('i'), el('i'));
    this.open('over', el('div', 'verse', el('div', 'tuna-face asleep'), el('div', 'nine', ...Array.from({ length: 9 }, () => icon('paw'))), el('div', 'actions', go, button('plain', '그만두기', onQuit))), go);
  }

  showEnding(v: Verse, totals: Totals, freed: Coat[], onHome: () => void): void {
    const go = button('big', '다시 하기', onHome);
    this.open('ending', el('div', 'verse', el('div', 'tuna-face asleep'), el('div', 'litter', ...freed.map((c) => this.picture(`kit_${c}`))), el('h2', '', '끝.'), el('p', 'lines', v.verse), this.facts(totals, 20), go), go);
  }
}
