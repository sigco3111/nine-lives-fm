# Wrath of Tuna

**An epic about a nap.** The gods stole a cat's sunbeam. He would like it back.

**[Play it in your browser](https://nine-lives-fm.vercel.app)**. Free, no login.

![Tuna, a small cat with a very large fish, takes on fauns and bees in a garden of pink trees and rabbit-shaped hedges](docs/screenshot.jpg)

A funny top-down action RPG, made for the [Ultimate AI Game Hackathon](https://starfieldlabs.ai/ai-hackathons/ultimate-ai-game-hackathon). Tuna, a temple cat, walks and fights his way from his village by the sea, through Medusa's garden, the underworld and the Cyclops' forge, to the mountain of the gods. Almost none of it is explained in words.

- Five worlds, each one long road with villages, mazes, crossings and side paths. The day turns to night as you walk, and it rains
- A story acted out along the way: a mouse who fights beside you, a spoilt rival with your sunbeam, and Icarus, who keeps falling out of the sky
- Fifteen kinds of monster, some of them enormous, and five bosses who each make a fool of themselves
- Five weapons, from a letter opener to a frying pan that bats shots back, six relics and nine gifts to learn
- Traps that hurt monsters as much as you, twenty hidden golden sardines, and twenty caged kittens who follow you once they're out
- Three cats to choose from: sword, bow or mage, each with their own power
- Play alone, or with one or two friends. Send them a link and everything gets tougher
- Three difficulties: House cat, Alley cat and Lion
- Nine lives. If you stop moving he falls asleep, and that heals him

## Run it

You need Node 22.18 or newer.

```sh
npm install
npm run dev        # then open the address it prints
```

| Command | What it does |
|---|---|
| `npm run dev -- --host` | Also prints an address you can open on a phone on the same Wi-Fi |
| `npm test` | Runs the tests |
| `npm run build` | Type-checks and builds into `dist` |
| `npm run art` | Redraws every picture into `public/art` |
| `npm run sound`, `npm run vfx` | Rebuild the sounds and borrowed effects from their sources. These need ffmpeg |

No account, API key or network service is needed to play alone. Playing together needs `api/room.ts` running, which `npm run dev` does for you and Vercel does once it's deployed.

## How to play

| | Keyboard and mouse | Touch |
|---|---|---|
| Walk | WASD or arrows | Left thumb |
| Attack | J, or click towards something | Claw |
| Dodge | Space | Dodge |
| Rage (when the bar is half full) | K, or right-click | Rage |
| Eat a sardine | F | Eat |
| Change weapon | Q | Swap |
| Talk, open, scratch | E | Tap the claw above it |
| Pause, mute | P, M | Buttons |

**With friends:** press Together, then New room, and send the link or the four letters. Up to three can play. If you fall over, a friend can stand next to you to get you up. You only lose a life when everyone's down.

Everything warns you before it hits. A dodge goes straight through an attack. Walking past a scratching post saves your place. Scratching it heals you and fills your tin. The gold arrow at your feet shows the way.

## How it's built

TypeScript, Phaser 4 and Vite. The rules know nothing about the screen.

```
 keys, mouse, touch ──> src/input ──> InputFrame
                                          │
                                          v
                 src/sim   the rules: 60 steps a second, no Phaser, no DOM
                                          │
                                          v
                             a World, plus a list of events
                                          │
             ┌──────────────┬─────────────┴──┬────────────────┐
             v              v                v                v
         src/game        src/ui          src/audio        sim/deeds
      Phaser: worlds,  HTML: bubbles,  sound and       what you did, for
      light, shaders   bars, menus     music            the Chorus
```

`src/session.ts` connects these and runs the story from title to ending. The scenes along the road are short scripts in [plays.ts](src/content/plays.ts), acted out by [director.ts](src/game/director.ts).

**Fights** ([src/sim](src/sim)). Combos, dodges, fifteen monster behaviours, traps and six big fights are plain functions over plain data. Every number is in [tuning.ts](src/sim/tuning.ts). The same seed and the same buttons always give the same fight.

**The Chorus** ([src/shared/verse.ts](src/shared/verse.ts)). After each realm the Chorus sings about what you really did and names omens that change the next one: more enemies, fog, harder hits, extra fish or faster learning. A verse is strict JSON checked against a schema and a fixed list of omens. Anything unexpected is refused. Today a hand-written version goes through that check, so an AI writer can be added without the game having to trust it.

**Worlds** ([src/content/realms.ts](src/content/realms.ts), [src/content/journey.ts](src/content/journey.ts), [tools/art/ground.ts](tools/art/ground.ts)). Each world is a list of places: how far from the last one, what's there and who minds. `journey.ts` turns that into land, roads, gates, mazes and crowds, the rules use it as a map, and the art script paints one large picture from the same data. The tests walk every world to check that everything can be reached and no gate can be walked around.

**Light and water** ([src/game](src/game)). [sea.ts](src/game/sea.ts) works out water, lava, mist or cloud at the size of the game's own pixels, using a map of how far each spot is from the shore, with the land reflected in it. [hours.ts](src/game/hours.ts) sets the time of day, colour and rain for each stretch of road. [lens.ts](src/game/lens.ts) is what you see everything through: bloom, shockwaves, heat haze and colour. If the machine can't keep up, it turns the expensive parts off by itself.

**Art** ([tools/art](tools/art)). The worlds, characters and scenery are drawn by code. Some explosions and flames are public-domain animations.

**Sound** ([src/audio](src/audio), [tools/sound](tools/sound)). Recorded effects are placed left, right, near or far. Music is streamed and opens up as a fight gets hotter. [docs/ASSETS.md](docs/ASSETS.md) lists every source.

**Playing together** ([src/net](src/net), [api/room.ts](api/room.ts)). The host's browser runs the real game. Friends send it what they press, twenty times a second it sends back what happened, and all of that goes straight from browser to browser (WebRTC). Waiting for an answer would feel slow, so a guest's own cat moves at once by the same rules, and is corrected when the host's word arrives ([echo.ts](src/net/echo.ts)). The server only introduces people: it passes one note each way, then it's out of the picture. It keeps nothing for longer than ten minutes, has room for three to a party, and limits how many rooms can be opened. The tests play a party over a pretend connection that's slow and loses messages.

**Balance** ([tools/bot](tools/bot)). A scripted player with adjustable reflexes explores, fights and dodges through the whole story as each of the three cats, alone and in a party. It takes 35 to 40 minutes. The tests fail if the easy setting can't be finished with slow reactions, or if any monster strikes without a warning.

## How AI was used

| Tool | Model | What it did |
|---|---|---|
| Claude Code (VS Code extension) | Claude Opus 5.6 | Wrote this version: design, story, code, shaders, the scripts that draw the art, tests, and play-testing in Chrome. Found and checked the public-domain sounds and effects |
| OpenAI Codex | GPT-6 | Redrew the earlier radio game. Tuna's portrait, body, tail and scarf, and the small cat he's based on, come from that work |

Hitesh Gupta wrote the original brief and chose the direction: an ancient, funny, story-based RPG about this cat, then bigger worlds, richer effects, real sound and far fewer words, then long continuous levels with more story and characters, and then three kinds of cat and playing together. [AI_LOG.md](AI_LOG.md) has the prompts and what came of them, starting with the first.

No AI runs inside the game yet.

## Credits

The game is new and made for this event. Greek myth is the inspiration. The characters, story, art and maps are our own, and nothing is taken from any other game. Music, recorded sounds and some effects are public domain (CC0), with thanks to rubberduck, cynicmusic, RandomMind, Spring Spring, SubspaceAudio, CodeManu, ansimuz and everyone else in [docs/ASSETS.md](docs/ASSETS.md).

It began as *Nine Lives FM*, a stealth game about the same cat, which is kept under the tag `stealth-v1`.

Built with [Phaser](https://phaser.io) (MIT), [Zod](https://zod.dev) (MIT), [Vite](https://vite.dev) (MIT) and [Vitest](https://vitest.dev) (MIT). The font is [Departure Mono](https://departuremono.com) by Helena Zhang (SIL Open Font License 1.1).

## What isn't done yet

- An AI writer for the Chorus. The verses are hand-written templates filled with facts about your run.
- Testing on real phones, and in Firefox. It has been run in Chrome and in WebKit, the engine Safari uses.
- Difficulty tuned by people. So far only scripted players have finished it.
- Playing together on strict networks. Some offices and mobile networks block direct connections between browsers. The game says so and you can still play alone. A relay server would fix it, and would cost money to run.
- Saving a game with friends. Only solo games are saved.
