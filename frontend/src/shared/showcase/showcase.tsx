'use client';

import {
  Bell,
  CircleCheck,
  CircleX,
  Clock,
  EllipsisVertical,
  InboxIcon,
  Pencil,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Avatar } from '@/design-system/components/avatar';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox, RadioCards, Switch } from '@/design-system/components/choice';
import { Disclosure } from '@/design-system/components/collapsible';
import { DataTable } from '@/design-system/components/data-table';
import { Field } from '@/design-system/components/field';
import {
  DateInput,
  Input,
  PasswordInput,
  SearchInput,
  Textarea,
} from '@/design-system/components/input';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Tooltip,
} from '@/design-system/components/menu';
import { ConfirmDialog, Dialog, Drawer } from '@/design-system/components/overlay';
import { Pagination } from '@/design-system/components/pagination';
import { Select } from '@/design-system/components/select';
import { Alert, Skeleton, SkeletonRows, StateMessage } from '@/design-system/components/states';
import {
  Segmented,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { Text } from '@/design-system/components/typography';

/** Internal review page, so its text is in English only. */
export function Showcase() {
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-10 md:px-8">
      <Text as="h1" variant="display">
        Meridian components
      </Text>
      <Text variant="lead" tone="secondary" className="mt-2 max-w-2xl">
        Every building block, drawn with the colours of the school you are viewing. Development
        only.
      </Text>
      <div className="mt-10 grid gap-12">
        <Section title="Colour">
          <Colours />
        </Section>
        <Section title="Typography">
          <TypeScale />
        </Section>
        <Section title="Buttons">
          <Buttons />
        </Section>
        <Section title="Form controls">
          <Forms />
        </Section>
        <Section title="Status and feedback">
          <Feedback />
        </Section>
        <Section title="Navigation and data">
          <Data />
        </Section>
        <Section title="Overlays">
          <Overlays />
        </Section>
        <Section title="Empty, error and loading">
          <States />
        </Section>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="grid gap-4 border-t border-line pt-6 lg:grid-cols-[12rem_minmax(0,1fr)]"
    >
      <h2 className="text-heading font-semibold">{title}</h2>
      <div className="grid min-w-0 gap-6">{children}</div>
    </section>
  );
}

const swatches = [
  ['Primary', 'bg-primary'],
  ['Signature', 'bg-signature'],
  ['Secondary', 'bg-secondary'],
  ['Sun', 'bg-sun'],
  ['Canvas', 'bg-canvas'],
  ['Surface', 'bg-surface'],
  ['Sunken', 'bg-sunken'],
  ['Line', 'bg-line'],
  ['Ink', 'bg-ink'],
  ['Success', 'bg-success'],
  ['Warning', 'bg-warning'],
  ['Danger', 'bg-danger'],
] as const;

function Colours() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {swatches.map(([name, className]) => (
        <li key={name}>
          <span className={`block h-14 rounded-control border border-line ${className}`} />
          <span className="mt-1.5 block text-label">{name}</span>
        </li>
      ))}
    </ul>
  );
}

