# Classes, Ability Trees & Monster Architecture

All mechanics are adapted from the **D&D SRD 5.2.1 (Creative Commons)** and streamlined for fast-paced mobile turn-based combat inspired by *Pokémon Red*.

---

## 1. Core Ability Scores
Every character and monster has the six classic D&D ability scores. Modifiers are calculated as:  
$$\text{Modifier} = \lfloor (\text{Score} - 10) / 2 \rfloor$$

* **STR (Strength / *Forza*):** Melee attack rolls, melee damage, breaking heavy environmental nodes (rocks/trees).
* **DEX (Dexterity / *Destrezza*):** Finesse/ranged attacks, initiative order, Armor Class (AC / *CA*) bonus with light armor, fleeing success rate.
* **CON (Constitution / *Costituzione*):** Max Hit Points (HP / *PF*) scaling per level, resistance to poison/status effects.
* **INT (Intelligence / *Intelligenza*):** Wizard spell attack rolls & save DCs, arcane elemental weaknesses exploitation.
* **WIS (Wisdom / *Saggezza*):** Cleric spell attack rolls & save DCs, healing potency, pet taming bonus.
* **CHA (Charisma / *Carisma*):** Shop prices (discounts/sell value), animal/monster pacification checks.

---

## 2. Playable Classes (Selected at Level 1)

### 2.1 Warrior (*Guerriero*)
* **Role:** High-HP frontline tank and physical damage dealer.
* **Base Stat Distribution:** STR 16 (+3), CON 15 (+2), DEX 13 (+1), WIS 10 (0), CHA 10 (0), INT 8 (-1).
* **Hit Die:** `d10` (Level 1 HP = $10 + \text{CON mod}$).
* **Taming Affinity:** Can tame **Beasts** (*Bestie*) + **Constructs/Animated Objects** (*Costrutti*) + **Giants** (*Giganti*, the cave troll of the Echoing Caverns).
* **Starting Special Abilities (Level 1):**
  1. **Power Strike (*Colpo Potente*):** Sacrifices slight accuracy (-2 to hit) to add extra damage (`+1d6` physical) on a hit.
  2. **Second Wind (*Recuperare Energie*):** Bonus action/turn skill to heal `1d10 + Level` HP once per battle.
* **Ability Tree Progression:**
  * **Lvl 2:** *Action Surge (Azione Impetuosa)* — Strike twice in one turn (1x per battle).
  * **Lvl 3:** *Shield Wall (Muro di Scudi)* — +2 AC for 3 turns.
  * **Lvl 4:** *Cleave (Fendente)* — Massive critical threat range (crit on 19–20).
  * **Lvl 5:** *Extra Attack (Attacco Extra)* — Passive permanent second strike on basic Attack.

### 2.2 Wizard (*Mago*)
* **Role:** Elemental glass cannon exploiting enemy vulnerabilities.
* **Base Stat Distribution:** INT 16 (+3), DEX 14 (+2), CON 13 (+1), WIS 12 (+1), CHA 10 (0), STR 8 (-1).
* **Hit Die:** `d6` (Level 1 HP = $6 + \text{CON mod}$).
* **Taming Affinity:** Can tame **Beasts** (*Bestie*) + **Elementals/Fey** (*Elementali / Folletti*, the fire elemental of the Ashen Wastes).
* **Starting Special Abilities (Level 1):**
  1. **Arcane Bolt (*Dardo Arcano*):** Elemental spell (Fire/Ice/Lightning) targeting enemy weaknesses. Deals `1d8 + INT mod` damage (bypasses high physical AC).
  2. **Mage Armor (*Armatura Magica*):** Sets base AC to $13 + \text{DEX mod}$ for the duration of the combat.
* **Ability Tree Progression:**
  * **Lvl 2:** *Arcane Recovery (Recupero Arcano)* — Restore Mana/Spell Slots during rest or battle.
  * **Lvl 3:** *Fireball (Palla di Fuoco)* — High-damage AoE/single-target burst dealing `3d6` fire damage.
  * **Lvl 4:** *Counterspell/Ward (Interdizione)* — Nullifies the monster's next special attack.
  * **Lvl 5:** *Elemental Mastery (Maestria Elementale)* — Doubles bonus damage when hitting a monster's weakness.

