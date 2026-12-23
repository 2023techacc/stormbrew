import { LADDER_IDS, type Levels } from '../data/levels';
import { WEATHERS } from './theme';

/** The chosen levels as icons, e.g. "⛈️3 🌧️1"; empty when there are none. */
export function levelIcons(levels: Partial<Levels>): string {
  return LADDER_IDS.flatMap((id) => (levels[id] ? [`${WEATHERS[id].icon}${levels[id]}`] : [])).join(' ');
}
