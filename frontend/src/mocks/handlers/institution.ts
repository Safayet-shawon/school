import { http, HttpResponse } from 'msw';
import type {
  InstitutionPreferences,
  InstitutionProfile,
  InstitutionSettings,
  Policy,
  PolicyKind,
  PolicyUpdate,
  Theme,
  WorkspaceId,
} from '@/api/types';
import { workspaceOfRole } from '@/platform/navigation/workspaces';
import { policyProblems } from '@/platform/policies/rules';
import { themeIssues } from '@/platform/tenancy/theme';
import { isCalendarDay } from '@/shared/calendar-day';
import { clock, today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import { currentPolicy } from '../data/policies';
import type { Dataset, PolicyRow } from '../data/types';
import { institutions } from '../fixtures/institutions';
import { fieldsProblem, open, problem, url, type Context } from '../http';
import { checkCode, checkText, type Fields } from '../rules/academics';
import { bodyOf } from '../rules/shape';
import { shapes } from '../rules/record-shapes';

const stale = () => problem(409, 'stale_record', 'Someone saved a change after you opened this');

function settingsView(data: Dataset): InstitutionSettings {
  const { theme, emblem } = institutions.find((item) => item.slug === data.institution)!;
  return { ...data.settings, defaultTheme: theme, emblem };
}

function profileProblems(profile: InstitutionProfile): Fields {
  const fields: Fields = {};
  checkText(fields, 'name', profile.name);
  checkText(fields, 'shortName', profile.shortName);
  checkText(fields, 'address', profile.address);
  checkCode(fields, 'code', profile.code);
  if (profile.eiin && !/^\d{6}$/.test(profile.eiin)) fields.eiin = 'eiin';
  if (!/^\+?[\d\s()-]{6,20}$/.test(profile.phone)) fields.phone = 'phone';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) fields.email = 'email';
  if (profile.website && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(profile.website)) {
    fields.website = 'website';
  }
  return fields;
}

function preferenceProblems(preferences: InstitutionPreferences): Fields {
  const fields: Fields = {};
  const { weekend, defaultSectionCapacity: capacity } = preferences;
  if (weekend.length > 3) fields.weekend = 'weekend';
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
    fields.defaultSectionCapacity = 'number';
  }
  return fields;
}

const workspaceIds = new Set<WorkspaceId>(Object.values(workspaceOfRole));

