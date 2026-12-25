# Crafting, Material Gathering & Touch Minigames

Crafting is exclusively available at **Villages** (*Villaggi*) via four artisan shops, one per minigame. Inspired by *Cooking Mama* (Nintendo DS), crafting is resolved through short, tactile **mobile touch/sensor minigames** that determine the quality of the final item.

---

## 1. Material Gathering
Players obtain crafting materials through three primary loops during biome exploration:
1. **Monster Drops:** Defeating monsters rolls their `loot_table` (e.g., Wolves drop *Wolf Pelt / Pelliccia di Lupo*; Boars drop *Boar Hide / Pelle di Cinghiale*).
2. **Ground Foraging (Overworld):** Walking into or tapping tall grass, sparkling flowers, or water tiles yields herbs, flowers, berries, and *Spring Water / Acqua Pura*.
3. **Destructible Nodes (Tools/Stats):** Tapping rocks, dead trees, or crates breaks them (optionally enhanced by STR or equipped tools like a *Pickaxe/Axe*) to drop *Iron Ore*, *Wood*, and *Flint*.

---

## 2. Shops, Categories and Tiers
Each category has its own shop in the village, and each shop has its own minigame:

| Category | Shop | Minigame (`minigame_type`) |
| :--- | :--- | :--- |
| **Potions & Consumables** (*Pozioni e Consumabili*) | Alchemist (*Alchimista*) | `alchemy` |
| **Armor & Apparel** (*Armature e Vesti*) | Tanner (*Conciatore di pelli*) | `tailoring` |
| **Weapons** (*Armi*) | Blacksmith (*Fabbro*) | `forging` |
| **Arcane / Clerical Tools** (*Focus e Talismani*) | Magic Emporium (*Emporio magico*) | `enchanting` |

Every shop has **8 recipes** in three tiers, so that new items keep coming during the journey:
* **4 minor** (`minor`): available at once.
* **2 major** (`major`): available after completing biome 5, the Cursed Graveyard.
* **2 epic** (`epic`): available after completing biome 7, the Frostpeak Pass.

The biome that opens a tier says so in `biomes.json` with `unlocks_tier`. Locked recipes stay in the list with the name of the place that opens them.

| Shop | Minor | Major | Epic |
| :--- | :--- | :--- | :--- |
| Alchemist | Minor Healing Potion, Antidote, Fire Flask, Bark Draught | Greater Healing Potion, Giant's Elixir | Superior Healing Potion, Hero's Elixir |
| Tanner | Leather Armor, Apprentice Robe, Leather Cap, Traveler's Backpack | Brigandine, Star Robe | Dragonhide Armor, Archmage Robe |
| Blacksmith | Dagger, Iron Shortsword, Spear, Light Crossbow | Flamberge, Silver Mace | Dawnblade, Hearth Hammer |
| Magic Emporium | Oak Wand, Sun Talisman, Protection Ring, War Rune | Crystal Staff, Warding Ring | Star Staff, Hearth Ring |

Each shop shows which classes can use an item (see *Weapon and Armor Training* in `classes_and_monsters_specification.md`).

---

## 3. Touch-Based Minigames (Mobile Browser APIs)
All minigames must support **Pointer/Touch events** (`touchstart`, `touchmove`, `touchend`) and fallback gracefully for desktop mouse testing. Optional **DeviceMotion** (accelerometer shake) must always include an on-screen tap/drag fallback.

### 3.1 Alchemy / Potion Brewing (*Alchimia*)
* **Action:** **Shake & Swirl**
* **Mechanic:**
  1. Player drops ingredients into the cauldron by dragging them.
  2. Player moves their finger in circles on the screen (swirling the spoon) OR shakes the phone (using `DeviceMotionEvent` with a fallback shake button) to keep the temperature bar in the green zone for 5 seconds.
* **Difficulty by item tier** (recipe field `tier`):
  * **Minor items** (`minor`, e.g., *Minor Healing Potion*): the green zone stays **still**.
  * **Major items** (`major`, e.g., *Greater Healing Potion*): the green zone **moves** back and forth.
  * **Epic items** (`epic`, e.g., *Superior Healing Potion*): the green zone moves **faster**.
  * The green zone has the **same width** in all tiers. Only its movement changes the difficulty.
* **Ruined potion (*Rovinata*):** The potion is lost with its ingredients if it stays above the green zone for 2 seconds in total, or if it is still almost raw when time runs out (score below 20%).

