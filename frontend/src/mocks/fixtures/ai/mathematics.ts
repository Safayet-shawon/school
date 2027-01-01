import { choices, round, type Template } from './templates';

/** Right-angled triangles with whole sides: opposite, adjacent, hypotenuse. */
const triples = [
  [3, 4, 5],
  [5, 12, 13],
  [8, 15, 17],
  [7, 24, 25],
] as const;
const triangle = (n: number) => {
  const [a, b, c] = triples[n % 4]!;
  const k = 1 + Math.floor(n / 4);
  return { a: a * k, b: b * k, c: c * k, ratio: [a, b, c] as const };
};

export const mathematics: Template[] = [
  {
    chapter: 'sets',
    topic: 1,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [a, b, c] = [12 + n + 5 * level, 9 + 2 * n, 3 + (n % 5)];
      return {
        text: t(
          `Set A has ${d(a)} elements and set B has ${d(b)}. They share ${d(c)} elements. How many elements does A ∪ B have?`,
          `A সেটে ${d(a)}টি এবং B সেটে ${d(b)}টি উপাদান আছে। উভয় সেটে সাধারণ উপাদান ${d(c)}টি। A ∪ B সেটে কয়টি উপাদান আছে?`,
        ),
        options: choices(a + b - c, [a + b, a + b + c, a + b - 2 * c], d),
        answer: `n(A ∪ B) = ${d(a)} + ${d(b)} − ${d(c)} = ${d(a + b - c)}`,
      };
    },
  },
  {
    chapter: 'sets',
    topic: 0,
    kind: 'mcq',
    most: 8,
    write: (n, _level, { t, n: d }) => {
      const k = n + 2;
      return {
        text: t(
          `How many subsets does a set with ${d(k)} elements have?`,
          `${d(k)}টি উপাদানবিশিষ্ট একটি সেটের উপসেট কয়টি?`,
        ),
        options: choices(2 ** k, [2 ** k - 1, 2 ** (k - 1), 2 ** (k + 1)], d),
        answer: t(`2 to the power ${d(k)} = ${d(2 ** k)}`, `২-এর ঘাত ${d(k)} = ${d(2 ** k)}`),
      };
    },
  },
  {
    chapter: 'sets',
    topic: 2,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [a, b, c] = [2 + (n % 7), n + 1, 3 + level + (n % 3)];
      return {
        text: t(
          `If f(x) = ${d(a)}x + ${d(b)}, find f(${d(c)}).`,
          `f(x) = ${d(a)}x + ${d(b)} হলে f(${d(c)}) এর মান নির্ণয় করো।`,
        ),
        answer: `f(${d(c)}) = ${d(a)} × ${d(c)} + ${d(b)} = ${d(a * c + b)}`,
      };
    },
  },
  {
    chapter: 'sets',
    topic: 1,
    kind: 'descriptive',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [both, onlyA, onlyB, none] = [4 + (n % 6), 8 + n, 6 + n + level, 3 + (n % 4)];
      const all = both + onlyA + onlyB + none;
      return {
        text: t(
          `In a group of ${d(all)} students, ${d(onlyA + both)} like cricket, ${d(onlyB + both)} like football and ${d(both)} like both. Draw a Venn diagram and find how many like neither game.`,
          `${d(all)} জন শিক্ষার্থীর মধ্যে ${d(onlyA + both)} জন ক্রিকেট, ${d(onlyB + both)} জন ফুটবল এবং ${d(both)} জন উভয় খেলা পছন্দ করে। ভেনচিত্র এঁকে কতজন কোনো খেলাই পছন্দ করে না তা নির্ণয় করো।`,
        ),
        answer: t(
          `Only cricket ${d(onlyA)}, only football ${d(onlyB)}, both ${d(both)}. Together ${d(onlyA + onlyB + both)}. Neither: ${d(all)} − ${d(onlyA + onlyB + both)} = ${d(none)}.`,
          `শুধু ক্রিকেট ${d(onlyA)}, শুধু ফুটবল ${d(onlyB)}, উভয় ${d(both)}। মোট ${d(onlyA + onlyB + both)}। কোনোটিই নয়: ${d(all)} − ${d(onlyA + onlyB + both)} = ${d(none)}।`,
        ),
      };
    },
  },
  {
    chapter: 'sets',
    topic: 1,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const [both, onlyA, onlyB] = [3 + (n % 5), 7 + n, 5 + n];
      return {
        text: t(
          `A school library notes that ${d(onlyA + both)} readers borrowed story books and ${d(onlyB + both)} borrowed science books in one week. ${d(both)} readers borrowed both.\n(a) What is a subset?\n(b) Write the number of readers of each kind in set notation.\n(c) Show the readers in a Venn diagram.\n(d) How many readers borrowed exactly one kind of book? Show that the total agrees with the formula for A ∪ B.`,
          `একটি বিদ্যালয়ের গ্রন্থাগারে এক সপ্তাহে ${d(onlyA + both)} জন পাঠক গল্পের বই এবং ${d(onlyB + both)} জন বিজ্ঞানের বই নিয়েছে। ${d(both)} জন উভয় ধরনের বই নিয়েছে।\n(ক) উপসেট কাকে বলে?\n(খ) প্রতি ধরনের পাঠকের সংখ্যা সেটের প্রতীকে লেখো।\n(গ) ভেনচিত্রে পাঠকদের দেখাও।\n(ঘ) ঠিক এক ধরনের বই নিয়েছে কতজন? A ∪ B এর সূত্রের সঙ্গে মোট সংখ্যা মেলে কি না দেখাও।`,
        ),
        answer: t(
          `(a) A set whose elements all lie in another set. (b) n(A) = ${d(onlyA + both)}, n(B) = ${d(onlyB + both)}, n(A ∩ B) = ${d(both)}. (c) ${d(onlyA)}, ${d(both)} and ${d(onlyB)} in the three regions. (d) ${d(onlyA)} + ${d(onlyB)} = ${d(onlyA + onlyB)}; with both it is ${d(onlyA + onlyB + both)} = ${d(onlyA + both)} + ${d(onlyB + both)} − ${d(both)}.`,
          `(ক) যে সেটের সব উপাদান অন্য একটি সেটে থাকে। (খ) n(A) = ${d(onlyA + both)}, n(B) = ${d(onlyB + both)}, n(A ∩ B) = ${d(both)}। (গ) তিনটি অংশে ${d(onlyA)}, ${d(both)} ও ${d(onlyB)}। (ঘ) ${d(onlyA)} + ${d(onlyB)} = ${d(onlyA + onlyB)}; উভয়সহ ${d(onlyA + onlyB + both)} = ${d(onlyA + both)} + ${d(onlyB + both)} − ${d(both)}।`,
        ),
      };
    },
  },
  {
    chapter: 'algebra',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [p, q] = [n + 4, 2 + level];
      return {
        text: t(
          `What is the value of (a + b)² − (a − b)² when a = ${d(p)} and b = ${d(q)}?`,
          `a = ${d(p)} এবং b = ${d(q)} হলে (a + b)² − (a − b)² এর মান কত?`,
        ),
        options: choices(4 * p * q, [2 * p * q, p * p + q * q, 4 * (p + q)], d),
        answer: `${d(4)}ab = ${d(4)} × ${d(p)} × ${d(q)} = ${d(4 * p * q)}`,
      };
    },
  },
  {
    chapter: 'algebra',
    topic: 1,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [a, b] = [n + 1, n + 3 + level];
      return {
        text: t(
          `Factorise: x² + ${d(a + b)}x + ${d(a * b)}`,
          `উৎপাদকে বিশ্লেষণ করো: x² + ${d(a + b)}x + ${d(a * b)}`,
        ),
        answer: `(x + ${d(a)})(x + ${d(b)})`,
      };
    },
  },
  {
    chapter: 'algebra',
    topic: 0,
    kind: 'descriptive',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const k = n + 3;
      return {
        text: t(
          `If x + ${d(1)}/x = ${d(k)}, find the value of x² + ${d(1)}/x² and then of x³ + ${d(1)}/x³.`,
          `x + ${d(1)}/x = ${d(k)} হলে x² + ${d(1)}/x² এবং এরপর x³ + ${d(1)}/x³ এর মান নির্ণয় করো।`,
        ),
        answer: `x² + ${d(1)}/x² = ${d(k * k - 2)}; x³ + ${d(1)}/x³ = ${d(k ** 3 - 3 * k)}`,
      };
    },
  },
  {
    chapter: 'algebra',
    topic: 1,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const [a, b, x] = [n + 4, n + 2, 6];
      return {
        text: t(
          `A rectangular garden is (x + ${d(a)}) metres long and (x + ${d(b)}) metres wide.\n(a) What is an algebraic expression?\n(b) Write the area of the garden as a product and expand it.\n(c) Find the area when x = ${d(x)}.\n(d) The garden is made ${d(1)} metre longer and ${d(1)} metre wider. By how much does its area grow when x = ${d(x)}?`,
          `একটি আয়তাকার বাগানের দৈর্ঘ্য (x + ${d(a)}) মিটার এবং প্রস্থ (x + ${d(b)}) মিটার।\n(ক) বীজগাণিতিক রাশি কাকে বলে?\n(খ) বাগানের ক্ষেত্রফল গুণফল আকারে লিখে বিস্তৃত করো।\n(গ) x = ${d(x)} হলে ক্ষেত্রফল নির্ণয় করো।\n(ঘ) বাগানের দৈর্ঘ্য ও প্রস্থ ${d(1)} মিটার করে বাড়ানো হলে x = ${d(x)} এর জন্য ক্ষেত্রফল কত বাড়বে?`,
        ),
        answer: t(
          `(a) Letters and numbers joined by arithmetic signs. (b) x² + ${d(a + b)}x + ${d(a * b)}. (c) ${d(x + a)} × ${d(x + b)} = ${d((x + a) * (x + b))} m². (d) ${d(x + a + 1)} × ${d(x + b + 1)} − ${d((x + a) * (x + b))} = ${d((x + a + 1) * (x + b + 1) - (x + a) * (x + b))} m².`,
          `(ক) গাণিতিক চিহ্ন দিয়ে যুক্ত অক্ষর ও সংখ্যা। (খ) x² + ${d(a + b)}x + ${d(a * b)}। (গ) ${d(x + a)} × ${d(x + b)} = ${d((x + a) * (x + b))} বর্গমিটার। (ঘ) ${d(x + a + 1)} × ${d(x + b + 1)} − ${d((x + a) * (x + b))} = ${d((x + a + 1) * (x + b + 1) - (x + a) * (x + b))} বর্গমিটার।`,
        ),
      };
    },
  },
  {
    chapter: 'lines',
    topic: 1,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [a, b] = [30 + n, 35 + n + 3 * level];
      return {
        text: t(
          `Two angles of a triangle are ${d(a)}° and ${d(b)}°. What is the third angle?`,
          `একটি ত্রিভুজের দুটি কোণ ${d(a)}° ও ${d(b)}°। তৃতীয় কোণটি কত?`,
        ),
        options: choices(180 - a - b, [180 - a, 180 - b, a + b], (value) => `${d(value)}°`),
        answer: `${d(180)}° − ${d(a)}° − ${d(b)}° = ${d(180 - a - b)}°`,
      };
    },
  },
  {
    chapter: 'lines',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const x = 48 + n + level;
      return {
        text: t(
          `A line crosses two parallel lines. One interior angle is ${d(x)}°. Find the other interior angle on the same side.`,
          `একটি রেখা দুটি সমান্তরাল রেখাকে ছেদ করেছে। একটি অন্তঃস্থ কোণ ${d(x)}°। একই পাশের অপর অন্তঃস্থ কোণটি নির্ণয় করো।`,
        ),
        answer: `${d(180)}° − ${d(x)}° = ${d(180 - x)}°`,
      };
    },
  },
  {
    chapter: 'lines',
    topic: 1,
    kind: 'descriptive',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const half = 20 + n;
      return {
        text: t(
          `In triangle ABC, AB = AC and angle A is ${d(2 * half)}°. Prove that the angles at the base are equal, and find each of them.`,
          `ABC ত্রিভুজে AB = AC এবং কোণ A = ${d(2 * half)}°। প্রমাণ করো যে ভূমিসংলগ্ন কোণ দুটি সমান এবং প্রতিটির মান নির্ণয় করো।`,
        ),
        answer: t(
          `The line from A that halves angle A makes two congruent triangles (side, angle, side), so angle B = angle C. Each is (${d(180)}° − ${d(2 * half)}°) ÷ ${d(2)} = ${d(90 - half)}°.`,
          `A কোণের সমদ্বিখণ্ডক দুটি সর্বসম ত্রিভুজ তৈরি করে (বাহু-কোণ-বাহু), তাই কোণ B = কোণ C। প্রতিটি (${d(180)}° − ${d(2 * half)}°) ÷ ${d(2)} = ${d(90 - half)}°।`,
        ),
      };
    },
  },
  {
    chapter: 'lines',
    topic: 1,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const [b, c] = [40 + n, 50 + n];
      return {
        text: t(
          `Side BC of triangle ABC is extended to D. Angle B is ${d(b)}° and angle A is ${d(c)}°.\n(a) What is an exterior angle?\n(b) Draw the figure and mark the exterior angle at C.\n(c) Find angle ACD and angle ACB.\n(d) Prove that the exterior angle of a triangle equals the sum of the two opposite interior angles.`,
          `ABC ত্রিভুজের BC বাহুকে D পর্যন্ত বাড়ানো হলো। কোণ B = ${d(b)}° এবং কোণ A = ${d(c)}°।\n(ক) বহিঃস্থ কোণ কাকে বলে?\n(খ) চিত্র এঁকে C বিন্দুর বহিঃস্থ কোণ চিহ্নিত করো।\n(গ) কোণ ACD ও কোণ ACB নির্ণয় করো।\n(ঘ) প্রমাণ করো যে ত্রিভুজের বহিঃস্থ কোণ বিপরীত অন্তঃস্থ কোণ দুটির সমষ্টির সমান।`,
        ),
        answer: t(
          `(a) The angle between one side and the extension of the next. (b) A triangle with BC extended to D. (c) ACD = ${d(b + c)}°, ACB = ${d(180 - b - c)}°. (d) A + B + ACB = ${d(180)}° and ACD + ACB = ${d(180)}°, so ACD = A + B.`,
          `(ক) একটি বাহু ও পরবর্তী বাহুর বর্ধিতাংশের মধ্যবর্তী কোণ। (খ) BC বাহু D পর্যন্ত বর্ধিত ত্রিভুজ। (গ) ACD = ${d(b + c)}°, ACB = ${d(180 - b - c)}°। (ঘ) A + B + ACB = ${d(180)}° এবং ACD + ACB = ${d(180)}°, তাই ACD = A + B।`,
        ),
      };
    },
  },
  {
    chapter: 'trigonometry',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, _level, { t, n: d }) => {
      const { a, b, c, ratio } = triangle(n);
      const show = (top: number, bottom: number) => `${d(top)}/${d(bottom)}`;
      const [x, y, z] = ratio;
      return {
        text: t(
          `In a right-angled triangle the side opposite angle θ is ${d(a)} cm and the side next to it is ${d(b)} cm. What is sin θ?`,
          `একটি সমকোণী ত্রিভুজে θ কোণের বিপরীত বাহু ${d(a)} সেমি এবং সন্নিহিত বাহু ${d(b)} সেমি। sin θ এর মান কত?`,
        ),
        options: [show(x, z), show(y, z), show(x, y), show(z, x)],
        answer: t(
          `The hypotenuse is ${d(c)} cm, so sin θ = ${d(a)}/${d(c)} = ${show(x, z)}`,
          `অতিভুজ ${d(c)} সেমি, তাই sin θ = ${d(a)}/${d(c)} = ${show(x, z)}`,
        ),
      };
    },
  },
  {
    chapter: 'trigonometry',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, _level, { t, n: d }) => {
      const { a, b, c } = triangle(n);
      return {
        text: t(
          `A right-angled triangle has a hypotenuse of ${d(c)} cm and a side of ${d(a)} cm opposite angle θ. Find tan θ.`,
          `একটি সমকোণী ত্রিভুজের অতিভুজ ${d(c)} সেমি এবং θ কোণের বিপরীত বাহু ${d(a)} সেমি। tan θ নির্ণয় করো।`,
        ),
        answer: t(
          `The side next to θ is ${d(b)} cm, so tan θ = ${d(a)}/${d(b)}`,
          `θ কোণের সন্নিহিত বাহু ${d(b)} সেমি, তাই tan θ = ${d(a)}/${d(b)}`,
        ),
      };
    },
  },
  {
    chapter: 'trigonometry',
    topic: 1,
    kind: 'descriptive',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const { a, b, c } = triangle(n);
      return {
        text: t(
          `Prove that (1 − sin²θ)(1 + tan²θ) = 1. Then check it for a right-angled triangle with sides ${d(a)}, ${d(b)} and ${d(c)}, where θ lies opposite the side ${d(a)}.`,
          `প্রমাণ করো যে (১ − sin²θ)(১ + tan²θ) = ১। এরপর ${d(a)}, ${d(b)} ও ${d(c)} বাহুবিশিষ্ট সমকোণী ত্রিভুজে এটি যাচাই করো, যেখানে θ কোণ ${d(a)} বাহুর বিপরীতে।`,
        ),
        answer: t(
          `cos²θ × sec²θ = 1. For the triangle: (${d(b)}/${d(c)})² × (${d(c)}/${d(b)})² = 1.`,
          `cos²θ × sec²θ = ১। ত্রিভুজের জন্য: (${d(b)}/${d(c)})² × (${d(c)}/${d(b)})² = ১।`,
        ),
      };
    },
  },
  {
    chapter: 'trigonometry',
    topic: 0,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const { a, b, c } = triangle(n);
      return {
        text: t(
          `A ladder ${d(c)} metres long leans against a wall. Its foot is ${d(b)} metres from the wall and makes an angle θ with the ground.\n(a) Write cos θ as a ratio of sides.\n(b) Draw the situation and name the sides.\n(c) How high does the ladder reach?\n(d) Show that sin²θ + cos²θ = 1 for this ladder.`,
          `${d(c)} মিটার লম্বা একটি মই দেয়ালে হেলানো আছে। মইয়ের গোড়া দেয়াল থেকে ${d(b)} মিটার দূরে এবং ভূমির সঙ্গে θ কোণ তৈরি করে।\n(ক) cos θ কে বাহুর অনুপাতে লেখো।\n(খ) চিত্র এঁকে বাহুগুলোর নাম লেখো।\n(গ) মইটি কত উঁচুতে পৌঁছায়?\n(ঘ) এই মইয়ের জন্য দেখাও যে sin²θ + cos²θ = ১।`,
        ),
        answer: t(
          `(a) Side next to θ over the hypotenuse. (b) Wall, ground and ladder form a right-angled triangle. (c) ${d(a)} m. (d) (${d(a)}² + ${d(b)}²)/${d(c)}² = ${d(a * a + b * b)}/${d(c * c)} = 1.`,
          `(ক) θ কোণের সন্নিহিত বাহু ভাগ অতিভুজ। (খ) দেয়াল, ভূমি ও মই একটি সমকোণী ত্রিভুজ। (গ) ${d(a)} মিটার। (ঘ) (${d(a)}² + ${d(b)}²)/${d(c)}² = ${d(a * a + b * b)}/${d(c * c)} = ১।`,
        ),
      };
    },
  },
  {
    chapter: 'measures',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [l, b] = [n + 10 + 2 * level, n + 4];
      const unit = (value: number) => t(`${d(value)} cm²`, `${d(value)} বর্গসেমি`);
      return {
        text: t(
          `A rectangle is ${d(l)} cm long and ${d(b)} cm wide. What is its area?`,
          `একটি আয়তক্ষেত্রের দৈর্ঘ্য ${d(l)} সেমি ও প্রস্থ ${d(b)} সেমি। এর ক্ষেত্রফল কত?`,
        ),
        options: choices(l * b, [2 * (l + b), l + b, 2 * l * b], unit),
        answer: `${d(l)} × ${d(b)} = ${unit(l * b)}`,
      };
    },
  },
  {
    chapter: 'measures',
    topic: 1,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [l, b, h] = [n + 6, n + 3, 2 + level];
      const unit = (value: number) => t(`${d(value)} cm³`, `${d(value)} ঘনসেমি`);
      return {
        text: t(
          `A box is ${d(l)} cm long, ${d(b)} cm wide and ${d(h)} cm high. What is its volume?`,
          `একটি বাক্সের দৈর্ঘ্য ${d(l)} সেমি, প্রস্থ ${d(b)} সেমি ও উচ্চতা ${d(h)} সেমি। এর আয়তন কত?`,
        ),
        options: choices(l * b * h, [l * b, l + b + h, 2 * (l * b + b * h + h * l)], unit),
        answer: `${d(l)} × ${d(b)} × ${d(h)} = ${unit(l * b * h)}`,
      };
    },
  },
  {
    chapter: 'measures',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [half, h] = [n + 2, n + 5 + level];
      return {
        text: t(
          `The base of a triangle is ${d(2 * half)} cm and its height is ${d(h)} cm. Find its area.`,
          `একটি ত্রিভুজের ভূমি ${d(2 * half)} সেমি এবং উচ্চতা ${d(h)} সেমি। এর ক্ষেত্রফল নির্ণয় করো।`,
        ),
        answer: t(
          `½ × ${d(2 * half)} × ${d(h)} = ${d(half * h)} cm²`,
          `½ × ${d(2 * half)} × ${d(h)} = ${d(half * h)} বর্গসেমি`,
        ),
      };
    },
  },
  {
    chapter: 'measures',
    topic: 1,
    kind: 'descriptive',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const [k, h] = [1 + (n % 3), 10 + n + level];
      const r = 7 * k;
      return {
        text: t(
          `A closed tin is a cylinder with a radius of ${d(r)} cm and a height of ${d(h)} cm. Find its volume and the area of its curved surface. Take π = 22/7.`,
          `একটি বন্ধ টিন বেলন আকৃতির, যার ব্যাসার্ধ ${d(r)} সেমি এবং উচ্চতা ${d(h)} সেমি। এর আয়তন ও বক্রতলের ক্ষেত্রফল নির্ণয় করো। π = ২২/৭ ধরো।`,
        ),
        answer: t(
          `Volume = πr²h = ${d(154 * k * k * h)} cm³. Curved surface = 2πrh = ${d(44 * k * h)} cm².`,
          `আয়তন = πr²h = ${d(154 * k * k * h)} ঘনসেমি। বক্রতল = ২πrh = ${d(44 * k * h)} বর্গসেমি।`,
        ),
      };
    },
  },
  {
    chapter: 'measures',
    topic: 0,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const [l, b, w, price] = [30 + 2 * n, 20 + n, 2, 50];
      const inner = (l - 2 * w) * (b - 2 * w);
      const path = l * b - inner;
      return {
        text: t(
          `A rectangular school garden is ${d(l)} m long and ${d(b)} m wide. Inside its border runs a path ${d(w)} m wide.\n(a) Write the formula for the area of a rectangle.\n(b) Find the length and the width of the garden without the path.\n(c) Find the area of the path.\n(d) Paving costs ${d(price)} taka for a square metre. Is a budget of ${d(path * price)} taka enough? Give your reason.`,
          `বিদ্যালয়ের একটি আয়তাকার বাগানের দৈর্ঘ্য ${d(l)} মিটার ও প্রস্থ ${d(b)} মিটার। সীমানার ভেতরের দিকে ${d(w)} মিটার চওড়া একটি পথ আছে।\n(ক) আয়তক্ষেত্রের ক্ষেত্রফলের সূত্র লেখো।\n(খ) পথ বাদে বাগানের দৈর্ঘ্য ও প্রস্থ নির্ণয় করো।\n(গ) পথের ক্ষেত্রফল নির্ণয় করো।\n(ঘ) প্রতি বর্গমিটার বাঁধাতে ${d(price)} টাকা লাগে। ${d(path * price)} টাকার বাজেট কি যথেষ্ট? যুক্তি দাও।`,
        ),
        answer: t(
          `(a) Length × width. (b) ${d(l - 2 * w)} m and ${d(b - 2 * w)} m. (c) ${d(l * b)} − ${d(inner)} = ${d(path)} m². (d) ${d(path)} × ${d(price)} = ${d(path * price)} taka, so it is exactly enough.`,
          `(ক) দৈর্ঘ্য × প্রস্থ। (খ) ${d(l - 2 * w)} মিটার ও ${d(b - 2 * w)} মিটার। (গ) ${d(l * b)} − ${d(inner)} = ${d(path)} বর্গমিটার। (ঘ) ${d(path)} × ${d(price)} = ${d(path * price)} টাকা, অর্থাৎ ঠিক যথেষ্ট।`,
        ),
      };
    },
  },
  {
    chapter: 'statistics',
    topic: 0,
    kind: 'mcq',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const m = 14 + n + 5 * level;
      const values = [m + 3, m - 4, m + 2, m, m - 1];
      return {
        text: t(
          `What is the mean of ${values.map(d).join(', ')}?`,
          `${values.map(d).join(', ')} সংখ্যাগুলোর গড় কত?`,
        ),
        options: choices(m, [m + 1, m - 1, m + 2], d),
        answer: `${d(5 * m)} ÷ ${d(5)} = ${d(m)}`,
      };
    },
  },
  {
    chapter: 'statistics',
    topic: 0,
    kind: 'short',
    most: 40,
    write: (n, level, { t, n: d }) => {
      const m = 20 + n + level;
      const values = [m + 6, m - 2, m + 1, m - 7, m, m + 9, m - 4];
      return {
        text: t(
          `Find the median of ${values.map(d).join(', ')}.`,
          `${values.map(d).join(', ')} সংখ্যাগুলোর মধ্যক নির্ণয় করো।`,
        ),
        answer: t(
          `In order: ${[...values]
            .sort((a, b) => a - b)
            .map(d)
            .join(', ')}. The middle one is ${d(m)}.`,
          `ক্রমানুসারে: ${[...values]
            .sort((a, b) => a - b)
            .map(d)
            .join(', ')}। মাঝের সংখ্যা ${d(m)}।`,
        ),
      };
    },
  },
  {
    chapter: 'statistics',
    topic: 0,
    kind: 'descriptive',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const counts = [3 + (n % 4), 6 + n, 8 + (n % 5), 4];
      const marks = [10, 20, 30, 40];
      const all = counts.reduce((a, b) => a + b, 0);
      const total = counts.reduce((a, b, index) => a + b * marks[index]!, 0);
      const rows = marks.map((mark, index) => `${d(mark)}: ${d(counts[index]!)}`).join('; ');
      return {
        text: t(
          `The marks of a class test and the number of students who got them are: ${rows}. Make a frequency table and find the mean.`,
          `একটি শ্রেণি পরীক্ষার নম্বর এবং সেই নম্বর পাওয়া শিক্ষার্থীর সংখ্যা: ${rows}। গণসংখ্যা সারণি তৈরি করে গড় নির্ণয় করো।`,
        ),
        answer: t(
          `Students: ${d(all)}. Sum of mark × number: ${d(total)}. Mean: ${d(total)} ÷ ${d(all)} ≈ ${d(round(total / all))}.`,
          `শিক্ষার্থী: ${d(all)}। নম্বর × সংখ্যার সমষ্টি: ${d(total)}। গড়: ${d(total)} ÷ ${d(all)} ≈ ${d(round(total / all))}।`,
        ),
      };
    },
  },
  {
    chapter: 'statistics',
    topic: 0,
    kind: 'creative',
    most: 30,
    write: (n, _level, { t, n: d }) => {
      const m = 30 + n;
      const values = [m - 5, m + 4, m, m - 3, m + 4];
      return {
        text: t(
          `A school canteen counts its visitors on five days: ${values.map(d).join(', ')}.\n(a) What is the mode?\n(b) Write the numbers in order and give the median.\n(c) Find the mean.\n(d) On a sixth day ${d(m + 12)} visitors come. How does the mean change, and what does that tell the canteen?`,
          `একটি বিদ্যালয়ের ক্যান্টিনে পাঁচ দিনে দর্শনার্থীর সংখ্যা: ${values.map(d).join(', ')}।\n(ক) প্রচুরক কাকে বলে?\n(খ) সংখ্যাগুলো ক্রমানুসারে সাজিয়ে মধ্যক লেখো।\n(গ) গড় নির্ণয় করো।\n(ঘ) ষষ্ঠ দিনে ${d(m + 12)} জন আসে। গড় কীভাবে বদলায় এবং তা থেকে ক্যান্টিন কী বুঝতে পারে?`,
        ),
        answer: t(
          `(a) The value that appears most often, here ${d(m + 4)}. (b) ${d(m)}. (c) ${d(5 * m)} ÷ ${d(5)} = ${d(m)}. (d) It rises to ${d(6 * m + 12)} ÷ ${d(6)} = ${d(m + 2)}. One busy day moves the mean, so more days should be counted.`,
          `(ক) যে মান সবচেয়ে বেশিবার আসে, এখানে ${d(m + 4)}। (খ) ${d(m)}। (গ) ${d(5 * m)} ÷ ${d(5)} = ${d(m)}। (ঘ) বেড়ে ${d(6 * m + 12)} ÷ ${d(6)} = ${d(m + 2)} হয়। একটি ব্যস্ত দিন গড় বদলে দেয়, তাই আরও দিন গণনা করা দরকার।`,
        ),
      };
    },
  },
];
