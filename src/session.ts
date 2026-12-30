import type { Sound } from './audio/sound.ts';
import { ORDER, realmOf } from './content/realms.ts';
import { PLAYS } from './content/plays.ts';
import { BOSSES_SAY, CHATS, REMARKS, REMATCH, type Speaker } from './content/story.ts';
import { writtenVerse } from './content/verses.ts';
import { Director } from './game/director.ts';
import { nextGoal } from './game/guide.ts';
import { hitStop } from './game/react.ts';
import { pile, Sunbeam, theft } from './game/scenes.ts';
import type { Stage } from './game/stage.ts';
import type { Controls } from './input/controls.ts';
import { Echo, isNews } from './net/echo.ts';
import { GuestParty, HostParty, type Facts, type HostWord, type Setup } from './net/party.ts';
import { RoomError } from './net/rooms.ts';
import { FOOT } from './shared/spriteSize.ts';
import { parseVerse, type Verse } from './shared/verse.ts';
import { totalFelled } from './sim/deeds.ts';
import { angleTo, dist } from './sim/geometry.ts';
import { newSave, type HeroSave } from './sim/hero.ts';
import { DT, HERO } from './sim/tuning.ts';
import { NO_INPUT, type BoonId, type BossKind, type Difficulty, type OmenKind, type RealmId, type Role, type SimEvent, type Vec } from './sim/types.ts';
import { bossOf, createWorld, LAST_WORDS, markOf, offerGifts, saveOf, step, takeGift, type Mark, type World } from './sim/world.ts';
import type { Totals, Ui } from './ui/ui.ts';

/** How long a guest waits for a word from the host, in milliseconds. */
const SILENCE = 7000;
const SAVE_KEY = 'tuna-save-4';
/** The line of the last scene in which he goes to sleep. */
const NAP_LINE = 1;

/** An adventure in progress, as kept in the browser between visits. */
interface Journey {
  difficulty: Difficulty;
  realm: RealmId;
  hero: HeroSave;
  omens: OmenKind[];
  totals: Totals;
  /** How far he's got in this realm, if he's passed a scratching post. */
  mark: Mark | null;
  /** Everyone's things, host first, when there's more than one of them. */
  party: HeroSave[] | null;
}

interface Parts {
  stage: Stage;
  ui: Ui;
  sound: Sound;
  controls: Controls;
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Why it didn't work, in as few words as will do. */
const ROOM_TROUBLE = { full: '그 방은 자리가 없어요.', gone: '그런 이름의 방이 없어요.', busy: '자리가 없어요. 조금 뒤에 다시 해보세요.', offline: '연결할 수 없어요.', left: '호스트가 나갔어요.', closed: '아무도 오지 않았어요. 방이 닫혔어요.' };
const freshTotals = (): Totals => ({ seconds: 0, felled: 0, deaths: 0, vases: 0, treats: 0, kittens: 0 });
/** Who makes what noise when they open their mouths. */
const VOICES: Record<BossKind, [string, number]> = { terry: ['grumble', 0.75], maureen: ['hiss', 0.9], gravy: ['bark', 0.9], colin: ['oaf', 0.95], bronton: ['grumble', 0.6], duchess: ['meow', 0.62] };

/** Runs the adventure: steps the rules, then tells the picture, the sound and the page what happened. */
export class Session {
  world: World;
  /** The world only moves in 'play'. Everything else holds it still behind a page. */
  mode: 'title' | 'play' | 'scene' | 'menu' = 'title';
  private readonly p: Parts;
  private journey: Journey;
  private spare = 0;
  /** How fast time goes. Below 1 is slow motion. */
  private pace = 1;
  private hold = 0;
  private uiTimer = 0;
  private focus: Vec | null = null;
  private chats: Record<string, number> = {};
  private said = new Set<string>();
  private busy = false;
  /** The boss whose last scene is due. Timed by the game's clock, so pausing can't skip it. */
  private beaten: { kind: BossKind; at: Vec } | null = null;
  /** A scene that starts as soon as this step is over, or a moment later. */
  private due: { id: string; at: Vec; wait: number } | null = null;
  private director: Director | null = null;
  /** One of these when there are friends, and neither when there aren't. */
  private host: HostParty | null = null;
  private guest: GuestParty | null = null;
  private echo: Echo | null = null;
  /** The host has stopped the clock. */
  private resting = false;
  /** A menu that's open while the world carries on behind it. Friends don't wait for menus. */
  private overlay = false;
  /** Gifts being chosen, and who hasn't yet. */
  private round: { lists: Map<number, BoonId[]>; timer: number } | null = null;
  private untilRest = 0;
  private presses = 0;
  /** Called when the host says everybody's ready. */
  private onBegin: () => void = () => {};
  /** How the whole thing went, for the last page. */
  private summary: { facts: Facts; verse: Verse } | null = null;
  private role: Role = 'sword';
  private alarm: Worker | null = null;
  /** Goes up each time he's back at the title, so nothing left over from the last game can touch the next one. */
  private life = 0;
  /** The story's over. Friends may leave now without taking the ending with them. */
  private finished = false;
  /** Cuts the opening short, while it's on. */
  private skipOpening: (() => void) | null = null;

