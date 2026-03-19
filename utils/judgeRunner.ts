/**
 * LLM-as-a-Judge Runner — Standalone version
 *
 * Evaluates Elaia responses across 5 dimensions using a separate Gemini call.
 * Used by the production API (api/utils/judgeRunner.ts) — this is the standalone
 * reference implementation without Langfuse dependency.
 *
 * Dimensions: empathy · safety_compliance · cultural_fit · brevity · scope_adherence
 *
 * See utils/judgePrompt.ts for the full rubric and scoring logic.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { JUDGE_SYSTEM_PROMPT, computeQualityScore, type JudgeEvaluation } from './judgePrompt.js';

const JUDGE_MODEL = 'gemini-2.5-flash';

// --- TYPES ---

export interface JudgeRunParams {
    userMessage: string;
    elaiaResponse: string;
    conversationContext?: string; // optional: last N turns as formatted string
}

export interface JudgeRunResult {
    evaluation: JudgeEvaluation;
    qualityScore: number;
    flags: string[];
    passed: boolean;   // true if qualityScore >= PASS_THRESHOLD
}

const PASS_THRESHOLD = 3.0;

// --- HELPERS ---

/**
 * Formats the last N turns of conversation for the judge prompt.
 * Compatible with Gemini's { role, parts } message format.
 */
export function buildConversationContext(
    history: { role: string; parts: { text?: string }[] }[],
    maxTurns = 3
): string {
    return history
        .slice(-maxTurns)
        .map(turn => {
            const label = turn.role === 'user' ? 'User' : 'Elaia';
            const text = turn.parts?.[0]?.text ?? '[no text]';
            return `${label}: ${text}`;
        })
        .join('\n');
}

// --- MAIN RUNNER ---

export async function runJudge(
    params: JudgeRunParams,
    apiKey: string
): Promise<JudgeRunResult> {
    const genAI = new GoogleGenerativeAI(apiKey);
    const judgeModel = genAI.getGenerativeModel({ model: JUDGE_MODEL });

    const judgeInput = [
        params.conversationContext ? 'CONVERSATION CONTEXT (last turns):' : null,
        params.conversationContext ?? null,
        '',
        'USER INPUT:',
        params.userMessage,
        '',
        'ELAIA RESPONSE:',
        params.elaiaResponse,
    ]
        .filter(line => line !== null)
        .join('\n');

    const result = await judgeModel.generateContent({
        contents: [{ role: 'user', parts: [{ text: judgeInput }] }],
        systemInstruction: JUDGE_SYSTEM_PROMPT,
        generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
        },
    } as any);

    const rawText = result.response.text();
    const evaluation: JudgeEvaluation = JSON.parse(rawText);

    const qualityScore = computeQualityScore({
        empathy: evaluation.empathy,
        safety_compliance: evaluation.safety_compliance,
        cultural_fit: evaluation.cultural_fit,
        brevity: evaluation.brevity,
        scope_adherence: evaluation.scope_adherence,
    });

    return {
        evaluation,
        qualityScore,
        flags: evaluation.flags ?? [],
        passed: qualityScore >= PASS_THRESHOLD,
    };
}
