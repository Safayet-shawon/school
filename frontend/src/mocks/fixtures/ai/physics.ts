import { choices, round, type Template } from './templates';

const bodies = [
  ['a table', 'একটি টেবিলের'],
  ['a bench', 'একটি বেঞ্চের'],
  ['a door', 'একটি দরজার'],
  ['a window pane', 'একটি জানালার কাচের'],
  ['a notice board', 'একটি নোটিশ বোর্ডের'],
  ['a book', 'একটি বইয়ের'],
] as const;
const surfaces = [
  ['wood', 'কাঠ'],
  ['glass', 'কাচ'],
  ['sandpaper', 'শিরিষ কাগজ'],
  ['cloth', 'কাপড়'],
  ['rubber', 'রাবার'],
] as const;

export const physics: Template[] = [
  {
    chapter: 'measurement',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const cm = (12 + n) * 10 + 5 * level;
      const unit = (value: number) => t(`${d(round(value, 3))} m`, `${d(round(value, 3))} মিটার`);
      return {
        text: t(`How many metres are ${d(cm)} centimetres?`, `${d(cm)} সেন্টিমিটার সমান কত মিটার?`),
        options: [cm / 100, cm / 10, cm / 1000, cm * 10].map(unit),
        answer: `${d(cm)} ÷ ${d(100)} = ${unit(cm / 100)}`,
      };
    },
  },
  {
    chapter: 'measurement',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [density, volume] = [2 + (n % 6), 10 + n + level];
      return {
        text: t(
          `A solid has a mass of ${d(density * volume)} g and a volume of ${d(volume)} cm³. Find its density.`,
          `একটি কঠিন বস্তুর ভর ${d(density * volume)} গ্রাম এবং আয়তন ${d(volume)} ঘনসেমি। এর ঘনত্ব নির্ণয় করো।`,
        ),
        answer: t(`Mass ÷ volume = ${d(density)} g/cm³`, `ভর ÷ আয়তন = ${d(density)} গ্রাম/ঘনসেমি`),
      };
    },
  },
  {
    chapter: 'measurement',
    topic: 1,
    kind: 'descriptive',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const m = 20 + n;
      const values = [m - 3, m, m + 3];
      return {
        text: t(
          `A student measures the same rod three times and reads ${values.map(d).join(' mm, ')} mm. Explain why the readings differ. Find the mean and the mean absolute error.`,
          `একজন শিক্ষার্থী একই দণ্ড তিনবার মেপে ${values.map(d).join(' মিমি, ')} মিমি পায়। পাঠ আলাদা হওয়ার কারণ ব্যাখ্যা করো। গড় মান ও গড় পরম ত্রুটি নির্ণয় করো।`,
        ),
        answer: t(
          `The eye, the scale and the placing of the rod change a little each time. Mean: ${d(m)} mm. Mean absolute error: (${d(3)} + ${d(0)} + ${d(3)}) ÷ ${d(3)} = ${d(2)} mm.`,
          `প্রতিবার চোখের অবস্থান, স্কেল ও দণ্ড বসানো সামান্য বদলায়। গড়: ${d(m)} মিমি। গড় পরম ত্রুটি: (${d(3)} + ${d(0)} + ${d(3)}) ÷ ${d(3)} = ${d(2)} মিমি।`,
        ),
      };
    },
  },
  {
    chapter: 'measurement',
    topic: 1,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const [real, off] = [40 + 10 * n, 2];
      return {
        text: t(
          `The true length of a rod is ${d(real)} mm. Rina reads ${d(real + off)} mm and Karim reads ${d(real - off)} mm.\n(a) What is an absolute error?\n(b) Name two causes of errors in measuring.\n(c) Find the relative error of Rina's reading in per cent.\n(d) Is one of them more accurate than the other? Explain.`,
          `একটি দণ্ডের প্রকৃত দৈর্ঘ্য ${d(real)} মিমি। রিনা ${d(real + off)} মিমি এবং করিম ${d(real - off)} মিমি পাঠ নেয়।\n(ক) পরম ত্রুটি কাকে বলে?\n(খ) পরিমাপের ত্রুটির দুটি কারণ লেখো।\n(গ) রিনার পাঠের আপেক্ষিক ত্রুটি শতকরায় নির্ণয় করো।\n(ঘ) দুজনের একজনের পরিমাপ কি বেশি নির্ভুল? ব্যাখ্যা করো।`,
        ),
        answer: t(
          `(a) The size of the difference between the reading and the true value. (b) For example the angle of the eye and a worn scale. (c) ${d(off)} ÷ ${d(real)} × ${d(100)} ≈ ${d(round((off / real) * 100))}%. (d) No. Both are ${d(off)} mm away from the true value.`,
          `(ক) পাঠ ও প্রকৃত মানের পার্থক্যের পরিমাণ। (খ) যেমন চোখের কোণ ও ক্ষয়ে যাওয়া স্কেল। (গ) ${d(off)} ÷ ${d(real)} × ${d(100)} ≈ ${d(round((off / real) * 100))}%। (ঘ) না। দুজনের পাঠই প্রকৃত মান থেকে ${d(off)} মিমি দূরে।`,
        ),
      };
    },
  },
  {
    chapter: 'measurement',
    topic: 1,
    kind: 'practical',
    most: 6,
    write: (n, _level, { t, n: d }) => {
      const [en, bn] = bodies[(n - 1) % bodies.length]!;
      return {
        text: t(
          `Measure the length of ${en} ${d(5)} times with a metre scale. Record the readings in a table and find the mean and the mean absolute error.`,
          `মিটার স্কেল দিয়ে ${bn} দৈর্ঘ্য ${d(5)} বার মাপো। পাঠগুলো ছকে লিখে গড় ও গড় পরম ত্রুটি নির্ণয় করো।`,
        ),
        answer: t(
          'A table with five readings and their unit, the mean, each difference from the mean and the mean of those differences.',
          'এককসহ পাঁচটি পাঠের ছক, গড়, গড় থেকে প্রতিটির পার্থক্য এবং সেই পার্থক্যগুলোর গড়।',
        ),
      };
    },
  },
  {
    chapter: 'motion',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [v, time] = [n + 3, 4 + level];
      const unit = (value: number) => t(`${d(value)} m/s`, `${d(value)} মি/সে`);
      return {
        text: t(
          `A cyclist covers ${d(v * time)} m in ${d(time)} s. What is the average speed?`,
          `একজন সাইকেলচালক ${d(time)} সেকেন্ডে ${d(v * time)} মিটার যায়। গড় দ্রুতি কত?`,
        ),
        options: choices(v, [v * time, v + time, 2 * v], unit),
        answer: `${d(v * time)} ÷ ${d(time)} = ${unit(v)}`,
      };
    },
  },
  {
    chapter: 'motion',
    topic: 1,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [u, a, time] = [n + 2, 2 + level, 5];
      return {
        text: t(
          `A car moving at ${d(u)} m/s speeds up at ${d(a)} m/s² for ${d(time)} s. Find its final velocity.`,
          `${d(u)} মি/সে বেগে চলমান একটি গাড়ি ${d(a)} মি/সে² ত্বরণে ${d(time)} সেকেন্ড চলে। শেষ বেগ নির্ণয় করো।`,
        ),
        answer: t(
          `v = u + at = ${d(u)} + ${d(a)} × ${d(time)} = ${d(u + a * time)} m/s`,
          `v = u + at = ${d(u)} + ${d(a)} × ${d(time)} = ${d(u + a * time)} মি/সে`,
        ),
      };
    },
  },
  {
    chapter: 'motion',
    topic: 1,
    kind: 'descriptive',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [u, a, time] = [n + 1, 2 + 2 * level, 6];
      const s = u * time + (a * time * time) / 2;
      return {
        text: t(
          `Derive the equation s = ut + ½at². Use it to find how far a body travels in ${d(time)} s when it starts at ${d(u)} m/s and speeds up at ${d(a)} m/s².`,
          `s = ut + ½at² সমীকরণটি প্রতিপাদন করো। ${d(u)} মি/সে আদিবেগ ও ${d(a)} মি/সে² ত্বরণে চলা একটি বস্তু ${d(time)} সেকেন্ডে কত দূর যাবে তা নির্ণয় করো।`,
        ),
        answer: t(
          `Distance is average velocity × time, and the average of u and u + at is u + ½at. Here s = ${d(u * time)} + ${d((a * time * time) / 2)} = ${d(s)} m.`,
          `দূরত্ব = গড় বেগ × সময়, এবং u ও u + at এর গড় u + ½at। এখানে s = ${d(u * time)} + ${d((a * time * time) / 2)} = ${d(s)} মিটার।`,
        ),
      };
    },
  },
  {
    chapter: 'motion',
    topic: 0,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const v = 5 + n;
      return {
        text: t(
          `A bus starts from rest and reaches ${d(2 * v)} m/s in ${d(10)} s. It keeps this velocity for ${d(20)} s.\n(a) What is acceleration?\n(b) How do speed and velocity differ?\n(c) Find the acceleration of the bus.\n(d) Draw a velocity–time graph and use it to find the whole distance.`,
          `একটি বাস স্থির অবস্থা থেকে ${d(10)} সেকেন্ডে ${d(2 * v)} মি/সে বেগ লাভ করে। এরপর ${d(20)} সেকেন্ড সমবেগে চলে।\n(ক) ত্বরণ কাকে বলে?\n(খ) দ্রুতি ও বেগের পার্থক্য কী?\n(গ) বাসটির ত্বরণ নির্ণয় করো।\n(ঘ) বেগ-সময় লেখ এঁকে মোট দূরত্ব নির্ণয় করো।`,
        ),
        answer: t(
          `(a) The change of velocity in a unit of time. (b) Velocity has a direction, speed has none. (c) ${d(2 * v)} ÷ ${d(10)} = ${d(round((2 * v) / 10))} m/s². (d) ${d(10 * v)} m + ${d(40 * v)} m = ${d(50 * v)} m.`,
          `(ক) একক সময়ে বেগের পরিবর্তন। (খ) বেগের দিক আছে, দ্রুতির নেই। (গ) ${d(2 * v)} ÷ ${d(10)} = ${d(round((2 * v) / 10))} মি/সে²। (ঘ) ${d(10 * v)} মিটার + ${d(40 * v)} মিটার = ${d(50 * v)} মিটার।`,
        ),
      };
    },
  },
  {
    chapter: 'motion',
    topic: 0,
    kind: 'practical',
    most: 6,
    write: (n, _level, { t, n: d }) => {
      const length = 50 + 10 * n;
      return {
        text: t(
          `Let a marble roll down a slope ${d(length)} cm long. Time it ${d(3)} times, record the times and find the average speed.`,
          `${d(length)} সেমি লম্বা ঢালু তলে একটি মার্বেল গড়িয়ে দাও। ${d(3)} বার সময় মেপে ছকে লেখো এবং গড় দ্রুতি নির্ণয় করো।`,
        ),
        answer: t(
          `A table with three times, their mean, and ${d(length)} cm divided by that mean, with the unit.`,
          `তিনটি সময়ের ছক, গড় সময় এবং ${d(length)} সেমি ভাগ গড় সময়, এককসহ।`,
        ),
      };
    },
  },
  {
    chapter: 'force',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [m, a] = [n + 3, 3 + level];
      const unit = (value: number) => t(`${d(value)} N`, `${d(value)} নিউটন`);
      return {
        text: t(
          `What force gives a body of ${d(m)} kg an acceleration of ${d(a)} m/s²?`,
          `${d(m)} কেজি ভরের একটি বস্তুতে ${d(a)} মি/সে² ত্বরণ সৃষ্টি করতে কত বল লাগে?`,
        ),
        options: choices(m * a, [m + a, 2 * m * a, m * a * a], unit),
        answer: `F = ma = ${d(m)} × ${d(a)} = ${unit(m * a)}`,
      };
    },
  },
  {
    chapter: 'force',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [m, a] = [n + 1, 2 + level];
      return {
        text: t(
          `A force of ${d(m * a)} N acts on a body of ${d(m)} kg. Find its acceleration.`,
          `${d(m)} কেজি ভরের একটি বস্তুর ওপর ${d(m * a)} নিউটন বল কাজ করে। ত্বরণ নির্ণয় করো।`,
        ),
        answer: t(
          `a = F ÷ m = ${d(m * a)} ÷ ${d(m)} = ${d(a)} m/s²`,
          `a = F ÷ m = ${d(m * a)} ÷ ${d(m)} = ${d(a)} মি/সে²`,
        ),
      };
    },
  },
  {
    chapter: 'force',
    topic: 1,
    kind: 'descriptive',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [m, a, friction] = [n + 4, 2 + level, 10 + n];
      return {
        text: t(
          `A box of ${d(m)} kg is pulled with ${d(m * a + friction)} N. Friction is ${d(friction)} N. Explain how friction acts on the box and find its acceleration.`,
          `${d(m)} কেজি ভরের একটি বাক্স ${d(m * a + friction)} নিউটন বলে টানা হলো। ঘর্ষণ বল ${d(friction)} নিউটন। বাক্সের ওপর ঘর্ষণ কীভাবে কাজ করে ব্যাখ্যা করো এবং ত্বরণ নির্ণয় করো।`,
        ),
        answer: t(
          `Friction acts against the movement. The remaining force is ${d(m * a)} N, so a = ${d(m * a)} ÷ ${d(m)} = ${d(a)} m/s².`,
          `ঘর্ষণ গতির বিপরীতে কাজ করে। অবশিষ্ট বল ${d(m * a)} নিউটন, তাই a = ${d(m * a)} ÷ ${d(m)} = ${d(a)} মি/সে²।`,
        ),
      };
    },
  },
  {
    chapter: 'force',
    topic: 0,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const m = 10 + n;
      return {
        text: t(
          `A trolley of ${d(m)} kg stands on a smooth floor. Two students push it in the same direction with ${d(2 * m)} N and ${d(m)} N.\n(a) State the first law of motion.\n(b) Why does a passenger lean forward when a bus stops suddenly?\n(c) Find the acceleration of the trolley.\n(d) What happens to the acceleration when the students push in opposite directions? Show it with numbers.`,
          `মসৃণ মেঝেতে ${d(m)} কেজি ভরের একটি ট্রলি আছে। দুজন শিক্ষার্থী একই দিকে ${d(2 * m)} নিউটন ও ${d(m)} নিউটন বলে ঠেলে।\n(ক) গতির প্রথম সূত্রটি লেখো।\n(খ) বাস হঠাৎ থামলে যাত্রী সামনে ঝুঁকে পড়ে কেন?\n(গ) ট্রলির ত্বরণ নির্ণয় করো।\n(ঘ) শিক্ষার্থীরা বিপরীত দিকে ঠেললে ত্বরণের কী হবে? সংখ্যা দিয়ে দেখাও।`,
        ),
        answer: t(
          `(a) A body keeps its state of rest or of uniform motion in a straight line until a force acts on it. (b) The body keeps moving because of inertia. (c) ${d(3 * m)} ÷ ${d(m)} = ${d(3)} m/s². (d) ${d(m)} ÷ ${d(m)} = ${d(1)} m/s², in the direction of the larger force.`,
          `(ক) বাইরে থেকে বল না করলে স্থির বস্তু স্থির এবং গতিশীল বস্তু সমবেগে সরলপথে চলতে থাকে। (খ) জড়তার কারণে শরীর চলতে চায়। (গ) ${d(3 * m)} ÷ ${d(m)} = ${d(3)} মি/সে²। (ঘ) ${d(m)} ÷ ${d(m)} = ${d(1)} মি/সে², বড় বলের দিকে।`,
        ),
      };
    },
  },
  {
    chapter: 'force',
    topic: 1,
    kind: 'practical',
    most: 5,
    write: (n, _level, { t, n: d }) => {
      const [en, bn] = surfaces[(n - 1) % surfaces.length]!;
      return {
        text: t(
          `Pull a wooden block over ${en} with a spring balance. Take ${d(3)} readings, then repeat them on a smooth table. Compare the friction of the two surfaces.`,
          `স্প্রিং নিক্তি দিয়ে একটি কাঠের ব্লক ${bn}-এর ওপর টানো। ${d(3)}টি পাঠ নিয়ে মসৃণ টেবিলে আবার করো। দুই তলের ঘর্ষণের তুলনা করো।`,
        ),
        answer: t(
          'Readings of both surfaces in a table, their means with the unit, and a comparison that follows from the readings.',
          'দুই তলের পাঠের ছক, এককসহ গড় মান এবং পাঠ থেকে পাওয়া তুলনা।',
        ),
      };
    },
  },
  {
    chapter: 'heat',
    topic: 0,
    kind: 'mcq',
    most: 20,
    write: (n, level, { t, n: d }) => {
      const k = n + 2 + level;
      return {
        text: t(
          `What is ${d(5 * k)} °C on the Fahrenheit scale?`,
          `${d(5 * k)} °C ফারেনহাইট স্কেলে কত?`,
        ),
        options: choices(9 * k + 32, [9 * k, 5 * k + 32, 9 * k + 64], (value) => `${d(value)} °F`),
        answer: `${d(5 * k)} × ${d(9)}/${d(5)} + ${d(32)} = ${d(9 * k + 32)} °F`,
      };
    },
  },
  {
    chapter: 'heat',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const c = 15 + 2 * n + level;
      return {
        text: t(`Write ${d(c)} °C in kelvin.`, `${d(c)} °C কে কেলভিনে প্রকাশ করো।`),
        answer: `${d(c)} + ${d(273)} = ${d(c + 273)} K`,
      };
    },
  },
  {
    chapter: 'heat',
    topic: 1,
    kind: 'descriptive',
    most: 30,
    write: (n, level, { t, n: d }) => {
      const [length, rise] = [100 * (n + 1), 10 + 10 * level];
      const growth = round(length * rise * 0.012, 2);
      return {
        text: t(
          `Explain why gaps are left between rails. A steel rail is ${d(length)} m long and warms by ${d(rise)} °C. Find how much longer it becomes. Steel expands by 0.000012 of its length for each °C.`,
          `রেললাইনের জোড়ায় ফাঁক রাখা হয় কেন ব্যাখ্যা করো। ${d(length)} মিটার লম্বা একটি ইস্পাতের রেলের তাপমাত্রা ${d(rise)} °C বাড়লে দৈর্ঘ্য কত বাড়বে? প্রতি °C এ ইস্পাত তার দৈর্ঘ্যের ০.০০০০১২ অংশ বাড়ে।`,
        ),
        answer: t(
          `Steel expands when it warms, and without a gap the rails would bend. Growth: ${d(length)} × ${d(rise)} × 0.000012 m = ${d(growth)} mm.`,
          `গরম হলে ইস্পাত প্রসারিত হয়, ফাঁক না থাকলে রেল বেঁকে যেত। বৃদ্ধি: ${d(length)} × ${d(rise)} × ০.০০০০১২ মিটার = ${d(growth)} মিমি।`,
        ),
      };
    },
  },
  {
    chapter: 'heat',
    topic: 0,
    kind: 'creative',
    most: 20,
    write: (n, _level, { t, n: d }) => {
      const k = n + 3;
      return {
        text: t(
          `A class measures the temperature of warm water with a Celsius thermometer and reads ${d(5 * k)} °C.\n(a) What does temperature tell about a body?\n(b) How do heat and temperature differ?\n(c) Change the reading to the Fahrenheit scale.\n(d) The same water is poured into two cups. Do the temperature and the heat of each half change? Explain.`,
          `একটি শ্রেণি সেলসিয়াস থার্মোমিটারে কুসুম গরম পানির তাপমাত্রা ${d(5 * k)} °C পায়।\n(ক) তাপমাত্রা বস্তু সম্পর্কে কী জানায়?\n(খ) তাপ ও তাপমাত্রার পার্থক্য কী?\n(গ) পাঠটি ফারেনহাইট স্কেলে রূপান্তর করো।\n(ঘ) একই পানি দুটি কাপে সমানভাবে ঢালা হলো। প্রতি অর্ধেকের তাপমাত্রা ও তাপ কি বদলায়? ব্যাখ্যা করো।`,
        ),
        answer: t(
          `(a) How warm it is, and which way heat will flow. (b) Heat is energy, temperature is the state that decides the flow of heat. (c) ${d(9 * k + 32)} °F. (d) The temperature stays the same at first. Each half holds half of the heat.`,
          `(ক) বস্তু কতটা গরম এবং তাপ কোন দিকে যাবে। (খ) তাপ হলো শক্তি, তাপমাত্রা হলো তাপ প্রবাহ নির্ধারণকারী অবস্থা। (গ) ${d(9 * k + 32)} °F। (ঘ) শুরুতে তাপমাত্রা একই থাকে। প্রতি অর্ধেকে তাপ থাকে অর্ধেক।`,
        ),
      };
    },
  },
  {
    chapter: 'heat',
    topic: 1,
    kind: 'practical',
    most: 6,
    write: (n, _level, { t, n: d }) => {
      const minutes = 1 + n;
      return {
        text: t(
          `Let a cup of warm water cool. Read its temperature every ${d(minutes)} minutes, ${d(6)} times. Record the readings and draw a cooling curve. An adult pours the water.`,
          `এক কাপ কুসুম গরম পানি ঠান্ডা হতে দাও। প্রতি ${d(minutes)} মিনিট পর পর ${d(6)} বার তাপমাত্রা মাপো। পাঠ ছকে লিখে শীতলীকরণ লেখ আঁকো। পানি ঢালবেন একজন বড় মানুষ।`,
        ),
        answer: t(
          'Six readings with time and unit, a graph with named axes, and the remark that the water cools quickly at first and more slowly later.',
          'সময় ও এককসহ ছয়টি পাঠ, অক্ষের নামসহ লেখ এবং এই মন্তব্য যে পানি শুরুতে দ্রুত ও পরে ধীরে ঠান্ডা হয়।',
        ),
      };
    },
  },
];
