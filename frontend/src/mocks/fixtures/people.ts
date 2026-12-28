import type { LocalizedText } from '@/api/types';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

/** Everyone the records mention. None of these people exist. */
const rajarbag = {
  farhana: text('Farhana Sultana', 'ফারহানা সুলতানা'),
  mahbub: text('Mahbub Alam', 'মাহবুব আলম'),
  lutfor: text('Lutfor Haque', 'লুৎফর হক'),
  nurjahan: text('Nurjahan Begum', 'নূরজাহান বেগম'),
  kamrul: text('Kamrul Hasan', 'কামরুল হাসান'),
  nasrin: text('Nasrin Jahan', 'নাসরিন জাহান'),
  sadia: text('Sadia Afrin', 'সাদিয়া আফরিন'),
  golam: text('Golam Mostafa', 'গোলাম মোস্তফা'),
  habibur: text('Habibur Rahman', 'হাবিবুর রহমান'),
  shamima: text('Shamima Nasrin', 'শামীমা নাসরিন'),
  delwar: text('Delwar Hossain', 'দেলোয়ার হোসেন'),
  kaniz: text('Kaniz Fatema', 'কানিজ ফাতেমা'),
  rafiq: text('Rafiqul Islam', 'রফিকুল ইসলাম'),
  tahmid: text('Tahmid Rahman', 'তাহমিদ রহমান'),
  shirin: text('Shirin Rahman', 'শিরিন রহমান'),
  jahangir: text('Jahangir Kabir', 'জাহাঙ্গীর কবির'),
  selina: text('Selina Khatun', 'সেলিনা খাতুন'),
  anis: text('Anisur Rahman', 'আনিসুর রহমান'),
  roksana: text('Roksana Parvin', 'রোকসানা পারভীন'),
  rubina: text('Rubina Haque', 'রুবিনা হক'),
};

export type PersonKey = keyof typeof rajarbag;

/** Farhana works at all three schools and Nasrin at two. Everyone else differs. */
const shapla: Record<PersonKey, LocalizedText> = {
  ...rajarbag,
  mahbub: text('Rehana Begum', 'রেহানা বেগম'),
  lutfor: text('Monir Uddin', 'মনির উদ্দিন'),
  nurjahan: text('Shirin Sharmin', 'শিরিন শারমিন'),
  kamrul: text('Bilkis Ara', 'বিলকিস আরা'),
  sadia: text('Tania Akter', 'তানিয়া আক্তার'),
  golam: text('Ashraful Alam', 'আশরাফুল আলম'),
  habibur: text('Sohel Rana', 'সোহেল রানা'),
  shamima: text('Nargis Akter', 'নার্গিস আক্তার'),
  delwar: text('Babul Mia', 'বাবুল মিয়া'),
  kaniz: text('Rumana Islam', 'রুমানা ইসলাম'),
  rafiq: text('Shahidul Islam', 'শহীদুল ইসলাম'),
  tahmid: text('Arif Hossain', 'আরিফ হোসেন'),
  shirin: text('Salma Hossain', 'সালমা হোসেন'),
  jahangir: text('Nurul Amin', 'নুরুল আমিন'),
  selina: text('Hasina Banu', 'হাসিনা বানু'),
  anis: text('Mizanur Rahman', 'মিজানুর রহমান'),
  roksana: text('Lipi Khatun', 'লিপি খাতুন'),
  rubina: text('Shaheda Akter', 'শাহেদা আক্তার'),
};

const meghna: Record<PersonKey, LocalizedText> = {
  ...rajarbag,
  mahbub: text('Abdul Karim', 'আব্দুল করিম'),
  lutfor: text('Nazma Akter', 'নাজমা আক্তার'),
  nurjahan: text('Mahmuda Khanam', 'মাহমুদা খানম'),
  kamrul: text('Faruk Ahmed', 'ফারুক আহমেদ'),
  nasrin: text('Sabina Yasmin', 'সাবিনা ইয়াসমিন'),
  sadia: text('Moushumi Das', 'মৌসুমী দাস'),
  golam: text('Tariqul Islam', 'তারিকুল ইসলাম'),
  habibur: text('Zahid Hasan', 'জাহিদ হাসান'),
  shamima: text('Parveen Sultana', 'পারভীন সুলতানা'),
  delwar: text('Kazi Rashed', 'কাজী রাশেদ'),
  kaniz: text('Afroza Begum', 'আফরোজা বেগম'),
  rafiq: text('Mostafizur Rahman', 'মোস্তাফিজুর রহমান'),
  tahmid: text('Nabila Karim', 'নাবিলা করিম'),
  shirin: text('Rezaul Karim', 'রেজাউল করিম'),
  jahangir: text('Shafiqul Alam', 'শফিকুল আলম'),
  selina: text('Dilruba Yasmin', 'দিলরুবা ইয়াসমিন'),
  anis: text('Ruma Chowdhury', 'রুমা চৌধুরী'),
  roksana: text('Jamal Uddin', 'জামাল উদ্দিন'),
  rubina: text('Masud Parvez', 'মাসুদ পারভেজ'),
};

export const peopleBySchool: Record<string, Record<PersonKey, LocalizedText>> = {
  rajarbag,
  shapla,
  meghna,
};

/** People who belong to more than one school keep one ID everywhere. */
const shared: Record<string, readonly PersonKey[]> = {
  shapla: ['farhana', 'nasrin'],
  meghna: ['farhana'],
};

export const personId = (slug: string, key: PersonKey) =>
  slug === 'rajarbag' || shared[slug]?.includes(key) ? `usr_${key}` : `usr_${slug}_${key}`;
