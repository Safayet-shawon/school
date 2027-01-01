import type { Template } from './templates';

const words = [
  ['brave', 'ready to face danger', 'সাহসী'],
  ['ancient', 'very old', 'প্রাচীন'],
  ['silent', 'without any sound', 'নীরব'],
  ['generous', 'happy to give and share', 'উদার'],
  ['crowded', 'full of people', 'জনাকীর্ণ'],
  ['fragile', 'easily broken', 'ভঙ্গুর'],
  ['curious', 'wanting to know more', 'কৌতূহলী'],
  ['harvest', 'the gathering of ripe crops', 'ফসল তোলা'],
  ['journey', 'a trip from one place to another', 'যাত্রা'],
  ['rare', 'not often seen', 'বিরল'],
  ['gentle', 'kind and soft', 'কোমল'],
  ['ferry', 'a boat that carries people over a river', 'খেয়া'],
] as const;

const links = [
  ['It was raining, ___ we stayed inside.', 'so', 'but', 'or', 'because'],
  ['He was tired, ___ he finished his work.', 'but', 'so', 'or', 'because'],
  ['We took an umbrella ___ the sky was dark.', 'because', 'but', 'although', 'or'],
  ['___ the road was long, they walked to school.', 'Although', 'Because', 'So', 'Or'],
  ['Wash your hands ___ you eat.', 'before', 'so', 'but', 'although'],
  ['Hurry up, ___ you will miss the bus.', 'or', 'because', 'so', 'although'],
  ['She waited ___ the rain stopped.', 'until', 'or', 'but', 'so'],
  ['Read the question twice ___ you start to write.', 'before', 'but', 'so', 'or'],
] as const;

const themes = [
  ['A rainy day', 'বর্ষার দিন'],
  ['Our school library', 'আমাদের বিদ্যালয়ের গ্রন্থাগার'],
  ['A visit to a village fair', 'গ্রামের মেলায় একদিন'],
  ['Planting a tree', 'গাছ লাগানো'],
  ['A morning at the river', 'নদীর পাড়ে সকাল'],
  ['Keeping our classroom clean', 'শ্রেণিকক্ষ পরিষ্কার রাখা'],
  ['My favourite season', 'আমার প্রিয় ঋতু'],
  ['Helping a neighbour', 'প্রতিবেশীকে সাহায্য করা'],
  ['A day without electricity', 'বিদ্যুৎ ছাড়া একদিন'],
  ['Learning to cook', 'রান্না শেখা'],
] as const;

const replies = [
  ['Thank you for your help.', 'You are welcome.', 'Yes, I can.', 'See you there.', 'I am sorry.'],
  [
    'May I borrow your pen?',
    'Of course, here it is.',
    'I am fine.',
    'At six o’clock.',
    'It was a pen.',
  ],
  ['How do you go to school?', 'I walk.', 'At eight.', 'Yes, it is.', 'With pleasure.'],
  [
    'I have a headache.',
    'I hope you feel better soon.',
    'Congratulations!',
    'Me too, thanks.',
    'It is on the table.',
  ],
  ['Shall we start the game?', 'Yes, let’s.', 'Yes, I did.', 'No, it was not.', 'Last Friday.'],
  [
    'What is the time, please?',
    'It is half past nine.',
    'It is Monday.',
    'For two hours.',
    'On time.',
  ],
  ['I passed the test!', 'Well done!', 'Never mind.', 'I am sorry to hear that.', 'Not yet.'],
  [
    'Could you speak more slowly?',
    'Yes, of course.',
    'Yes, I spoke.',
    'No, he cannot.',
    'It is slow.',
  ],
] as const;

const passages = [
  [
    'Mina',
    'found a purse near the school gate. There was money in it and a small photograph. She gave it to the head teacher, who recognised the photograph and called the owner',
    'a purse',
    'honest',
  ],
  [
    'Rafi',
    'saw that the young trees by the road were dry. Each afternoon he carried two buckets of water to them. After a month his friends began to help him',
    'the dry trees',
    'caring',
  ],
  [
    'Anika',
    'missed the last ferry and had to wait until morning. A tea seller gave her a seat and shared his food. She never forgot his kindness',
    'the tea seller',
    'kind',
  ],
  [
    'Sumon',
    'lost the race because he stopped to help a runner who had fallen. The crowd clapped for him longer than for the winner',
    'a runner who had fallen',
    'helpful',
  ],
  [
    'Tania',
    'was afraid to speak in front of the class. She practised at home with her grandmother every evening. On the day of the talk her voice was clear',
    'her grandmother',
    'patient',
  ],
] as const;

const pick = <T>(list: readonly T[], n: number) => list[(n - 1) % list.length]!;