### 2.3 Cleric (*Chierico*)
* **Role:** Versatile healer, anti-undead specialist, and durable support.
* **Base Stat Distribution:** WIS 16 (+3), CON 14 (+2), STR 13 (+1), CHA 12 (+1), DEX 10 (0), INT 8 (-1).
* **Hit Die:** `d8` (Level 1 HP = $8 + \text{CON mod}$).
* **Taming Affinity:** Can tame **Beasts** (*Bestie*) + **Undead** (*Non Morti*, e.g., subjugating skeletons in the Swamp) + **Fiends** (*Immondi*, the hell hound of the Ashen Wastes).
* **Starting Special Abilities (Level 1):**
  1. **Radiant Smite (*Punizione Radiosa*):** Deals `1d6 + WIS mod` radiant damage; deals **double damage** to Undead.
  2. **Cure Wounds (*Cura Ferite*):** Restores `1d8 + WIS mod` HP to the player or active pet.
* **Ability Tree Progression:**
  * **Lvl 2:** *Turn/Subjugate Undead (Scaccia/Soggioga Non Morti)* — Greatly increases chance to tame or stun Undead monsters.
  * **Lvl 3:** *Spirit Guardians (Spiriti Guardiani)* — Deals passive radiant damage at the end of every turn for 3 turns.
  * **Lvl 4:** *Blessing of the Hearth (Benedizione)* — +2 to all d20 attack rolls for 3 turns.
  * **Lvl 5:** *Divine Intervention (Intervento Divino)* — Once per dungeon, fully heals player and pet and strikes the foe for massive damage.

### 2.4 Weapon and Armor Training
Following the SRD, each class can use only some weapons and armor. `items.json` lists the classes of every weapon, focus and piece of armor in `classes`. Rings, boots and backpacks without a list are for everyone.

| | Warrior | Wizard | Cleric |
| :--- | :--- | :--- | :--- |
| **Simple weapons** (dagger, staff, mace, spear, light crossbow) | yes | yes | yes |
| **Martial weapons** (swords, axes) | yes | no | no |
| **Sacred weapons** (silver mace, Hearth hammer) | no | no | yes |
| **Focuses** | war rune | wands, magic staffs | talismans, magic staffs |
| **Robes** | no | yes | no |
| **Light and medium armor** | yes | no | yes |
| **Heavy armor** (chain mail, splint, plate) | yes | no | no |

The merchant and the four crafting shops show *Usabile da* with the classes of each item, and dim what the hero cannot use. It can still be bought or made, as a way to earn money.

### 2.5 Rare and Unique Goods
Some goods come **only from the merchant**: no recipe makes them and no monster drops them. In `items.json` they have `rarity`, and the shop lists them last, under *Merce rara, solo da Ottavio*.

| Item | `rarity` | Effect | Classes | Price |
| :--- | :--- | :--- | :--- | ---: |
| *Elmo d'acciaio* | `rare` | AC +2 | Warrior, Cleric | 60 |
| *Cappuccio del veggente* | `rare` | AC +1, spells +1 | Wizard, Cleric | 90 |
| *Stivali elfici* | `rare` | AC +1, +5 to flee | all | 70 |
| *Stocco d'argento* | `rare` | 1d8 radiant with Dexterity, +1 | Warrior, Cleric | 50 |
| *Zanna d'Inverno* | `unique` | 2d8 ice, +2 | Warrior | 350 |
| *Sfera della Luna* | `unique` | spells +3, AC +1 | Wizard | 350 |
| *Reliquiario dell'Alba* | `unique` | 1d8 radiant, spells +3, AC +1 | Cleric | 350 |
| *Moneta del Fato* | `unique` | AC +2, attacks +1, spells +1, +3 to flee | all | 400 |

* **Rare** goods can be bought any number of times.
* **Unique** goods exist in one piece. While the hero owns one, worn or in the bag, the merchant shows *Tuo* and does not sell another. If it is sold, thrown away or taken by Death, it goes back to the merchant at full price.
* The *Stivali di cuoio*, the *Zaino da avventuriero* and the *Borsa conservante* are also sold only by the merchant, as ordinary goods.

---

## 3. Monster Architecture & JSON Schema
Every monster is defined as a standalone entry in `monsters.json` (or individual JSON files inside `/data/monsters/`).

