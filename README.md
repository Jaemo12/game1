# Neon Arena

A small first-person shooter that runs in the browser. Play solo against AI bots, or **online with friends** in rooms you share by link.

## Run it

```bash
npm install
npm start
```

Then open http://localhost:3000. To use another port, run `node server.js 3123`.

**Controls:** WASD move · Z slow walk (hold) · Shift sprint · C crouch (hold) / slide (press while sprinting) · Space jump · E plant/defuse · Left click shoot · Right click aim/scope (knife: heavy stab) · 1–9 or wheel switch weapon · Q last weapon · R reload · I inspect · Tab scores · F flashbang · G smoke · V frag · X ping · T quick chat · Esc pause or resume prompt

Ctrl is deliberately not used: browsers treat Ctrl+W as "close tab" and a web page can't reliably stop that. If the tab is about to close mid-match, the game asks first. Press F11 for fullscreen.

## Play online with friends

1. Open the game and pick the mode, map and number of bots.
2. Click **Create room & invite friends**, then **Copy link**, and send it to your friends (WhatsApp etc.).
3. Friends open the link, pick a name and avatar, and press **JOIN ROOM**.

How it works: whoever creates the room is the **host**. Their browser runs the match (bots, health, kills, rounds) and the server only passes messages along, which is why it fits on free hosting. **The host must keep their game tab open.** If they leave, the room closes. In team modes people are split across Blue and Red and bots fill the gaps. Friends can join mid-match (in Demolition, from the next round).

### Put it online for free (Render, Frankfurt)

1. Go to https://render.com and sign up with your GitHub account. The free plan doesn't need a card.
2. Click **New +** > **Blueprint**, choose this repository, and click **Apply**. It reads `render.yaml` and creates a free web service in Frankfurt.
3. When the first deploy finishes (a few minutes), open the `https://...onrender.com` address it shows. That's the link you and your friends use.
4. Every `git push` to `main` redeploys automatically.

Free plan note: the server **sleeps after 15 minutes with nobody on it**. The first person to open the link after that waits about 30 to 60 seconds while it wakes up. After that it's normal speed.

## Game modes

- **Free-for-all:** everyone for themselves, first to 20 kills.
- **Team Deathmatch:** Blue vs Red, first team to 30 kills (6 minute cap). No friendly fire.
- **Demolition:** round-based. Attackers carry a charge to bombsite A or B and plant it (hold E, 3.5 s). It detonates after 40 s unless a defender defuses it (hold E, 6 s). No respawns within a round, so you spectate a teammate after dying. First to 4 rounds wins, and sides swap at halftime.

**Demolition economy:** everyone starts with $800 and a pistol. Kills pay $300, a round win $3000, a loss $1900, and planting $300 (max $9000). Press **B** during the freeze and the first 15 s of a round to open the buy menu, then a number key (0 and - for the last two) to buy: Hand Cannon $700, Hornet SMG $1700, Scatter Gun $1200, Trident Burst $2400, Pulse Rifle $2900, Rail Sniper $4700, Armor $1000 (soaks up part of each hit). You keep what you bought if you survive the round and lose it if you die. Money resets at halftime. Prices and rewards are in `ECONOMY` and `WEAPONS` in `public/map.js`.

**Pickups (Free-for-all / Team Deathmatch):** medkits (+50 HP) and ammo boxes (refill spare ammo) on every map, respawning 20 s after being taken. Guns now have limited spare ammo (shown as "30 / 90").

**Grenades:** flashbang (blinds anyone who looks at it, including you), smoke (a 12 s cloud that blocks sight, bots included) and frag (up to about 115 damage, less with distance, needs a clear line). In Free-for-all and Team Deathmatch you spawn with one of each. In Demolition buy them in the menu (flash $200 x2, smoke $300, frag $400); you keep them if you survive the round. Bots buy and throw frags and flashes too.