export const english: Template[] = [
  {
    chapter: 'reading',
    topic: 1,
    kind: 'mcq',
    most: words.length,
    write: (n, _level, { t }) => {
      const [word, meaning] = pick(words, n);
      const others = [3, 5, 7].map((step) => pick(words, n + step)[1]);
      return {
        text: t(`Which meaning fits the word “${word}”?`, `“${word}” শব্দটির সঠিক অর্থ কোনটি?`),
        options: [meaning, ...others],
        answer: `${word}: ${meaning}`,
      };
    },
  },
  {
    chapter: 'reading',
    topic: 1,
    kind: 'short',
    most: words.length,
    write: (n, _level, { t }) => {
      const [word, meaning, bn] = pick(words, n);
      return {
        text: t(
          `Write the meaning of “${word}” and use it in a sentence of your own.`,
          `“${word}” শব্দটির অর্থ লেখো এবং নিজের একটি ইংরেজি বাক্যে ব্যবহার করো।`,
        ),
        answer: t(
          `Meaning: ${meaning}. Any correct sentence that shows the meaning.`,
          `অর্থ: ${bn} (${meaning})। অর্থ বোঝা যায় এমন যেকোনো শুদ্ধ বাক্য।`,
        ),
      };
    },
  },
  ...(['descriptive', 'creative'] as const).map((kind): Template => ({
    chapter: 'reading',
    topic: 0,
    kind,
    most: passages.length,
    write: (n, _level, { t }) => {
      const [name, story, what, like] = pick(passages, n);
      const passage = `${name} ${story}.`;
      return kind === 'descriptive'
        ? {
            text: t(
              `Read the passage.\n“${passage}”\nRetell it in your own words in about ${80} words and say what it teaches.`,
              `অনুচ্ছেদটি পড়ো।\n“${passage}”\nনিজের ভাষায় ইংরেজিতে প্রায় ৮০ শব্দে লেখো এবং এটি কী শেখায় বলো।`,
            ),
            answer: t(
              `The events in the right order, the writer's own words, and a lesson that follows from the passage: ${name} was ${like} or met someone who was.`,
              `সঠিক ক্রমে ঘটনা, নিজের ভাষা এবং অনুচ্ছেদ থেকে পাওয়া শিক্ষা।`,
            ),
          }
        : {
            text: t(
              `Read the passage.\n“${passage}”\n(a) Who or what is the passage about besides ${name}?\n(b) Put the main events in order.\n(c) Which word describes the people in the passage best? Give a reason from the text.\n(d) Write an ending of four sentences for the story.`,
              `অনুচ্ছেদটি পড়ো।\n“${passage}”\n(ক) ${name} ছাড়া অনুচ্ছেদটি আর কাকে বা কী নিয়ে?\n(খ) প্রধান ঘটনাগুলো ক্রমানুসারে লেখো।\n(গ) অনুচ্ছেদের মানুষদের কোন শব্দটি সবচেয়ে ভালো বর্ণনা করে? লেখা থেকে যুক্তি দাও।\n(ঘ) গল্পটির চার বাক্যের একটি সমাপ্তি ইংরেজিতে লেখো।`,
            ),
            answer: t(
              `(a) ${what}. (b) The events as the passage tells them. (c) For example “${like}”, with a reason from the text. (d) Four connected sentences that fit the story.`,
              `(ক) ${what}। (খ) অনুচ্ছেদে বলা ক্রমে ঘটনা। (গ) যেমন “${like}”, লেখা থেকে যুক্তিসহ। (ঘ) গল্পের সঙ্গে মানানসই চারটি সংযুক্ত বাক্য।`,
            ),
          };
    },
  })),
  {
    chapter: 'writing',
    topic: 1,
    kind: 'mcq',
    most: links.length,
    write: (n, _level, { t }) => {
      const [sentence, ...options] = pick(links, n);
      return {
        text: t(
          `Choose the best linking word: ${sentence}`,
          `সঠিক সংযোজক শব্দ বেছে নাও: ${sentence}`,
        ),
        options,
        answer: sentence.replace('___', options[0]),
      };
    },
  },
  {
    chapter: 'writing',
    topic: 0,
    kind: 'short',
    most: themes.length,
    write: (n, _level, { t }) => {
      const [en, bn] = pick(themes, n);
      return {
        text: t(
          `Write a topic sentence for a paragraph about “${en}”.`,
          `“${en}” (${bn}) বিষয়ে একটি অনুচ্ছেদের মূল বাক্য ইংরেজিতে লেখো।`,
        ),
        answer: t(
          'One complete sentence that names the subject and says what the paragraph will tell about it.',
          'একটি পূর্ণ বাক্য, যেখানে বিষয়টির নাম এবং অনুচ্ছেদে কী বলা হবে তা আছে।',
        ),
      };
    },
  },
  ...(['descriptive', 'creative'] as const).map((kind): Template => ({
    chapter: 'writing',
    topic: kind === 'descriptive' ? 0 : 1,
    kind,
    most: themes.length,
    write: (n, _level, { t }) => {
      const [en, bn] = pick(themes, n);
      return kind === 'descriptive'
        ? {
            text: t(
              `Write a paragraph of about 120 words on “${en}”.`,
              `“${en}” (${bn}) বিষয়ে ইংরেজিতে প্রায় ১২০ শব্দের একটি অনুচ্ছেদ লেখো।`,
            ),
            answer: t(
              'A topic sentence, three or four supporting points in order, linking words, and a closing sentence.',
              'মূল বাক্য, ক্রমানুসারে তিন-চারটি সহায়ক কথা, সংযোজক শব্দ এবং সমাপনী বাক্য।',
            ),
          }
        : {
            text: t(
              `You are going to write about “${en}”.\n(a) Write the topic sentence.\n(b) List three ideas you would use.\n(c) Join two of them with a linking word.\n(d) Write the whole paragraph with a closing sentence.`,
              `তুমি “${en}” (${bn}) বিষয়ে ইংরেজিতে লিখবে।\n(ক) মূল বাক্য লেখো।\n(খ) তিনটি ভাবনার তালিকা করো।\n(গ) সংযোজক শব্দ দিয়ে দুটি ভাবনা জোড়া দাও।\n(ঘ) সমাপনী বাক্যসহ পুরো অনুচ্ছেদ লেখো।`,
            ),
            answer: t(
              '(a) One sentence that names the subject. (b) Three ideas that belong to it. (c) A correct linking word. (d) A paragraph that uses all of them.',
              '(ক) বিষয়ের নামসহ একটি বাক্য। (খ) বিষয়ের তিনটি ভাবনা। (গ) শুদ্ধ সংযোজক শব্দ। (ঘ) সবগুলো ব্যবহার করে একটি অনুচ্ছেদ।',
            ),
          };
    },
  })),
  {
    chapter: 'speaking',
    topic: 0,
    kind: 'mcq',
    most: replies.length,
    write: (n, _level, { t }) => {
      const [said, ...options] = pick(replies, n);
      return {
        text: t(
          `Somebody says: “${said}” What is the best reply?`,
          `কেউ বলল: “${said}” সবচেয়ে ভালো উত্তর কোনটি?`,
        ),
        options,
        answer: options[0],
      };
    },
  },
  {
    chapter: 'speaking',
    topic: 0,
    kind: 'short',
    most: replies.length,
    write: (n, _level, { t }) => {
      const [said] = pick(replies, n);
      return {
        text: t(
          `Write a polite reply of one or two sentences to: “${said}”`,
          `এই কথার এক বা দুই বাক্যের ভদ্র উত্তর ইংরেজিতে লেখো: “${said}”`,
        ),
        answer: t('A polite reply that fits what was said.', 'কথাটির সঙ্গে মানানসই ভদ্র উত্তর।'),
      };
    },
  },
  ...(['descriptive', 'creative'] as const).map((kind): Template => ({
    chapter: 'speaking',
    topic: kind === 'descriptive' ? 0 : 1,
    kind,
    most: themes.length,
    write: (n, _level, { t }) => {
      const [en, bn] = pick(themes, n);
      return kind === 'descriptive'
        ? {
            text: t(
              `Write a dialogue of ten lines between two friends about “${en}”.`,
              `“${en}” (${bn}) নিয়ে দুই বন্ধুর দশ লাইনের একটি সংলাপ ইংরেজিতে লেখো।`,
            ),
            answer: t(
              'A greeting, questions and answers that belong together, natural short sentences, and a polite ending.',
              'শুভেচ্ছা, পরস্পর সম্পর্কিত প্রশ্ন ও উত্তর, স্বাভাবিক ছোট বাক্য এবং ভদ্র সমাপ্তি।',
            ),
          }
        : {
            text: t(
              `You will give a talk of two minutes about “${en}”.\n(a) Write your opening sentence.\n(b) Note three points.\n(c) Write one question the listeners may ask, with your answer.\n(d) Write the closing part of the talk.`,
              `তুমি “${en}” (${bn}) নিয়ে ইংরেজিতে দুই মিনিট কথা বলবে।\n(ক) শুরুর বাক্য লেখো।\n(খ) তিনটি মূল কথা লেখো।\n(গ) শ্রোতারা করতে পারে এমন একটি প্রশ্ন ও তোমার উত্তর লেখো।\n(ঘ) বক্তব্যের শেষ অংশ লেখো।`,
            ),
            answer: t(
              '(a) A sentence that greets and names the subject. (b) Three clear points. (c) A question with a fitting answer. (d) A short ending that returns to the subject.',
              '(ক) শুভেচ্ছা ও বিষয়সহ বাক্য। (খ) তিনটি স্পষ্ট কথা। (গ) মানানসই উত্তরসহ একটি প্রশ্ন। (ঘ) বিষয়ে ফিরে আসা সংক্ষিপ্ত সমাপ্তি।',
            ),
          };
    },
  })),
];
