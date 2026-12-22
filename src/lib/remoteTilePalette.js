import { MODULE_DIRECTORY } from './moduleDirectory.js';
import { REMOTE_ENTRIES } from './remoteNavigationDirectory.js';

// Stable tile identity even when permission filters, searches or module groups change.
export const REMOTE_TILE_TONES = Object.freeze(['blue','cyan','violet','pink','teal','sapphire','gold','plum','emerald','indigo','coral','aqua','magenta','royal','copper','rose']);
const canonicalPaths = [...new Set([...MODULE_DIRECTORY,...REMOTE_ENTRIES].map(item=>item.path))];
const pathIndex = new Map(canonicalPaths.map((path,index)=>[path,index]));
export function moduleTileTone(module) {
  const index=pathIndex.get(module?.path);
  if(index!==undefined)return REMOTE_TILE_TONES[index%REMOTE_TILE_TONES.length];
  let hash=0;
  for(const char of String(module?.key||module?.path||module?.label||''))hash=(hash*31+char.codePointAt(0))>>>0;
  return REMOTE_TILE_TONES[hash%REMOTE_TILE_TONES.length];
}