**Eight maps** span 96 m each. **Sakura Court** connects the tea house and paper shop through a lantern garden with twin shrine passages. **Frostline** has a raised bridge between the ridge and depot, with a separate road below. Their scenery is generated in `public/mountains.js`. **Sunset Split** has a tram crossing, a raised platform and an arcade shortcut. **Dune Bazaar** links a terraced caravan court to the covered market and spice hall. **Foundry** has a transfer bridge above the rolling line with stairs at both ends and a ground route underneath. **Facility** connects the labs and archives through a gallery and planetarium. The landmark geometry for these four maps is built in `public/landmarks.js` with shared instanced meshes. **Pinewatch** has a timber lodge, mill and raised lookout among pines. **Porto Azul** has a market route to the west plaza, an indoor customs house and a promenade overlooking the lighthouse. All have named callouts for the minimap and chat.

**Movement** — Hold Z to walk, C to crouch or both to sneak. Press C during a Shift sprint to slide. Movement includes quick braking, buffered jumps, variable jump height and automatic steps up and down ledges up to 0.55 m. Character strides follow speed and blend into crouches, turns and landings. Remote players use an adaptive buffer to smooth uneven updates. See `public/movement.js` and the `MOVE` table in `public/game.js`.

**First-person animation.** Gloved hands and sleeves are built in `public/hands.js`. The Tactical models use animation anchors for the moving hand during reload and knife movement. Press **I** to inspect while standing or walking. Firing or aiming cancels inspection. The Photon Bow (slot **9**) in `public/photon.js` has a separate inspection pose, animated limbs and a glowing string. Its drawing hand opens on release and follows the next arrow during recovery. Drawing, alternating slashes and the heavy animation have separate movement curves. Changing equipment cancels an unfinished animation.

**Gun feel:** every gun kicks the model back, up and sideways on springs and punches the camera, with weight that matches the gun (a pistol snaps, the Hand Cannon and shotgun thump, the sniper slams). Spraying climbs your aim in a pattern you can learn, the first shot is the most accurate, and brass or shells fly out. Reloads show the mag swap and racking, weapons pull out at different speeds, shotguns pump, and getting hit knocks your view. **Sniper:** right click toggles the scope (click again for more zoom, again to leave it). It is only accurate fully scoped in, sways a little (more when moving), drops the scope while the bolt cycles after a shot, one-shots to the body (110 damage, mostly ignores armor) and moves you slower while scoped. The feel numbers are in `FEEL` in `public/game.js`.

