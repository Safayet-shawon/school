import {
  Armchair,
  ArrowLeftRight,
  Bell,
  Baby,
  Backpack,
  BadgeCheck,
  BadgePercent,
  Banknote,
  BarChart3,
  BellRing,
  BookOpen,
  BookOpenCheck,
  Bot,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  Clock,
  DoorOpen,
  FileCheck,
  FileLock,
  FilePen,
  FileQuestion,
  FileUp,
  Fingerprint,
  Gauge,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  History,
  IdCard,
  Inbox,
  LifeBuoy,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  ListRestart,
  MapPin,
  MailOpen,
  MessageSquareText,
  Megaphone,
  MessagesSquare,
  NotebookPen,
  Package,
  PackageCheck,
  PackageMinus,
  Palette,
  Plane,
  ReceiptText,
  Scale,
  ScanBarcode,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Table2,
  Timer,
  Truck,
  UserRoundCheck,
  Users,
  UsersRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type {
  AppNotification,
  Institution,
  Permission,
  PlatformPermission,
  Session,
  WorkspaceId,
} from '@/api/types';
import { hasModule } from '../access/modules';
import { can, canEverywhere, canOnPlatform } from '../access/permissions';
import type { WorkspaceDefinition, WorkspaceSlug } from './workspaces';

export type NavKey =
  | 'platform_tenants'
  | 'platform_approvals'
  | 'platform_subscriptions'
  | 'platform_invoices'
  | 'platform_plans'
  | 'platform_tickets'
  | 'platform_operations'
  | 'platform_operators'
  | 'platform_audit'
  | 'overview'
  | 'approvals'
  | 'notices'
  | 'approval_centre'
  | 'analytics'
  | 'communications'
  | 'record'
  | 'children'
  | 'own_classes'
  | 'school_messages'
  | 'own_routine'
  | 'own_homework'
  | 'own_subjects'
  | 'own_attendance'
  | 'own_exam_schedule'
  | 'own_results'
  | 'own_reports'
  | 'own_support'
  | 'own_requests'
  | 'own_calendar'
  | 'own_fees'
  | 'own_notifications'
  | 'registers'
  | 'register_history'
  | 'corrections'
  | 'discipline'
  | 'discipline_meetings'
  | 'discipline_reports'
  | 'discipline_clearance'
  | 'exams'
  | 'exam_list'
  | 'exam_schedule'
  | 'exam_marks'
  | 'exam_verification'
  | 'exam_approvals'
  | 'exam_results'
  | 'exam_corrections'
  | 'exam_seating'
  | 'exam_invigilators'
  | 'exam_admit_cards'
  | 'exam_questions'
  | 'exam_papers'
  | 'own_exams'
  | 'own_duties'
  | 'admission'
  | 'applications'
  | 'admission_settings'
  | 'students'
  | 'guardian_links'
  | 'student_imports'
  | 'promotions'
  | 'academics'
  | 'timetables'
  | 'routines'
  | 'substitutes'
  | 'periods'
  | 'syllabus'
  | 'planning'
  | 'profile'
  | 'branding'
  | 'preferences'
  | 'campuses'
  | 'setup'
  | 'years'
  | 'shifts'
  | 'classes'
  | 'subjects'
  | 'rooms'
  | 'calendar'
  | 'people'
  | 'roles'
  | 'access'
  | 'policies'
  | 'imports'
  | 'activity'
  | 'finance_collect'
  | 'finance_invoices'
  | 'finance_payments'
  | 'finance_dues'
  | 'finance_requests'
  | 'finance_setup'
  | 'finance_entries'
  | 'finance_ledger'
  | 'finance_reconciliation'
  | 'finance_reports'
  | 'finance_approvals'
  | 'finance_payables'
  | 'store_sell'
  | 'store_sales'
  | 'stock_items'
  | 'stock_movements'
  | 'stock_issues'
  | 'stock_adjustments'
  | 'stock_reports'
  | 'stock_setup'
  | 'requisitions'
  | 'quotations'
  | 'purchase_orders'
  | 'deliveries'
  | 'supplier_invoices'
  | 'suppliers'
  | 'inventory_approvals'
  | 'finance_salaries'
  | 'hr_employees'
  | 'hr_duties'
  | 'hr_attendance'
  | 'hr_corrections'
  | 'hr_events'
  | 'hr_leave'
  | 'hr_payroll'
  | 'hr_salary_setup'
  | 'hr_rules'
  | 'payroll_approvals'
  | 'ai'
  | 'ai_questions'
  | 'ai_lessons'
  | 'ai_insights'
  | 'ai_support'
  | 'ai_reports'
  | 'ai_assistant'
  | 'ai_drafts'
  | 'ai_history'
  | 'ai_usage'
  | 'my_work'
  | 'my_attendance'
  | 'my_leave'
  | 'my_tasks'
  | 'my_payslips'
  | 'my_assets'
  | 'assets'
  | 'asset_register'
  | 'asset_registration'
  | 'asset_maintenance'
  | 'asset_verifications'
  | 'asset_disposals'
  | 'asset_history'
  | 'asset_reports'
  | 'asset_setup';

export type NavGroupKey =
  | 'platform_clients'
  | 'platform_billing'
  | 'platform_service'
  | 'platform_control'
  | 'main'
  | 'leadership'
  | 'studies'
  | 'progress'
  | 'admission'
  | 'students'
  | 'attendance'
  | 'discipline'
  | 'exams'
  | 'exam_work'
  | 'exam_day'
  | 'exam_papers'
  | 'teaching'
  | 'institution'
  | 'academics'
  | 'people'
  | 'policies'
  | 'imports'
  | 'activity'
  | 'finance_fees'
  | 'finance_books'
  | 'store'
  | 'stock'
  | 'purchasing'
  | 'hr_people'
  | 'hr_time'
  | 'hr_pay'
  | 'assets'
  | 'ai'
  | 'my_work';

export interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
}

