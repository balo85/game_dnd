import { chooseClass, completeBiome, currentMap, grantXp, startGuestSession, travel, type GameData } from './session';

/** Development shortcuts in the page address. Production builds ignore them. */
export function readShortcuts(): URLSearchParams {
  return new URLSearchParams(import.meta.env.MODE === 'production' ? '' : location.search);
}

/**
 * Scene the game opens with. `?step=N` jumps to a roadmap step:
 *   1  title screen
 *   2  village, level 0
 *   3  in front of the elder, level 1. Add `&class=warrior|wizard|cleric` to skip the choice.
 *   4  Whispering Woods, level 1, as a warrior or as the given class.
 *   5  Dawn Shrine, with the woods completed. Class as in step 4.
 *   6  Sunlit Meadows, at level 2.
 *   7  Village, in front of the merchant, at level 2 with 60 gold coins.
 *   8  Village, in front of the workbench, with ingredients for some potions.
 *   9  As step 8, with materials for every recipe.
 * From step 3 on, `&level=N` starts a hero with a class at that level.
 * `&hp=N` starts it wounded, `&coins=N` sets the purse.
 */
export function openingScene(data: GameData): 'title' | 'overworld' {
  const params = readShortcuts();
  const step = Number(params.get('step'));
  if (![2, 3, 4, 5, 6, 7, 8, 9].includes(step)) return 'title';
  const session = startGuestSession(data);
  if (step >= 3) {
    if (session.level < 1) grantXp(session, data, data.levels[1]);
    const map = data.maps[data.biomes[session.position.biome].map!];
    const [elder] = map.npcs;
    Object.assign(session.position, { x: elder.x, y: elder.y + 1, facing: 'up' });
    session.introSeen = true;
    const classId = params.get('class') ?? (step >= 4 ? 'warrior' : null);
    if (classId && data.classes[classId]?.role_key) {
      chooseClass(session, data, classId);
      session.summonsSeen = true;
      const level = Number(params.get('level') ?? (step >= 6 ? 2 : 1));
      if (data.levels[level] > session.xp) grantXp(session, data, data.levels[level] - session.xp);
    }
    const hp = Number(params.get('hp'));
    if (hp > 0) session.hp = Math.min(hp, session.hp);
    if (step >= 4) travel(session, data, 'whispering_woods');
    if (step >= 5) {
      session.visited.push('whispering_woods');
      session.questItems.push(data.biomes.whispering_woods.quest_item!);
      completeBiome(session, data);
      travel(session, data, 'dawn_shrine');
    }
    if (step >= 6) {
      session.visited.push('dawn_shrine');
      travel(session, data, 'sunlit_meadows');
    }
    if (step >= 7) {
      session.visited.push('sunlit_meadows');
      travel(session, data, 'village_outskirts');
      const merchant = currentMap(session, data).npcs.find((n) => n.service === 'shop')!;
      Object.assign(session.position, { x: merchant.x, y: merchant.y + 1, facing: 'up' });
      session.coins = 60;
    }
    if (step >= 8) {
      const bench = currentMap(session, data).npcs.find((n) => n.service === 'craft')!;
      Object.assign(session.position, { x: bench.x, y: bench.y + 1 });
      Object.assign(session.inventory, { red_herb: 6, pure_water: 5, moon_mushroom: 1 });
      if (step === 9) Object.assign(session.inventory, { wolf_pelt: 10, boar_hide: 10, leather_strip: 10, goblin_rag: 5, iron_ore: 20, flint: 4, wood: 5, whispering_wood: 4, arcane_dust: 5 });
    }
    if (params.has('coins')) session.coins = Number(params.get('coins'));
  }
  return 'overworld';
}
