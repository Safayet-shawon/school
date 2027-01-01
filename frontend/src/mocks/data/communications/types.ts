import type {
  CommunicationChannel,
  CommunicationDeliveryStatus,
  CommunicationNotice,
  CommunicationSource,
  LocalizedText,
  RoleId,
} from '@/api/types';

export type NoticeStep = CommunicationNotice['history'][number]['step'];

/** What the communication hub knows about a notice besides the notice itself. */
export interface NoticeHub {
  version: number;
  /** Whether it is scheduled or out already follows from its date. */
  stage: 'draft' | 'in_review' | 'released' | 'archived';
  classIds: string[];
  sectionIds: string[];
  roles: RoleId[];
  channels: CommunicationChannel[];
  templateId: string | null;
  changedAt: string;
  history: { at: string; byId: string; step: NoticeStep; note: string }[];
}

/** One simulated message to one person. Its words and the person's number are never kept here. */
export interface DeliveryRow {
  /** Made of its source, its channel and the person, so the same message cannot exist twice. */
  id: string;
  source: CommunicationSource;
  sourceId: string;
  /** The part of the school the source is about, when it is about one student. */
  studentId: string | null;
  title: LocalizedText;
  channel: CommunicationChannel;
  userId: string;
  status: CommunicationDeliveryStatus;
  attempts: number;
  at: string;
}

export interface ChannelChoice {
  version: number;
  sms: boolean;
  email: boolean;
  push: boolean;
}

export interface CommunicationData {
  deliveries: DeliveryRow[];
  /** Sources whose messages went out. Somebody who joins later is not sent an old notice. */
  sentSources: string[];
  channelChoices: Record<string, ChannelChoice>;
}