/** One part of the settings: how to check it and where it is kept. */
const parts = {
  profile: {
    check: (value: InstitutionProfile) => profileProblems(value),
    of: (settings: Dataset['settings']) => settings.profile as object,
    save: (settings: Dataset['settings'], value: InstitutionProfile) => {
      settings.profile = { ...settings.profile, ...value };
    },
  },
  branding: {
    check: (value: Theme) => {
      const hex = Object.entries(value).filter(([, colour]) => !/^#[0-9a-f]{6}$/i.test(colour));
      if (hex.length > 0) return Object.fromEntries(hex.map(([key]) => [key, 'colour']));
      return Object.fromEntries(themeIssues(value).map((key) => [key, 'contrast']));
    },
    of: (settings: Dataset['settings']) => settings.theme as object,
    save: (settings: Dataset['settings'], value: Theme) => {
      const { primary, signature, secondary, sun } = value;
      settings.theme = { primary, signature, secondary, sun };
    },
  },
  preferences: {
    check: (value: InstitutionPreferences) => preferenceProblems(value),
    of: (settings: Dataset['settings']) => settings.preferences as object,
    save: (settings: Dataset['settings'], value: InstitutionPreferences) => {
      settings.preferences = { ...settings.preferences, ...value };
    },
  },
};

const settingsHandler = <T extends object>(
  path: string,
  field: 'profile' | 'theme' | 'preferences',
  part: {
    check: (value: T) => Fields;
    of: (settings: Dataset['settings']) => object;
    save: (settings: Dataset['settings'], value: T) => void;
  },
) =>
  http.put(url(path), async (info) => {
    const context = await open(info, 'settings.manage');
    if (context instanceof Response) return context;
    const body = await bodyOf<Record<string, unknown> & { version: number }>(
      info.request,
      shapes[field],
    );
    const value = body[field] as T;
    return context.change((data) => {
      if (data.settings.version !== body.version) return stale();
      const fields = part.check(value);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      return saveSettings(context, data, changesBetween(data, part.of(data.settings), value), () =>
        part.save(data.settings, value),
      );
    });
  });

function saveSettings(
  context: Context,
  data: Dataset,
  changes: ReturnType<typeof changesBetween>,
  save: () => void,
) {
  if (changes.length > 0) {
    save();
    data.settings.version += 1;
    audit(data, context.session, {
      action: 'updated',
      resource: 'institution',
      resourceId: context.session.institutionId,
      resourceName: data.settings.profile.shortName,
      changes,
    });
  }
  return HttpResponse.json(settingsView(data));
}

const kinds: readonly PolicyKind[] = [
  'attendance',
  'grading',
  'discipline',
  'approvals',
  'corrections',
];

export const policyNames: Record<PolicyKind, { en: string; bn: string }> = {
  attendance: { en: 'Attendance', bn: 'উপস্থিতি' },
  grading: { en: 'Grading', bn: 'গ্রেডিং' },
  discipline: { en: 'Discipline', bn: 'শৃঙ্খলা' },
  approvals: { en: 'Approvals', bn: 'অনুমোদন' },
  corrections: { en: 'Record corrections', bn: 'রেকর্ড সংশোধন' },
};

const policyView = (data: Dataset, kind: PolicyKind): Policy => ({
  kind,
  currentRevision: currentPolicy(data, kind, today()).revision,
  revisions: data.policies[kind].map(({ savedById, ...row }) => ({
    ...row,
    savedBy: savedById ? data.people[savedById]!.name : null,
  })),
});

export const institutionHandlers = [
  http.get(url('/institution/settings'), async (info) => {
    const context = await open(info, 'settings.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(settingsView(context.read()));
  }),
  settingsHandler('/institution/profile', 'profile', parts.profile),
  settingsHandler('/institution/branding', 'theme', parts.branding),
  settingsHandler('/institution/preferences', 'preferences', parts.preferences),

  http.put(url('/institution/modules'), async (info) => {
    const context = await open(info, 'settings.manage');
    if (context instanceof Response) return context;
    const { version, enabledWorkspaces } = await bodyOf<{
      version: number;
      enabledWorkspaces: WorkspaceId[];
    }>(info.request, shapes.modules);
    return context.change((data) => {
      if (data.settings.version !== version) return stale();
      if (!enabledWorkspaces.every((id) => workspaceIds.has(id))) {
        return fieldsProblem({ enabledWorkspaces: 'unknown' });
      }
      // Without it nobody could turn anything on again.
      if (!enabledWorkspaces.includes('admin')) {
        return fieldsProblem({ enabledWorkspaces: 'required' });
      }
      const next = [...workspaceIds].filter((id) => enabledWorkspaces.includes(id));
      const changes =
        [...data.settings.enabledWorkspaces].sort().join() === [...next].sort().join()
          ? []
          : changesBetween(data, data.settings, { enabledWorkspaces: next });
      return saveSettings(context, data, changes, () => {
        data.settings.enabledWorkspaces = next;
      });
    });
  }),

  http.get(url('/policies'), async (info) => {
    const context = await open(info, 'policies.view');
    if (context instanceof Response) return context;
    const data = context.read();
    return HttpResponse.json(kinds.map((kind) => policyView(data, kind)));
  }),

  http.put(url('/policies/:policyKind'), async (info) => {
    const context = await open(info, 'policies.manage');
    if (context instanceof Response) return context;
    const kind = info.params.policyKind as PolicyKind;
    if (!kinds.includes(kind)) return problem(404, 'not_found', 'No such policy');
    const body = await bodyOf<PolicyUpdate>(info.request, shapes.policy);
    return context.change((data) => {
      const newest = data.policies[kind][0]!;
      // Somebody who only knows the counted steps must not wipe out the levels by leaving them out.
      const kept = newest.discipline?.warnings;
      const inherits = kind === 'discipline' && body.discipline && !body.discipline.warnings;
      if (inherits && kept) body.discipline = { ...body.discipline!, warnings: kept };
      const examRules = newest.grading?.examinations;
      if (kind === 'grading' && body.grading && !body.grading.examinations && examRules) {
        body.grading = { ...body.grading, examinations: examRules };
      }
      if (newest.revision !== body.expectedRevision) return stale();
      const fields = policyProblems(kind, body);
      // A rule never reaches back: what was decided under the old one stays decided.
      if (!isCalendarDay(body.effectiveFrom)) fields.effectiveFrom = 'required';
      else if (body.effectiveFrom < today()) fields.effectiveFrom = 'past';
      else if (body.effectiveFrom < newest.effectiveFrom) fields.effectiveFrom = 'before_newest';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: PolicyRow = {
        revision: newest.revision + 1,
        effectiveFrom: body.effectiveFrom,
        demonstration: false,
        savedById: context.session.user.id,
        savedAt: clock.now,
        note: body.note?.trim() ?? '',
        [kind]: body[kind],
      };
      data.policies[kind].unshift(row);
      audit(data, context.session, {
        action: 'updated',
        resource: 'policy',
        resourceId: kind,
        resourceName: policyNames[kind],
        changes: [
          ...changesBetween(data, newest[kind]!, body[kind]!),
          ...changesBetween(data, newest, { effectiveFrom: row.effectiveFrom }),
        ],
        reason: row.note,
      });
      return HttpResponse.json(policyView(data, kind));
    });
  }),
];
