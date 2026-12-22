import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '1mb' }));

interface ProofreadMistake {
  word: string;
  suggestion: string;
  reason: string;
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function normalizeTokenForMatch(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/^[("'“”‘’\[{।,.;:!?—–-]+|[)"'“”‘’\]}।,.;:!?—–-]+$/g, '')
    .trim();
}

function buildTokenCountMap(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const tokens = text.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    const clean = normalizeTokenForMatch(tok);
    if (!clean) continue;
    counts.set(clean, (counts.get(clean) ?? 0) + 1);
  }
  return counts;
}

app.post('/api/word/proofread', async (req, res) => {
  try {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = rawText.replace(/\u00A0/g, ' ').normalize('NFC').trim();

    if (!text || text.replace(/\s+/g, '').length < 2) {
      res.status(400).json({ error: 'যাচাই করার জন্য পর্যাপ্ত লেখা পাওয়া যায়নি।' });
      return;
    }

    if (text.length > 15000) {
      res.status(400).json({ error: 'একবারে সর্বোচ্চ ১৫,০০০ অক্ষরের লেখা যাচাই করা যাবে।' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !ai) {
      res.status(503).json({
        error: 'বানান যাচাই সেবা এই মুহূর্তে চালু নেই। তবে অতিরিক্ত স্পেস ভুল স্বয়ংক্রিয়ভাবে ধরা হয়েছে।',
      });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a strict, accurate Bangla and English typing-exam proofreader. ' +
        'Inspect the user text carefully and list EVERY genuinely misspelled word, typo, wrong Bangla matra/kar/conjunct (যুক্তবর্ণ), or misspelled English word. ' +
        'Rules:\n' +
        '1. Use standard Bangla Academy spelling for Bangla words and standard English spelling for English words.\n' +
        '2. Return the exact wrong word token as written in the input (without surrounding punctuation or quotes).\n' +
        '3. If the same misspelled word appears multiple times, include it once for each misspelled occurrence.\n' +
        '4. Do NOT flag valid words, acceptable alternate spellings, proper nouns (person names, village/city/district/office names), abbreviations, numbers, dates, emails, or URLs.\n' +
        '5. Do NOT flag spacing, extra spaces, or punctuation issues (spaces are checked separately).\n' +
        '6. Write "reason" briefly in Bengali (for example: "বানান ভুল", "যুক্তবর্ণ ভুল", "কার/মাত্রা ভুল").\n' +
        '7. If there are no spelling mistakes, return an empty "mistakes" array.',
      input: text,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            mistakes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  word: { type: 'string', description: 'Exact misspelled word from the input text.' },
                  suggestion: { type: 'string', description: 'Correct spelling of the word.' },
                  reason: { type: 'string', description: 'Short Bengali explanation of the mistake.' },
                },
                required: ['word', 'suggestion', 'reason'],
              },
            },
          },
          required: ['mistakes'],
        },
      },
    });

    const jsonText = interaction.output_text?.trim() || '{"mistakes":[]}';
    let parsed: { mistakes?: unknown };
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      res.status(502).json({ error: 'বানান যাচাইয়ের ফলাফল পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।' });
      return;
    }

    const tokenCounts = buildTokenCountMap(text);
    const usedCounts = new Map<string, number>();
    const rawMistakes = Array.isArray(parsed.mistakes) ? parsed.mistakes : [];
    const verifiedMistakes: ProofreadMistake[] = [];

    for (const item of rawMistakes) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const word = typeof obj.word === 'string' ? normalizeTokenForMatch(obj.word) : '';
      const suggestion = typeof obj.suggestion === 'string' ? obj.suggestion.normalize('NFC').trim() : '';
      const reason =
        typeof obj.reason === 'string' && obj.reason.trim()
          ? obj.reason.trim()
          : 'বানান ভুল';

      if (!word || !suggestion || word === suggestion) continue;
      if (!/[a-zA-Z\u0980-\u09FF\u0600-\u06FF]/.test(word)) continue;

      const available = tokenCounts.get(word) ?? 0;
      const used = usedCounts.get(word) ?? 0;
      if (available <= used) continue;

      usedCounts.set(word, used + 1);
      verifiedMistakes.push({ word, suggestion, reason });
    }

    res.json({ mistakes: verifiedMistakes });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Proofread API error:', message);
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'বানান যাচাইয়ের কোটা সাময়িকভাবে পূর্ণ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }
    if (message.includes('403') || message.includes('401') || message.includes('API_KEY_INVALID')) {
      res.status(503).json({
        error: 'বানান যাচাই API কনফিগারেশনে সমস্যা আছে। Settings > Secrets থেকে API key যাচাই করুন।',
      });
      return;
    }
    res.status(500).json({
      error: 'বানান যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