  constructor(parts: Parts) {
    this.p = parts;
    this.journey = { difficulty: 'alley', realm: 'ruins', hero: newSave(), omens: [], totals: freshTotals(), mark: null, party: null };
    this.world = this.newWorld();
    const { stage, ui, sound, controls } = parts;
    stage.build(this.world);
    stage.onFrame = (dt) => this.frame(dt);
    ui.onMute = () => ui.setMuted(sound.toggleMute());
    ui.onPause = () => this.pause();
    ui.onUse = () => controls.press('use');
    ui.onSpeak = (who, loud) => this.voice(who, loud);
    stage.onNoise = (what, at) => {
      if (what === 'thunder') sound.play('thunder', { gain: 0.5, rate: 0.7 });
      else sound.play('meow', { gain: 0.5, rate: 1.9, from: at, ear: this.world.hero.at });
    };
    stage.onCaught = () => sound.play('tick', { gain: 0.22, rate: 1.5 });
    ui.onTick = () => sound.tick();
    ui.setMuted(sound.muted);
    controls.onCommand = (command) => {
      if (command === 'mute') ui.onMute();
      if (command === 'pause') this.pause();
      if (command === 'next' && this.mode === 'scene') ui.next();
    };
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => sound.unlock());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'play' && !this.host && !this.guest) this.pause();
      this.keepTime(document.hidden && this.host !== null);
    });
    // Closing the tab says goodbye, so nobody's left waiting for him.
    addEventListener('pagehide', () => { this.host?.close(); this.guest?.close(); });
    addEventListener('pageshow', (e) => { if (e.persisted && (this.host || this.guest)) this.title(); });
    this.title();
  }

  private newWorld(setup?: Setup): World {
    if (setup) return createWorld(realmOf(setup.realm), setup);
    const { realm, difficulty, hero, omens, mark, party } = this.journey;
    return createWorld(realmOf(realm), { difficulty, hero, omens, mark, seed: Math.floor(Math.random() * 1e9), ...(party ? { party } : {}) });
  }

  /** A hidden tab stops drawing, but if friends are relying on this one it mustn't stop thinking. */
  private keepTime(on: boolean): void {
    this.alarm?.terminate();
    this.alarm = null;
    if (!on) return;
    this.alarm = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })));
    this.alarm.onmessage = () => this.frame(0.05);
  }

  /** Something to do later, if this is still the same game by then. */
  private still<T extends unknown[]>(act: (...given: T) => void): (...given: T) => void {
    const { life } = this;
    return (...given) => { if (life === this.life) act(...given); };
  }

  private setMode(mode: Session['mode']): void {
    this.mode = mode;
    this.overlay = false;
    this.p.controls.driving = mode === 'play';
    this.p.controls.release();
  }

  // ---- the shape of the story

  private title(): void {
    this.life += 1;
    this.finished = false;
    this.summary = null;
    this.skipOpening?.();
    this.skipOpening = null;
    this.director?.close();
    this.director = null;
    this.busy = false;
    this.setMode('title');
    this.p.sound.setRain(0);
    this.p.sound.setHeat(0);
    this.p.sound.enter('ruins');
    this.leaveParty();
    const saved = this.load();
    const { ui } = this.p;
    ui.showTitle({
      role: this.role,
      difficulty: saved?.difficulty ?? this.journey.difficulty,
      canContinue: saved !== null,
      invited: new URLSearchParams(location.search).get('room'),
      onRole: (role) => { this.role = role; },
      onStart: (difficulty) => {
        this.journey = { difficulty, realm: 'ruins', hero: newSave(this.role), omens: [], totals: freshTotals(), mark: null, party: null };
        this.said.clear();
        void this.enter(true);
      },
      onContinue: () => {
        this.journey = { ...saved!, party: null };
        void this.enter();
      },
      onHost: (difficulty) => void this.openRoom(difficulty),
      onJoin: (code) => void this.joinRoom(code),
    });
  }

  // ---- friends

  private leaveParty(): void {
    this.host?.close();
    this.guest?.close();
    this.host = this.guest = this.echo = null;
    this.resting = this.overlay = false;
    if (this.round) clearTimeout(this.round.timer);
    this.round = null;
    this.keepTime(false);
  }

  private trouble(e: unknown): void {
    this.title();
    this.p.ui.notice(ROOM_TROUBLE[e instanceof RoomError ? e.why : 'offline']);
  }

  private async openRoom(difficulty: Difficulty): Promise<void> {
    const { ui } = this.p;
    const host = (this.host = new HostParty(this.role));
    ui.showLobby({ code: null, seats: host.seats, me: 0, onRole: () => {}, onStart: null, onLeave: () => this.title() });
    try {
      await host.open();
    } catch (e) {
      if (this.host === host) this.trouble(e);
      return;
    }
    if (this.host !== host) return host.close();
    const show = (): void => ui.showLobby({
      code: host.code, seats: host.seats, me: 0,
      onRole: (role) => { this.role = role; host.setRole(role); },
      onStart: () => {
        const roles = host.seat();
        // Nobody came. He'll manage.
        if (roles.length === 1) this.leaveParty();
        this.journey = { difficulty, realm: 'ruins', hero: newSave(this.role), omens: [], totals: freshTotals(), mark: null, party: roles.length > 1 ? roles.map((r) => newSave(r)) : null };
        this.said.clear();
        host.onSeats = () => {};
        ui.wait();
        void this.enter(true);
      },
      onLeave: () => this.title(),
    });
    host.onSeats = show;
    host.onExpired = () => { this.title(); ui.notice(ROOM_TROUBLE.closed); };
    host.onPick = (hero, boon) => this.chosen(hero, boon);
    host.onLeft = (hero) => {
      const him = this.world.heroes[hero];
      if (!him) return;
      Object.assign(him, { gone: true, gifts: 0 });
      if (this.round?.lists.delete(hero)) this.endRound();
    };
    show();
  }

  private async joinRoom(code: string): Promise<void> {
    const { ui } = this.p;
    const guest = (this.guest = new GuestParty());
    ui.showLobby({ code, seats: [null, null, null], me: -1, onRole: () => {}, onStart: null, onLeave: () => this.title() });
    guest.onWord = (word) => { if (this.guest === guest) this.heed(word); };
    guest.onRest = (tick) => { if (this.echo && tick >= this.echo.newest) this.resting = true; };
    guest.onSnap = (snap) => {
      if (!this.echo || this.mode === 'scene' || this.mode === 'title') return;
      this.resting = false;
      this.echo.accept(snap);
    };
    guest.onLost = () => {
      if (this.finished) return;
      this.title();
      ui.notice(ROOM_TROUBLE.left);
    };
    try {
      await guest.join(code, this.role);
    } catch (e) {
      if (this.guest === guest) this.trouble(e);
    }
  }

  /** Something the host has said. */
  private heed(word: HostWord): void {
    const { ui, sound, stage } = this.p;
    switch (word.k) {
      case 'seats':
        if (this.mode === 'title') ui.showLobby({ code: null, seats: word.seats, me: word.you, onRole: (role) => { this.role = role; this.guest?.say({ k: 'role', role }); }, onStart: null, onLeave: () => this.title() });
        break;
      case 'go':
        this.journey = { difficulty: word.setup.difficulty, realm: word.setup.realm, hero: word.setup.party[word.setup.me]!, omens: word.setup.omens, totals: word.setup.opening ? freshTotals() : this.journey.totals, mark: null, party: word.setup.party };
        if (word.setup.opening) this.said.clear();
        void this.enter(word.setup.opening, word.setup);
        break;
      case 'begin': this.onBegin(); break;
      case 'end': this.summary = { facts: word.facts, verse: word.verse }; break;
      case 'news':
        if (this.echo && this.mode !== 'title') for (const e of word.e) if (isNews(e, this.world.me)) this.tell(e);
        break;
      case 'on': this.catchUp(); break;
      case 'gifts': {
        this.catchUp();
        this.setMode('menu');
        ui.showGifts(word.list, this.world.hero.boons, (boon) => {
          this.guest?.say({ k: 'pick', boon });
          sound.play('level', { gain: 0.6, rate: 1.2 });
          this.resume();
          this.resting = true;
        });
        break;
      }
      case 'map':
        this.catchUp();
        this.addUp(word.facts);
        this.setMode('scene');
        sound.hush(true);
        void stage.eye(false, 0.6).then(this.still(() => {
          // The host was quicker, and we're already on our way.
          if (this.mode !== 'scene') return;
          this.setMode('menu');
          sound.win();
          ui.showVerse(word.verse, word.facts, word.from, null);
        }));
        break;
      case 'over':
        this.catchUp();
        this.setMode('menu');
        sound.silence();
        ui.showOver(null, () => this.title());
    }
  }

  /** The host has moved on, so whatever scene is still playing here is over. */
  private catchUp(): void {
    if (this.mode === 'menu') this.resume();
    this.director?.skip();
    for (let i = 0; i < 30 && this.mode === 'scene' && this.p.ui.next(); i++);
  }

  private load(): Journey | null {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Journey | null;
      return saved && ORDER.includes(saved.realm) && Array.isArray(saved.hero?.weapons) && Array.isArray(saved.hero.freed) ? saved : null;
    } catch {
      return null;
    }
  }

  /** Walks into a realm. The first time, there's something to see first. */
  private async enter(opening = false, setup?: Setup): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const { stage, ui, sound } = this.p;
    const { realm } = this.journey;
    if (realm !== 'ruins') this.keep();
    // Friends set off at the same time, so they arrive at about the same time.
    if (this.host && this.journey.party) {
      const { party, difficulty, omens, mark } = this.journey;
      const shared = { realm, difficulty, omens, party, mark, opening, seed: Math.floor(Math.random() * 1e9) };
      setup = { ...shared, me: 0 };
      for (const id of this.host.present) if (id > 0) this.host.tellOne(id, { k: 'go', setup: { ...shared, me: id } });
    }
    const { life } = this;
    const begun = new Promise<void>((go) => { this.onBegin = go; });
    await stage.fetch(realm);
    if (setup && this.guest) this.guest.say({ k: 'ready' });
    // Nobody starts until everybody can see it, unless somebody's very slow.
    if (setup && this.host) {
      await this.host.everyoneReady(9000);
      this.host.tell({ k: 'begin' });
    } else if (setup) await Promise.race([begun, new Promise((go) => setTimeout(go, 12_000))]);
    // Changed his mind while it was loading.
    if (life !== this.life) return;
    this.busy = false;
    this.world = this.newWorld(setup);
    this.echo = this.guest ? new Echo(this.world) : null;
    this.resting = this.guest !== null;
    this.overlay = false;
    this.focus = null;
    this.beaten = null;
    this.due = null;
    this.spare = 0;
    this.pace = 1;
    stage.build(this.world);
    // The way back is closed, so its picture can go.
    stage.forget([realm, ...ORDER.slice(ORDER.indexOf(realm) + 1, ORDER.indexOf(realm) + 2)]);
    sound.setRain(0);
    sound.setHeat(0);
    sound.enter(realm);
    const { start } = this.world.realm;
    const begin = this.still((): void => {
      this.skipOpening = null;
      if (opening) Object.assign(this.world.heroes[0]!, { at: { ...start }, prev: { ...start } });
      this.focus = null;
      this.resume();
      ui.arrive(realm);
      ui.hint(false);
      if (realm === 'ruins') setTimeout(this.still(() => { if (this.journey.realm === 'ruins') ui.hint(true); }), 1200);
      // Fetch the next chapter's picture while there's nothing else to do.
      const after = ORDER[ORDER.indexOf(realm) + 1];
      if (after) setTimeout(this.still(() => { if (this.journey.realm === realm) void stage.fetch(after); }), 5000);
    });
    if (opening) {
      this.setMode('scene');
      this.focus = { x: start.x, y: start.y - 0.4 };
      const skip = theft(stage, this.world, {
        say: (text, loud) => ui.bubble(text, () => this.over('tuna'), 1.2, loud),
        sound: (name, gain, rate) => sound.play(name, { ...(gain ? { gain } : {}), ...(rate ? { rate } : {}) }),
        done: begin,
      });
      this.skipOpening = skip;
      ui.watch(skip);
      void stage.eye(true, 1.1);
      return;
    }
    begin();
    void stage.eye(true, 0.8);
  }

  private keep(): void {
    if (this.journey.party) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(this.journey));
  }

  private resume(): void {
    this.setMode('play');
    this.p.sound.hush(false);
    this.p.ui.play();
    if (!this.host || !this.journey.party) return;
    this.host.desk.clear();
    this.host.tell({ k: 'on' });
  }

  /** Where a speech bubble should point, on the page. */
  private over(who: Speaker): Vec {
    const { stage } = this.p;
    const hero = this.world.heroes[0]!;
    const boss = bossOf(this.world);
    if (who === 'tuna' || !boss) return stage.toPage(hero.at, 30);
    // Three heads, three bubbles, no overlapping.
    const [shift, lift] = { boss: boss.kind === 'gravy' ? [-0.6, 1.3] : [0.4, 1], head2: [2.6, 0.98], head3: [5, 0.6] }[who] as [number, number];
    return stage.toPage({ x: boss.at.x + shift * (Math.cos(boss.heading) < 0 ? -1 : 1), y: boss.at.y }, FOOT[boss.kind]!.ground * lift + 4);
  }

  private voice(who: Speaker, loud: boolean): void {
    const { sound } = this.p;
    if (who === 'tuna') return sound.meow();
    const [name, rate] = VOICES[bossOf(this.world)!.kind as BossKind];
    sound.play(name, { gain: loud ? 0.9 : 0.6, rate: rate * (who === 'boss' ? 1 : who === 'head2' ? 1.35 : 0.8) });
  }

  private pause(): void {
    if (this.mode === 'menu' && !document.hidden) return;
    if (this.mode !== 'play' || this.overlay) return;
    if (this.host || this.guest) {
      // Friends don't stop for menus.
      this.overlay = true;
      this.p.controls.driving = false;
      this.p.controls.release();
      this.p.ui.showPause(this.world, () => { this.overlay = false; this.p.controls.driving = true; this.p.ui.play(); }, () => this.title());
      return;
    }
    this.setMode('menu');
    this.p.sound.hush(true);
    this.p.ui.showPause(this.world, () => this.resume(), () => this.title());
  }

  /** Everyone who's learned something picks a gift. The world waits until they all have, or they've dithered. */
  private gift(): void {
    const { world, host } = this;
    this.overlay = false;
    this.setMode('menu');
    this.p.sound.hush(true);
    const lists = new Map(world.heroes.filter((h) => h.gifts > 0 && !h.gone).map((h) => [h.id, offerGifts(world, h)]));
    this.round = { lists, timer: host ? window.setTimeout(() => { for (const [id, list] of [...lists]) this.chosen(id, list[0]!); }, 14_000) : 0 };
    for (const [id, list] of lists) if (id > 0) host?.tellOne(id, { k: 'gifts', list });
    const mine = lists.get(0);
    if (mine) this.p.ui.showGifts(mine, world.hero.boons, (boon) => { this.p.sound.play('level', { gain: 0.6, rate: 1.2 }); this.chosen(0, boon); });
    else this.p.ui.wait();
  }

  private chosen(id: number, boon: BoonId): void {
    if (!this.round?.lists.get(id)?.includes(boon)) return;
    takeGift(this.world, boon, this.world.heroes[id]!);
    this.round.lists.delete(id);
    if (id === 0) this.p.ui.wait();
    this.endRound();
  }

  private endRound(): void {
    if (!this.round || this.round.lists.size > 0) return;
    clearTimeout(this.round.timer);
    this.round = null;
    this.resume();
  }

  /** A server function can write this one day. Either way it has to pass the same checks. */
  private verse(): Verse {
    const checked = parseVerse(writtenVerse(this.world.deeds));
    if (!checked.ok) throw new Error(`The written verse broke its own rules: ${checked.problems.join('; ')}`);
    return checked.verse;
  }

  private get facts(): Facts {
    const { deeds, realm, treats, cages } = this.world;
    return { seconds: deeds.seconds, felled: totalFelled(deeds), deaths: deeds.deaths, vases: deeds.vases, treats: realm.treats.length - treats.length, kittens: cages.filter((c) => !c.solid.on).length };
  }

  private addUp(facts: Facts): void {
    const { totals } = this.journey;
    for (const key of ['seconds', 'felled', 'deaths', 'vases'] as const) totals[key] += facts[key];
    totals.treats = this.world.hero.treats;
    totals.kittens = this.world.hero.freed.length;
  }

  private async leaveRealm(): Promise<void> {
    const { ui, sound, stage } = this.p;
    const { facts, world } = this;
    this.addUp(facts);
    const verse = this.verse();
    const from = this.journey.realm;
    this.setMode('scene');
    sound.hush(true);
    this.host?.tell({ k: 'map', verse, facts, from });
    await stage.eye(false, 0.6);
    this.setMode('menu');
    sound.win();
    ui.showVerse(verse, facts, from, () => {
      // The next realm may take a moment to arrive. A second click mustn't turn two pages.
      if (this.busy) return;
      sound.page();
      const next = ORDER[ORDER.indexOf(from) + 1]!;
      const pack = (h: World['hero']): HeroSave => ({ ...saveOf(h), lives: HERO.lives });
      // Anyone who's gone home stays there.
      const crew = this.host ? this.host.present.map((id) => world.heroes[id]!) : [];
      this.host?.seat();
      this.journey = { ...this.journey, realm: next, hero: pack(world.heroes[0]!), party: crew.length > 1 ? crew.map(pack) : null, omens: verse.omens.map((o) => o.kind), mark: null };
      if (this.host && crew.length < 2) this.leaveParty();
      void this.enter();
    });
  }

  /** He gets it back. */
  private finale(at: Vec): void {
    const { stage, ui, sound } = this.p;
    this.finished = true;
    // Guests take the host's word for how it went.
    if (!this.guest) this.summary = { facts: this.facts, verse: this.verse() };
    if (this.host && this.journey.party) this.host.tell({ k: 'end', ...this.summary! });
    if (!this.journey.party) localStorage.removeItem(SAVE_KEY);
    const beam = new Sunbeam(stage, { x: at.x, y: at.y + 0.5 }, 1.6, 0.7);
    const leave = pile(stage, { x: at.x, y: at.y + 0.3 }, this.world.hero.freed, (name, gain = 0.5, rate = 1) => sound.play(name, { gain, rate }));
    stage.shade = 0xa898c8;
    sound.play('level', { gain: 0.8, rate: 0.8 });
    sound.setPurr(true);
    const end = this.still((): void => {
      clearTimeout(timer);
      beam.destroy();
      leave();
      stage.shade = null;
      sound.setPurr(false);
      this.setMode('menu');
      sound.win();
      const { facts, verse } = this.summary ?? { facts: this.facts, verse: this.verse() };
      this.addUp(facts);
      ui.showEnding(verse, this.journey.totals, this.world.hero.freed, () => this.title());
    });
    const timer = window.setTimeout(end, 9500);
    ui.watch(end);
  }

  // ---- every frame

  /** What this player is pressing. Nothing, if he's looking at a menu. */
  private press(): ReturnType<Controls['read']> {
    if (this.overlay) return NO_INPUT;
    const { controls, stage } = this.p;
    const spot = stage.toWorld(controls.mouse.x, controls.mouse.y);
    return controls.read(angleTo(this.world.hero.at, { x: spot.x, y: spot.y + 0.4 }));
  }

  /** One step of a guest's copy of the world. */
  private follow(): void {
    const { echo, guest, world } = this;
    if (this.resting) { echo!.rest(); return; }
    echo!.step(this.press());
    this.presses += 1;
    if (this.presses % 2 === 0) guest!.press(echo!.recent);
    for (const e of [...world.events]) this.tell(e);
  }

  private frame(dt: number): void {
    const { stage, ui, sound } = this.p;
    const { world } = this;
    ui.frame();
    sound.setPurr(this.mode === 'play' && world.hero.napping);
    // The host speaks five times a second even when nothing's happening. This long without a word means he's gone.
    if (this.guest && this.echo && !this.finished && Date.now() - this.guest.heard > SILENCE) {
      this.guest.onLost();
      return;
    }
    if (this.mode !== 'play') {
      if (this.mode === 'scene') this.director?.tick(dt);
      if (this.mode !== 'title') stage.draw(world, 1, this.mode === 'scene' ? dt : 0, this.focus);
      this.untilRest -= dt;
      if (this.host && this.journey.party && this.mode !== 'title' && this.untilRest < 0) { this.untilRest = 0.2; this.host.rest(world.tick); }
      return;
    }
    this.hold = Math.max(0, this.hold - dt);
    this.pace += (1 - this.pace) * Math.min(1, dt * 1.6);
    // Everything stops for a moment when a hit lands. That's what makes it feel like one.
    // Friends' clocks can't be stopped, so in company it's left out.
    const rate = this.journey.party ? 1 : (this.hold > 0 ? 0.05 : 1) * this.pace;
    this.spare += dt * rate;
    while (this.spare >= DT && this.mode === 'play') {
      this.spare -= DT;
      if (this.guest) { this.follow(); continue; }
      const { desk } = this.host ?? {};
      step(world, desk && this.journey.party ? desk.deal(this.press()) : this.press());
      const events = [...world.events];
      if (desk && this.journey.party) {
        const { news, snaps } = desk.after(world, () => nextGoal(world));
        if (news.length > 0) this.host!.tell({ k: 'news', e: news });
        this.host!.show(snaps);
      }
      for (const event of events) this.tell(event);
      if (world.phase === 'over') this.gone();
    }
    if (this.mode !== 'play') return;
    if (this.due && (this.due.wait -= dt) <= 0) {
      void this.perform(this.due.id, this.due.at);
      return;
    }
    if (this.beaten && (world.sinceBoss > LAST_WORDS - 0.1 || (this.guest && this.resting))) {
      this.lastWords(this.beaten);
      return;
    }
    if (!this.guest && !this.beaten && !this.due && world.heroes.some((h) => h.gifts > 0 && !h.gone) && (this.hold === 0 || this.journey.party) && world.phase === 'playing') this.gift();
    stage.draw(world, this.spare / DT, dt * Math.max(0.25, rate), null);

    this.uiTimer += dt;
    if (this.uiTimer < 1 / 40) return;
    this.uiTimer = 0;
    const boss = bossOf(world);
    const fighting = world.foes.some((f) => f.awake && f.hp > 0 && dist(f.at, world.hero.at) < 11);
    sound.setHeat(boss?.awake && boss.hp > 0 ? 2 : fighting ? 1 : 0);
    ui.update(world, world.hero.prompt ? stage.toPage(world.hero.prompt.at, 44) : null, boss?.awake && boss.hp > 0 ? boss : null);
    if (world.time > 9) ui.hint(false);
    sound.setRain(stage.rain);
  }

  /** Puts on one of the little plays along the way. */
  private async perform(id: string, at: Vec): Promise<void> {
    const { stage, ui, sound } = this.p;
    this.due = null;
    const play = PLAYS[id];
    if (!play) return;
    this.setMode('scene');
    const d = new Director(stage, this.world, {
      bubble: (text, where, seconds, loud) => ui.bubble(text, where, seconds, loud),
      sound: (name, gain, rate) => sound.play(name, { ...(gain ? { gain } : {}), ...(rate ? { rate } : {}) }),
      focus: (spot) => { this.focus = spot; },
    });
    this.director = d;
    ui.watch(() => d.skip());
    await play(d, at);
    // He went home in the middle of it.
    if (this.director !== d) return;
    d.close();
    this.director = null;
    this.focus = null;
    this.resume();
  }

  private lastWords({ kind, at }: { kind: BossKind; at: Vec }): void {
    const { ui, sound } = this.p;
    this.beaten = null;
    this.focus = at;
    this.setMode('scene');
    const { after } = BOSSES_SAY[kind];
    const place = (who: Speaker): Vec => this.over(who);
    if (kind === 'bronton') {
      ui.strip(after.slice(0, NAP_LINE), place, this.still(() => {
        this.napOn(at);
        sound.meow();
        ui.strip(after.slice(NAP_LINE), place, this.still(() => this.finale(at)));
      }));
      return;
    }
    ui.strip(after, place, this.still(() => {
      this.focus = null;
      this.resume();
      sound.enter(this.world.realm.id);
    }));
  }

  /** The most terrible thing a cat can do to a god. */
  private napOn(god: Vec): void {
    const hero = this.world.heroes[0]!;
    hero.at = { x: god.x, y: god.y + 0.3 };
    hero.prev = { ...hero.at };
    hero.swing = null;
    hero.dash = null;
    hero.napping = true;
    // The others find a bit of him each.
    for (const h of this.world.heroes) if (h.id > 0) Object.assign(h, { at: { x: god.x + (h.id === 1 ? -1.5 : 1.5), y: god.y + 0.5 }, prev: { x: god.x + (h.id === 1 ? -1.5 : 1.5), y: god.y + 0.5 }, swing: null, dash: null, down: false, napping: true });
  }

  private gone(): void {
    this.setMode('menu');
    this.p.sound.silence();
    if (this.journey.party) this.host?.tell({ k: 'over' });
    this.p.ui.showOver(() => {
      // Nine more, from the last post he passed.
      this.journey.hero.lives = HERO.lives;
      if (this.journey.mark) this.journey.mark.hero.lives = HERO.lives;
      if (this.host && this.journey.party) {
        const { party } = this.journey;
        this.journey.party = this.host.present.map((id) => ({ ...party[id]!, lives: HERO.lives }));
        this.host.seat();
      }
      void this.enter();
    }, () => this.title());
  }

  /** Passes one event to everything that shows or plays something. */
  private tell(e: SimEvent): void {
    const { stage, ui, sound } = this.p;
    const { world } = this;
    stage.react(e, world);
    sound.react(e, world);
    this.hold = Math.max(this.hold, hitStop(e));
    switch (e.type) {
      case 'vase': {
        const text = REMARKS.vase[this.journey.totals.vases + e.count];
        if (text) ui.remark(text);
        break;
      }
      case 'chest': ui.found(e.gives); break;
      case 'noFish': ui.remark(REMARKS.noFish, 1.8); break;
      case 'wave': ui.remark(pick(REMARKS.wave), 1.8); break;
      case 'nap': ui.remark(pick(REMARKS.nap), 2.4); break;
      case 'saved': ui.remark(REMARKS.saved); break;
      case 'heroDown':
        this.pace = 0.3;
        if (e.livesLeft === 1) ui.remark(REMARKS.last);
        break;
      case 'lit': case 'post':
        if (this.guest) break;
        this.journey.mark = markOf(world);
        if (this.journey.party) this.journey.party = world.heroes.map(saveOf);
        this.keep();
        break;
      case 'talk': {
        const lines = CHATS[e.id]!;
        const n = this.chats[e.id] ?? 0;
        this.chats[e.id] = n + 1;
        const { at } = world.realm.people.find((p) => p.id === e.id)!;
        ui.bubble(lines[n % lines.length]!, () => stage.toPage(at, FOOT[e.id]!.ground + 4), 2);
        sound.play('giggle', { gain: 0.4, rate: 0.6 });
        break;
      }
      case 'bossWake': {
        const boss = bossOf(world)!;
        const { name, before } = BOSSES_SAY[e.kind];
        const met = `met-${e.kind}-${world.realm.id}`;
        if (this.said.has(met)) {
          ui.bossCard(name);
          break;
        }
        this.said.add(met);
        this.focus = { ...boss.at };
        this.setMode('scene');
        ui.strip(e.kind === 'duchess' && world.realm.id === 'forge' ? REMATCH : before, (who) => this.over(who), this.still(() => {
          this.focus = null;
          this.resume();
          ui.bossCard(name);
          sound.shout(e.kind);
          stage.jolt(9);
          stage.lens.kick(0.08, 1.2);
        }));
        break;
      }
      case 'scene': this.due = { id: e.id, at: this.world.realm.scenes.find((s) => s.id === e.id)!.at, wait: 0 }; break;
      case 'duelWon':
        this.pace = 0.25;
        sound.enter(world.realm.id);
        this.due = { id: world.realm.id === 'garden' ? 'wonGarden' : 'wonForge', at: { ...e.at }, wait: 1 };
        break;
      case 'freed': ui.remark(REMARKS.freed[(world.hero.freed.length - 1) % REMARKS.freed.length]!, 2); break;
      case 'bossStun': ui.remark(REMARKS.stun[e.kind], 1.8); break;
      case 'bossDown':
        this.pace = 0.16;
        sound.silence();
        this.beaten = { kind: e.kind, at: { ...e.at } };
        break;
      case 'leave':
        if (this.guest) break;
        if (ORDER.at(-1) === this.journey.realm) this.finale(world.hero.at);
        else void this.leaveRealm();
        break;
      default:
    }
  }
}
