/** Shapes of the JSON files in public/data. */
export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type AbilityScores = Record<Ability, number>;

export type Slot = 'weapon' | 'head' | 'chest' | 'boots' | 'ring' | 'backpack';
export type Equipment = Partial<Record<Slot, string>>;

export type AbilityEffect =
  | { kind: 'weapon_attack'; to_hit: number; extra_dice: string }
  | { kind: 'spell_attack'; ability: Ability; dice: string; damage_types: string[]; ignores_armor?: boolean; double_vs?: string[] }
  | { kind: 'heal'; dice: string; add: 'level' | Ability }
  | { kind: 'armor'; base: number };

export interface AbilityDef {
  id: string;
  name_key: string;
  description_key: string;
  /** Level that unlocks it. */
  level: number;
  /** Uses per battle. Unlimited when absent. */
  uses?: number;
  /** Player turns to wait after a use. */
  cooldown?: number;
  /** A bonus action leaves the turn to the player. */
  bonus_action?: boolean;
  /** Abilities without an effect can be read about, not used. */
  effect?: AbilityEffect;
}

export interface ClassDef {
  id: string;
  name_key: string;
  /** Present on the classes a player can choose. */
  role_key?: string;
  quote_key?: string;
  sprite: string;
  battle_sprite: string;
  hit_die: number;
  base_ac: number;
  proficiency: number;
  stats: AbilityScores;
  equipment: Equipment;
  /** Monster types this class can tame. */
  tame_types: string[];
  abilities: AbilityDef[];
  inventory: Record<string, number>;
  /** Total XP needed to reach the next level. */
  xp_to_next?: number;
}

export interface MonsterAttack { id: string; name_key: string; type: string; damage_dice: string; damage_bonus: number; to_hit_bonus: number }

export interface MonsterDef {
  id: string;
  name_key: string;
  type: string;
  biome: string[];
  tamable: boolean;
  tame_required_class: string[];
  sprite: string;
  stats: AbilityScores & { hp: number; ac: number; speed: number };
  attacks: MonsterAttack[];
  weaknesses: string[];
  resistances: string[];
  xp_reward: number;
  loot_table: { item_id: string; chance: number; min: number; max: number }[];
  bestiary: { habitat_key: string; social_key: string; monk_note_key: string };
}

export interface ItemDef {
  id: string;
  name_key: string;
  type: 'weapon' | 'armor' | 'backpack' | 'consumable';
  slot?: Slot;
  /** Armor class of worn armor, with the most Dexterity it lets through. */
  armor?: { base: number; dex_cap: number };
  ability?: Ability;
  damage_dice?: string;
  damage_type?: string;
  heal_dice?: string;
}

/** How worn out the monsters of a biome are when a fight starts. */
export interface EncounterCondition {
  hp_factor: number;
  /** SRD exhaustion: each level subtracts 2 from every d20 roll. */
  exhaustion: number;
  /** Added to armor class: dented shields, torn hides. */
  ac_modifier: number;
}

export interface BiomeDef {
  id: string;
  name_key: string;
  map: string;
  bgm: string;
  battle_bgm: string;
  battle_background: string;
  condition: EncounterCondition;
  grass_encounters: { chance: number; pool: { monster: string; weight: number }[] };
}

export interface MapDef {
  tile_size: number;
  rows: string[];
  legend: Record<string, { tile: string; over?: string; blocked?: boolean; encounters?: boolean }>;
  start: { x: number; y: number; facing: 'up' | 'down' | 'left' | 'right' };
  objects: { key: string; x: number; y: number }[];
  examine: { x: number; y: number; w: number; h: number; text_key: string }[];
  spawns: { id: string; monster: string; x: number; y: number }[];
  npcs: NpcDef[];
}

export interface NpcDef { id: string; name_key: string; sprite: string; x: number; y: number; /** Player level that makes them appear. */ min_level: number }

/** One box of dialogue. */
export interface Line { speaker_key?: string; text_key: string }

/** A place on the world map, in the order the journey reaches them. */
export interface PlaceDef { id: string; name_key: string; x: number; y: number }
