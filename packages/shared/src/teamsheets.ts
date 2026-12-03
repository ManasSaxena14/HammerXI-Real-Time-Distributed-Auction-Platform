import { z } from 'zod';
import type { PlayerSummary } from './auctions.js';

// Football formations, written from the back line forward. Each slot carries the position it is
// drawn as and the kind of player that fits it, which is what auto-fill uses.
type SlotGroup = 'goalkeeper' | 'defender' | 'midfielder' | 'forward';
const slot = (label: string): { label: string; group: SlotGroup } => {
  if (label === 'GK') return { label, group: 'goalkeeper' };
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(label)) return { label, group: 'defender' };
  if (['ST', 'LW', 'RW', 'SS'].includes(label)) return { label, group: 'forward' };
  return { label, group: 'midfielder' };
};

const lines = {
  '4-3-3': [
    ['LB', 'CB', 'CB', 'RB'],
    ['CM', 'CM', 'CM'],
    ['LW', 'ST', 'RW'],
  ],
  '4-4-2': [
    ['LB', 'CB', 'CB', 'RB'],
    ['LM', 'CM', 'CM', 'RM'],
    ['ST', 'ST'],
  ],
  '4-2-3-1': [['LB', 'CB', 'CB', 'RB'], ['DM', 'DM'], ['LW', 'AM', 'RW'], ['ST']],
  '4-1-4-1': [['LB', 'CB', 'CB', 'RB'], ['DM'], ['LM', 'CM', 'CM', 'RM'], ['ST']],
  '4-4-1-1': [['LB', 'CB', 'CB', 'RB'], ['LM', 'CM', 'CM', 'RM'], ['SS'], ['ST']],
  '4-3-1-2': [['LB', 'CB', 'CB', 'RB'], ['CM', 'CM', 'CM'], ['AM'], ['ST', 'ST']],
  '4-5-1': [['LB', 'CB', 'CB', 'RB'], ['LM', 'CM', 'CM', 'CM', 'RM'], ['ST']],
  '3-5-2': [
    ['CB', 'CB', 'CB'],
    ['LWB', 'CM', 'CM', 'CM', 'RWB'],
    ['ST', 'ST'],
  ],
  '3-4-3': [
    ['CB', 'CB', 'CB'],
    ['LM', 'CM', 'CM', 'RM'],
    ['LW', 'ST', 'RW'],
  ],
  '3-4-2-1': [['CB', 'CB', 'CB'], ['LWB', 'CM', 'CM', 'RWB'], ['AM', 'AM'], ['ST']],
  '5-3-2': [
    ['LWB', 'CB', 'CB', 'CB', 'RWB'],
    ['CM', 'CM', 'CM'],
    ['ST', 'ST'],
  ],
  '5-4-1': [['LWB', 'CB', 'CB', 'CB', 'RWB'], ['LM', 'CM', 'CM', 'RM'], ['ST']],
} as const;

export const formationIds = Object.keys(lines) as (keyof typeof lines)[];
export type FormationId = keyof typeof lines;

export interface FormationSlot {
  key: string;
  label: string;
  group: SlotGroup;
  // Position on a pitch drawn attacking upwards, in percent of its width and height
  x: number;
  y: number;
}

// The eleven slots of a formation, goalkeeper first
export function formationSlots(id: FormationId): FormationSlot[] {
  const rows = lines[id];
  const slots: FormationSlot[] = [{ key: 'gk', ...slot('GK'), x: 50, y: 90 }];
  rows.forEach((row, r) => {
    const y = 72 - (r * 56) / Math.max(1, rows.length - 1);
    row.forEach((label, i) => {
      slots.push({ key: `${r}-${i}`, ...slot(label), x: ((i + 1) * 100) / (row.length + 1), y });
    });
  });
  return slots;
}

export interface TeamSheet {
  franchiseId: string;
  // Cricket: the batting order, top first
  battingOrder: string[];
  // Football: the shape, who plays where, and the head coach
  formation: FormationId | null;
  slots: Record<string, string | null>;
  headCoachId: string | null;
  updatedAt: string | null;
}

export interface TeamSheetView {
  sheet: TeamSheet;
  squad: PlayerSummary[];
  canEdit: boolean;
}

const id = z.uuid();
export const teamSheetRequestSchema = z.object({
  battingOrder: z.array(id).max(40).default([]),
  formation: z
    .enum(formationIds as [FormationId, ...FormationId[]])
    .nullable()
    .default(null),
  slots: z
    .record(z.string().regex(/^(gk|\d-\d)$/), id.nullable())
    .refine((value) => Object.keys(value).length <= 11, 'A side has eleven places')
    .default({}),
  headCoachId: id.nullable().default(null),
});
