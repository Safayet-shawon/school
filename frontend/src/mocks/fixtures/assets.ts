import type {
  AssetCondition,
  AssetFinding,
  AssetMethod,
  Department,
  LocalizedText,
} from '@/api/types';
import type { AssetData, AssetVerificationRow } from '../data/asset-types';
import {
  assetBy,
  custodianName,
  custodyOf,
  dispose,
  finishWork,
  freshTag,
  giveTo,
  happened,
  incident,
  lineFor,
  placeName,
  planWork,
  register,
  startWork,
  takeFrom,
} from '../data/asset-work';
import type { Doing } from '../data/finance';
import { nextDocument } from '../data/ledger';
import type { Dataset } from '../data/types';
import type { PersonKey } from './people';
import { recordId } from './structure';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const taka = (amount: number) => amount * 100;

export const noAssets = (): AssetData => ({
  assets: {
    settings: { version: 1, tagPrefix: 'AST', verifyEveryMonths: 12 },
    tags: 0,
    categories: [],
    records: [],
    maintenance: [],
    verifications: [],
    disposals: [],
    events: [],
  },
});

type CategoryKey =
  'computer' | 'projector' | 'furniture' | 'office' | 'lab' | 'appliance' | 'other';
/** What a school starts with. It can rename, change, archive and add to all of them. */
const categories: [CategoryKey, LocalizedText, months: number | null, residualPercent: number][] = [
  ['computer', text('Computers', 'কম্পিউটার'), 60, 10],
  ['projector', text('Projectors and displays', 'প্রজেক্টর ও ডিসপ্লে'), 60, 10],
  ['furniture', text('Furniture', 'আসবাবপত্র'), 120, 5],
  ['office', text('Office equipment', 'অফিস সরঞ্জাম'), 72, 10],
  ['lab', text('Laboratory equipment', 'পরীক্ষাগার সরঞ্জাম'), 120, 10],
  ['appliance', text('Appliances', 'বৈদ্যুতিক যন্ত্রপাতি'), 96, 10],
  ['other', text('Other', 'অন্যান্য'), null, 0],
];

interface Seed {
  key: string;
  category: CategoryKey;
  name: LocalizedText;
  department: Department;
  /** The last part of the ID of a room, or null for a place that is no room. */
  room: string | null;
  campus?: string;
  place?: string;
  on: string;
  cost: number | null;
  method?: Exclude<AssetMethod, 'procurement'>;
  maker?: [manufacturer: string, model: string, serial: string];
  condition?: AssetCondition;
  warranty?: string;
  note?: string;
}

const desktop = (number: number): Seed => ({
  key: `desktop-${number}`,
  category: 'computer',
  name: text(`Desktop computer ${number}`, `ডেস্কটপ কম্পিউটার ${number.toLocaleString('bn-BD')}`),
  department: 'ict',
  room: 'com-lab',
  place: `Desk ${number}`,
  on: '2024-02-11',
  cost: 58_500,
  maker: ['Demo Computers', 'DC-450', `DC450-24${String(number).padStart(4, '0')}`],
  warranty: '2027-02-10',
});