### 3.2 Tailoring / Leatherworking (*Sartoria / Concia*)
* **Action:** **Trace & Stitch**
* **Mechanic:**
  1. Player drops the materials onto the frame by dragging them, as in Alchemy.
  2. Dotted outline of a sewing pattern appears across the pelt. Outlines are detailed, with narrow parts, notches and sharp corners.
  3. Player traces along the dots with a continuous finger swipe to stitch the pieces together before the timer runs out. Accuracy controls the item quality.
* **Difficulty by item tier:** for **minor** items the cloth stays still, for **major** items it slides under the finger, and for **epic** items it slides faster. The accuracy limits are the same.
* **Lifting the finger** costs points. Cutting across the shape does not count.
* **Desktop / D-pad:** the mouse traces like a finger. With the keys, the needle runs along the outline by itself and the directions bring it back to the line.

### 3.3 Blacksmithing / Forging (*Forgiatura*)
* **Action:** **Rhythm Hammering**
* **Mechanic:**
  1. Player drops the materials onto the anvil by dragging them, as in Alchemy.
  2. Before the start, an example ring closes over and over to show the right moment. It gives no points.
  3. Glowing spots appear on the anvil with shrinking timing rings. Spot and ring turn green and *Ora!* appears when a blow is perfect.
  4. Player taps the glowing spot right as the ring aligns with the target circle to hammer the ingot into shape.
* **Difficulty by item tier:** the ring closes **slowly** for **minor** items (2 seconds), **fast** for **major** items (1.1 seconds) and **faster** for **epic** items (0.9 seconds, with more blows). The spots stay still and the rhythm is even in all tiers. The good distance between the two circles looks the same.

### 3.4 Enchanting (*Incantamento*)
* **Shop:** the Magic Emporium (*Selvaggia dell'emporio*), for the Arcane / Clerical Tools.
* **Action:** **Watch & Repeat**
* **Mechanic:**
  1. Player drops the materials onto the magic circle by dragging them, as in Alchemy. The circle lights up as it fills.
  2. *Comincia* starts the work. Leaving before it costs nothing, leaving later loses the materials.
  3. Six runes stand around the circle: sun, water, leaf, moon, lightning and eye. Each has its own shape and color.
  4. *Guarda bene...*: some runes light up one after the other. The same rune never lights up twice in a row, and touches do not count yet.
  5. The player then touches the runes in the same order. A right rune glows. A wrong one shakes, the right one flashes, and the sequence goes on from there.
  6. Each item takes **three sequences**, each one rune longer than the one before.
* **Timer:** it runs only while the player answers, never while the runes are on show.
* **Difficulty by item tier:**

| Tier | Runes in the three sequences | Time for each rune | Circle | Time to answer |
| :--- | :--- | ---: | :--- | ---: |
| `minor` | 3, 4, 5 | 0.8 s | still | 20 s |
| `major` | 4, 5, 6 | 0.55 s | still | 20 s |
| `epic` | 4, 5, 6 | 0.5 s | turns while the player answers | 22 s |

* **Epic items:** the runes keep moving, so the player must remember their shape and color, not their place.
* **Score:** share of runes touched in the right order, out of all the runes of the three sequences. The quality tiers below apply.
* **Dissolved (*L'incanto si è dissolto*):** with a score below 20%, for example when time runs out with almost no answer, the materials are lost.
* **Desktop / D-pad:** the directions move to the nearest rune on that side and confirm touches it. The mouse works like a finger.

### 3.5 Quality Tiers
Based on minigame score (0–100%):
* **< 50% (Flawed / *Scadente*):** Item is still crafted (materials are not unfairly lost unless user cancels or ruins the work, see below), but gives `-1` penalty or reduced healing.
* **50–84% (Standard / *Standard*):** Base stats as defined in `items.json`.
* **85–100% (Masterwork / *Capolavoro*):** Grants `+1` bonus to AC/Attack/Damage or `+25%` healing potency, tagged with a gold star icon.
* **Other bonuses:** a masterwork or flawed item gains or loses 1 point of its own bonus (spells for a focus, fleeing for boots), or 2 bag slots for a backpack.
* **Antidote:** a flawed one works half of the time. A masterwork one also protects from poison for the rest of the fight.
* **< 20% (Ruined / *Rovinata*):** in every minigame the materials are lost and nothing is crafted.

---

## 4. Recipe JSON Schema (`recipes.json`)
```json
{
  "id": "recipe_leather_armor",
  "result_item_id": "leather_armor",
  "category": "armor",
  "minigame_type": "tailoring",
  "pattern": "jerkin",
  "ingredients": [
    { "item_id": "wolf_pelt", "qty": 4 },
    { "item_id": "boar_hide", "qty": 1 }
  ],
  "tier": "minor",
  "difficulty": 1,
  "time_limit_sec": 12
}
```