export interface NavGroup {
  key: NavGroupKey;
  icon: LucideIcon;
  items: NavItem[];
}

interface NavRule {
  key: NavKey;
  path: string;
  icon: LucideIcon;
  permission?: Permission;
  /** A right of a Zerosoft26 operator. Such a page exists in the platform workspace only. */
  platform?: PlatformPermission;
  /** For pages that no permission of their module guards, such as somebody's own fees. */
  module?: WorkspaceId;
  /** Enough to hold the permission for one part of the school. The page then shows that part. */
  anywhere?: boolean;
  /** Limits a page to workspaces that actually have a route for it. */
  slugs?: readonly WorkspaceSlug[];
}

const admin = { slugs: ['admin'] } as const;
const teacher = { slugs: ['teacher'], anywhere: true } as const;
const office = { slugs: ['admin', 'leadership'], anywhere: true } as const;
const controller = { slugs: ['examinations'] } as const;
const heads = { slugs: ['admin', 'leadership'], anywhere: true } as const;
const finance = { slugs: ['finance'] } as const;
const inventory = { slugs: ['inventory'] } as const;
const hr = { slugs: ['hr'] } as const;
const ownWork = {
  slugs: ['admin', 'leadership', 'teacher', 'examinations', 'finance', 'inventory', 'hr', 'campus'],
  anywhere: true,
} as const;
/** Whoever holds a permission for one campus sees that campus. The API decides about each asset. */
const assets = { slugs: ['campus', 'admin', 'leadership'], anywhere: true } as const;
const guidance = { slugs: ['teacher', 'leadership'], anywhere: true } as const;
const student = { slugs: ['student'] } as const;
const family = { slugs: ['student', 'guardian'] } as const;
const teaching = { slugs: ['admin', 'teacher'], anywhere: true } as const;

