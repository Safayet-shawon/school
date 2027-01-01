import type { LocalizedText } from '@/api/types';
import type { Template } from './templates';

/**
 * For a chapter nobody wrote questions for. It only uses the names the school itself gave to the
 * chapter and its topics, and never claims to know what they are about.
 */
export function generalTemplates(
  chapterId: string,
  title: LocalizedText,
  topics: readonly LocalizedText[],
): Template[] {
  const names = topics.length > 0 ? topics : [title];
  return names.flatMap((name, topic): Template[] => {
    const own = { chapter: chapterId, topic, most: 1 };
    return [
      {
        ...own,
        kind: 'short',
        write: (_n, _level, { t }) => ({
          text: t(
            `Explain “${name.en}” in your own words.`,
            `“${name.bn}” নিজের ভাষায় ব্যাখ্যা করো।`,
          ),
          answer: t(
            'The main idea as it was taught, in the words of the student. The teacher adds the expected points.',
            'শেখানো মূল ধারণা, শিক্ষার্থীর নিজের ভাষায়। প্রত্যাশিত কথাগুলো শিক্ষক যোগ করবেন।',
          ),
        }),
      },
      {
        ...own,
        kind: 'short',
        write: (_n, _level, { t }) => ({
          text: t(`Give two examples of “${name.en}”.`, `“${name.bn}” এর দুটি উদাহরণ দাও।`),
          answer: t(
            'Two fitting examples. The teacher adds the ones used in class.',
            'দুটি উপযুক্ত উদাহরণ। ক্লাসে ব্যবহৃত উদাহরণ শিক্ষক যোগ করবেন।',
          ),
        }),
      },
      {
        ...own,
        kind: 'descriptive',
        write: (_n, _level, { t }) => ({
          text: t(
            `Describe “${name.en}” with an example, and say how it belongs to the chapter “${title.en}”.`,
            `উদাহরণসহ “${name.bn}” বর্ণনা করো এবং “${title.bn}” অধ্যায়ের সঙ্গে এর সম্পর্ক লেখো।`,
          ),
          answer: t(
            'A description, a fitting example and the link to the chapter. The teacher adds the expected points.',
            'বর্ণনা, উপযুক্ত উদাহরণ এবং অধ্যায়ের সঙ্গে সম্পর্ক। প্রত্যাশিত কথাগুলো শিক্ষক যোগ করবেন।',
          ),
        }),
      },
      {
        ...own,
        kind: 'creative',
        write: (_n, _level, { t }) => ({
          text: t(
            `Think of a situation from daily life that has to do with “${name.en}”.\n(a) Name the main idea.\n(b) Explain it.\n(c) Apply it to your situation.\n(d) Judge what would change in another situation.`,
            `“${name.bn}” এর সঙ্গে সম্পর্কিত দৈনন্দিন জীবনের একটি পরিস্থিতি ভাবো।\n(ক) মূল ধারণাটির নাম লেখো।\n(খ) ধারণাটি ব্যাখ্যা করো।\n(গ) তোমার পরিস্থিতিতে প্রয়োগ করো।\n(ঘ) অন্য পরিস্থিতিতে কী বদলাবে তা বিচার করো।`,
          ),
          answer: t(
            'Each part answers the one before it. The teacher adds the expected points.',
            'প্রতিটি অংশ আগের অংশের ওপর ভিত্তি করে লেখা। প্রত্যাশিত কথাগুলো শিক্ষক যোগ করবেন।',
          ),
        }),
      },
    ];
  });
}
