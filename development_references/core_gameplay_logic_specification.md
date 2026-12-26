# Core Gameplay Logic & Technical Architecture

This document outlines the technical systems required to implement the browser-based mobile RPG, designed for clean consumption by web game development agent skills.

---

## 1. Authentication, Persistence & Guest Mode
* **Startup Menu:** Presents two clear entry options:
  1. **Login / Register (Persistent Save):** Google or email and password, through Firebase (see `release_hosting_and_auth_analysis.md`). Once signed in, the menu offers *Carica partita*, *Nuova partita* and *Account*.
  2. **Play as Guest (*Gioca come Ospite*):** Launches immediately. Saved games stay on the device. A guest can sign in from the title or from the saved games, and then move them to the account.
* **Save slots:** Each account has **3 slots**, and so does a guest on each device. A save has a custom name (1 to 24 characters) and shows the date, class, level and place. Slots can be overwritten and deleted.
* **Saving:** From the pause menu at any time, except during a fight. The game continues on the same tile, with the same generated map.
* **Loading:** From the title screen and from the pause menu. Unsaved progress asks for confirmation.
* **Auto-Save:** Writes to the slot in use, after the first manual save or a load. Triggered only when the hero reaches another place, on foot, from the map or after the epilogue. Fights, crafting, a defeat and loading a game never save. It can be turned off in the settings and is on by default.
* **Age:** The game is for players aged 10 and over. Under 14, an account needs the consent of a parent.
* **Offline:** Every save goes to the device first, then to the account. Without a network it waits as *Da sincronizzare*, and goes online when the game is open and the network is back. Registration and the first sign-in need the network.
* **Two devices:** A save never replaces one made elsewhere after the slot was last read. When a slot changed on both sides, the list shows *Due versioni* and the player picks the one to keep.
* **Sign-out:** The games of the account leave the device. The ones not uploaded yet stay hidden until the same player signs in again.
* **Older version of the game:** A save records the build that wrote it. When it holds content that an older build does not know, that build asks for the update and does not open it.
* **Saved state:** The whole session with a version number, plus sound and speed settings. Touch controls depend on the device and are not saved.

---

## 2. Procedural Biome Generation & Persistence Rules
* **Total Biomes:** The game supports **10 main biomes** defined in `biomes.json` (excluding intermediate villages and shrines).
* **When Entering a Biome:**
  * Generate a new random 2D tile grid (e.g., `24x24` or `30x30` tiles) using a seeded or randomized walker/room algorithm guaranteed to connect **Entrance -> Key Quest Item -> Exit**.
  * Populate gathering nodes (grass, flowers, breakable rocks/trees) and monster encounters based on `biomes.json`.
* **Re-entering a Completed Biome:**
  * A brand new random map is generated.
  * Monsters and gathering nodes come back in smaller numbers, see *Fading Resources* below.
  * **Crucial Rule:** If `biome.id` is already in `player.completed_biomes`, the **Key Quest Item** does **not** spawn again.
* **Fading Resources (no endless farming):**
  * A biome is always full until the player carries its Key Quest Item out of it. Defeats and exits without the item change nothing.
  * After that, each new entry removes another **20%** of the original monsters and gathering nodes: 80%, 60%, 40%, 20%, then nothing from the fifth entry on. With 10 monsters and 20 nodes: 8 and 16, 6 and 12, 4 and 8, 2 and 4, 0 and 0.
  * On those entries the tall grass hides no monsters and no herbs, so the visible ones are all there is.
  * **The starting village never empties.** It is the safe place the journey starts from, so its materials are all back at every entry, also after a defeat. The rule holds for every place without a Key Quest Item, shrines included.
  * On arrival, a notice says how much is left (*Questo luogo si svuota: resta il 80% delle risorse*) or that the place is empty.
  * The session keeps one counter per biome (`returns`): 0 when the player leaves with the Key Quest Item, plus 1 at every later entry. A defeat does not reset it.
* **Fading and saved games:**
  * The counter and the current map are part of the save. Loading a game opens the same map with the same monsters and materials, and does not count as an entry.
  * Leaving a save and loading it again never refills a place.
  * In a save made before the counter existed, completed places start from 0, so the next entry finds 80%.

