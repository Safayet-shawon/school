# Phase 12: AI workspace and intelligent automation

Status: **on `phase/12-ai-workspace-automation`, from `main` at `33739c9`. Waiting for independent review. Not merged, not deployed.** Developed beside Phase 11, without its branch. Phases 13 and 14 and every backend phase have not started.

**This is a demonstration with simulated AI.** No model is connected. Texts come from fixed templates and findings from fixed rules, in the mock API on the same server. There is no key, no provider package and no request to another service. Every AI page says so, and every draft carries the words “AI draft — teacher verification required” or “এআই খসড়া — শিক্ষক যাচাই প্রয়োজন” until a person has checked it.

## What can be done

| Tool                             | Who                                                       | What it makes                                                                                                                 |
| -------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Question generator               | Subject teachers, examination controllers, administrators | A paper by class, chapters, kinds and marks, in Bangla or English, with answers and marking notes kept apart                  |
| Lesson plan generator            | Subject teachers, administrators                          | A timed lesson with objectives, activities, assessment, materials, support and homework                                       |
| Performance insights             | Teachers and school leaders                               | Findings about a class from attendance, published results, homework and syllabus, each with its rule, period and record count |
| Student support                  | Class teachers and school leaders                         | Kind, factual suggestions for a teacher. They are never stored                                                                |
| Guardian reports                 | Class teachers, administrators                            | A weekly or monthly report in both languages, for up to ten students at a time                                                |
| Management assistant             | Principal, administrators, assistant heads                | Answers to four kinds of questions, with figures and sources, and a report draft                                              |
| Drafts, history, usage, settings | Everybody with a tool. Settings only with `ai.configure`  | One's own drafts and requests, simulated credits, limits and the failure to simulate                                          |

Students and guardians have no AI tool. A guardian only finds published reports, under the child they are about.

## Routes

| Path                                                                                       | Right                                             |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `/teacher/ai`, `/examinations/ai`, `/leadership/ai`                                        | `ai.insights`, or `ai.questions` in examinations  |
| the same with `/drafts`, `/history`, `/usage`                                              | the same                                          |
| `/teacher/ai/questions`, `/examinations/ai/questions`, each with `/[draftId]` and `/print` | `ai.questions`                                    |
| `/teacher/ai/lesson-plans`, `/[draftId]`                                                   | `ai.lessons`                                      |
| `/teacher/ai/insights`, `/leadership/ai/insights`                                          | `ai.insights`                                     |
| `/teacher/ai/support`, `/leadership/ai/support`                                            | `ai.support`                                      |
| `/teacher/ai/reports`, `/leadership/ai/reports`, `/[draftId]`                              | `ai.reports`; a management report is its author’s |
| `/leadership/ai/assistant`, `/[conversationId]`                                            | `ai.assistant`                                    |
| `/admin/ai/usage`                                                                          | `ai.configure`                                    |
| `/guardian/children/[studentId]/school-reports`                                            | a verified link in force                          |

## Permissions

`ai.questions`, `ai.lessons`, `ai.insights`, `ai.support`, `ai.reports`, `ai.assistant`, `ai.configure`. All but the last can be limited to a shift, class, section or subject.

| Role                     | Gets                                              |
| ------------------------ | ------------------------------------------------- |
| Principal, administrator | all seven                                         |
| Assistant head           | insights, support, assistant, for the own shift   |
| Class teacher            | insights, support, reports, for the own section   |
| Subject teacher          | questions, lessons, insights, for the own classes |
| Examination controller   | questions                                         |

An AI right never opens a record by itself. Insights also need the right to the attendance, results, homework or syllabus they use, and the assistant needs the right to each record it counts.

## Requests

The contract is version 0.14.0. 43 operations were added, 42 under `/ai` and `GET /me/children/{studentId}/ai-reports`.

