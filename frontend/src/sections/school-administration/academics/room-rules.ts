import type { RoomCategory } from '@/api/types';

export const roomCategories = [
  'classroom',
  'science_lab',
  'computer_lab',
  'language_lab',
  'hall',
  'activity_room',
  'other',
] as const satisfies readonly RoomCategory[];