const rajarbag: Seed[] = [
  ...[1, 2, 3, 4, 5, 6].map(desktop),
  {
    key: 'projector-hall',
    category: 'projector',
    name: text('Hall projector', 'মিলনায়তনের প্রজেক্টর'),
    department: 'administration',
    room: 'hall',
    on: '2023-07-20',
    cost: 92_000,
    maker: ['Demo Vision', 'DV-5000', 'DV5-77120'],
  },
  {
    key: 'projector-304',
    category: 'projector',
    name: text('Classroom projector', 'শ্রেণিকক্ষের প্রজেক্টর'),
    department: 'academic',
    room: '304',
    on: '2024-08-05',
    cost: 61_400,
    maker: ['Demo Vision', 'DV-3200', 'DV3-20418'],
    warranty: '2026-08-04',
  },
  {
    key: 'laptop-teacher',
    category: 'computer',
    name: text('Teacher laptop', 'শিক্ষকের ল্যাপটপ'),
    department: 'science',
    room: null,
    on: '2025-01-15',
    cost: 74_250,
    maker: ['Demo Computers', 'DL-14', 'DL14-90331'],
    warranty: '2027-01-14',
  },
  {
    key: 'laptop-office',
    category: 'computer',
    name: text('Office laptop', 'অফিসের ল্যাপটপ'),
    department: 'administration',
    room: null,
    place: 'Administration office',
    on: '2025-06-02',
    cost: 71_900,
    maker: ['Demo Computers', 'DL-14', 'DL14-90587'],
    warranty: '2027-06-01',
  },
  {
    key: 'copier',
    category: 'office',
    name: text('Photocopier', 'ফটোকপি মেশিন'),
    department: 'administration',
    room: null,
    place: 'Administration office',
    on: '2022-03-14',
    cost: 185_000,
    maker: ['Demo Office', 'DO-7030', 'DO70-5521'],
    condition: 'fair',
  },
  {
    key: 'printer',
    category: 'office',
    name: text('Laser printer', 'লেজার প্রিন্টার'),
    department: 'examinations',
    room: null,
    place: 'Examination office',
    on: '2019-09-01',
    cost: 24_800,
    maker: ['Demo Office', 'LP-210', 'LP21-3307'],
    condition: 'poor',
  },
  {
    key: 'generator',
    category: 'appliance',
    name: text('Standby generator', 'জেনারেটর'),
    department: 'administration',
    room: null,
    place: 'Behind the academic building',
    on: '2021-05-18',
    cost: 640_000,
    maker: ['Demo Power', 'DP-45', 'DP45-0092'],
  },
  {
    key: 'filter',
    category: 'appliance',
    name: text('Water filter', 'পানির ফিল্টার'),
    department: 'administration',
    room: null,
    place: 'Corridor, second floor',
    on: '2023-04-10',
    cost: 38_500,
  },
  {
    key: 'microscope',
    category: 'lab',
    name: text('Binocular microscope', 'বাইনোকুলার অণুবীক্ষণ যন্ত্র'),
    department: 'science',
    room: 'phy-lab',
    on: '2022-11-06',
    cost: 32_000,
    maker: ['Demo Optics', 'BM-2', 'BM2-1187'],
  },
  {
    key: 'oscilloscope',
    category: 'lab',
    name: text('Oscilloscope', 'অসিলোস্কোপ'),
    department: 'science',
    room: 'phy-lab',
    on: '2020-08-23',
    cost: null,
    method: 'government',
    maker: ['Demo Optics', 'OS-100', 'OS1-0045'],
    note: 'Received from a government programme. The papers name no price.',
  },
  {
    key: 'almirah',
    category: 'furniture',
    name: text('Steel almirah', 'স্টিলের আলমারি'),
    department: 'accounts',
    room: null,
    place: 'Accounts office',
    on: '2018-01-20',
    cost: 21_500,
  },
  {
    key: 'table',
    category: 'furniture',
    name: text('Conference table', 'সভার টেবিল'),
    department: 'administration',
    room: null,
    place: 'Meeting room',
    on: '2020-12-09',
    cost: 47_000,
  },
  {
    key: 'tablet',
    category: 'computer',
    name: text('Attendance tablet', 'হাজিরার ট্যাবলেট'),
    department: 'administration',
    room: null,
    place: 'Main gate',
    on: '2025-03-03',
    cost: 19_990,
    maker: ['Demo Computers', 'DT-8', 'DT8-4410'],
  },
  {
    key: 'sound',
    category: 'other',
    name: text('Sound system', 'সাউন্ড সিস্টেম'),
    department: 'sports',
    room: 'hall',
    on: '2024-11-28',
    cost: 55_000,
    method: 'donation',
    note: 'Given by the alumni of 1998 for the annual sports day.',
  },
  {
    key: 'monitor',
    category: 'computer',
    name: text('Old CRT monitor', 'পুরোনো সিআরটি মনিটর'),
    department: 'ict',
    room: 'com-lab',
    on: '2012-02-15',
    cost: 9_500,
    condition: 'poor',
  },
];