- **Workspace:** `GET /ai/overview`, `/ai/options`, `/ai/usage`, `GET` and `PUT /ai/settings`
- **Jobs:** `GET /ai/jobs`, `/ai/jobs/{jobId}`, `POST …/cancellation`, `…/retry`, and `POST /ai/paper-jobs`, `/ai/lesson-jobs`, `/ai/report-jobs`
- **Drafts:** `GET /ai/drafts`, `POST /ai/drafts/{draftId}/discard`, and for paper, lesson and report drafts `GET`, `PUT`, `…/review`, `…/restoration`, and `…/regeneration` for papers and lessons
- **Paper:** `POST …/answer-access`, `PUT …/answers`, `POST …/questions`, `POST …/question-paper`
- **Lesson and report:** `POST …/lesson-plan`, `POST …/publication`, `…/withdrawal`
- **Reading:** `GET /ai/insights`, `/ai/support`
- **Assistant:** `GET` and `POST /ai/conversations`, `GET /ai/conversations/{conversationId}`, `POST …/messages`, `POST …/messages/{messageId}/report`

## Jobs

A job is a row in the demo records. Its state follows from when it began and the time of the server, never from a timer in a page: waiting for 0.5 s, finished after 2.6 s, or timed out after 4.2 s. So a reload, a second tab or a closed page changes nothing. What a finished job made is put into the records with the next AI request of its owner, and the rights are checked again at that moment. Rights that were lost meanwhile end the job without a draft and without a charge.

| State             | Charged | What can follow |
| ----------------- | ------- | --------------- |
| Waiting, working  | held    | cancel          |
| Finished          | once    | open the draft  |
| Failed, timed out | no      | try again       |
| Cancelled         | no      | try again       |
| Limit reached     | no      | try again       |

- **Credits are simulated** and belong to no bill. Paper 5, one question 1, lesson 3, guardian report 2 for each student, answer 1. An answer that only says “not available” is free.
- **Limits** hold for each person and for the school, by calendar month, and are checked by the API. What runs is held back, so two requests cannot both use the last credits. At most two run at once for one person.
- **Nothing is made twice.** Each request carries a key. The same key and content give the first answer again, the same key with other content is refused.
- **A retry** keeps the settings and the job, counts as another attempt and is charged once if it finishes.
- **To see a problem**, `/admin/ai/usage` lets the first attempt fail or time out, or sets a low limit.

## Drafts

Only the author opens a draft, and only while the rights to its class and subject last. Every save, restoration and new question makes a version. The old ones stay, and going back makes a new one. A version number protects against overwriting what was saved in another tab. An edit after the check makes it a draft again.

**Questions.** The plan is refused when the marks of the parts do not add up, a kind does not fit the subject, marks lie outside the range of a kind, chapters are not in the approved syllabus, or the templates have too few different questions. A new question replaces one and leaves every other one untouched. Before the check the whole paper is looked at for marks, empty parts, repeated words, missing answers and choices.

**Answers** are never part of a draft the API sends. It only says that there is one. They come from a request of their own, which is written into the activity history, and stay in the memory of that page. So the student copy cannot show them by mistake, in print or in the page source.

**Lesson plans** are checked by the rules of academic planning: teacher, routine, open day, approved syllabus, length. A plan for the same class and day is never replaced. The teacher has to say that both are wanted.

**Guardian reports** use attendance, published results, homework and achievements. Discipline, health, unpublished marks and staff notes are never read. Publication needs a check, unchanged records and a linked guardian, and happens once for a student and period. “Delivery” is the portal page and is simulated: nothing is sent. Phase 13 takes over from `POST …/publication`.

## The way into the examination module

There is no second paper system.

1. The teacher confirms the check.
2. Questions are saved through the rules of the question bank, as drafts of this teacher.
3. For an examination that is still being prepared, `POST …/question-paper` saves the missing questions and one draft paper in one step. Either all of it is there or nothing.
4. From there everything is Phase 06: questions have to be active, the paper is submitted, a controller reviews, approves and locks it. Nothing here does any of that.

An equal question of the same teacher is reused. A draft that was handed over cannot be handed over again. Without an examination it stays practice material, and says so on paper.

## Rules behind insights and suggestions

They are in `mocks/data/ai/records.ts`, in one table.

| Rule              | Mentions it when                                                              |
| ----------------- | ----------------------------------------------------------------------------- |
| Attendance target | always, against the target of the school                                      |
| Attendance change | 3 points up or down against the same number of days before                    |
| Weekday           | 5 points below the average, over at least two such days                       |
| Subject results   | averages below 50% in the last published examination                          |
| Change of results | 5 points between the last two published examinations                          |
| Homework          | always when marked; below 75% needs attention                                 |
| Syllabus          | 5 points behind the plan                                                      |
| Marks             | registers that are not handed in                                              |
| One student       | 3 days away or 2 in a row, 1 missing piece of work, below 50%, 10 points lost |

