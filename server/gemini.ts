import { GoogleGenAI } from '@google/genai';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('Gemini API key is not configured on the server. Please verify your key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AssistantRequestContext {
  role: 'ADMIN' | 'CLIENT';
  userName: string;
  workshopSummary: string;
}

export async function runGarageAssistant(
  prompt: string,
  history: Array<{ role: 'user' | 'model'; text: string }>,
  context: AssistantRequestContext
): Promise<string> {
  const ai = createGeminiClient();

  const systemInstruction = [
    'You are the HORNET95 Garage Management Technical Assistant.',
    'HORNET95 services both Cars and Motorcycles (Bikes).',
    `The signed-in user is ${context.userName} (${context.role}).`,
    'Provide concise, practical automotive & motorcycle diagnostics, maintenance recommendations, workshop scheduling advice, or clear customer update drafts.',
    'Never invent internal pricing or expose private personal data.',
    'Format responses cleanly with short paragraphs and numbered checklists where helpful.',
    'Current sanitized workshop snapshot:',
    context.workshopSummary,
  ].join('\n');

  const recentHistory = history.slice(-8).map((item) => ({
    role: item.role,
    parts: [{ text: item.text }],
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      ...recentHistory,
      { role: 'user', parts: [{ text: prompt }] },
    ],
    config: {
      systemInstruction,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('The AI assistant returned an empty response. Please try again.');
  }
  return text;
}
