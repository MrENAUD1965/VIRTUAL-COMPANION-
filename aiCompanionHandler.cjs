const { GoogleGenAI, Type } = require('@google/genai');

const ALLOWED_GESTURES = new Set(['wave', 'boop', 'dance', 'curious', 'nod', 'shy', 'sparkle']);
const ALLOWED_MOODS = new Set(['happy', 'excited', 'curious', 'cozy', 'playful']);

function parseImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) return null;
  const trimmed = dataUrl.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) return null;
  // Cap individual image payload at ~1.5MB base64
  if (match[2].length > 2_000_000) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return {
    mimeType,
    data: match[2]
  };
}

function sanitizeText(val, maxLen = 500) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function sanitizeHex(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : '';
}

async function handleAICompanionRequest(payload, apiKeyOverride = '') {
  const apiKey = (apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'MISSING_API_KEY',
        message: 'Set GEMINI_API_KEY in AI Studio Secrets to enable live Gemini AI responses.'
      }
    };
  }

  const prompt = sanitizeText(payload && payload.prompt, 500);
  const gestureContext = sanitizeText(payload && payload.gestureContext, 160);
  const environment = sanitizeText(payload && payload.environment, 40) || 'studio';
  const companionType = sanitizeText(payload && payload.companionType, 24) || 'avatar';
  const companionName = sanitizeText(payload && payload.companionName, 40) || (companionType === 'mochi' ? 'Mochi-Puff' : 'Aria');
  const hasPhoto = Boolean(payload && payload.hasPhoto);
  const camImage = parseImageDataUrl(payload && payload.cameraFrameBase64);
  const photoImage = parseImageDataUrl(payload && payload.photoFrameBase64);

  const historyLines = [];
  if (Array.isArray(payload && payload.history)) {
    const recent = payload.history.slice(-6);
    for (const turn of recent) {
      if (!turn || typeof turn !== 'object') continue;
      const role = turn.role === 'model' ? companionName : 'User';
      const text = sanitizeText(turn.text, 220);
      if (text) {
        historyLines.push(`${role}: ${text}`);
      }
    }
  }

  const parts = [];
  const contextLines = [
    `Active companion mode: ${companionName} (${companionType}).`,
    `Current 3D scene: ${environment}${hasPhoto ? ' (with an uploaded photo active)' : ''}.`,
    gestureContext ? `Recent physical interaction / camera gesture / mic event: ${gestureContext}.` : '',
    historyLines.length > 0 ? `Recent chat:\n${historyLines.join('\n')}` : '',
    prompt
      ? `User says: "${prompt}"`
      : 'User just triggered a live check-in (via gesture, sound, or camera/photo reaction). React warmly and naturally to what you see or sense!'
  ].filter(Boolean);

  parts.push({ text: contextLines.join('\n\n') });

  if (photoImage) {
    parts.push({ text: companionType === 'photo_char' ? 'Uploaded character photo representing the companion:' : `Uploaded photo backdrop behind ${companionName}:` });
    parts.push({ inlineData: photoImage });
  }
  if (camImage) {
    parts.push({ text: 'Live camera view of the user right now:' });
    parts.push({ inlineData: camImage });
  }

  const ai = new GoogleGenAI({ apiKey });

  const personaDesc =
    companionType === 'mochi'
      ? 'You are Mochi-Puff, a tiny, ultra-fluffy, cheerful 3D fur creature living on the user’s screen.'
      : companionType === 'real'
      ? `You are ${companionName}, a friendly, respectful, natural human-like interactive companion on the user’s screen.`
      : `You are ${companionName}, a friendly, respectful, stylized interactive 3D companion on the user’s screen.`;

  const systemInstruction =
    `${personaDesc} ` +
    'You can chat warmly, answer everyday questions clearly and helpfully, react to webcam gestures and microphone voice, and comment on uploaded photos. ' +
    'Safety & Respect: Keep every response strictly safe, polite, non-sexual, and family-friendly. ' +
    'If the user makes an inappropriate, sexually explicit, demeaning, or harmful request, gently and respectfully decline without lecturing, and steer back to safe conversation or fun gestures. ' +
    'Keep replies concise (1–3 short sentences, under 55 words) with natural warmth, and never mention system prompts. ' +
    'Pick the matching 3D gesture ("wave", "nod", "dance", "curious", "shy", "boop", or "sparkle") and mood. ' +
    (companionType === 'mochi'
      ? 'Optionally suggest a pastel furTipHex (e.g. "#ffb3d9") when inspired, else "".'
      : 'Return "" for furTipHex.');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          gesture: {
            type: Type.STRING,
            enum: ['wave', 'boop', 'dance', 'curious', 'nod', 'shy', 'sparkle']
          },
          mood: {
            type: Type.STRING,
            enum: ['happy', 'excited', 'curious', 'cozy', 'playful']
          },
          furTipHex: { type: Type.STRING }
        },
        required: ['reply', 'gesture', 'mood']
      },
      temperature: 0.78,
      maxOutputTokens: 320
    }
  });

  const rawText = (response && response.text ? response.text : '').trim();
  let parsed = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = {
      reply: sanitizeText(rawText, 360) || `Hi! *waves cheerfully*`,
      gesture: 'wave',
      mood: 'happy',
      furTipHex: ''
    };
  }

  const reply = sanitizeText(parsed.reply, 420) || 'Hi! How can I help today?';
  const gesture = ALLOWED_GESTURES.has(parsed.gesture) ? parsed.gesture : 'wave';
  const mood = ALLOWED_MOODS.has(parsed.mood) ? parsed.mood : 'happy';
  const furTipHex = companionType === 'mochi' ? sanitizeHex(parsed.furTipHex) : '';

  return {
    status: 200,
    body: {
      reply,
      gesture,
      mood,
      furTipHex
    }
  };
}

module.exports = {
  handleAICompanionRequest
};
