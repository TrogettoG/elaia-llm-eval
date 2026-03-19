// src/prompts/elaia.base.ts
import { Language } from '../types.js';
import { ELAIA_PROMPTS, ElaiaPromptVersion } from './versions.js';

const DEV_MEMORY_TEST_MODE = process.env.NODE_ENV === 'development';

// Inline AppContextPack — mirrors src/utils/appContextPack.ts
// Defined here to avoid cross-boundary import (src/ → api/)
type Mood = 'great' | 'good' | 'neutral' | 'bad' | 'awful';

interface AppContextPack {
  journal: {
    latestEntry: {
      content: string;
      mood: Mood;
      date: string;
      isToday: boolean;
      isYesterday: boolean;
    } | null;
  };
  breathing: {
    lastSession: { daysAgo: number; exerciseType: string } | null;
    sessionsThisWeek: number;
  };
  panicButton: {
    wasUsedToday: boolean;
    wasUsedThisWeek: boolean;
    daysAgoLastUse: number | null;
  };
  streaks: {
    currentStreak: number;
    lastActiveDate: string;
  };
}

interface PromptContext {
  language: Language;
  appContext?: AppContextPack;
  version?: ElaiaPromptVersion;
  memoryCards?: any[]; // Array of MemoryCard objects for the AI to reference
  // Legacy fields — kept for backward compatibility with v1_0–v1_7
  latestEntry?: { content: string; mood: string } | null;
  absentYesterday?: boolean;
  previousDifficulty?: string | null;
}

// --- CONTEXT BLOCK BUILDER (v1_8+) ---

function buildContextBlock(ctx: AppContextPack | undefined): string {
  if (!ctx) return '';
  const lines: string[] = [];

  // JOURNAL
  if (ctx.journal.latestEntry) {
    const { content, mood, date, isToday, isYesterday } = ctx.journal.latestEntry;
    lines.push(`[DIARIO] Última entrada (${date}): "${content}". Ánimo: ${mood}.`);
  } else {
    lines.push(`[DIARIO] Sin entradas recientes.`);
  }

  // BREATHING
  if (ctx.breathing.lastSession) {
    lines.push(
      `[RESPIRACIÓN] Última sesión: hace ${ctx.breathing.lastSession.daysAgo} día(s). Esta semana: ${ctx.breathing.sessionsThisWeek} sesión(es).`
    );
  }

  // PANIC
  if (ctx.panicButton.wasUsedToday) {
    lines.push(`[PÁNICO] Usó el botón de pánico HOY. Tratar con especial cuidado.`);
  } else if (ctx.panicButton.wasUsedThisWeek) {
    lines.push(`[PÁNICO] Usó el botón hace ${ctx.panicButton.daysAgoLastUse} día(s).`);
  }

  // STREAK
  if (ctx.streaks.currentStreak > 1) {
    lines.push(`[RACHA] ${ctx.streaks.currentStreak} días activo consecutivos.`);
  }

  return lines.join('\n');
}

// --- LEGACY CONTEXT (v1_0–v1_7) ---

function buildLegacyContext(context: PromptContext): {
  journalContext: string;
  absenceContext: string;
  memoryContext: string;
} {
  const { latestEntry, absentYesterday, previousDifficulty, memoryCards } = context;

  const journalContext = latestEntry
    ? `[DATOS PRIVADOS] Entrada de hoy: "${latestEntry.content}". Ánimo: "${latestEntry.mood}".`
    : `[DATOS] Sin entrada de diario hoy.`;

  const absenceContext = absentYesterday
    ? '[HISTORY] User missed yesterday. Welcome them back warmly but casually.'
    : '[HISTORY] Consistent user.';

  const recentStruggleContext = previousDifficulty
    ? `[RECENT STRUGGLE] "${previousDifficulty}". Be gentle about this topic.`
    : '';

  let structuredMemoryContext = '';
  if (memoryCards && memoryCards.length > 0) {
    if (DEV_MEMORY_TEST_MODE) {
      console.log(`[MEMORY DEV] Injecting ${memoryCards.length} memory cards into context.`);
    }
    const formattedCards = memoryCards.map(c => `- [${c.type.toUpperCase()}] ${c.content}`).join('\\n');
    structuredMemoryContext = `[LONG-TERM MEMORY CARDS]\\nThe following are known traits, triggers, or coping mechanisms for this user. Use them subtly to adapt your empathy, but NEVER explicitly say "according to my memory".\\n${formattedCards}`;
  }

  const combinedMemoryContext = [recentStruggleContext, structuredMemoryContext].filter(Boolean).join('\\n\\n');

  return { journalContext, absenceContext, memoryContext: combinedMemoryContext };
}

// --- MAIN BUILDER ---

export const buildElaiaSystemPrompt = (context: PromptContext): string => {
  const { version = 'v1_8', memoryCards } = context;

  // Calcular fecha y hora actual en Argentina
  const now = new Date();
  const userTime = now.toLocaleString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  let template = ELAIA_PROMPTS[version] ?? ELAIA_PROMPTS['v1_7'];
  if (!template) {
    throw new Error(`[ELAIA] Prompt version "${version}" not found`);
  }
  template = template.replace('{{userTime}}', userTime);

  // v1_8+ uses AppContextPack
  if (version === 'v1_8') {
    const appContextBlock = buildContextBlock(context.appContext);
    template = template.replace('{{appContext}}', appContextBlock);

    // Memory cards still injected separately in v1_8
    let memContext = '';
    if (memoryCards && memoryCards.length > 0) {
      if (DEV_MEMORY_TEST_MODE) {
        console.log(`[MEMORY DEV] Injecting ${memoryCards.length} memory cards into context.`);
      }
      const formattedCards = memoryCards.map(c => `- [${c.type.toUpperCase()}] ${c.content}`).join('\\n');
      memContext = `[LONG-TERM MEMORY CARDS]\\nThe following are known traits, triggers, or coping mechanisms for this user. Use them subtly to adapt your empathy, but NEVER explicitly say "according to my memory".\\n${formattedCards}`;
    }
    template = template.replace('{{memoryContext}}', memContext);
  } else {
    // Legacy versions (v1_0–v1_7)
    const legacy = buildLegacyContext(context);
    template = template.replace('{{journalContext}}', legacy.journalContext);
    template = template.replace('{{absenceContext}}', legacy.absenceContext);
    template = template.replace('{{memoryContext}}', legacy.memoryContext);
  }

  return template.trim();
};