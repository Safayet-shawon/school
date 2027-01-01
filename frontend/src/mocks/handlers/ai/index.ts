import { aiAssistantHandlers } from './assistant';
import { aiJobHandlers } from './jobs';
import { aiLessonHandlers } from './lessons';
import { aiPaperHandlers } from './papers';
import { aiRecordHandlers } from './records';
import { aiReportHandlers } from './reports';

/** The simulated AI workspace. There is no model behind it and no request leaves the server. */
export const aiHandlers = [
  ...aiRecordHandlers,
  ...aiJobHandlers,
  ...aiPaperHandlers,
  ...aiLessonHandlers,
  ...aiReportHandlers,
  ...aiAssistantHandlers,
];
