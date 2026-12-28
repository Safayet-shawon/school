'use client';

import { IdCard, Printer, RefreshCw, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type { AdmitCardEntry, AdmitCardList, ExamSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { ExamBadge } from '@/shared/examinations/badges';
import { useAdmitCards, useExam } from '@/shared/examinations/queries';
import { cardKeys, cardQueryOf } from '@/shared/examinations/query';
import { StepButton } from '@/shared/examinations/step-button';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { AdmitCardPrint } from './admit-card-print';
import { ExamChoice } from './exam-choice';

const states = ['waiting', 'issued', 'review', 'restricted', 'outdated'] as const;

export function AdmitCardsPage() {
  const t = useTranslations('Examinations.cards');
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('about')} />
      </div>
      <ExamChoice>{(exam, today) => <Cards key={exam.id} exam={exam} today={today} />}</ExamChoice>
    </>
  );
}

/** Reads every page of one state, because a class has more students than one page shows. */
async function everyEntry(examId: string, state: 'waiting' | 'issued', sectionId?: string) {
  const found: AdmitCardEntry[] = [];
  let first: AdmitCardList | undefined;
  for (let page = 1; ; page += 1) {
    const list = await examinationService.admitCards(examId, {
      state,
      page,
      pageSize: 100,
      ...(sectionId ? { sectionId } : {}),
    });
    first ??= list;
    found.push(...list.items);
    if (list.items.length === 0 || found.length >= list.pageInfo.total) break;
  }
  return { ...first, items: found };
}

