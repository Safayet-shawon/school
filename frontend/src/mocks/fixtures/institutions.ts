import type { Institution, WorkspaceId } from '@/api/types';
import { workspaces } from '@/platform/navigation/workspaces';

const everyWorkspace = workspaces
  .map((workspace) => workspace.slug)
  .filter((slug): slug is WorkspaceId => slug !== 'platform');

/** School settings that an administrator can change later. */
const regional = {
  defaultLanguage: 'en',
  timeZone: 'Asia/Dhaka',
  weekStartsOn: 0,
  weekend: [5, 6],
} satisfies Partial<Institution>;

/**
 * The first entry is the launch client: its name, emblem and colours are real,
 * everything recorded under it is invented. The other two schools do not exist.
 */
export const institutions: readonly Institution[] = [
  {
    id: 'inst_rajarbag',
    slug: 'rajarbag',
    name: { en: 'Rajarbag Police Lines School & College', bn: 'রাজারবাগ পুলিশ লাইন্‌স স্কুল এন্ড কলেজ' },
    shortName: { en: 'Rajarbag Police Lines', bn: 'রাজারবাগ পুলিশ লাইন্‌স' },
    address: { en: 'Rajarbag, Dhaka-1217', bn: 'রাজারবাগ, ঢাকা-১২১৭' },
    emblem: {
      src: '/brand/rajarbag-emblem.png',
      width: 495,
      height: 429,
      icon: '/brand/rajarbag-icon.png',
    },
    theme: { primary: '#1262C7', signature: '#311D62', secondary: '#0878D8', sun: '#D81828' },
    enabledWorkspaces: everyWorkspace,
    ...regional,
  },
  {
    id: 'inst_shapla',
    slug: 'shapla',
    name: { en: 'Shapla Model School', bn: 'শাপলা মডেল স্কুল' },
    shortName: { en: 'Shapla Model', bn: 'শাপলা মডেল' },
    address: { en: 'Fictional school, Khulna', bn: 'কাল্পনিক স্কুল, খুলনা' },
    emblem: {
      src: '/brand/shapla-emblem.svg',
      width: 240,
      height: 240,
      icon: '/brand/shapla-emblem.svg',
    },
    theme: { primary: '#0B6B4F', signature: '#0E3B34', secondary: '#1E8A6A', sun: '#F0A81C' },
    enabledWorkspaces: ['admin', 'leadership', 'teacher', 'student', 'guardian', 'finance'],
    ...regional,
  },
  {
    id: 'inst_meghna',
    slug: 'meghna',
    name: { en: 'Meghna Science College', bn: 'মেঘনা বিজ্ঞান কলেজ' },
    shortName: { en: 'Meghna Science', bn: 'মেঘনা বিজ্ঞান' },
    address: { en: 'Fictional college, Chandpur', bn: 'কাল্পনিক কলেজ, চাঁদপুর' },
    emblem: {
      src: '/brand/meghna-emblem.svg',
      width: 240,
      height: 240,
      icon: '/brand/meghna-emblem.svg',
    },
    theme: { primary: '#9A2A4B', signature: '#4A1430', secondary: '#B8446A', sun: '#F2B134' },
    enabledWorkspaces: ['admin', 'leadership', 'teacher', 'examinations', 'student', 'hr'],
    ...regional,
  },
];

export function findInstitution(slug: string | undefined): Institution {
  return institutions.find((item) => item.slug === slug) ?? institutions[0]!;
}
