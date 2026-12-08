<<<<<<< HEAD
# PROJECT DEADZONE — DAY MODE ☀️
**Tagline:** *Enter. Fight. Survive.*

DEADZONE is an original, server-authoritative **daytime** 3D competitive tactical First-Person Shooter (with live Third-Person toggle) built on a custom **Three.js / WebGL2 PBR 3D Engine**, **Web Audio Spatial 3D Synthesizer**, and a **Next.js App Router + PostgreSQL (Drizzle ORM) Multiplayer Backend**.

> **Engine limitation disclosure (per spec):** this sandbox cannot compile or ship native **Unreal Engine 5 / C++ / Blueprint** Windows binaries, dedicated UE server builds, or Java Spring Boot services. There is deliberately **no fake `.uproject`** here. The genuinely functional alternative delivered below is a zero-install Windows-PC-browser **WebGL2 FPS** with the same server-authoritative responsibilities (movement validation, hit validation, 5v5 team management, match lifecycle, persistent PostgreSQL profiles) implemented in `src/game/*` + `src/app/api/rooms/*`. Migrating the authoritative sim to UE5 replication / Spring Boot later is straightforward because client and server responsibilities are already separated.

---

## 1. Engine & Technical Architecture

To deliver an immediately playable, zero-install PC experience alongside a persistent progression and matchmaking platform, DEADZONE uses a modular fullstack architecture:

- **3D Rendering & PBR Pipeline (`src/game/models3d.ts`, `src/game/engine.ts`)**:
  - **DAY MODE ☀️**: bright midday sky-dome gradient, visible sun disc + halo, high-intensity directional shadows (2048px PCFSoft), sky-bounce hemisphere + cool fill light, light aerial-perspective fog, floating dust motes, and ACES exposure ~1.32 across all three arenas.
  - Real-time Three.js WebGL2 renderer with ACES Filmic tone mapping, procedural PBR normal/albedo surface materials, dynamic directional shadow maps, volumetric fog, and weather particles (day haze dust across all maps).
  - Multi-part 3D weapons (upper/lower receivers, animated magazines, reciprocating bolts/slides, suppressors, holographic sights, sniper optics, curved katanas, kinetic mauls, and canisters) — **zero placeholder boxes**.
  - Rigged first-person tactical arms + articulated 1.8m humanoid 3D operator models with smooth animation blending (idle, walk, sprint, crouch, momentum slide, aim pitch, and physics-inspired ragdoll collapse).
  - Scalability presets: **Low**, **Medium**, **High**, and **Ultra**.
- **Deterministic Physics & Combat (`src/game/maps.ts`, `src/game/engine.ts`)**:
  - Shared AABB raycast and capsule collision/step-up solver running identically on both the client and the server.
  - Physics-based throwables (Frag, Smoke, Flashbang, Echo Decoy, Dragonbreath Incendiary, Thumper Concussion) with gravity, wall/floor restitution bounces, radial line-of-sight checks, destructible wooden crates, and chain-reaction explosive hazard barrels.
  - Expanded close-quarters arsenal: Razor-6 Tomahawk and Widowmaker Karambit join the Knife, Shock-Baton, Kuro-Blade Katana, and Breacher Maul — 6 melee weapons total, all fully modeled in 3D with quick-melee (`F`) support.
  - **Battlefield loot economy**: every elimination (guns, grenades, barrels, bot kills) drops the victim's kit as a spinning 3D weapon pickup with nameplate — walk up and press `E` to swap weapons mid-fight, salvage armor, and deny the enemy their gun. Server-authoritative (distance + expiry validated), max 10 drops, 60s despawn, radar-pinged on spawn, minimap-marked.
- **Authoritative Multiplayer Networking, 5v5 & AI Combat Bots (`src/app/api/rooms/...`)**:
  - **5v5 dedicated-server model (10 combatants max)**: automatic matchmaking with finding animation + queue/connection status + cancel, public server browser, 6-character private/party room codes, pre-match Alpha-5 / Bravo-5 lobby preview, reconnection detection, anti-cheat bounds/speed clamping, and server-side raycast line-of-sight hit validation.
  - **Nearby LAN servers**: same-WiFi rooms (`network: "lan"`, `isLan`, `lanName`, `lanRegion`) with a dedicated NEARBY LAN section, SCAN, 6-letter LAN codes, and copyable `?join=CODE&net=lan` invite links.
  - **Squad comms**: sanitized team/all text chat + emoji reactions via `roomEvents` (`chat` / `emoji`), quick emotes, emoji picker, and true peer-to-peer **voice toggle** (`SquadVoiceManager`, WebRTC mesh with STUN, signaling relayed through `voice_signal`, presence via `voice_status`, per-peer volume + speaking indicators) for distant players.
  - **Tactical AI Combat Bots (`[BOT]`)**: matches deploy with configurable server-authoritative AI bots (`0–9`, default `9` = full 5v5) across *Free For All*, *Team Deathmatch*, *Domination*, *Gun Game*, and *Custom Rooms*, with 4 skill presets (*Recruit*, *Regular*, *Veteran*, *Apex*), live mid-match `+ Add Bot` / `- Remove Bot` controls, and automatic human-slot priority when friends join.
  - **3D Target Practice Range (`practice` mode)**: Dedicated firing line featuring 12 interactive 3D targets per arena (pop-up bullseye discs, motorized strafing silhouettes, heavy armored targets, and elevated rooftop/watchtower sniper targets), metallic steel-plate audio, floating crit/score popups, `[T]` 30-second Timed Target Trials, and optional sparring bots.
