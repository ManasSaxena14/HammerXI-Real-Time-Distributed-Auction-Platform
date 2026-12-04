import { type AuctionPreset, megaSquadRange, type PresetMode } from '@hammerxi/shared';

export interface RoomChoices {
  franchiseCode: string | null;
  mode: PresetMode['mode'];
  bidSeconds: number;
  unsoldReturn: boolean;
  hideUpcoming: boolean;
  // null for no limit
  overseasMax: number | null;
  // Mega auctions: the most players a squad may hold
  squadMax: number | null;
}

// The squad sizes a preset's mega auction can be played with
export function megaSizes(preset: AuctionPreset): number[] {
  const mega = preset.modes.find((mode) => mode.mode === 'mega');
  return megaSquadRange(preset.sport, mega?.poolSize ?? preset.playerCount, preset.franchiseCount);
}

// The league's own mega squad, or the nearest size on offer
function usualSize(preset: AuctionPreset): number | null {
  const sizes = megaSizes(preset);
  const usual = preset.modes.find((mode) => mode.mode === 'mega')?.squadMax;
  if (sizes.length === 0 || usual === undefined) return null;
  return Math.min(Math.max(usual, sizes[0]!), sizes.at(-1)!);
}

export function defaultChoices(preset: AuctionPreset): RoomChoices {
  const mega = preset.modes.find((mode) => mode.mode === 'mega');
  return {
    franchiseCode: preset.teams[0]?.code ?? null,
    mode: 'mega',
    bidSeconds: 10,
    unsoldReturn: true,
    hideUpcoming: false,
    overseasMax: mega?.overseasMax ?? null,
    squadMax: usualSize(preset),
  };
}
