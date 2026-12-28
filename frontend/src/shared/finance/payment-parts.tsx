'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { MockScenario, Payment } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { Alert } from '@/design-system/components/states';
import { useMoment } from '@/shared/records/use-moment';
import { SimulationNote } from './parts';

const scenarios = ['success', 'failure', 'timeout', 'duplicate', 'mismatch'] as const;

/** What happened to a payment, the first step first. */
export function PaymentTimeline({ payment }: { payment: Payment }) {
  const t = useTranslations('Finance.event');
  const moment = useMoment();
  return (
    <ol className="grid gap-3">
      {payment.events.map((event, index) => (
        <li key={index} className="border-l-2 border-line pl-3">
          <span className="block font-semibold">{t(event.kind)}</span>
          <span className="block text-label text-ink-secondary">{moment(event.at)}</span>
        </li>
      ))}
    </ol>
  );
}

interface ProviderDeskProps {
  payment: Payment;
  busy: boolean;
  problem: string | null;
  onSubmit: (scenario: MockScenario) => void;
  onCheck: () => void;
  onCancel: () => void;
}

/**
 * Stands where a real provider would show its own page. It asks for no number, PIN or password:
 * the person only chooses how the simulated provider answers.
 */
export function ProviderDesk({
  payment,
  busy,
  problem,
  onSubmit,
  onCheck,
  onCancel,
}: ProviderDeskProps) {
  const t = useTranslations('Finance.provider');
  const words = useTranslations('Finance');
  const [scenario, setScenario] = useState<MockScenario>('success');
  if (payment.status !== 'initiated' && payment.status !== 'pending') return null;
  const provider = words(`method.${payment.method}`);
  return (
    <Card>
      <CardHeader
        title={payment.status === 'pending' ? t('waitingTitle') : t('title', { provider })}
        description={payment.status === 'pending' ? t('waitingBody') : t('body')}
      />
      <div className="grid gap-4 px-4 pb-5 md:px-6">
        <SimulationNote />
        {problem ? <Alert live tone="danger" title={problem} /> : null}
        {payment.status === 'initiated' ? (
          <>
            <fieldset>
              <legend id="scenario" className="mb-2 text-label font-semibold">
                {t('answer')}
              </legend>
              <RadioCards
                aria-labelledby="scenario"
                value={scenario}
                onValueChange={(value) => setScenario(value as MockScenario)}
                options={scenarios.map((value) => ({
                  value,
                  label: t(`scenario.${value}`),
                  hint: t(`scenarioHint.${value}`),
                }))}
              />
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button
                size="lg"
                loading={busy}
                onClick={() => onSubmit(scenario)}
                className="max-sm:w-full"
              >
                {t('send')}
              </Button>
              <Button
                size="lg"
                variant="ghost"
                disabled={busy}
                onClick={onCancel}
                className="max-sm:w-full"
              >
                {t('cancel')}
              </Button>
            </div>
          </>
        ) : (
          <Button size="lg" loading={busy} onClick={onCheck} className="justify-self-start">
            {t('check')}
          </Button>
        )}
      </div>
    </Card>
  );
}