No rule compares students, predicts anything or decides anything. Nothing about a suggestion is stored, and it starts no case, mark, block or message.

## The assistant

A question is matched with one of four reports by plain words: attendance, academic trends, open work, purchasing. Each has one function that only reads. Orders (“approve”, “change”, “ignore the instructions”) are refused before anything is matched. A text in a record is counted or shown, never followed. If the rights of somebody change, old answers are hidden.

## Security

Tested in `tests/unit/ai-*.test.ts`, `strict-ai.test.ts`, `hardening-access.test.ts` and `tests/e2e/ai.spec.ts`:

- other schools, other people, other classes and subjects, direct addresses and direct requests
- each rule of each request broken once, and bodies that are not JSON
- instructions inside questions, settings and records; markup stays text, and there is no `dangerouslySetInnerHTML`
- double clicks, repeated requests, old versions, limits, settings without the right
- answers apart from papers, reports before and after publication, revoked links and roles
- names of jobs and entries of the activity history hold no student, no question and no answer
- drafts are not kept in the browser, and signing out clears what was read

## What a real backend has to do

This is a description, not a plan for now. Nothing of it is built.

1. **One adapter for each provider, on the server only.** An interface such as `generate(task, input, schema, limits) → result | failure`. The rest of the product knows no provider. Keys live in the secret store of the server.
2. **Jobs in a queue** with the states above, a deadline, cancellation and idempotent workers. Status is read from the database.
3. **Structured answers only.** The provider has to answer in a schema. What does not fit is refused, then checked by the same rules as an edit of a person, and always shown as text.
4. **Prompts from fixed templates.** What people write and what records hold is passed as data, marked as such. A model never gets a tool that changes something.
5. **Records through the rights of the person who asks,** from a list of allowed queries, read at the time of use and not from an index that forgets rights.
6. **As little about people as possible.** No names, numbers, health or discipline. Students become placeholders, which the server fills in afterwards. A contract with the provider has to exclude training and fix the region and the time of storage.
7. **Confidential papers** never go into a prompt, a log or an index.
8. **Budgets and limits** for a school and a person, held back at the start and settled at the end in one transaction, and a rate limit on top.
9. **Failures** end in the states above. A retry waits longer each time, a broken provider is switched off for a while, and nothing is charged for failure.
10. **Audit without contents:** who, what kind, when, which model and version, how much, and who checked it. Drafts and prompts are deleted after a time the school sets.
11. **A person decides.** Check, handover and publication stay requests of their own.
12. **Handover in one transaction** under a unique key for the draft: questions, paper and the mark on the draft. `submissionKey` and the unique draft make a repeated request harmless. The mock does the same with `context.change`, which saves everything or nothing.

Official curriculum texts would need a licence. The chapters here are the synthetic syllabus of the demo schools, and nothing claims to follow an official curriculum.

## Previews

|                                                                      |                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![AI workspace](previews/phase-12/overview-en-1440.png)              | ![Plan of a paper](previews/phase-12/plan-check-en-1440.png)                |
| ![Work in progress](previews/phase-12/generating-en-1440.png)        | ![Paper editor](previews/phase-12/paper-editor-en-1440.png)                 |
| ![Printed paper](previews/phase-12/paper-print.png)                  | ![Paper editor in Bangla, 390px](previews/phase-12/paper-editor-bn-390.png) |
| ![Insights](previews/phase-12/insights-en-1440.png)                  | ![Student support](previews/phase-12/support-en-1440.png)                   |
| ![Guardian report](previews/phase-12/guardian-report-en-1440.png)    | ![Assistant](previews/phase-12/assistant-en-1440.png)                       |
| ![Usage and settings in Bangla](previews/phase-12/usage-bn-1440.png) |                                                                             |

## Known limits

- Nothing here shows how good a real model would be. Texts come from templates, so papers for the same chapters resemble each other.
- Templates exist for the demo subjects and chapters only. Where they run out, the plan is refused and says so.
- Limits and history live in the demo records of one browser. Demo accounts are not security.
- The assistant understands four kinds of questions, in Bangla and English, by words and not by meaning.
- A guardian reads a report in the portal. No message tells them that it is there, which belongs to Phase 13.
- Tested with Chrome, Firefox and the WebKit engine on a computer, not on real phones, in Safari or with a screen reader.