- **Spatial 3D Audio (`src/game/audio.ts`)**:
  - Web Audio API `PannerNode` HRTF spatial gunshots, multi-stage reload clicks, surface-aware footsteps (`concrete`, `metal`, `sand`, `wood`, `neon`), flashbang tinnitus ring, hitmarkers, and elimination cues.

### Known Scope & Practical Alternatives
- **Engine Target**: Built natively on WebGL2/Three.js + Next.js rather than native desktop Unreal Engine 5 binaries so players can launch directly on Windows/macOS/Linux PC browsers (and responsive web companion views) backed by PostgreSQL.
- **Voice Chat**: implemented as browser WebRTC voice toggle (mic permission required); squad coordination is additionally supported via Party Room Invites, Radar Gunfire/Decoy Pings, and Domination Objective Telemetry.
- **Tick Rate**: State synchronization runs over low-latency HTTP JSON ticks (~10 Hz with client-side interpolation) for sandbox compatibility without external custom WebSocket daemons.

---

## 2. Controls Reference

| Input | Action |
| :--- | :--- |
| `W A S D` | Move (Smooth acceleration & surface footsteps) |
| `Left Shift` | Sprint |
| `C` or `Left Ctrl` | Crouch |
| `Shift + C` | Tactical Momentum Slide |
| `Space` | Jump |
| `Mouse Left` | Shoot / Primary Melee Strike |
| `Mouse Right` | Aim Down Sights (ADS / Sniper Scope) |
| `R` | Tactical Multi-Stage Reload |
| `1 / 2 / 3 / 4` or `Scroll` | Switch Primary / Sidearm / Melee / Throwable |
| `Q` | Quick Weapon Swap |
| `F` | Quick Melee Attack |
| `G` | Throw Equipped Grenade |
| `I` | Inspect 3D Weapon & Skin |
| `E` | Interact: pick up fallen opponent loot (priority) or use Armory Resupply Station |
| `P` | Toggle First-Person / Over-the-Shoulder Third-Person |
| `T` | Start / Reset 30-Second Timed Target Trial (Practice Range) |
| `Enter` | Open / Send Squad Chat (All / Team + Emoji) |
| `Tab` (Hold) | Live Multiplayer Scoreboard |
| `Esc` | Tactical Pause, Live AI Bots Manager, Comms + LAN, Loadout Swap & Settings |

---

## 3. Setup, Installation & Execution

### Prerequisites
- Node.js 20+
- PostgreSQL 15+ (`DATABASE_URL` configured in `.env`)

### Installation & Database Push
```bash
npm install
npx drizzle-kit push
```

### Development & Production Execution
```bash
# Typecheck & Next.js route type generation
npx next typegen
npm exec tsc -- --noEmit

# Production build & launch
npm run build
npm run start
```

---

## 4. Development Progress Checklist

- [x] **PHASE 1: Playable Prototype**
  - [x] 3D PBR WebGL environment, lighting, and collision solver
  - [x] First-person & optional Third-person camera controller
  - [x] Shooting, health/armor mitigation, and moving practice target dummies
- [x] **PHASE 2: Combat**
  - [x] 18 modular items: Assault Rifles, SMGs, Snipers, Shotguns, Pistols, LMG, 4 Melee weapons, 4 Throwables
  - [x] Procedural idle, walk/sprint bob, ADS alignment, recoil, reload, switch, melee, and weapon inspection animations
  - [x] Grenade bounce physics, destructible crates, explosive hazard barrels, and spatial 3D Web Audio
- [x] **PHASE 3: Multiplayer**
  - [x] Authoritative server sync (`/api/rooms/[code]/sync`) with anti-cheat bounds & line-of-sight hit validation
  - [x] Online matchmaking, public server browser, private 6-char room codes, party invites, reconnection support, and synchronized kill feed/scoreboard
- [x] **PHASE 4: Content**
  - [x] Three original competitive maps: *Industrial Chaos*, *Desert Outpost*, and *Neon District*
  - [x] Four original tactical operators (*Specter*, *Bastion*, *Valkyrie*, *Wraith*) + 8 earnable skins
  - [x] Five modes: *Free For All*, *Team Deathmatch*, *Domination*, *Gun Game*, and *Private Match* (plus separate *Practice Mode*)
- [x] **PHASE 5: Progression**
  - [x] Persistent PostgreSQL player profiles, XP & account levels, weapon mastery XP
  - [x] Daily, Weekly, and Seasonal contracts, Career Achievements, Friends system, Global Leaderboards, and Shareable Match Result Codes
- [x] **PHASE 6: Polish & QA**
  - [x] Clean dark tactical UI/UX, interactive 3D showcase studio, graphics scalability (`Low`–`Ultra`), end-to-end API & combat verification
=======
# DEADZONE
DeadZone is a fast-paced multiplayer shooting game featuring intense 5v5 battles, online and LAN multiplayer, social lobbies, real-time chat, emotes, and interactive gameplay. Team up with friends, develop strategies, compete against opponents, and fight your way to victory in an action-packed arena.
>>>>>>> 136054117a154fa80cd56424a5f4f516c688347e
