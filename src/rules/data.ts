/** Shapes of the JSON files in public/data. */
export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type AbilityScores = Record<Ability, number>;

export type Slot = 'weapon' | 'head' | 'chest' | 'boots' | 'ring' | 'backpack';
export type Equipment = Partial<Record<Slot, string>>;

export type AbilityEffect =
  | { kind: 'weapon_attack'; to_hit: number; extra_dice?: string; strikes?: number }
  | { kind: 'spell_attack'; ability: Ability; dice: string; damage_types: string[]; ignores_armor?: boolean; double_vs?: string[]; /** Leaves the ability modifier out of the damage. */ flat?: boolean; /** Rolls the dice twice from this level on, as SRD cantrips do. */ double_from?: number }
  | { kind: 'heal'; dice: string; add: 'level' | Ability }
  | { kind: 'armor'; base: number }
  /** Bonus to armor class or to attack rolls for some turns. */
  | { kind: 'buff'; ac?: number; to_hit?: number; turns: number }
  /** Readies every other ability again. */
  | { kind: 'recover' }
  /** Cancels the next monster attack. */
  | { kind: 'ward' }
  /** Makes monsters of these types lose their turns. */
  | { kind: 'stun'; types: string[]; turns: number; /** Added to the taming roll against those types, until the fight ends. */ tame_bonus?: number }
  /** Damage at the end of every player turn. */
  | { kind: 'aura'; dice: string; damage_type: string; turns: number }
  /** Full healing and a blow that cannot miss. */
  | { kind: 'intervention'; dice: string; damage_type: string }
  /** Always on, never listed among the actions. */
  | { kind: 'passive'; crit_from?: number; strikes?: number; weakness_multiplier?: number };

export interface AbilityDef {
  id: string;
  name_key: string;
  description_key: string;
  /** Level that unlocks it. */
  level: number;
  /** Uses per battle. Unlimited when absent. */
  uses?: number;
  /** Uses come back with a rest or a new visit, instead of after every battle. */
  per_visit?: boolean;
  /** Player turns to wait after a use. */
  cooldown?: number;
  /** A bonus action leaves the turn to the player. */
  bonus_action?: boolean;
  effect: AbilityEffect;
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
  /** Gold received together with the class. */
  coins?: number;
}

export interface MonsterAttack { id: string; name_key: string; type: string; damage_dice: string; damage_bonus: number; to_hit_bonus: number; /** Added to the damage, such as venom. */ extra_dice?: string; /** Constitution save that a wounded hero must pass to avoid the poison. */ poison_dc?: number; /** The attacker recovers half of the damage. */ drain?: boolean }

/** One stage of a boss fight, with its own hit points. The next one starts when they run out. */
export interface BossPhase {
  /** Image key in battle. */
  sprite: string;
  /** Told when the stage begins. */
  text_key?: string;
  hp: number;
  ac: number;
  strikes?: number;
  /** Ids of the attacks in use. */
  attacks: string[];
  weaknesses: string[];
  resistances: string[];
  /** Share of the hit points that hero and pet recover when it begins. */
  relief?: number;
}

export interface LootEntry { item_id: string; chance: number; min: number; max: number }

export interface MonsterDef {
  id: string;
  name_key: string;
  /** The name inside a sentence, with its article. */
  foe_key: string;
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
  loot_table: LootEntry[];
  /** Only bosses have them. Nobody flees from a boss. */
  phases?: BossPhase[];
  bestiary: { habitat_key: string; social_key: string; monk_note_key: string };
}

export interface ItemDef {
  id: string;
  name_key: string;
  type: 'weapon' | 'armor' | 'backpack' | 'consumable' | 'quest' | 'currency' | 'material' | 'focus' | 'accessory';
  /** Image key. */
  sprite?: string;
  slot?: Slot;
  /** Armor class of worn armor, with the most Dexterity it lets through. */
  armor?: { base: number; dex_cap: number };
  /** Armor class added by a cap or a ring, on top of the armor. */
  ac_bonus?: number;
  /** Added to the roll to flee. */
  flee_bonus?: number;
  /** Added to attack and damage rolls of spells. */
  spell_bonus?: number;
  ability?: Ability;
  damage_dice?: string;
  damage_type?: string;
  heal_dice?: string;
  /** Applied to the healing roll. */
  heal_multiplier?: number;
  /** Chance, from 0 to 1, to end the poison. */
  cure_chance?: number;
  /** The cure also keeps poison away until the fight ends. */
  immunity?: boolean;
  /** Added to attack and damage rolls with a weapon. */
  bonus?: number;
  /** Thrown at the enemy in a fight. It never misses. */
  throw?: { dice: string; damage_type: string };
  /** Help that lasts for some turns of a fight. */
  buff?: { ac?: number; to_hit?: number; turns: number };
  /** Set on crafted items that differ from the standard. */
  quality?: 'flawed' | 'masterwork';
  /** Sold only by the merchant. The hero can own one piece of a unique item at a time. */
  rarity?: 'rare' | 'unique';
  /** In gold coins. Things without a price cannot be traded. */
  price?: number;
  /** Pieces that share one bag slot. One when absent. */
  stack?: number;
  /** Bag slots a backpack adds. */
  slots?: number;
  /** Shown in the hall of trophies. Only relics have it. */
  trophy?: { story_key: string; monk_note_key: string };
  /** Classes trained to use it. Weapons and armor always have it. Everyone when absent. */
  classes?: string[];
}

export type Quality = 'flawed' | 'standard' | 'masterwork';

/** Major and epic items have a harder minigame, and a completed biome unlocks them. */
export type Tier = 'minor' | 'major' | 'epic';
/** Each trade has a shop and a minigame of its own. */
export type Trade = 'alchemy' | 'tailoring' | 'forging' | 'enchanting';