const groups: readonly { key: NavGroupKey; icon: LucideIcon; rules: readonly NavRule[] }[] = [
  {
    key: 'main',
    icon: LayoutDashboard,
    rules: [
      { key: 'overview', path: '', icon: LayoutDashboard },
      {
        key: 'approvals',
        path: '/approvals',
        icon: Inbox,
        permission: 'approvals.view',
        ...admin,
      },
      // Reached through being that student or a verified guardian, never through a permission.
      { key: 'record', path: '/record', icon: IdCard, slugs: ['student'] },
      { key: 'children', path: '/children', icon: Baby, slugs: ['guardian'] },
      // Every request checks the verified link again, so this only decides about the menu.
      {
        key: 'school_messages',
        path: '/messages',
        icon: MailOpen,
        permission: 'discipline.acknowledge',
        slugs: ['guardian'],
      },
      // Like the messages: the page belongs to the role, and every request names its child again.
      { key: 'own_requests', path: '/requests', icon: MessageSquareText, slugs: ['guardian'] },
      { key: 'own_fees', path: '/fees', icon: ReceiptText, module: 'finance', ...student },
      { key: 'own_notifications', path: '/notifications', icon: Bell, ...family },
      // Shows only the sections of somebody's own work, so there is nothing to ask for.
      { key: 'own_classes', path: '/classes', icon: UsersRound, slugs: ['teacher'] },
      { key: 'notices', path: '/notices', icon: Megaphone, permission: 'notices.view' },
      { key: 'own_calendar', path: '/calendar', icon: CalendarDays, ...family },
    ],
  },
  {
    key: 'leadership',
    icon: ChartNoAxesCombined,
    rules: [
      {
        key: 'approval_centre',
        path: '/approval-centre',
        icon: ListChecks,
        permission: 'leadership.view',
        ...heads,
      },
      {
        key: 'analytics',
        path: '/analytics',
        icon: ChartNoAxesCombined,
        permission: 'leadership.view',
        ...heads,
      },
      {
        key: 'communications',
        path: '/communications',
        icon: MessagesSquare,
        permission: 'notices.draft',
        ...heads,
      },
    ],
  },
  // A guardian finds the same pages under each child, never under a menu that names no child.
  {
    key: 'studies',
    icon: BookOpen,
    rules: [
      { key: 'own_routine', path: '/routine', icon: CalendarClock, ...student },
      { key: 'own_homework', path: '/homework', icon: NotebookPen, ...student },
      { key: 'own_subjects', path: '/subjects', icon: BookOpen, ...student },
    ],
  },
  {
    key: 'progress',
    icon: TrendingUp,
    rules: [
      { key: 'own_attendance', path: '/attendance', icon: ClipboardCheck, ...student },
      {
        key: 'own_exam_schedule',
        path: '/exams',
        icon: CalendarRange,
        module: 'examinations',
        ...student,
      },
      { key: 'own_results', path: '/results', icon: BarChart3, module: 'examinations', ...student },
      { key: 'own_reports', path: '/reports', icon: Gauge, ...student },
      { key: 'own_support', path: '/support', icon: LifeBuoy, ...student },
    ],
  },
  {
    key: 'admission',
    icon: ClipboardList,
    rules: [
      {
        key: 'admission',
        path: '/admission',
        icon: ClipboardList,
        permission: 'admissions.view',
        anywhere: true,
        ...admin,
      },
      {
        key: 'applications',
        path: '/admission/applications',
        icon: Inbox,
        permission: 'admissions.view',
        anywhere: true,
        ...admin,
      },
      {
        key: 'admission_settings',
        path: '/admission/settings',
        icon: SlidersHorizontal,
        permission: 'admissions.configure',
        ...admin,
      },
    ],
  },
  {
    key: 'students',
    icon: Backpack,
    rules: [
      {
        key: 'students',
        path: '/students',
        icon: Backpack,
        permission: 'students.view',
        anywhere: true,
        ...admin,
      },
      {
        key: 'guardian_links',
        path: '/guardians',
        icon: HeartHandshake,
        permission: 'guardians.view',
        anywhere: true,
        ...admin,
      },
      {
        key: 'promotions',
        path: '/promotions',
        icon: TrendingUp,
        permission: 'promotions.manage',
        anywhere: true,
        ...admin,
      },
      {
        key: 'student_imports',
        path: '/student-imports',
        icon: FileUp,
        permission: 'students.import',
        ...admin,
      },
    ],
  },
  {
    key: 'attendance',
    icon: ClipboardCheck,
    rules: [
      {
        key: 'registers',
        path: '/attendance',
        icon: ClipboardCheck,
        permission: 'attendance.view',
        ...teacher,
      },
      {
        key: 'registers',
        path: '/attendance',
        icon: ClipboardCheck,
        permission: 'attendance.report',
        anywhere: true,
        ...admin,
      },
      {
        key: 'register_history',
        path: '/attendance/history',
        icon: History,
        permission: 'attendance.view',
        ...teacher,
      },
      {
        key: 'corrections',
        path: '/attendance/corrections',
        icon: ListRestart,
        permission: 'attendance.view',
        ...teacher,
      },
      {
        key: 'corrections',
        path: '/attendance/corrections',
        icon: ListRestart,
        permission: 'attendance.report',
        anywhere: true,
        ...admin,
      },
    ],
  },
  {
    key: 'discipline',
    icon: LifeBuoy,
    rules: [
      {
        key: 'discipline',
        path: '/discipline',
        icon: LifeBuoy,
        permission: 'discipline.view',
        anywhere: true,
        slugs: ['teacher', 'admin', 'leadership'],
      },
      {
        key: 'discipline_meetings',
        path: '/discipline/meetings',
        icon: Users,
        permission: 'discipline.meetings',
        ...office,
      },
      {
        key: 'discipline_clearance',
        path: '/discipline/clearance',
        icon: BadgeCheck,
        permission: 'discipline.clearance',
        anywhere: true,
        slugs: ['leadership'],
      },
      {
        key: 'discipline_reports',
        path: '/discipline/reports',
        icon: BarChart3,
        permission: 'discipline.export',
        ...office,
      },
    ],
  },
  {
    key: 'exams',
    icon: FileCheck,
    rules: [
      {
        key: 'own_exams',
        path: '/examinations',
        icon: FilePen,
        permission: 'exams.view',
        ...teacher,
      },
      {
        key: 'own_duties',
        path: '/examinations/duties',
        icon: UserRoundCheck,
        permission: 'invigilation.own',
        ...teacher,
      },
      { key: 'exams', path: '/examinations', icon: Gauge, permission: 'exams.view', ...heads },
      {
        key: 'exam_list',
        path: '/exams',
        icon: FileCheck,
        permission: 'exams.view',
        ...controller,
      },
      {
        key: 'exam_schedule',
        path: '/schedule',
        icon: CalendarRange,
        permission: 'exams.view',
        ...controller,
      },
    ],
  },
  {
    key: 'exam_work',
    icon: FilePen,
    rules: [
      {
        key: 'exam_marks',
        path: '/marks',
        icon: ClipboardList,
        permission: 'marks.verify',
        ...controller,
      },
      {
        key: 'exam_verification',
        path: '/verification',
        icon: ListChecks,
        permission: 'marks.verify',
        ...controller,
      },
      {
        key: 'exam_approvals',
        path: '/approvals',
        icon: BadgeCheck,
        permission: 'marks.verify',
        ...controller,
      },
      {
        key: 'exam_approvals',
        path: '/examinations/approvals',
        icon: BadgeCheck,
        permission: 'marks.approve',
        ...heads,
      },
      {
        key: 'exam_results',
        path: '/results',
        icon: BarChart3,
        permission: 'results.view',
        ...controller,
      },
      {
        key: 'exam_results',
        path: '/examinations/results',
        icon: BarChart3,
        permission: 'results.view',
        anywhere: true,
        slugs: ['teacher', 'admin', 'leadership'],
      },
      {
        key: 'exam_corrections',
        path: '/corrections',
        icon: ListRestart,
        permission: 'results.publish',
        ...controller,
      },
      {
        key: 'exam_corrections',
        path: '/examinations/corrections',
        icon: ListRestart,
        permission: 'result_corrections.decide',
        ...heads,
      },
      {
        key: 'exam_corrections',
        path: '/examinations/corrections',
        icon: ListRestart,
        permission: 'result_corrections.request',
        ...teacher,
      },
    ],
  },
  {
    key: 'exam_day',
    icon: Armchair,
    rules: [
      {
        key: 'exam_seating',
        path: '/seating',
        icon: Armchair,
        permission: 'seating.manage',
        ...controller,
      },
      {
        key: 'exam_invigilators',
        path: '/invigilators',
        icon: UserRoundCheck,
        permission: 'invigilation.manage',
        ...controller,
      },
      {
        key: 'exam_admit_cards',
        path: '/admit-cards',
        icon: IdCard,
        permission: 'admit_cards.manage',
        ...controller,
      },
    ],
  },
  {
    key: 'exam_papers',
    icon: FileLock,
    rules: [
      {
        key: 'exam_questions',
        path: '/questions',
        icon: FileQuestion,
        permission: 'questions.manage',
        anywhere: true,
        ...controller,
      },
      {
        key: 'exam_questions',
        path: '/examinations/questions',
        icon: FileQuestion,
        permission: 'questions.manage',
        ...teacher,
      },
      {
        key: 'exam_papers',
        path: '/question-papers',
        icon: FileLock,
        permission: 'papers.manage',
        anywhere: true,
        ...controller,
      },
      {
        key: 'exam_papers',
        path: '/examinations/question-papers',
        icon: FileLock,
        permission: 'papers.manage',
        ...teacher,
      },
    ],
  },
  {
    key: 'finance_fees',
    icon: HandCoins,
    rules: [
      {
        key: 'finance_collect',
        path: '/collect',
        icon: HandCoins,
        permission: 'finance.collect',
        ...finance,
      },
      {
        key: 'finance_invoices',
        path: '/invoices',
        icon: ReceiptText,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_payments',
        path: '/payments',
        icon: Wallet,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_dues',
        path: '/dues',
        icon: BellRing,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_requests',
        path: '/requests',
        icon: BadgePercent,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_setup',
        path: '/fee-setup',
        icon: SlidersHorizontal,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_approvals',
        path: '/finance',
        icon: BadgePercent,
        permission: 'finance.approve',
        slugs: ['admin', 'leadership'],
      },
    ],
  },
  {
    key: 'finance_books',
    icon: BookOpen,
    rules: [
      {
        key: 'finance_payables',
        path: '/payables',
        icon: Truck,
        module: 'inventory',
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_entries',
        path: '/entries',
        icon: ArrowLeftRight,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_ledger',
        path: '/ledger',
        icon: BookOpen,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_reconciliation',
        path: '/reconciliation',
        icon: Scale,
        permission: 'finance.view',
        ...finance,
      },
      {
        key: 'finance_reports',
        path: '/reports',
        icon: BarChart3,
        permission: 'finance.view',
        ...finance,
      },
    ],
  },
  {
    key: 'store',
    icon: ShoppingCart,
    rules: [
      {
        key: 'store_sell',
        path: '/sell',
        icon: ScanBarcode,
        permission: 'store.sell',
        ...inventory,
      },
      {
        key: 'store_sales',
        path: '/sales',
        icon: ReceiptText,
        permission: 'store.sell',
        ...inventory,
      },
    ],
  },
  {
    key: 'stock',
    icon: Package,
    rules: [
      {
        key: 'stock_items',
        path: '/items',
        icon: Package,
        permission: 'inventory.view',
        ...inventory,
      },
      {
        key: 'stock_movements',
        path: '/movements',
        icon: History,
        permission: 'inventory.view',
        ...inventory,
      },
      {
        key: 'stock_issues',
        path: '/issues',
        icon: PackageMinus,
        permission: 'inventory.view',
        ...inventory,
      },
      {
        key: 'stock_adjustments',
        path: '/adjustments',
        icon: ClipboardCheck,
        permission: 'inventory.view',
        ...inventory,
      },
      {
        key: 'stock_reports',
        path: '/reports',
        icon: BarChart3,
        permission: 'inventory.view',
        ...inventory,
      },
      {
        key: 'stock_setup',
        path: '/setup',
        icon: SlidersHorizontal,
        permission: 'inventory.view',
        ...inventory,
      },
    ],
  },
  {
    key: 'purchasing',
    icon: ShoppingBag,
    rules: [
      {
        key: 'requisitions',
        path: '/requisitions',
        icon: ClipboardList,
        permission: 'procurement.view',
        ...inventory,
      },
      {
        key: 'quotations',
        path: '/quotations',
        icon: Scale,
        permission: 'procurement.view',
        ...inventory,
      },
      {
        key: 'purchase_orders',
        path: '/orders',
        icon: FileCheck,
        permission: 'procurement.view',
        ...inventory,
      },
      {
        key: 'deliveries',
        path: '/deliveries',
        icon: PackageCheck,
        permission: 'procurement.view',
        ...inventory,
      },
      {
        key: 'supplier_invoices',
        path: '/invoices',
        icon: ReceiptText,
        permission: 'procurement.view',
        ...inventory,
      },
      {
        key: 'suppliers',
        path: '/suppliers',
        icon: Truck,
        permission: 'procurement.view',
        ...inventory,
      },
      {
        key: 'inventory_approvals',
        path: '/purchasing',
        icon: ShoppingBag,
        permission: 'procurement.approve',
        slugs: ['admin', 'leadership'],
      },
    ],
  },
  {
    key: 'hr_people',
    icon: UsersRound,
    rules: [
      {
        key: 'hr_employees',
        path: '/employees',
        icon: UsersRound,
        permission: 'employees.view',
        ...hr,
      },
      {
        key: 'hr_duties',
        path: '/duties',
        icon: ListChecks,
        permission: 'employees.view',
        ...hr,
      },
    ],
  },
  {
    key: 'hr_time',
    icon: Fingerprint,
    rules: [
      {
        key: 'hr_attendance',
        path: '/attendance',
        icon: CalendarDays,
        permission: 'staff_attendance.view',
        ...hr,
      },
      {
        key: 'hr_corrections',
        path: '/attendance/corrections',
        icon: ListRestart,
        permission: 'staff_attendance.view',
        ...hr,
      },
      {
        key: 'hr_events',
        path: '/attendance/events',
        icon: Fingerprint,
        permission: 'staff_attendance.view',
        ...hr,
      },
      {
        key: 'hr_leave',
        path: '/leave',
        icon: Plane,
        permission: 'staff_leave.decide',
        ...hr,
      },
    ],
  },
  {
    key: 'hr_pay',
    icon: Banknote,
    rules: [
      {
        key: 'hr_payroll',
        path: '/payroll',
        icon: Banknote,
        permission: 'payroll.prepare',
        ...hr,
      },
      {
        key: 'hr_salary_setup',
        path: '/salary-setup',
        icon: SlidersHorizontal,
        permission: 'salaries.view',
        ...hr,
      },
      {
        key: 'hr_rules',
        path: '/rules',
        icon: Scale,
        permission: 'staff_attendance.view',
        ...hr,
      },
      {
        key: 'payroll_approvals',
        path: '/payroll',
        icon: Banknote,
        permission: 'payroll.approve',
        slugs: ['admin', 'leadership'],
      },
      {
        key: 'finance_salaries',
        path: '/salaries',
        icon: Banknote,
        permission: 'payroll.disburse',
        ...finance,
      },
    ],
  },
  {
    key: 'teaching',
    icon: CalendarClock,
    rules: [
      {
        key: 'academics',
        path: '/academics',
        icon: Gauge,
        permission: 'academics.view',
        anywhere: true,
        ...admin,
      },
      {
        key: 'timetables',
        path: '/timetables',
        icon: Table2,
        permission: 'timetables.manage',
        anywhere: true,
        ...admin,
      },
      {
        key: 'routines',
        path: '/routines',
        icon: CalendarClock,
        permission: 'timetables.view',
        ...teaching,
      },
      {
        key: 'substitutes',
        path: '/substitutes',
        icon: UserRoundCheck,
        permission: 'cover.assign',
        anywhere: true,
        ...admin,
      },
      {
        key: 'syllabus',
        path: '/syllabus',
        icon: BookOpenCheck,
        permission: 'curriculum.view',
        ...teaching,
      },
      {
        key: 'planning',
        path: '/planning',
        icon: NotebookPen,
        permission: 'planning.view',
        ...teaching,
      },
      {
        key: 'periods',
        path: '/periods',
        icon: Timer,
        permission: 'timetables.manage',
        ...admin,
      },
    ],
  },
  {
    key: 'institution',
    icon: Building2,
    rules: [
      {
        key: 'profile',
        path: '/institution',
        icon: Building2,
        permission: 'settings.view',
        ...admin,
      },
      { key: 'branding', path: '/branding', icon: Palette, permission: 'settings.view', ...admin },
      {
        key: 'preferences',
        path: '/preferences',
        icon: SlidersHorizontal,
        permission: 'settings.view',
        ...admin,
      },
      { key: 'campuses', path: '/campuses', icon: MapPin, permission: 'settings.view', ...admin },
    ],
  },
  {
    key: 'academics',
    icon: GraduationCap,
    rules: [
      { key: 'setup', path: '/setup', icon: ListChecks, permission: 'academics.view', ...admin },
      { key: 'years', path: '/years', icon: CalendarRange, permission: 'academics.view', ...admin },
      { key: 'shifts', path: '/shifts', icon: Clock, permission: 'academics.view', ...admin },
      {
        key: 'classes',
        path: '/classes',
        icon: Armchair,
        permission: 'academics.view',
        anywhere: true,
        ...admin,
      },
      {
        key: 'subjects',
        path: '/subjects',
        icon: BookOpen,
        permission: 'academics.view',
        anywhere: true,
        ...admin,
      },
      { key: 'rooms', path: '/rooms', icon: DoorOpen, permission: 'academics.view', ...admin },
      {
        key: 'calendar',
        path: '/calendar',
        icon: CalendarDays,
        permission: 'calendar.view',
        ...admin,
      },
    ],
  },
  {
    key: 'people',
    icon: UsersRound,
    rules: [
      { key: 'people', path: '/people', icon: UsersRound, permission: 'members.view', ...admin },
      { key: 'roles', path: '/roles', icon: ShieldCheck, permission: 'members.view', ...admin },
      { key: 'access', path: '/access', icon: KeyRound, permission: 'members.view', ...admin },
    ],
  },
  {
    key: 'policies',
    icon: Scale,
    rules: [
      { key: 'policies', path: '/policies', icon: Scale, permission: 'policies.view', ...admin },
    ],
  },
  {
    key: 'imports',
    icon: FileUp,
    rules: [
      { key: 'imports', path: '/imports', icon: FileUp, permission: 'imports.manage', ...admin },
    ],
  },
  {
    key: 'activity',
    icon: History,
    rules: [
      { key: 'activity', path: '/activity', icon: History, permission: 'audit.view', ...admin },
    ],
  },
  // Everybody who works here, wherever they work. The API answers only about the person asking.
  // Everybody in these three workspaces may look at insights, or writes questions. A family never
  // finds anything here: a report reaches a guardian as a page about the child.
  {
    key: 'ai',
    icon: Bot,
    rules: [
      { key: 'ai', path: '/ai', icon: Bot, permission: 'ai.insights', ...guidance },
      {
        key: 'ai',
        path: '/ai',
        icon: Bot,
        permission: 'ai.questions',
        slugs: ['examinations'],
        anywhere: true,
      },
      {
        key: 'ai_questions',
        path: '/ai/questions',
        icon: FileQuestion,
        permission: 'ai.questions',
        slugs: ['teacher', 'examinations'],
        anywhere: true,
      },
      {
        key: 'ai_lessons',
        path: '/ai/lesson-plans',
        icon: BookOpen,
        permission: 'ai.lessons',
        ...teacher,
      },
      {
        key: 'ai_insights',
        path: '/ai/insights',
        icon: ChartNoAxesCombined,
        permission: 'ai.insights',
        ...guidance,
      },
      {
        key: 'ai_support',
        path: '/ai/support',
        icon: HeartHandshake,
        permission: 'ai.support',
        ...guidance,
      },
      {
        key: 'ai_reports',
        path: '/ai/reports',
        icon: MailOpen,
        permission: 'ai.reports',
        ...guidance,
      },
      {
        key: 'ai_assistant',
        path: '/ai/assistant',
        icon: MessagesSquare,
        permission: 'ai.assistant',
        slugs: ['leadership'],
        anywhere: true,
      },
      { key: 'ai_drafts', path: '/ai/drafts', icon: Inbox, permission: 'ai.insights', ...guidance },
      {
        key: 'ai_drafts',
        path: '/ai/drafts',
        icon: Inbox,
        permission: 'ai.questions',
        slugs: ['examinations'],
        anywhere: true,
      },
      {
        key: 'ai_history',
        path: '/ai/history',
        icon: History,
        permission: 'ai.insights',
        ...guidance,
      },
      {
        key: 'ai_history',
        path: '/ai/history',
        icon: History,
        permission: 'ai.questions',
        slugs: ['examinations'],
        anywhere: true,
      },
      { key: 'ai_usage', path: '/ai/usage', icon: Gauge, permission: 'ai.insights', ...guidance },
      {
        key: 'ai_usage',
        path: '/ai/usage',
        icon: Gauge,
        permission: 'ai.questions',
        slugs: ['examinations'],
        anywhere: true,
      },
      {
        key: 'ai_usage',
        path: '/ai/usage',
        icon: Gauge,
        permission: 'ai.configure',
        slugs: ['admin'],
      },
    ],
  },
  {
    key: 'assets',
    icon: Armchair,
    rules: [
      { key: 'assets', path: '/assets', icon: Gauge, permission: 'assets.view', ...assets },
      {
        key: 'asset_register',
        path: '/assets/register',
        icon: Armchair,
        permission: 'assets.view',
        ...assets,
      },
      {
        key: 'asset_registration',
        path: '/assets/registration',
        icon: PackageCheck,
        permission: 'assets.manage',
        ...assets,
      },
      {
        key: 'asset_maintenance',
        path: '/assets/maintenance',
        icon: Wrench,
        permission: 'assets.view',
        ...assets,
      },
      {
        key: 'asset_verifications',
        path: '/assets/verifications',
        icon: ClipboardCheck,
        permission: 'assets.view',
        ...assets,
      },
      {
        key: 'asset_disposals',
        path: '/assets/disposals',
        icon: PackageMinus,
        permission: 'assets.view',
        ...assets,
      },
      {
        key: 'asset_history',
        path: '/assets/history',
        icon: History,
        permission: 'assets.view',
        ...assets,
      },
      {
        key: 'asset_reports',
        path: '/assets/reports',
        icon: BarChart3,
        permission: 'assets.export',
        ...assets,
      },
      {
        key: 'asset_setup',
        path: '/assets/setup',
        icon: SlidersHorizontal,
        permission: 'assets.manage',
        ...assets,
      },
    ],
  },
  {
    key: 'my_work',
    icon: BriefcaseBusiness,
    rules: [
      {
        key: 'my_work',
        path: '/my-work',
        icon: BriefcaseBusiness,
        module: 'hr',
        permission: 'staff.self',
        ...ownWork,
      },
      {
        key: 'my_attendance',
        path: '/my-work/attendance',
        icon: CalendarDays,
        module: 'hr',
        permission: 'staff.self',
        ...ownWork,
      },
      {
        key: 'my_leave',
        path: '/my-work/leave',
        icon: Plane,
        module: 'hr',
        permission: 'staff.self',
        ...ownWork,
      },
      {
        key: 'my_tasks',
        path: '/my-work/tasks',
        icon: ListChecks,
        module: 'hr',
        permission: 'staff.self',
        ...ownWork,
      },
      {
        key: 'my_payslips',
        path: '/my-work/payslips',
        icon: ReceiptText,
        module: 'hr',
        permission: 'staff.self',
        ...ownWork,
      },
      {
        key: 'my_assets',
        path: '/my-work/assets',
        icon: Armchair,
        module: 'campus',
        permission: 'staff.self',
        ...ownWork,
      },
    ],
  },
  {
    key: 'platform_clients',
    icon: Building2,
    rules: [
      {
        key: 'platform_tenants',
        path: '/tenants',
        icon: Building2,
        platform: 'platform.institutions.view',
      },
      {
        key: 'platform_approvals',
        path: '/approvals',
        icon: ClipboardCheck,
        platform: 'platform.institutions.view',
      },
    ],
  },
  {
    key: 'platform_billing',
    icon: Wallet,
    rules: [
      {
        key: 'platform_subscriptions',
        path: '/subscriptions',
        icon: CalendarClock,
        platform: 'platform.billing.view',
      },
      {
        key: 'platform_invoices',
        path: '/invoices',
        icon: ReceiptText,
        platform: 'platform.billing.view',
      },
      { key: 'platform_plans', path: '/plans', icon: Package, platform: 'platform.billing.view' },
    ],
  },
  {
    key: 'platform_service',
    icon: LifeBuoy,
    rules: [
      {
        key: 'platform_tickets',
        path: '/tickets',
        icon: LifeBuoy,
        platform: 'platform.support.view',
      },
      {
        key: 'platform_operations',
        path: '/operations',
        icon: Gauge,
        platform: 'platform.operations.view',
      },
    ],
  },
  {
    key: 'platform_control',
    icon: ShieldCheck,
    rules: [
      {
        key: 'platform_operators',
        path: '/operators',
        icon: KeyRound,
        platform: 'platform.operators.view',
      },
      { key: 'platform_audit', path: '/audit', icon: History, platform: 'platform.audit.view' },
    ],
  },
];