const shapla: Seed[] = [
  {
    key: 'laptop',
    category: 'computer',
    name: text('Head teacher laptop', 'প্রধান শিক্ষকের ল্যাপটপ'),
    department: 'administration',
    room: null,
    place: 'Head teacher office',
    on: '2024-05-06',
    cost: 66_000,
  },
  {
    key: 'bench',
    category: 'furniture',
    name: text('Reading room bench', 'পাঠকক্ষের বেঞ্চ'),
    department: 'academic',
    room: '107',
    on: '2023-01-12',
    cost: 6_800,
  },
];

const meghna: Seed[] = [
  {
    key: 'smartboard',
    category: 'projector',
    name: text('Smart board', 'স্মার্ট বোর্ড'),
    department: 'academic',
    room: '501',
    on: '2025-02-02',
    cost: 148_000,
  },
  {
    key: 'boat-engine',
    category: 'other',
    name: text('Training boat engine', 'প্রশিক্ষণ নৌকার ইঞ্জিন'),
    department: 'sports',
    room: null,
    place: 'Boat shed',
    on: '2022-10-10',
    cost: 97_300,
  },
  {
    key: 'north-freezer',
    category: 'appliance',
    name: text('Laboratory freezer', 'পরীক্ষাগারের ফ্রিজার'),
    department: 'science',
    room: null,
    campus: 'north',
    place: 'Site office',
    on: '2024-04-18',
    cost: 52_600,
  },
];

const schools: Record<string, { prefix: string; seeds: Seed[]; by: PersonKey }> = {
  rajarbag: { prefix: 'RPL', seeds: rajarbag, by: 'roksana' },
  shapla: { prefix: 'SHP', seeds: shapla, by: 'farhana' },
  meghna: { prefix: 'MGH', seeds: meghna, by: 'farhana' },
};

/**
 * What the school owned before the register began, written down by hand. Goods from the store are
 * never seeded here: they become assets only through an issue, which the journey of a demo shows.
 */
export function addAssets(data: Dataset, person: (key: PersonKey) => string) {
  const school = schools[data.institution];
  if (!school) return;
  const slug = data.institution;
  const own = (key: string) => recordId(slug, key);
  const id = (key: string) => `ast_${slug}_${key}`;
  const { assets } = data;
  assets.settings.tagPrefix = school.prefix;
  assets.categories = categories.map(([key, name, usefulLifeMonths, residualPercent]) => ({
    id: `acg_${slug}_${key}`,
    version: 1,
    name,
    usefulLifeMonths,
    residualPercent,
    status: 'active',
  }));

  const at = (day: string, time = '10:00', by: PersonKey = school.by): Doing => ({
    at: `${day}T${time}:00+06:00`,
    byId: person(by),
  });
  school.seeds.forEach((seed, index) => {
    // The register was written in two days, the older half a year before the other.
    const doing = at(index % 2 === 0 ? '2025-09-07' : '2026-03-08');
    const [manufacturer = '', model = '', serialNumber = ''] = seed.maker ?? [];
    register(
      data,
      {
        id: id(seed.key),
        tag: freshTag(data),
        name: seed.name,
        description: '',
        categoryId: `acg_${slug}_${seed.category}`,
        serialNumber,
        manufacturer,
        model,
        condition: seed.condition ?? 'good',
        department: seed.department,
        campusId: own(`campus-${seed.campus ?? 'main'}`),
        roomId: seed.room === null ? null : own(`room-${seed.room}`),
        place: seed.place ?? '',
        acquiredOn: seed.on,
        method: seed.method ?? 'earlier_purchase',
        costMinor: seed.cost === null ? null : taka(seed.cost),
        warrantyUntil: seed.warranty ?? null,
        origin: {
          batchId: id(seed.key),
          sourceId: null,
          unit: null,
          note: seed.note ?? 'Entered from the old asset book of the school.',
          ...doing,
        },
      },
      doing,
    );
  });
  if (slug === 'rajarbag') addStory(data, id, at);
}

