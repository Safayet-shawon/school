import type { Institution } from '@/api/types';

/** How the control plane looks. It carries the name of Zerosoft26 and never that of a school. */
export const zerosoftBrand = {
  name: { en: 'Zerosoft26 control plane', bn: 'জিরোসফট২৬ নিয়ন্ত্রণ কেন্দ্র' },
  shortName: { en: 'Zerosoft26', bn: 'জিরোসফট২৬' },
  address: { en: '', bn: '' },
  emblem: {
    src: '/brand/zerosoft26-emblem.svg',
    width: 240,
    height: 240,
    icon: '/brand/zerosoft26-emblem.svg',
  },
  theme: { primary: '#0F6579', signature: '#0B2A33', secondary: '#16839C', sun: '#F2A23A' },
} satisfies Pick<Institution, 'name' | 'shortName' | 'address' | 'emblem' | 'theme'>;
