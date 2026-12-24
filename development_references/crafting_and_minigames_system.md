# Crafting, Material Gathering & Touch Minigames

Crafting is exclusively available at **Villages** (*Villaggi*) via dedicated workstations. Inspired by *Cooking Mama* (Nintendo DS), crafting is resolved through short, tactile **mobile touch/sensor minigames** that determine the quality of the final item.

---

## 1. Material Gathering
Players obtain crafting materials through three primary loops during biome exploration:
1. **Monster Drops:** Defeating monsters rolls their `loot_table` (e.g., Wolves drop *Wolf Pelt / Pelliccia di Lupo*; Boars drop *Boar Hide / Pelle di Cinghiale*).
2. **Ground Foraging (Overworld):** Walking into or tapping tall grass, sparkling flowers, or water tiles yields herbs, flowers, berries, and *Spring Water / Acqua Pura*.
3. **Destructible Nodes (Tools/Stats):** Tapping rocks, dead trees, or crates breaks them (optionally enhanced by STR or equipped tools like a *Pickaxe/Axe*) to drop *Iron Ore*, *Wood*, and *Flint*.

---

## 2. Craftable Item Categories
1. **Potions & Consumables (*Pozioni e Consumabili*):**
   * Example: *Minor Healing Potion* (`1x Red Herb + 1x Pure Water`).
   * Example: *Antidote* (`1x Marsh Moss + 1x Pure Water`).
2. **Armor & Apparel (*Armature e Vesti*):**
   * Example: *Leather Armor* (`4x Wolf Pelt + 1x Boar Hide`).
   * Example: *Traveler's Backpack* (expands inventory slots; max 1 backpack equipped at a time).
3. **Weapons (*Armi*):**
   * Example: *Iron Shortsword* (`3x Iron Ore + 1x Wood + 1x Leather Strip`).
4. **Arcane / Clerical Tools (*Focus e Talismani*):**
   * Example: *Oak Wand* (`2x Whispering Wood + 1x Arcane Dust`).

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
  * The green zone has the **same width** in both tiers. Only its movement changes the difficulty.
* **Ruined potion (*Rovinata*):** The potion is lost with its ingredients if it stays above the green zone for 2 seconds in total, or if it is still almost raw when time runs out (score below 20%).

### 3.2 Tailoring / Leatherworking (*Sartoria / Concia*)
* **Action:** **Trace & Stitch**
* **Mechanic:**
  1. Player drops the materials onto the frame by dragging them, as in Alchemy.
  2. Dotted outline of a sewing pattern appears across the pelt. Outlines are detailed, with narrow parts, notches and sharp corners.
  3. Player traces along the dots with a continuous finger swipe to stitch the pieces together before the timer runs out. Accuracy controls the item quality.
* **Difficulty by item tier:** for **minor** items the cloth stays still, for **major** items it slides under the finger. The accuracy limits are the same.
* **Lifting the finger** costs points. Cutting across the shape does not count.
* **Desktop / D-pad:** the mouse traces like a finger. With the keys, the needle runs along the outline by itself and the directions bring it back to the line.

### 3.3 Blacksmithing / Forging (*Forgiatura*)
* **Action:** **Rhythm Hammering**
* **Mechanic:**
  1. Player drops the materials onto the anvil by dragging them, as in Alchemy.
  2. Before the start, an example ring closes over and over to show the right moment. It gives no points.
  3. Glowing spots appear on the anvil with shrinking timing rings. Spot and ring turn green and *Ora!* appears when a blow is perfect.
  4. Player taps the glowing spot right as the ring aligns with the target circle to hammer the ingot into shape.
* **Difficulty by item tier:** the ring closes **slowly** for **minor** items (2 seconds) and **fast** for **major** items (1.1 seconds). The spots stay still and the rhythm is even in both tiers. The good distance between the two circles looks the same.

### 3.4 Quality Tiers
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
  "tier": "major",
  "difficulty": 2,
  "time_limit_sec": 12
}
```