---

## 3. Turn-Based Combat Engine (D&D d20 + Pokémon Red Loop)
Combat runs on a dedicated state machine: `INIT -> PLAYER_TURN -> RESOLVE_ACTION -> PET_TURN -> ENEMY_TURN -> CHECK_OUTCOME`.

### 3.1 On-Screen Dice Simulation
* Every attack roll visually animates a **d20** die rolling on screen before showing the math:
  $$\text{Attack Total} = \text{d20} + \text{Ability Mod} + \text{Proficiency Bonus}$$
* **Hit Resolution:**
  * If $\text{d20} = 20$: **Critical Hit** (double damage dice).
  * If $\text{d20} = 1$: **Critical Miss** (auto-fail).
  * If $\text{Attack Total} \ge \text{Target AC}$: Hit! Roll damage dice (e.g., `1d6 + mod`) on screen.
  * If target has a **weakness** to the damage type, multiply final damage by `1.5x` or `2x`.
* **Poison:** attacks with `poison_dc` ask for a `d20 + CON mod` save. A failed save poisons the player, who loses `1d4` HP at the end of each turn until an *Antidote* works or the fight ends. Pets cannot be poisoned.
* **Life drain:** attacks with `drain` heal the monster by half of the damage dealt.

### 3.2 Player Actions
1. **Attack (*Attacca*):** Uses equipped weapon.
2. **Class Ability (*Capacità di Classe*):** Consumes cooldown or mana/uses per battle.
3. **Item (*Oggetto*):** Uses a consumable from inventory (a healing potion, a flask to throw, a draught that helps for some turns) or attempts **Capture/Tame**.
4. **Flee (*Scappa*):** Dexterity check (`d20 + DEX mod >= DC`). Failure lets the monster take a free turn.

---

## 4. Pet / Ally Taming System
* **Eligibility:**
  * All classes can tame monsters tagged `"type": "beast"`.
  * Classes can also tame specific bonus types listed in `classes.json` (e.g., Cleric can tame `"undead"`).
  * Every class has a stronger friend waiting in a biome of level 6 or 7: the cave troll for the Warrior, the fire elemental for the Wizard, the hell hound for the Cleric.
  * The character sheet lists every monster the class can tame, with its places.
* **Capture Mechanic:**
  * Works like *Pokémon Red*: lowering the monster's HP increases the tame chance.
  * Roll `d20 + WIS/CHA mod` against target DC scaled by remaining HP%: `8 + 12 × HP%`, with the better of WIS and CHA. The item menu shows the chance. It is never below 5% or above 95%.
  * *Turn Undead* adds `+5` to the roll until the fight ends.
  * A tamed monster gives its XP but no loot, and joins with at least half of its HP.
* **Active Pet Constraint:**
  * Player can keep **only 1 active pet at a time**.
  * Taming a new monster prompts confirmation to **release** the previous pet.
* **Combat Behavior:** The pet automatically takes a turn right after the player, attacking the enemy or using its basic move.
  * Enemies aim at the pet with 35% of their attacks.
  * Pets heal with potions, *Cure Wounds*, *Divine Intervention*, rest and respawn.
* **Permadeath for Pets:** If a pet's HP drops to `0`, it is **permanently removed** from the player's party. A gravestone in the village cemetery remembers it (section 4.2).

---

## 4.1 Final Boss
* A monster with `phases` in `monsters.json` is a boss. Each phase has its own sprite, HP, AC, attacks, weaknesses and resistances.
* Malakor has three phases: staff and ash bolts, a mantle of bones with higher AC and life drain, then the corrupted Heart with two attacks per turn. At the start of the last one the player and the pet recover up to half of their maximum HP.
* Nobody can flee from a boss or tame it. A defeat sends the hero to the last shrine, and the fight starts again from the first phase.
* The victory gives the **Heart of Aethel**, plays the epilogue, and opens free roam from the village. Malakor does not come back.

---