function Cards({ exam, today }: { exam: ExamSummary; today: string }) {
  const t = useTranslations('Examinations.cards');
  const words = useTranslations('Examinations');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const refusal = useRefusal('Examinations.errors');
  const list = useUrlList(cardKeys);
  const query = useAdmitCards(exam.id, cardQueryOf(list.query));
  const detail = useExam(exam.id).data;
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [printing, setPrinting] = useState<AdmitCardList | null>(null);
  const sectionId = list.values.sectionId;
  const prepare = useChange(() => everyEntry(exam.id, 'issued', sectionId));

  if (printing) {
    return <AdmitCardPrint list={printing} today={today} onClose={() => setPrinting(null)} />;
  }

  const free = (row: AdmitCardEntry) => row.card === null && row.blocked === null;
  const issue = async (studentIds: readonly string[], submissionKey: string) => {
    // One request holds as many as a hall. More than that go in turns, each with its own key.
    let last: AdmitCardList | undefined;
    for (let at = 0; at < studentIds.length; at += 300) {
      last = await examinationService.issueCards(exam.id, {
        submissionKey: at === 0 ? submissionKey : `${submissionKey}-${at}`,
        studentIds: studentIds.slice(at, at + 300),
      });
    }
    return last;
  };
  const columns = (mayIssue: boolean): Column<AdmitCardEntry>[] => [
    {
      key: 'student',
      header: t('student'),
      role: 'lead',
      cell: (row) => {
        const name = localized(row.student.name);
        const below = `${localized(row.section.name)} · ${t('roll', {
          roll: format.number(row.student.roll),
        })} · ${row.student.institutionalId}`;
        return mayIssue && free(row) ? (
          <Checkbox
            label={<span className="font-semibold">{name}</span>}
            hint={below}
            checked={chosen.includes(row.student.id)}
            onCheckedChange={(checked) =>
              setChosen((now) =>
                checked ? [...now, row.student.id] : now.filter((id) => id !== row.student.id),
              )
            }
          />
        ) : (
          <>
            <span className="block font-semibold">{name}</span>
            <span className="block text-label text-ink-secondary">{below}</span>
          </>
        );
      },
    },
    {
      key: 'clearance',
      header: t('clearance'),
      cell: (row) => (
        <>
          <ExamBadge kind="clearance" value={row.clearance} />
          {row.clearance === 'review_required' || row.clearance === 'decision_pending' ? (
            <span className="mt-1 block max-w-64 text-caption text-ink-secondary">
              {t('reviewIsNoBlock')}
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: 'card',
      header: t('card'),
      cell: (row) =>
        row.card ? (
          <>
            <span className="block font-semibold tabular-nums">{row.card.number}</span>
            <span className="block text-label text-ink-secondary">
              {t('issuedAt', {
                number: format.number(row.card.issue),
                at: moment(row.card.issuedAt),
              })}
            </span>
            {row.outdated ? <Badge tone="warning">{t('outdated')}</Badge> : null}
          </>
        ) : (
          <span className="text-ink-secondary">
            {row.blocked ? t(`blocked.${row.blocked}`) : t('notIssued')}
          </span>
        ),
    },
    {
      key: 'action',
      header: t('action'),
      role: 'action',
      align: 'end',
      cell: (row) =>
        mayIssue && row.card && row.blocked === null ? (
          <StepButton
            label={t('reissue')}
            about={localized(row.student.name)}
            icon={RefreshCw}
            size="sm"
            variant="secondary"
            className="max-md:w-full"
            title={t('reissueTitle', { name: localized(row.student.name) })}
            description={t('reissueBody')}
            reason="required"
            facts={[row.card.id, row.card.issue]}
            done={t('reissued')}
            send={(reason, submissionKey) =>
              examinationService.reissueCard(exam.id, row.student.id, {
                submissionKey,
                issue: row.card!.issue,
                reason,
              })
            }
          />
        ) : null,
    },
  ];
  const nameOf = (id: string) => {
    const found = detail?.names.find((row) => row.id === id);
    return found ? localized(found.name) : id;
  };
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
        filters={[
          {
            key: 'state',
            label: t('stateLabel'),
            all: t('everybody'),
            options: states.map((value) => ({
              value,
              label: query.data
                ? `${t(`state.${value}`)} (${format.number(query.data.counts[value])})`
                : t(`state.${value}`),
            })),
          },
          {
            key: 'sectionId',
            label: words('section'),
            all: words('allSections'),
            options: (detail?.config.sectionIds ?? []).map((id) => ({
              value: id,
              label: nameOf(id),
            })),
          },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) => (
          <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
            <div className="grid gap-3 border-b border-line px-4 py-4 md:px-6">
              <p className="font-semibold">
                {t('progress', {
                  issued: format.number(data.counts.issued),
                  all: format.number(data.counts.students),
                })}
              </p>
              {data.counts.outdated > 0 ? (
                <Alert tone="warning" title={t('outdatedTitle', { count: data.counts.outdated })}>
                  {t('outdatedBody')}
                </Alert>
              ) : null}
              <div className="flex flex-wrap gap-2 max-sm:[&>*]:w-full">
                {data.mayIssue && chosen.length > 0 ? (
                  <StepButton
                    label={t('issueChosen', { count: chosen.length })}
                    icon={IdCard}
                    title={t('issueTitle')}
                    description={t('issueBody', { count: chosen.length })}
                    facts={['some', chosen]}
                    done={t('issued')}
                    onDone={() => setChosen([])}
                    send={(_, submissionKey) => issue(chosen, submissionKey)}
                  />
                ) : null}
                {data.mayIssue && chosen.length === 0 && data.counts.waiting > 0 ? (
                  <StepButton
                    label={t(sectionId ? 'issueSection' : 'issueAll')}
                    icon={Send}
                    title={t('issueTitle')}
                    description={t('issueAllBody')}
                    facts={['all', sectionId, data.counts]}
                    done={t('issued')}
                    send={async (_, submissionKey) => {
                      const { items } = await everyEntry(exam.id, 'waiting', sectionId);
                      return issue(
                        items.map(({ student }) => student.id),
                        submissionKey,
                      );
                    }}
                  />
                ) : null}
                {data.counts.issued > 0 ? (
                  <Button
                    variant="secondary"
                    loading={prepare.isPending}
                    onClick={() =>
                      prepare.mutate(undefined, {
                        onSuccess: ({ items }) => setPrinting({ ...data, items }),
                        onError: (error) => toast.error(refusal(error) ?? ''),
                      })
                    }
                  >
                    <Printer aria-hidden />
                    {t(sectionId ? 'printSection' : 'printAll')}
                  </Button>
                ) : null}
              </div>
            </div>
            {data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={IdCard}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <DataTable
                caption={t('title')}
                columns={columns(data.mayIssue)}
                rows={data.items}
                getKey={(row) => row.student.id}
              />
            )}
            <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
          </div>
        )}
      </QueryView>
    </Card>
  );
}