function TypeScale() {
  return (
    <div className="grid gap-4">
      {(['display', 'title', 'heading', 'lead', 'body', 'label', 'caption'] as const).map(
        (variant) => (
          <div
            key={variant}
            className="grid gap-1 md:grid-cols-[6rem_1fr_1fr] md:items-baseline md:gap-4"
          >
            <span className="text-caption text-ink-muted">{variant}</span>
            <Text variant={variant}>Every student counts</Text>
            <div lang="bn">
              <Text variant={variant}>প্রতিটি শিক্ষার্থী গুরুত্বপূর্ণ</Text>
            </div>
          </div>
        ),
      )}
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

function Buttons() {
  const [saving, setSaving] = useState(false);
  return (
    <>
      <Row>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
      </Row>
      <Row>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button disabled>Disabled</Button>
        <Button
          loading={saving}
          onClick={() => {
            setSaving(true);
            setTimeout(() => setSaving(false), 1500);
          }}
        >
          Press to load
        </Button>
        <Tooltip content="Notifications">
          <IconButton label="Notifications">
            <Bell aria-hidden />
          </IconButton>
        </Tooltip>
      </Row>
    </>
  );
}

function Forms() {
  const [search, setSearch] = useState('');
  const classes = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  const found = classes.filter((name) => name.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Field label="Student name" hint="As written on the admission form" required>
        <Input placeholder="Full name" />
      </Field>
      <Field label="Roll number" error="Enter a number from 1 to 99">
        <Input defaultValue="140" />
      </Field>
      <Field label="Shift">
        <Select
          placeholder="Choose a shift"
          options={[
            { value: 'morning', label: 'Morning', detail: '8:00 to 13:25' },
            { value: 'day', label: 'Day', detail: '12:30 to 17:30' },
            { value: 'evening', label: 'Evening (closed)', disabled: true },
          ]}
        />
      </Field>
      <Field label="Date of birth">
        <DateInput />
      </Field>
      <Field label="Password">
        <PasswordInput showLabel="Show password" hideLabel="Hide password" />
      </Field>
      <Field label="Guardian phone">
        <Input disabled value="Locked by the office" readOnly />
      </Field>
      <div className="grid gap-2">
        <SearchInput
          value={search}
          onValueChange={setSearch}
          label="Search classes"
          clearLabel="Clear search"
          placeholder="Search classes"
        />
        <p className="text-label text-ink-secondary" role="status">
          {found.join(', ') || 'No class matches'}
        </p>
      </div>
      <Field label="Remarks" optionalText="(optional)">
        <Textarea rows={3} />
      </Field>
      <div>
        <Checkbox
          label="Send a message to the guardian"
          hint="Uses the school’s SMS balance"
          defaultChecked
        />
        <Checkbox label="Some sections selected" checked="indeterminate" />
        <Switch label="Show results to guardians" defaultChecked />
      </div>
      <RadioCards
        aria-label="Attendance"
        defaultValue="present"
        options={[
          { value: 'present', label: 'Present' },
          { value: 'late', label: 'Late', hint: 'Arrived after the assembly' },
          { value: 'absent', label: 'Absent' },
        ]}
      />
    </div>
  );
}

function Feedback() {
  return (
    <>
      <Row>
        <Badge>Draft</Badge>
        <Badge tone="info" icon={Clock}>
          Waiting
        </Badge>
        <Badge tone="success" icon={CircleCheck}>
          Approved
        </Badge>
        <Badge tone="warning">Due today</Badge>
        <Badge tone="danger" icon={CircleX}>
          Declined
        </Badge>
      </Row>
      <div className="grid gap-3 md:grid-cols-2">
        <Alert tone="info" title="Results open on 14 December" />
        <Alert tone="success" title="Marks saved">
          32 of 32 students entered.
        </Alert>
        <Alert tone="warning" title="4 marks are missing">
          You can still save and finish later.
        </Alert>
        <Alert tone="danger" title="Marks were not saved">
          Check your connection and try again.
        </Alert>
      </div>
      <Row>
        <Button variant="secondary" onClick={() => toast.success('Notice published')}>
          Success message
        </Button>
        <Button variant="secondary" onClick={() => toast.error('Notice was not published')}>
          Error message
        </Button>
      </Row>
    </>
  );
}

const students = [
  { roll: 1, name: 'Ayesha Siddiqua', section: 'A', attendance: 96.4 },
  { roll: 2, name: 'Tahmid Rahman', section: 'B', attendance: 91.2 },
  { roll: 3, name: 'Priya Das', section: 'A', attendance: 98.1 },
  { roll: 4, name: 'Sabbir Hossain', section: 'C', attendance: 88.7 },
  { roll: 5, name: 'Nusrat Jahan', section: 'B', attendance: 94.9 },
];

function Data() {
  const [page, setPage] = useState(1);
  const [view, setView] = useState<'week' | 'month'>('week');
  return (
    <>
      <Tabs defaultValue="routine">
        <TabsList aria-label="Class details">
          <TabsTrigger value="routine">Routine</TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
        </TabsList>
        <TabsContent value="routine" className="py-4">
          First period starts at 8:15.
        </TabsContent>
        <TabsContent value="students" className="py-4">
          42 students in this section.
        </TabsContent>
      </Tabs>
      <Row>
        <Segmented
          label="Range"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
        />
      </Row>
      <Card aria-label="Students">
        <CardHeader title="Students" description="Fictional records" />
        <DataTable
          caption="Students"
          rows={students.slice((page - 1) * 3, page * 3)}
          getKey={(row) => row.roll}
          columns={[
            {
              key: 'name',
              header: 'Name',
              role: 'lead',
              cell: (row) => (
                <span className="flex items-center gap-3 font-medium">
                  <Avatar name={row.name} size="sm" />
                  {row.name}
                </span>
              ),
            },
            { key: 'section', header: 'Section', cell: (row) => row.section },
            {
              key: 'attendance',
              header: 'Attendance',
              align: 'end',
              cell: (row) => `${row.attendance}%`,
            },
          ]}
        />
        <Pagination
          page={page}
          pageSize={3}
          total={students.length}
          onPageChange={setPage}
          summary={(from, to, total) => `${from} to ${to} of ${total}`}
          labels={{ nav: 'Pages', previous: 'Previous', next: 'Next' }}
          className="border-t border-line px-4 py-3 md:px-6"
        />
      </Card>
      <Disclosure title="How is attendance counted?" className="border-y border-line">
        <p className="pb-4 text-ink-secondary">
          Students marked late count as present for the day.
        </p>
      </Disclosure>
    </>
  );
}

function Overlays() {
  const [open, setOpen] = useState<'dialog' | 'drawer' | 'confirm' | null>(null);
  const bind = (name: typeof open) => ({
    open: open === name,
    onOpenChange: (next: boolean) => setOpen(next ? name : null),
  });
  return (
    <Row>
      <Button variant="secondary" onClick={() => setOpen('dialog')}>
        Open dialog
      </Button>
      <Button variant="secondary" onClick={() => setOpen('drawer')}>
        Open drawer
      </Button>
      <Button variant="secondary" onClick={() => setOpen('confirm')}>
        Open confirmation
      </Button>
      <Menu>
        <MenuTrigger asChild>
          <IconButton label="More options" variant="secondary">
            <EllipsisVertical aria-hidden />
          </IconButton>
        </MenuTrigger>
        <MenuContent align="start">
          <MenuItem icon={Pencil}>Edit</MenuItem>
          <MenuSeparator />
          <MenuItem icon={Trash2} tone="danger">
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
      <Dialog
        {...bind('dialog')}
        title="Add a section"
        description="Class 9, day shift"
        closeLabel="Close"
        footer={<Button onClick={() => setOpen(null)}>Add section</Button>}
      >
        <Field label="Section name">
          <Input />
        </Field>
      </Dialog>
      <Drawer {...bind('drawer')} title="Student details" closeLabel="Close">
        <p className="px-6 text-ink-secondary">A drawer keeps the list behind it in view.</p>
      </Drawer>
      <ConfirmDialog
        {...bind('confirm')}
        title="Remove this section?"
        description="Its 42 students move to “No section”."
        confirmLabel="Remove section"
        cancelLabel="Keep it"
        tone="danger"
        onConfirm={() => setOpen(null)}
      />
    </Row>
  );
}

function States() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card aria-label="Empty">
        <StateMessage
          icon={InboxIcon}
          title="No requests yet"
          description="New requests will appear here."
        />
      </Card>
      <Card aria-label="Error">
        <StateMessage
          tone="danger"
          icon={TriangleAlert}
          title="This could not be loaded"
          description="Check your internet and try again."
          action={<Button variant="secondary">Try again</Button>}
        />
      </Card>
      <Card aria-label="Loading">
        <SkeletonRows rows={2} label="Loading" />
        <div className="p-4">
          <Skeleton className="h-16" />
        </div>
      </Card>
    </div>
  );
}