## 4.2 The Village Changes with the Journey
* **Repairs:** The fires go out when the hero takes a class. After that, each completed biome repairs one thing. The order is in `repairs` in `maps/oakhaven.json`:
  1. Ottavio's shop.
  2. The inn, and the scorched ground west of the square.
  3. The alchemist's shop.
  4. The tannery, and the scorched ground east of the square.
  5. The forge.
  6. The Magic Emporium, and the scorched ground by the south-east fence.
  7. The well.
  8. The bell tower of the temple.
  9. The temple. The violet portal closes because the Heart of Aethel is back.
* On the next visit a notice names the finished work, or counts them when there are several. Map content uses `from` and `until` with the number of completed biomes, and `patches` replaces single tiles. Repairs never change which tiles are walkable.
* **Hall of Trophies (*Sala dei Trofei*):** Shows the nine Key Quest Items in the order of the journey. A missing relic is blurred and has no name. A recovered one opens a page with its biome, its story and a note from the monk. The hall opens when the hero has a class.
* **Cemetery (*Cimitero degli Amici*):** Has eight plots, and the newest graves show a stone on the map. The page lists every grave, the newest first.
  * A grave holds the monster, a fancy name, an epitaph by the monk, the biome and the foe. Names and epitaphs are picked at random and do not repeat until all were used.
  * The save keeps the newest 200 graves.
  * Replacing a pet with another makes no grave.

---

## 5. Death & Respawn Logic
* **Player Defeat (`HP <= 0`):**
  * The screen fades out with a brief defeat message.
  * A small static screen shows a drawing of **Death** (*la Morte*), who says that the player's hour has not come yet, but that the way back to the world has a price.
  * **Tribute:** Death takes **60%** of the pieces in the bag, rounded down. The screen lists what was taken.
  * **Choice:** the player either goes back to the last safe place, paying the tribute, or loads a saved game. A loaded game replaces the one in progress, so the tribute does not apply.
  * **Single pieces at random:** each piece is drawn on its own, whatever its slot or stack. A stack is usually thinned, not lost whole: 10 herbs can become 6. With 14 herbs, 5 potions and 1 dagger, Death takes 12 of the 20 pieces. With a single piece in the bag, it takes nothing.
  * Worn gear always stays, at 100%. Coins and Key Quest Items are not in the bag, so they stay too.
  * Player is transported back to the **Inn/Shrine** of the last visited safe hub (`player.last_safe_hub`).
  * Player HP and spell slots are restored to 100%.
  * Waking up in the safe hub never triggers the auto-save. The saved game stays as it was before the fight.
  * No permanent loss of character progression (worn gear, level and XP remain intact).

---

