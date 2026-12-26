import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ProgressPage } from '@/sections/public-admission/progress-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Apply'))('progressTitle') };
}

export default function Page() {
  return <ProgressPage />;
}
