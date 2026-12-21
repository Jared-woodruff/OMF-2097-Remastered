// Saving a tournament pilot from the game: a save that fails is told to the player (their progress lasts only until the
// game closes).
import { sgSave } from '../../resources/sgmanager';
import { toast } from '../../platform/toast';
import { tr } from '../../i18n/i18n';
import type { ChrFile } from './chr';

/** Saves the pilot; false (and the player told) when that is not possible. */
export function savePilot(chr: ChrFile): boolean {
  if (sgSave(chr)) return true;
  toast(tr('{name} could not be saved: the storage is full or blocked.', { name: chr.pilot.name }), 8000);
  return false;
}
