import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { AttendancePage } from '@/sections/hr/attendance-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_attendance') };
}

export default async function StaffAttendanceRoute() {
  await requireSession('staff_attendance.view');
  return <AttendancePage />;
}