**Weapons:**` Pulse Rifle (all-rounder), Scatter Gun (close range), Rail Sniper, Volt Pistol, Hand Cannon, Arc Blade (knife), **Hornet SMG** (very fast, good while moving, weak at range) and **Trident Burst** (one click fires 3 quick shots, accurate at distance). The **Photon Bow** (slot 9, $2000) fires quiet, very accurate energy arrows: slow to shoot, two body shots or one headshot.

**Characters, colors and skins:** 7 operators (Kaze, Bulwark, Cipher, Nyx, Warden, Oni, Ember). In the menu you can also pick a **color** (changes the glow and your color in free-for-all) and a **gun skin** (six original options plus eight reflective finishes). Use the Loadout preview arrows to cycle through models and **Flip view** to see the opposite side. Drag the preview or focus it and press the arrow keys to rotate it. Home resets the angle. Choose **Operator** to see the selected character. The selected finish applies across your first-person loadout. **Gloves and sleeves** saves a separate Graphite, Polar, Ember or Grove color scheme. Both are saved, and friends see your color.

**Bot personalities:** each bot has a style. *Rushers* run at you with SMGs and shotguns, *Snipers* hold a spot and watch with the Rail Sniper, *Anchors* hold ground with rifles and burst rifles, *Flankers* roam. In team modes bots call out enemies ("Enemy spotted · A Main") in the chat log, and in Demolition attackers buy smokes and throw one onto the bombsite before planting. Tuning is in \`PERSONAS\` in \`public/game.js\`.

**Demolition bots play as a team** (`public/tactics.js` works out each map's entrances, staging spots and holds): attackers gather before a site, then hit it together with a smoke and a pop flash, one flanker lurks the other site, they switch sites after losing two people, and after planting they spread out to watch the charge. Defenders hold each site facing its entrances (anchors and snipers crouch), keep one player in the middle, rotate when a site is called, and group up to retake a planted site. Teams save money together on eco rounds. Bot teammates call all of this in the chat.

**Graphics:** smoothed edges (FXAA) on Low, soft contact shadows where walls and objects meet the floor, a shadow under every character, and a subtle shadow lift. The game bakes sign colours and ceiling light pools into wall and floor vertices when a map loads. Low and High cap the render buffer at 1.8 and 3.2 megapixels respectively. Spawn views favour open paths toward mid. Aiming down sights now looks through the gun's actual sight (red dot, holo, iron sights), magazines drop out and slide back in on reload, the muzzle flash is a sharper starburst, and bullet hits kick up dust and sparks.

**Indoor and open-air maps:** Foundry and Facility have one ceiling over everything. Sunset Split and Dune Bazaar are open to the sky (openSky: true in the map's env in public/map.js) with 6 m walls and a roof over each building. Pinewatch and Porto Azul use lower walls and covered passages. Their original surface patterns, landscape and illustrated entrance signs are in `public/landscape.js`. On every map the game skips drawing anything (and anyone) fully hidden behind full-height walls.

**Gun models:** four sets, picked under **Gun set** in the menu (public/gunpack.js). **Forge** is the default. Seven original models in `public/forge.js` use beveled shells, skin-tinted panels, moving parts and heavier first-person animation. Forge keeps the Tactical knife and Photon Bow. **Tactical** is a weapon pack modelled, textured, rigged and animated in Blender (VX4 carbine as the rifle, KR47 as the burst rifle, MX9 SMG, LR7 sniper, P9 pistol and a combat knife; public/models/guns3). It plays the guns' own fire, reload, empty reload, knife draw and stab animations, timed to each weapon. The cannon and shotgun have no Tactical model and keep their Classic ones. The files are re-exported smaller from the original pack with `blender --background --factory-startup --python tools/blender/shrink_weapons.py -- <WeaponPack/export folder>` (textures shrunk to 1024 or 512 px JPEG, meshes Draco-compressed; the game decodes them with three.js's DRACOLoader, which the itch build copies into its vendor folder). **Classic** uses Quaternius's free CC0 Ultimate Gun Pack ([quaternius.itch.io](https://quaternius.itch.io), public/models/guns) wearing the game's own textured gunmetal, steel, polymer and walnut, with a thin light strip in the weapon's colour; the rifle, burst rifle and SMG get a red-dot ring. **Futuristic** uses niko-3d-models' free futuristic weapon assets ([niko-3d-models.itch.io](https://niko-3d-models.itch.io), converted to one GLB per gun in public/models/guns2): armour panels, a dark frame and glowing strips. Gun skins recolour all four sets. Add `?oldguns` to the URL to see the built-in shapes instead.

**Operator models and animation:** the operators are rigged human bodies with real walk, jog, sprint, crouch, idle and death animations, from Quaternius's free CC0 Universal Base Characters and Universal Animation Library packs ([quaternius.itch.io](https://quaternius.itch.io)) (public/models/chars; only 7 clips are kept). Each body is repainted per operator (suit, trousers, boots, gloves), wears that operator's helmet or mask, vest and boots, turns its legs towards where it is running while the chest keeps facing forward, and has its hands placed on the gun it holds. Nearby visible rigs sample the collision map under each foot and bend the legs to meet different tread heights. The torso leans into changes of direction while the head counterbalances. Each operator has a timed breathing and gaze pattern in `public/stance.js`. Hit boxes are unchanged. If the files fail to load, the old block-built operators are used instead.

**Architecture.** Open `assets/blender/architecture.blend` for 12 self-contained, asset-marked meshes with vertex paint. They face Blender −Y, with the origin at the wall. Split adapts the entry, condenser and awning from the local City Building Kit. Bazaar has a cedar gate, shutters and a canopy. Foundry adds a loading shutter, exhaust fan and pipes. Facility adds airlocks, frosted glass and service cabinets. These are decorative surfaces on solid walls. They do not change collisions or navigation.

To regenerate the library, set `NEON_CITY_KIT` to the path of the original City Building Kit’s `kit.blend` and run `blender --background --factory-startup --python tools/blender/architecture.py`. This overwrites the library and the four files in `public/models/architecture/`. Each map loads one file. The runtime in `public/architecture.js` batches repeated models, draws wall trim and adds site murals. The material maps for the operators’ numbered panels and fabric are generated in `public/operator-fabric.js`.

**Blender props:** the jersey barriers, sandbag walls (Dune Bazaar), cars, vending machines, benches, market stalls and street lamps are made in Blender from code: `tools/blender/build_props.py` models them, gives them procedural materials (concrete, hazard paint, burlap, car paint, wood grain, striped canopies, glowing vending products) and bakes those into colour, ORM, normal and glow textures. Rebuild them with `blender --background --factory-startup --python tools/blender/build_props.py` (about a minute; `PROPS=car,bench` rebuilds a few, but then the library file only holds those). Outputs: `public/models/props/*.glb` (what the game loads, one file per prop and colour), `assets/blender/neon-props.blend` (the library: editable procedural originals and baked copies, all marked as assets for Blender's Asset Browser) and `assets/blender/textures` (the baked maps, usable in any engine). In game they replace the plain shapes after loading, so collisions and bot paths do not change.

**Map models:** crates, barrels, planters, manhole covers and drains are models from Quaternius's free CC0 Sci-Fi Essentials and Modular City packs ([quaternius.itch.io](https://quaternius.itch.io)) (public/models/kit). They load after the map is built and replace the plain shape of the same size, so collisions and bot paths do not change.

**Room interiors:** rooms listed in a layout's `interiors` get a theme (office, server room, lab, storage, lounge, classroom, library, restaurant, arcade, market, factory, conference room) with its own floor, wall paint, skirting and furniture against the walls, defined in public/interiors.js. Streets and halls are left clear. Furniture never goes in doorways, on bombsites or on spawns.

**Textures:** carpet, tiles, wallpaper, plaster and ceiling tiles are from a free CC0 [PBR texture pack on OpenGameArt](https://opengameart.org/content/pbr-texture-pack-low-resolution), shrunk to 512 px in public/textures. Walls and floors use photo textures from the Modular City pack (brick, concrete, asphalt, dirt; colour, normal and roughness maps at 1024 px) and four CC0 sets from [Poly Haven](https://polyhaven.com) (sandstone_blocks_08, corrugated_iron, concrete_floor_worn_001, floor_tiles_06; shrunk to 512 px as sandstone, corrugated, slabworn and tilefloor). Each map has its own surfaces: brick and asphalt on Sunset Split, sandstone blocks and dirt on Dune Bazaar, corrugated iron over worn concrete in Foundry (with a 7 m roof), painted walls and marble tiles in Facility (6 m roof).

**Map layouts:** every map is drawn as rooms, halls and doorways in public/layouts.js (32 x 32 cells of 3 m, carved out of solid like a level blockout). The rules each one follows: three lanes (A main, mid, B main) with links between them; three ways into each bombsite (the attackers' main, a link from mid, the defenders' side); doors offset from each other so no hall shows the whole map. The team spawns are separated by walls. Edit a map by moving its `rooms` rectangles; `items` place spawns, sites, cover and props. `decks` and `stairs` add high ground (each site has a balcony or ledge you can walk up to; bots stay on the ground floor), `signs` put neon name signs on walls, `lamps` add street lamps and `roofs` cover passages on the open-air maps.

**Minimap:**` top-left, north is up. It shows you, your teammates, the bombsites and the charge. Enemies appear only while you or a teammate can see them (smoke hides them). The name of the area you are in shows under it. Area names for each map are in `callouts` in `public/map.js` (maps without them show sites, mid and spawns).

**Pings and quick chat:** press **X** to ping the spot you are looking at (a marker with your name and the distance, visible through walls for 8 s, also on the minimap). Press **T** and then a number for a preset message (Rush A, Need help, Enemy spotted and so on, with your location added). In team modes only teammates see them. Messages appear on the left under the minimap.

**Elimination replay.** The game keeps up to two seconds of the local view in graphics memory at 12 frames per second. The replay excludes HUD overlays and plays without recorded sound. Press Space to skip, or turn replay off in Settings. In Demolition, use the left and right arrows to switch between living teammates. The match keeps running during playback.

**Atmosphere.** Two layers of cloud drift at different speeds. High quality captures the map sky at load time for outdoor reflections. Pinewatch has windblown leaves, Sakura Court has falling petals and Frostline has powder snow and moving gondolas. The other maps have faint airborne dust. Each map draws its particles in one batch. Reduced motion stops cloud drift, foliage sway, falling particles, cable motion and the end camera sequence. It also defaults replays to off.

**Ground lighting.** Walls, props and furnishings share a contact shadow and ambient occlusion texture baked by `public/ground-light.js` during map setup. It covers both the base ground and interior floor panels at 512×512 on Low or 1024×1024 on High. Material grain varies the highlights. Foundry uses warm strips in metal ceiling panels and Facility uses cool recessed lights. Run `node --test tools/atmosphere.test.mjs` to check ground shading, sky motion and particle placement.

**Match audio.** Footsteps respond to interior flooring, including wood, snow outdoors on Frostline and metal on elevated steel crossings. Covered areas add short reflections. Round and match cues use original synthesized notes.

**End of match:** a scoreboard with kills, deaths, headshots and damage for everyone, the MVP (kills, headshots and damage count for, deaths count against), and your own accuracy. The kill feed shows a small icon for each weapon, grenade or bomb blast.

**Sound:** made in code, with no sound files (public/audio.js). When audio starts, every sound is rendered once into a few random variations: guns are an instant crack, a blast of noise that darkens as it fades, a low boom and the action's metal ringing; reloads are built from clicks, clacks, slides and magazine thunks; hits are a thwack (a metal tick on headshots), kills a double knock. Each map sets its own acoustics: a dense ringing tail in the Foundry hall, a short one in Facility's offices, and slap-back echoes off the buildings on the open-air maps. Footsteps follow the room surface, from soft carpet to metal grating. Distance, direction and full-height walls affect how other players sound. Local sounds have priority during busy fights, and a soft limiter catches overlapping peaks. Crouch-walking is silent.

**Visual settings.** Settings → Minimap offers North up (default) and Rotate with view. Rotating keeps both site labels upright and shows the current callout underneath. Loadout previews animate briefly when selecting an operator. Reduced motion disables the intro pose animation and the shifting lacquer on Aurora and Rose Chrome.

**Map detail and performance.** Each map has a color grade and baked vertex shading near walls. High adds surface weathering outside the clean research facility. Split has string lights, Bazaar has pennants, Foundry has pipework and Facility has ducts. These use instanced geometry in `public/overhead.js`. Low draws fewer spans. Distant standing bots update poses at up to 40 Hz when unzoomed. Remote players animate every frame. Run `node --test tools/visuals.test.mjs tools/frame-budget.test.mjs` for checks.

**Map tours.** In Play, choose **Map tour** before starting a solo match. Each map has a landmark shot and views of both sites. Use the left and right arrows to change locations and Esc to return to the lobby. The tour ends after 12 seconds. With reduced motion enabled the three views stay still until you change or close them.

**Player card.** Open Loadout and select Operator. Completed matches, wins and MVP awards are saved in the current browser profile from this update onward. The totals are shared across operators on this device and reset when the site's data is cleared.

**Lobby and pause.** Play shows the map and mode selection. Loadout controls the operator, colors, models and skins. Settings includes volume, graphics, mouse sensitivity, field of view, crosshair and keys. The lobby uses game captures in `public/previews/` and draws a single warm-up frame while idle. Esc or losing mouse capture pauses solo play. Online matches keep running. Choose Resume to return, or Match menu to change setup. If a room disconnects, the reason stays visible until you choose Return to lobby.

**Graphics settings.** Low caps resolution, skips bloom and reduces distant tree detail. High retains bloom and multisampling. Both presets reuse shadow maps between updates and refresh them when the visible area changes.

**Render resolution.** Adaptive targets 60 FPS. Sustained slow frames reduce the 3D render dimensions to 87.5% and then 75% of the preset limit. The HUD stays sharp. Resolution recovers in steps after several seconds of smooth frames. Fixed keeps the preset limit. Run `node --test tools/frame-budget.test.mjs` to check the timing thresholds.

In team modes, bots split Red/Blue. 3 bots = 2v2, 5 = 3v3, 7 = 4v4. Mode rules (limits, timers) are in the `MODES` table in `public/game.js`, and bombsites and team spawns are in each map in `public/map.js`.

## Files

| File | What it is |
|---|---|
| `public/game.js` | The whole game: graphics, movement, shooting, bots, HUD, sounds |
| `public/avatars.js` | The 7 operators (Kaze, Bulwark, Cipher, Nyx, Warden, Oni, Ember): rigged bodies with animation clips, gear fixed to the bones, hands placed on the weapon they hold, and a death fall; plus the older block-built versions used as a fallback. Add new ones here (an entry in AVATARS and LOOKS). |
| `public/textures.js` | Procedural textures made in code: asphalt, concrete, containers, crates, steel, hazard stripes, gunmetal, polymer, walnut |
| `public/atmosphere.js` | The look: sky, rain, ripples, light motes, lamps, neon signs, hologram, wet floor, glowing trims, color grading |
| `public/nav.js` | Bot pathfinding (A* on a 1 m grid) so bots walk around buildings |
| `public/audio.js` | All sound, made in code: pre-rendered gunshots, reloads, hits and explosions, footsteps per floor, each map's echo |
| `public/map.js` | The maps (layout, spawns, look), weapon stats, health, respawn time |
| `public/index.html` | Menu and HUD layout/styles |
| `server.js` | Serves the files and relays multiplayer rooms (create/join by 4-letter code) |
| `public/net.js` | The browser side of the multiplayer connection |
| `render.yaml` | Free hosting setup for Render (Frankfurt) |

## Easy things to tweak

- **Maps:** eight maps live in `MAPS` in `public/map.js` (Sunset Split, Dune Bazaar, Foundry, Facility, Pinewatch, Porto Azul, Sakura Court, Frostline), chosen in the menu. Each one's floor plan is in `public/layouts.js`; `public/map.js` gives it a `look` (wall material, colour, wall height) and an `env` block (sky, fog, sun, light). To add a map, add a layout and a matching entry in `DEFS`. Players jump about 1.4 m, so taller spots need a crate to climb.
- **Glow:** the bloom settings are on the `UnrealBloomPass` line in `public/game.js` (strength, radius, threshold).
- **Weapons:** `WEAPONS` in `public/map.js` has the Pulse Rifle, Scatter Gun, Rail Sniper, Volt Pistol, Hand Cannon, Hornet SMG, Trident Burst, Photon Bow and Arc Blade (knife). Each one's damage, fire rate, spread, zoom, recoil, magazine and reload time are there, with a comment explaining every field. Bot versions of the weapons are tuned in `BOT_GUNS` in `public/game.js`.
- **Bot difficulty:** the `DIFF` table near the top of `public/game.js`.
- **Movement:** the `MOVE` table in `public/game.js` (walk/sprint/crouch speed, slide boost, length and friction), plus `JUMP` and `GRAV`.

## Testing

Add `?test` to the URL to skip mouse capture and expose `window.__arena` (with `step(n)` to advance n frames). This is used for automated checks.