/** What people reach for on a phone many times a day. Elsewhere it is the first group. */
const everyday: Partial<Record<WorkspaceSlug, readonly NavKey[]>> = {
  leadership: ['overview', 'approval_centre', 'communications'],
  teacher: ['overview', 'registers', 'own_classes'],
  student: ['overview', 'own_routine', 'own_homework'],
  guardian: ['overview', 'children', 'school_messages'],
  hr: ['overview', 'hr_attendance', 'hr_leave'],
  // Most of these colleagues only have a phone, and only some of them keep the register of assets.
  campus: ['overview', 'my_work', 'my_attendance'],
  platform: ['overview', 'platform_tenants', 'platform_tickets'],
};

export const isEveryday = (workspace: WorkspaceDefinition, group: NavGroupKey, key: NavKey) =>
  everyday[workspace.slug]?.includes(key) ?? group === 'main';

/** What a school has open. Left out, every module counts as open. */
type Modules = Pick<Institution, 'enabledWorkspaces'>;

/** The menu, limited to pages that exist in this workspace and that this person may open. */
export function navGroupsFor(
  workspace: WorkspaceDefinition,
  session: Session,
  institution?: Modules,
): NavGroup[] {
  const shows = ({ permission, platform, anywhere, slugs, module }: NavRule) =>
    // The platform workspace is not part of a school, so school pages never appear in it.
    (workspace.slug !== 'platform' || !permission) &&
    (!platform || (workspace.slug === 'platform' && canOnPlatform(session, platform))) &&
    (!permission || (anywhere ? can : canEverywhere)(session, permission)) &&
    (!slugs || slugs.includes(workspace.slug)) &&
    hasModule(institution, module);
  return groups
    .map(({ key, icon, rules }) => ({
      key,
      icon,
      items: rules.filter(shows).map((rule) => ({
        key: rule.key,
        icon: rule.icon,
        href: `/${workspace.slug}${rule.path}`,
      })),
    }))
    .filter(({ items }) => items.length > 0);
}