### Required JSON Fields
```json
{
  "id": "goblin_scavenger",
  "name_key": "monster.goblin_scavenger.name",
  "type": "humanoid",
  "biome": ["village_outskirts", "forest"],
  "tamable": false,
  "tame_required_class": [],
  "sprite": "assets/sprites/monsters/goblin_scavenger.png",
  "stats": {
    "hp": 7,
    "ac": 13,
    "speed": 30,
    "str": 8,
    "dex": 14,
    "con": 10,
    "int": 10,
    "wis": 8,
    "cha": 8
  },
  "attacks": [
    {
      "id": "rusty_dagger",
      "name_key": "attack.rusty_dagger",
      "type": "physical",
      "damage_dice": "1d4",
      "damage_bonus": 2,
      "to_hit_bonus": 4
    }
  ],
  "weaknesses": ["radiant", "fire"],
  "resistances": [],
  "xp_reward": 50,
  "loot_table": [
    { "item_id": "gold_coin", "chance": 0.9, "min": 1, "max": 4 },
    { "item_id": "rusty_dagger", "chance": 0.25, "min": 1, "max": 1 },
    { "item_id": "goblin_rag", "chance": 0.5, "min": 1, "max": 2 }
  ],
  "bestiary": {
    "habitat_key": "bestiary.goblin_scavenger.habitat",
    "social_key": "bestiary.goblin_scavenger.social",
    "monk_note_key": "bestiary.goblin_scavenger.monk_note"
  }
}
```

### Optional Attack and Monster Fields
* `extra_dice`, `poison_dc` and `drain` on an attack: added damage, poison save and life drain.
* `phases` on a monster: the forms of a boss.
* `tamable` works together with the `tame_types` of the class. `tame_required_class` narrows it further.

### Solo Balance
The SRD 5.2.1 chapter *Combat Encounter Difficulty* (page 230 of the Italian document) gives an XP budget **per character** and multiplies it by the size of the party, usually four. The game has one hero, so the budget of a fight is the value for a single character:

| Hero level | Easy | Medium | Hard |
| :--- | ---: | ---: | ---: |
| 1 | 50 | 75 | 100 |
| 2 | 100 | 150 | 200 |
| 3 | 150 | 225 | 400 |
| 4 | 250 | 375 | 500 |
| 5 | 500 | 750 | 1100 |
| 6 | 600 | 1000 | 1400 |
| 7 | 750 | 1300 | 1700 |
| 8 | 1000 | 1700 | 2100 |

Rules for `monsters.json` and `biomes.json`:
* Every biome with monsters has a `level`: the level of the hero who first enters it (1, 2, 3, 3, 4, 5, 6, 7 and 8 from the woods to the citadel).
* `xp_reward` is the SRD XP of the challenge rating the monster has **in this game**. No monster costs more than the **hard** budget of its biome, and the average of a biome stays within the **medium** budget. A monster whose SRD rating is higher appears in a weaker form, with fewer HP and less damage.
* Malakor is a hard fight for level 8.
* Balance never relies on a pet, on crafted gear or on farming. Each class, alone, with its starting gear and a few potions, wins one ordinary fight at least 85% of the time and three in a row about 60% of the time or more. Malakor falls at least half of the time to a lone hero with gear bought from the merchant.
* Each generated map holds 10 monsters. Beating the visible ones and a couple hidden in the grass is enough to reach the level of the next biome, because completed biomes empty out.

*Arcane Bolt* and *Radiant Smite* roll their dice twice from level 5, as SRD cantrips do.

### Bestiary Requirements
Whenever the player encounters a monster for the first time, its entry is unlocked in the **Bestiary** (*Bestiario*). The UI displays:
1. Monster PNG sprite and name.
2. Core stats (HP, AC, Type) and **Weaknesses** (revealed once hit by that element or defeated).
3. **Habitat** and **Social Structure** lore.
4. **The Wise Monk's Note (*Nota del Saggio Monaco*):** A humorous, joke-like footnote written in the voice of a slightly exhausted monk (e.g., for a Goblin: *"They claim they collect shiny rocks for religious reasons. Brother Thomas lost his spectacles to one yesterday—clearly they are devout fans of optometry."*).
5. The biome where the hero met it first.
6. **Share the card (*Condividi scheda*):** Draws a 1080x1350 PNG on parchment with the sprite, the name, the biome of the first meeting and the monk's note.
   * The device draws it, so it works offline and nothing goes to a server.
   * The button opens the share sheet of the device, where the player picks WhatsApp, Instagram or another app. No web page can post to them directly.
   * A browser that cannot share files offers only *Salva immagine*, which downloads the picture.
