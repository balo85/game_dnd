import { chooseClass, grantXp, startGuestSession, type GameData } from './session';

/** Development shortcuts in the page address. Production builds ignore them. */
export function readShortcuts(): URLSearchParams {
  return new URLSearchParams(import.meta.env.MODE === 'production' ? '' : location.search);
}

/**
 * Scene the game opens with. `?step=N` jumps to a roadmap step:
 *   1  title screen
 *   2  village, level 0
 *   3  in front of the elder, level 1. Add `&class=warrior|wizard|cleric` to skip the choice.
 */
export function openingScene(data: GameData): 'title' | 'overworld' {
  const params = readShortcuts();
  const step = Number(params.get('step'));
  if (step !== 2 && step !== 3) return 'title';
  const session = startGuestSession(data);
  if (step === 3) {
    const { commoner } = data.classes;
    if (session.level < 1) grantXp(session, commoner, commoner.xp_to_next!);
    const map = data.maps[data.biomes[session.position.biome].map];
    const [elder] = map.npcs;
    Object.assign(session.position, { x: elder.x, y: elder.y + 1, facing: 'up' });
    session.introSeen = true;
    const classId = params.get('class');
    if (classId && data.classes[classId]?.role_key) {
      chooseClass(session, data, classId);
      session.summonsSeen = true;
    }
  }
  return 'overworld';
}