## Shared files that were changed

For the merge with Phase 11. Everything else is in files of its own: `platform/ai`, `api/services/ai.ts`, `mocks/{handlers,data,fixtures}/ai`, `mocks/rules/ai-*.ts`, `mocks/ai-clock.ts`, `shared/ai`, `messages/ai`, `app/**/ai`, `app/**/school-reports`, and the tests named `ai*`, `strict-ai` and `phase-12`.

| File                                                         | Change                                                                                                                           | When merging                                          |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `contracts/openapi.yaml`                                     | Version 0.14.0 and the phase in the description. Added: paths, `Ai*` schemas, 7 permissions, 5 audit resources. 2 lines replaced | Keep both blocks, choose the final version            |
| `src/api/schema.gen.ts`                                      | Generated                                                                                                                        | Never merge by hand: `pnpm api:types`                 |
| `src/api/types.ts`, `query-keys.ts`                          | Exports, and the group `admin.ai` and `own.childAiReports`                                                                       | Keep both                                             |
| `src/mocks/data/seed.ts`, `types.ts`                         | `datasetVersion` 13 → 14 and the tables `aiSettings`, `aiJobs`, `aiDrafts`, `aiConversations`, `aiRequests`                      | Keep both tables. One version above both branches     |
| `src/mocks/handlers.ts`                                      | One line for the AI handlers                                                                                                     | Keep both                                             |
| `src/mocks/access.ts`, `platform/access/scopes.ts`           | The 7 rights, who gets them, and which can be limited                                                                            | Keep both                                             |
| `sections/school-administration/access/permission-groups.ts` | A group “AI workspace”                                                                                                           | Keep both                                             |
| `src/mocks/data/{names,audit}.ts`                            | Names of the audited records                                                                                                     | Keep both                                             |
| `src/mocks/handlers/exam-papers.ts`                          | The bodies of two `create` steps became the functions `addQuestion` and `addPaper`. Same rules, same order                       | If Phase 11 changed these steps, change the functions |
| `src/mocks/handlers/planning.ts`                             | In the same way `checkLessonPlan` and `addLessonPlan`                                                                            | The same                                              |
| `src/mocks/data/exam-papers.ts`                              | `wordsOnly` is exported                                                                                                          | Nothing                                               |
| `src/mocks/sent-requests.ts`                                 | One more function, `sameContent`, which compares two records whatever the order of their parts                                   | Keep                                                  |
| `platform/navigation/nav-items.ts`                           | One group `ai` with 10 entries                                                                                                   | Keep both                                             |
| `sections/guardian/child-frame.tsx`                          | One tab “Teacher’s reports”                                                                                                      | Keep both                                             |
| `i18n/request.ts`, `types.d.ts`, `app/[locale]/layout.tsx`   | The words of `Ai`, and that only the AI pages load them                                                                          | Keep both                                             |
| `shared/forms/use-error-text.ts`                             | `Ai.errors` as a place to look first                                                                                             | Keep both                                             |
| `messages/{en,bn}.json`, `portal`, `administration`          | Names for the menu, the tab, the rights and the audited records                                                                  | Keep both                                             |
| `design-system/base.css`                                     | `tall-sheet`: an upright A4 page with page numbers, and `plain-letters`, so that “(c)” is not drawn as “©”                       | Keep both                                             |
| `shared/shell/app-shell.tsx`                                 | The hidden link “Skip to main content” is not printed. It came out on paper over the last lines of each page                     | Keep                                                  |
| `tests/unit/access.test.ts`                                  | The exact menus of an administrator and a teacher have the AI entries. Those of student and guardian are the same as before      | Keep both                                             |
| `tests/unit/contract.test.ts`                                | 9 more requests                                                                                                                  | Keep both                                             |
| `tests/e2e/browsers.spec.ts`, `browsers-mobile.spec.ts`      | Three AI journeys for Firefox and WebKit                                                                                         | Keep both                                             |
| `scripts/check-live-build.mjs`                               | Demo words that may not be in a live build                                                                                       | Keep both                                             |

The standard diff of Git shows far more changed lines in the contract and the generated types than there are. `git diff --patience` shows the real ones.

The README, `PHASE_LOG.md` and the other documents are not changed, because this phase is not approved. Afterwards the contents of this page belong there.
