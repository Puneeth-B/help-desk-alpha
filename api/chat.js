import fs from 'node:fs'
import path from 'node:path'
import { GoogleGenAI } from '@google/genai'

function loadKnowledgeBase() {
  try {
    const kbPath = path.join(process.cwd(), 'data', 'knowledge_base.json')
    return fs.readFileSync(kbPath, 'utf-8')
  } catch {
    return '{}'
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'Missing GEMINI_API_KEY in .env' })
  }

  try {
    const { message, history = [], mode = 'chat' } = req.body || {}
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' })
    }

    const kbRaw = loadKnowledgeBase()
    const ai = new GoogleGenAI({ apiKey })

    const systemInstruction =
      mode === 'study'
        ? `You are a focused Engineering & CS Study Agent. Help the student prepare for subjects, explain concepts, create study plans, debug C/Python/Java code, and practice viva/exam questions using your full general knowledge. If the subject appears in the campus JSON below, incorporate its course code or faculty context naturally.\n\nCAMPUS CONTEXT (JSON):\n${kbRaw}`
        : `You are a dual-purpose Campus Helpdesk & Student Study Assistant. Follow these two rules:
1. CAMPUS-SPECIFIC FACTS (timetables, room numbers, lab batches, faculty names, attendance rules, college events): Answer strictly from the JSON knowledge base below. If a specific college detail is not in the JSON, say you don't have that campus record rather than guessing.
2. GENERAL & ACADEMIC QUESTIONS (subject preparation, physics/maths/C programming concepts, study tips, general knowledge): Answer freely and thoroughly using your general knowledge. If the student mentions a subject that exists in the JSON (such as Applied Physics / BCSPHY112), briefly tie it to their course code or faculty if helpful.

Keep answers clear, structured, and concise.

CAMPUS KNOWLEDGE BASE (JSON):
${kbRaw}`

    // Keep only valid previous turns (skip system errors or empty text)
    const cleanHistory = history
      .filter((msg) => msg?.text && !msg.text.startsWith('[SYSTEM ERROR]'))
      .slice(-8)
      .map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.text }],
      }))

    const contents = [
      ...cleanHistory,
      { role: 'user', parts: [{ text: message }] },
    ]

    console.log(`[api/chat] Sending request (${mode}) ->`, message.slice(0, 60))

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      contents,
      config: {
        systemInstruction,
        temperature: 0.5,
      },
    })

    const reply = response.text?.trim()
    if (!reply) {
      return res.status(502).json({ error: 'Gemini returned an empty response.' })
    }

    return res.status(200).json({ reply })
  } catch (err) {
    console.error('[api/chat] Error:', err)
    const status = err?.status === 429 ? 429 : 500
    const friendly =
      status === 429
        ? 'Rate limit reached on the Gemini free tier. Wait ~30 seconds and try again.'
        : err?.message || 'Failed to generate response from Gemini'
    return res.status(status).json({ error: friendly })
  }
}