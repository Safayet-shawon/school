'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import type { SchoolDay, UncoveredLesson } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { RadioCards } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { Dialog } from '@/design-system/components/overlay';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useDigits } from '@/i18n/use-format';
import { useAssignCover } from './queries';

interface CoverDialogProps {
  open: boolean;
  lesson: UncoveredLesson | null;
  teachers: SchoolDay['availableTeachers'];
  onClose: () => void;
}

export function CoverDialog({ open, lesson, teachers, onClose }: CoverDialogProps) {
  const t = useTranslations('Cover');
  const common = useTranslations('Common');
  const problems = useTranslations('Problems');
  const localized = useLocalized();
  const digits = useDigits();
  const assign = useAssignCover();
  const [teacherId, setTeacherId] = useState('');
  const [missing, setMissing] = useState(false);

  const close = () => {
    setTeacherId('');
    setMissing(false);
    assign.reset();
    onClose();
  };

  const submit = () => {
    const teacher = teachers.find((item) => item.id === teacherId);
    if (!lesson || !teacher) {
      setMissing(true);
      return;
    }
    assign.mutate(
      { lessonId: lesson.id, teacherId },
      {
        onSuccess: () => {
          toast.success(
            t('done', { teacher: localized(teacher.name), className: localized(lesson.className) }),
          );
          close();
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      title={t('title')}
      description={
        lesson
          ? t('description', {
              className: localized(lesson.className),
              subject: localized(lesson.subject),
              room: digits(lesson.room),
            })
          : undefined
      }
      closeLabel={common('close')}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {common('cancel')}
          </Button>
          <Button loading={assign.isPending} onClick={submit}>
            {t('submit')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        {assign.error ? (
          <Alert live tone="danger" title={problems(toProblem(assign.error).code)} />
        ) : null}
        <p id="cover-teachers" className="text-label font-semibold">
          {t('teacher')}
        </p>
        <RadioCards
          aria-labelledby="cover-teachers"
          value={teacherId}
          onValueChange={(value) => {
            setTeacherId(value);
            setMissing(false);
          }}
          options={teachers.map((teacher) => ({
            value: teacher.id,
            label: localized(teacher.name),
            hint: localized(teacher.detail),
          }))}
        />
        <FieldError message={missing ? t('required') : undefined} />
      </div>
    </Dialog>
  );
}