export const navItemsFor = (
  workspace: WorkspaceDefinition,
  session: Session,
  institution?: Modules,
): NavItem[] => navGroupsFor(workspace, session, institution).flatMap(({ items }) => items);

/** Finds the page a notification is about, in another of the person's workspaces if need be. */
export function pathForTarget(
  target: AppNotification['target'],
  current: WorkspaceDefinition,
  own: readonly WorkspaceDefinition[],
  session: Session,
): string {
  for (const workspace of [current, ...own]) {
    const item = navItemsFor(workspace, session).find(({ key }) => key === target);
    if (item) return item.href;
  }
  return `/${current.slug}`;
}

/** The part of a student's own pages that a kind of notification is about. */
const familyPart: Partial<Record<AppNotification['kind'], string>> = {
  attendance: '/attendance',
  examination: '/results',
  finance: '/fees',
};

/**
 * Where a notification leads. A family goes straight to the attendance, the result or the fees, and a
 * guardian to the child it is about. The page asks the API again who may read it.
 */
export function pathForNotification(
  item: Pick<AppNotification, 'kind' | 'target' | 'studentId'>,
  current: WorkspaceDefinition,
  own: readonly WorkspaceDefinition[],
  session: Session,
): string {
  const part = familyPart[item.kind];
  const has = (slug: WorkspaceSlug) => own.some((workspace) => workspace.slug === slug);
  if (part && item.target === 'record' && has('student')) return `/student${part}`;
  if (part && item.target === 'children' && item.studentId && has('guardian')) {
    return `/guardian/children/${item.studentId}${part}`;
  }
  const path = pathForTarget(item.target, current, own, session);
  // The requests of guardians have no menu entry of their own. They lie under the links.
  return item.kind === 'guardian_request' && item.target === 'guardian_links'
    ? `${path}/requests`
    : path;
}
