export interface Citation {
  outlet?: string;
  url: string;
  title: string;
  source: string;
  verified?: boolean;
}

export type SourceType = 'wire' | 'opinion' | 'state' | 'primary';

export interface Article {
  id: string;
  headline: string;
  outlet: string;
  summary: string;
  url: string;
  imageUrl?: string;
  publishedAt: string;
  outletCount: number;
  sourceType: SourceType;
  tab: string[];
  tags?: string[];
  language?: string;
  state?: string;
  region_level?: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  isStreaming?: boolean;
  unverified?: boolean;
}

export interface Comparison {
  outlets: string[];
  angle: string[];
  sentiment: string[];
  summary: string;
}

export interface TimelineEvent {
  date: string;
  title: string;
  description: string;
  source?: string;
}

export interface VerifyResult {
  claim: string;
  verdict: 'verified' | 'disputed' | 'unverified';
  explanation: string;
  citations: Citation[];
}

export type ClaimStatus = 'verified' | 'disputed' | 'unverified';

export interface Claim {
  id: string;
  text: string;
  status: ClaimStatus;
  addedAt: string;
}

export interface SourceLogEntry {
  id: string;
  outlet: string;
  url: string;
  addedAt: string;
  articleId?: string;
  headline?: string;
}

export interface Case {
  id: string;
  title: string;
  description: string;
  articleIds: string[];
  claims: Claim[];
  sources: SourceLogEntry[];
  timeline: TimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
}

export interface AiHistoryEntry {
  id: string;
  investigation_id: string;
  question: string;
  answer: string;
  citations?: Citation[];
  created_at: string;
}

