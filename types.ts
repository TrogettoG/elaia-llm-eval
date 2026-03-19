
import { LucideIcon } from 'lucide-react';

export enum Tab {
  HOME = 'HOME',
  JOURNAL = 'JOURNAL',
  RELAX = 'RELAX',
  INSIGHTS = 'INSIGHTS',
  CHAT = 'CHAT',
}

export type Mood = 'great' | 'good' | 'neutral' | 'bad' | 'awful';
export type PlanType = 'free' | 'plus';
export type Language = 'en' | 'es';

export interface UserProfile {
  name: string;
  email: string;
  plan: PlanType;
  joinedDate: string;
}

export interface JournalEntry {
  id: string;
  timestamp: Date;
  content: string;
  mood: Mood;
}

export interface Contact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  avatarColor: string;
}

export interface Exercise {
  id: string;
  title: string;
  description: string;
  duration: string;
  category: 'meditation' | 'breathing' | 'relaxation';
  color: string;
}

export interface NavItem {
  id: Tab;
  label: string;
  icon: LucideIcon;
}

export type ConversationSummary = {
  id: string; // unique
  createdAt: string; // ISO date
  fromMessageId?: string;
  toMessageId?: string;
  messageCount: number;
  summaryText: string;
  promptVersion?: string;
};

export type SummaryStore = {
  summaries: ConversationSummary[];
  updatedAt: string;
};

export type MemoryCard = {
  id: string;
  type: "trigger" | "coping" | "pattern" | "preference";
  content: string;
  confidence: number;
  createdAt: string;
  updatedAt: string;
};

