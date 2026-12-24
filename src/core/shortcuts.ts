import { chooseClass, grantXp, startGuestSession, travel, type GameData } from './session';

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
 * From step 3 on, `&level=N` starts a hero with a class at that level.
 */
export function openingScene(data: GameData): 'title' | 'overworld' {
  const params = readShortcuts();
  const step = Number(params.get('step'));
  if (![2, 3, 4].includes(step)) return 'title';
  const session = startGuestSession(data);
  if (step >= 3) {
    if (session.level < 1) grantXp(session, data, data.levels[1]);
    const map = data.maps[data.biomes[session.position.biome].map!];
    const [elder] = map.npcs;
    Object.assign(session.position, { x: elder.x, y: elder.y + 1, facing: 'up' });
    session.introSeen = true;
    const classId = params.get('class') ?? (step === 4 ? 'warrior' : null);
    if (classId && data.classes[classId]?.role_key) {
      chooseClass(session, data, classId);
      session.summonsSeen = true;
      const level = Number(params.get('level'));
      if (data.levels[level] > session.xp) grantXp(session, data, data.levels[level] - session.xp);
    }
    if (step === 4) travel(session, data, 'whispering_woods');
  }
  return 'overworld';
}