/** One of everything that can happen, so that no page of the launch school starts out empty. */
function addStory(
  data: Dataset,
  id: (key: string) => string,
  at: (day: string, time?: string, by?: PersonKey) => Doing,
) {
  const asset = (key: string) => assetBy(data, id(key))!;
  const hand = (
    key: string,
    to: PersonKey | Department,
    kind: 'person' | 'department',
    purpose: string,
    doing: Doing,
  ) => {
    const row = asset(key);
    const custody = giveTo(
      row,
      {
        kind,
        memberId: kind === 'person' ? `mbr_${data.institution}_${to}` : null,
        department: kind === 'department' ? (to as Department) : null,
        purpose,
        expectedReturnOn: null,
      },
      doing,
    );
    happened(data, row, 'assigned', doing, { note: purpose, to: custodianName(data, custody) });
    return custody;
  };
  const confirm = (key: string, doing: Doing) => {
    custodyOf(asset(key))!.acknowledgedAt = doing.at;
    happened(data, asset(key), 'acknowledged', doing);
  };

  /* Who has what. */
  for (const number of [1, 2, 3, 4]) {
    hand(`desktop-${number}`, 'ict', 'department', 'Computer classes', at('2026-03-10'));
  }
  hand('projector-hall', 'administration', 'department', 'Events', at('2026-03-10', '11:00'));
  hand(
    'almirah',
    'accounts',
    'department',
    'Files of the accounts office',
    at('2026-03-10', '12:00'),
  );
  hand('laptop-teacher', 'delwar', 'person', 'Lessons', at('2026-03-12'));
  confirm('laptop-teacher', at('2026-03-12', '13:10', 'delwar'));
  const back = at('2026-07-05', '15:20');
  const before = takeFrom(asset('laptop-teacher'), 'Handed back before the holidays', back)!;
  happened(data, asset('laptop-teacher'), 'returned', back, {
    note: before.endNote,
    from: custodianName(data, before),
    to: placeName(data, asset('laptop-teacher')),
  });
  hand('laptop-teacher', 'nasrin', 'person', 'Lessons and marks', at('2026-07-12'));
  confirm('laptop-teacher', at('2026-07-12', '14:05', 'nasrin'));
  hand(
    'laptop-office',
    'roksana',
    'person',
    'Asset register',
    at('2026-11-12', '09:30', 'farhana'),
  );
  hand('tablet', 'roksana', 'person', 'Attendance at the gate', at('2026-04-02'));

  /* A check that is over, and one that is running. */
  check(
    data,
    'Computer laboratory',
    'com-lab',
    at('2026-06-14'),
    'found',
    at('2026-06-14', '12:30'),
  );
  check(data, 'Physics laboratory', 'phy-lab', at('2026-11-16'), null);

  /* Work that is done, that runs, that is due and that is late. */
  const service = planWork(
    data,
    {
      assetId: id('generator'),
      kind: 'preventive',
      description: 'Oil, filter and test under load',
      dueOn: '2026-05-10',
      provider: 'Demo Power Service',
      repeatMonths: 6,
      estimatedCostMinor: taka(12_000),
    },
    at('2026-04-20'),
  );
  startWork(data, service, '', at('2026-05-10'));
  finishWork(
    data,
    service,
    {
      completedOn: '2026-05-10',
      result: 'Oil and filter changed, runs well',
      condition: 'good',
      costMinor: taka(11_650),
    },
    at('2026-05-10', '16:00'),
  );
  planWork(
    data,
    {
      assetId: id('projector-hall'),
      kind: 'inspection',
      description: 'Lamp hours and ceiling mount',
      dueOn: '2026-11-25',
      provider: '',
      repeatMonths: null,
      estimatedCostMinor: null,
    },
    at('2026-10-28'),
  );
  const repair = planWork(
    data,
    {
      assetId: id('copier'),
      kind: 'repair',
      description: 'Paper jams in the second tray',
      dueOn: null,
      provider: 'Demo Office Service',
      repeatMonths: null,
      estimatedCostMinor: taka(6_500),
    },
    at('2026-11-10'),
  );
  startWork(data, repair, '', at('2026-11-15'));

  /* What went wrong. */
  incident(
    data,
    asset('filter'),
    { kind: 'damage', happenedOn: '2026-11-09', description: 'The tap is broken and leaks.' },
    at('2026-11-09', '12:00'),
  );
  incident(
    data,
    asset('tablet'),
    { kind: 'loss', happenedOn: '2026-10-20', description: 'Not found after the night shift.' },
    at('2026-10-21', '08:40'),
  );

  /* One that left, and one that waits for a decision. */
  const ask = (key: string, reason: string, support: string, doing: Doing) => {
    const row = {
      ...nextDocument(data, 'ADS', doing.at),
      version: 1,
      assetId: id(key),
      method: 'scrap' as const,
      status: 'requested' as const,
      reason,
      support,
      requestedAt: doing.at,
      requestedById: doing.byId,
      decidedAt: null,
      decidedById: null,
      decisionNote: '',
      closedAt: null,
      closedById: null,
      closingNote: '',
    };
    data.assets.disposals.push(row);
    happened(data, asset(key), 'disposal_requested', doing, { note: `${row.number}: ${reason}` });
    return data.assets.disposals.at(-1)!;
  };
  const old = ask('monitor', 'No longer used and not worth repairing', '', at('2026-08-02'));
  const decided = at('2026-08-04', '11:15', 'mahbub');
  happened(data, asset('monitor'), 'disposal_approved', decided, { note: `${old.number}: Agreed` });
  const gone = at('2026-08-10', '14:00');
  Object.assign(old, {
    version: 3,
    status: 'completed',
    decidedAt: decided.at,
    decidedById: decided.byId,
    decisionNote: 'Agreed',
    closedAt: gone.at,
    closedById: gone.byId,
    closingNote: 'Handed to a licensed recycler',
  });
  dispose(data, asset('monitor'), `${old.number}: ${old.closingNote}`, gone);
  ask(
    'printer',
    'The drum is worn out, and parts are no longer sold',
    'Written statement of the service shop, file 14',
    at('2026-11-14', '10:20'),
  );
}

function check(
  data: Dataset,
  title: string,
  room: string,
  begun: Doing,
  finding: AssetFinding | null,
  finished?: Doing,
) {
  const roomId = recordId(data.institution, `room-${room}`);
  const rows = data.assets.records.filter((row) => row.roomId === roomId && !row.disposedAt);
  const row: AssetVerificationRow = {
    ...nextDocument(data, 'AVR', begun.at),
    version: 1,
    title,
    status: finished ? 'closed' : 'open',
    campusId: recordId(data.institution, 'campus-main'),
    roomId,
    department: null,
    categoryId: null,
    startedAt: begun.at,
    startedById: begun.byId,
    finishedAt: finished?.at ?? null,
    closedAt: finished?.at ?? null,
    cancelReason: '',
    lines: rows.map((item) => ({
      ...lineFor(data, item),
      finding,
      checkedAt: finding && begun.at,
      checkedById: finding && begun.byId,
    })),
  };
  data.assets.verifications.push(row);
  if (!finished) return;
  for (const item of rows) {
    item.lastVerifiedOn = finished.at.slice(0, 10);
    happened(data, item, 'verified', finished, { note: `${row.number}: ${title}` });
  }
}
