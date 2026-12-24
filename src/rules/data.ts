/** Shapes of the JSON files in public/data. */
export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type AbilityScores = Record<Ability, number>;

export interface ClassDef {
  id: string;
  name_key: string;
  sprite: string;
  battle_sprite: string;
  hit_die: number;
  base_ac: number;
  proficiency: number;
  stats: AbilityScores;
  weapon: string;
  inventory: Record<string, number>;
  /** Total XP needed to reach the next level. */
  xp_to_next: number;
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
  type: 'weapon' | 'consumable';
  slot?: 'weapon';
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
}