## 6. Character Sheet, Inventory & Backpacks
Accessible anytime from the mobile HUD menu:
* **Character Sheet (*Scheda*):** Displays Level, XP bar, 6 D&D Ability Scores + Modifiers, AC, HP, and equipped gear.
* **Inventory (*Inventario*):**
  * **Slot Limit:** Starts with a fixed base capacity of **16 slots**. Worn gear does not count.
  * **Stacks:** Materials (herbs, hides, water, ore) and consumables share a slot in groups of **10**. 14 red herbs take 2 slots. Weapons, armor and backpacks take one slot each.
  * **Quality:** Flawed, standard and masterwork pieces of the same item are separate stacks.
  * **Full Bag:** Loot that does not fit is left behind, and a purchase or a recipe that does not fit is refused. Taking off a backpack is refused if the rest would not fit.
  * **Backpacks (*Zaini*):** Player can equip **max 1 backpack** at a time. Different backpack tiers expand total inventory slots (e.g., *Small Pouch*: +6, *Adventurer's Pack*: +12, *Bag of Holding*: +24).
  * **Equipment Slots:** Weapon, Head, Chest, Boots, Ring, Backpack.
  * **Class Limits:** A class can wear only the weapons and armor it is trained for, see `classes_and_monsters_specification.md`. The bag, the merchant and the crafting shops say who can use each item. Unsuitable gear can still be carried, bought, made and sold, as a way to earn money.
  * **Loading an Older Save:** Worn gear that the class can no longer use moves to the bag, and the weapon goes back to the starting one of the class.
* **Ability Tree (*Albero delle Capacità*):** Visualizes unlocked and upcoming class powers with descriptions and level requirements.

---

## 7. Settings & Audio/Speed Controls
Accessible from both the main menu and the in-game pause menu:
* **Audio Settings:**
  * **Music Volume / Toggle:** Enable/disable or adjust dynamic soundtrack (BGM) volume.
  * **SFX Volume / Toggle:** Enable/disable or adjust sound effects volume.
* **Game Speed:**
  * Toggle between **`1x` (Normal)** and **`2x` (Fast)** speed.
  * Scales animation durations, dice roll animations, text scrolling, and movement speed across the engine.

---

## 8. UI, Responsive Layout & Dual-Device Controls

The game is designed **Mobile-First** (portrait orientation provides the optimal experience, reminiscent of a Game Boy) while remaining fully playable and comfortable on **Desktop Browsers** (landscape view).

### 8.1 Viewport & Layout Strategy
* **Canvas & Aspect Ratio:** The core game canvas maintains a retro vertical-friendly ratio (e.g., `9:16` or a centered `360x640` / `480x854` logical grid scaled up with `image-rendering: pixelated`).
* **Mobile Portrait (Primary Experience):**
  * **Top 55–60%:** Active Game Viewport (exploration map, turn-based combat arena, or crafting minigame stage).
  * **Bottom 40–45%:** Fixed Touch Control Deck (Virtual D-Pad on the left, `A` / `B` action buttons on the right, and compact `Menu` / `Bag` / `Map` icon bar along the bottom edge).
* **Desktop Browser (Secondary Experience):**
  * The game canvas is centered on screen inside a clean, dark-themed atmospheric frame (or blurred biome background) so it never stretches awkwardly on widescreens.
  * Virtual touch controls are **automatically hidden** by default on non-touch devices (can be toggled on in `Settings`), freeing the viewport or displaying a subtle keybinding hint panel on the side margins.

### 8.2 Dual-Device Input Mapping
All interactions route through a unified `InputManager` abstraction so game logic stays device-agnostic:

| Action | Mobile (Touch / Sensors) | Desktop (Keyboard / Mouse) |
| :--- | :--- | :--- |
| **Move / Navigate Menus** | Virtual D-Pad / Swipe | `WASD` or `Arrow Keys` |
| **Interact / Confirm (A)** | Touch `A` Button / Tap target | `Enter`, `Space`, or `Z` / Left Click |
| **Cancel / Back (B)** | Touch `B` Button | `Escape`, `Backspace`, or `X` / Right Click |
| **Open Menu / Pause** | Top/Bottom `Menu` Icon | `M` or `Tab` |
| **Quick Speed Toggle (1x/2x)** | Tap Speed Badge (`1x`/`2x`) | `F` key (or click badge) |

### 8.3 Adaptive Minigame Controls (Crafting)
Since the Cooking Mama-style crafting minigames rely on mobile actions, the `CraftingInputAdapter` must automatically translate hardware-dependent gestures for desktop browsers:
* **Shake (Potion Mixing):**
  * *Mobile:* Device Accelerometer (`devicemotion`) OR rapid swipe left/right.
  * *Desktop:* Rapidly alternating `A` / `D` (or `Left` / `Right`) keys, OR fast horizontal mouse shake inside the pot area.
* **Rotate / Stir (Alchemy & Forging):**
  * *Mobile:* Circular touch drag on screen.
  * *Desktop:* Circular mouse drag (holding left click).
* **Tap / Strike (Hammering & Chopping):**
  * *Mobile:* Rhythm tap on target zones.
  * *Desktop:* `Space` bar or Left Click on target zones.

### 8.4 Combat & Menu UI Adaptation
* **Combat Screen:** Action buttons (`Attack`, `Ability`, `Item`, `Flee`) use large, thumb-friendly touch targets (minimum `48x48px`) in a clean `2x2` grid matching classic *Pokémon Red* layout on mobile, and support both direct mouse clicking and keyboard selection on desktop.
* **Dice Roll Overlay:** Centered semi-transparent modal displaying the animated D20/damage dice over the battlefield, scaled proportionally to the viewport without clipping.
* **Installable and offline:** The game installs from the browser and opens full screen. After the first visit the whole game is on the device and the title shows *Pronto anche offline*. A new version downloads in the background: the title shows *Aggiornamento pronto*, and the player opens it with a tap or by closing and opening the game again. It never changes during a game.