export interface RecipeDef {
  id: string;
  result_item_id: string;
  category: string;
  minigame_type: Trade;
  /** Outline to sew, for tailoring. */
  pattern?: string;
  ingredients: { item_id: string; qty: number }[];
  tier: Tier;
  difficulty: number;
  time_limit_sec: number;
}

/** A closed outline, where 1 is the width of the cloth. */
export interface PatternDef { id: string; points: [number, number][] }

/** Something on the map that yields materials once per visit. */
export interface NodeDef {
  id: string;
  /** Broken with blows. The higher, the more blows it takes. Gathered at once when absent. */
  toughness?: number;
  loot: LootEntry[];
}

/** One monster that may appear. Weakened ones fled from the village attack. */
export interface PoolEntry { monster: string; weight: number; weakened?: boolean }

/** State of a weakened monster when a fight starts. */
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
  /** A map drawn by hand, or a generator that makes a new one at every visit. */
  map?: string;
  /** Replaces the legend of a map shared by several places. */
  legend?: Legend;
  generator?: GeneratorDef;
  /** Hero level its monsters are tuned for. */
  level?: number;
  /** Monster that waits at the end of the trail and holds the key item. A place with a boss has no far exit. */
  boss?: string;
  /** Recipes that become available once it is completed. */
  unlocks_tier?: Tier;
  /** Prefix of the ground tile images. */
  tiles: string;
  particles: 'embers' | 'fireflies' | 'motes' | 'ash' | 'snow' | 'mist' | 'sand';
  /** Safe place: a defeated hero wakes up in the last one entered. */
  hub?: { respawn_key: string };
  /** What is different once the player has a class. */
  after_class?: Partial<Pick<BiomeDef, 'bgm' | 'particles' | 'hub'>>;
  /** What to do here, for places without a key item. */
  objective_key?: string;
  /** Needed to leave through the far exit. */
  quest_item?: string;
  /** Told after finding the key item, and at the closed exit without it. */
  found_key?: string;
  locked_key?: string;
  bgm: string;
  /** Missing where nothing attacks. */
  battle_bgm?: string;
  battle_background?: string;
  /** State of the weakened monsters, where there are any. */
  condition?: EncounterCondition;
  grass_encounters?: { chance: number; pool: PoolEntry[] };
  /** What a step in the tall grass may turn up. */
  grass_forage?: LootEntry[];
}

export type Legend = Record<string, { tile: string; over?: string; blocked?: boolean; encounters?: boolean; /** Gathering node id, and the tile left behind. */ node?: string; leaves?: string; /** Lies on the ground, so characters are drawn over it. */ flat?: boolean }>;

export interface GeneratorDef {
  tile_size: number;
  width: number;
  height: number;
  /** Smallest and largest radius of a clearing. */
  clearing?: [number, number];
  /** Extra corridors on top of the tree that joins all clearings, so some routes form loops. */
  loops?: number;
  /** Visible monsters. */
  monsters: number;
  /** Where some entries are weakened, they give half of the visible monsters. */
  spawn_pool: PoolEntry[];
  grass_patches: number;
  tiles: { floor: string; trail: string; grass: string; walls: string[] };
  decorations: { tile: string; count: number }[];
  /** The trail ends in front of a throne instead of a far exit: an object, and the solid tile it stands on. */
  throne?: { object: string; tile: string };
  legend: Legend;
}

export interface Spot { x: number; y: number; facing: 'up' | 'down' | 'left' | 'right' }
/** Tiles that lead to the neighbouring place of the journey. */
export interface ExitDef { x: number; y: number; w: number; h: number; to: 'previous' | 'next' }

/** Present only before or after the class choice, and only while the repairs of the village are in this range. */
export interface Timed {
  when?: 'before_class' | 'after_class';
  /** First repair that shows it, and first repair that takes it away. */
  from?: number;
  until?: number;
}

export interface MapDef {
  tile_size: number;
  rows: string[];
  legend: Legend;
  /** Arrival from the previous place, and from the next one. */
  start: Spot;
  end: Spot;
  /** Where a defeated hero wakes up, in safe places. */
  wake?: Spot;
  /** Replaces the wake spot once the inn is open. */
  inn?: Spot;
  /** Tiles to face in order to rest. */
  rest?: { x: number; y: number; w: number; h: number };
  exits: ExitDef[];
  /** Tiles that become walkable once the player has a class. */
  gate?: { tile: string; open: string };
  quest_item?: { item: string; x: number; y: number };
  objects: (Timed & { key: string; x: number; y: number })[];
  examine: (Timed & { x: number; y: number; w: number; h: number; text_key: string })[];
  /** What the villagers repair, one work for each biome the hero completes. */
  repairs?: { text_key: string }[];
  /** Tiles that a repair replaces. */
  patches?: { x: number; y: number; from: number; tile: string }[];
  /** Solid tiles that open a page. */
  places?: (Timed & { x: number; y: number; w: number; h: number; opens: 'trophies' | 'graves' })[];
  spawns: (Timed & { id: string; monster: string; x: number; y: number; weakened?: boolean })[];
  npcs: NpcDef[];
}

export interface NpcDef extends Timed {
  id: string;
  name_key: string;
  sprite: string;
  x: number;
  y: number;
  /** Player level that makes them appear. */
  min_level: number;
  service?: 'inn' | 'shop' | 'craft';
  greeting_key?: string;
  /** What an artisan makes. */
  trade?: Trade;
  /** Item ids a merchant sells. */
  stock?: string[];
}

/** One box of dialogue. */
export interface Line { speaker_key?: string; text_key: string; params?: Record<string, string | number> }

/** A place on the world map, in the order the journey reaches them. */
export interface PlaceDef { id: string; name_key: string; x: number; y: number }
