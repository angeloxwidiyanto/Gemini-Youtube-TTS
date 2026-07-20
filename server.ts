import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set body limits to accommodate large scripts
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // API health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // API for Text-to-Speech generation via Gemini
  app.post("/api/tts/generate", async (req, res) => {
    try {
      const { text, voiceName, pitch, rate, emotion } = req.body;

      if (!text || !text.trim()) {
        return res.status(400).json({ error: "Text is required" });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
        return res.status(500).json({ 
          error: "Gemini API Key is not configured. Please add your GEMINI_API_KEY in the Secrets panel in AI Studio's Settings menu." 
        });
      }

      // Initialize Google GenAI on the server
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Map parameters to expressive speech guidelines
      let pitchGuide = "medium pitch";
      if (pitch === "very_low") pitchGuide = "very deep, low-pitched commanding bass";
      else if (pitch === "low") pitchGuide = "relaxed, slightly lower pitch";
      else if (pitch === "high") pitchGuide = "slightly higher pitch, energetic";
      else if (pitch === "very_high") pitchGuide = "very high-pitched, enthusiastic and bright";

      let rateGuide = "normal pace (1.0x speed)";
      if (rate === "very_slow") rateGuide = "very slow, calm and measured pace (0.75x speed)";
      else if (rate === "slow") rateGuide = "slow and deliberate pace (0.9x speed)";
      else if (rate === "fast") rateGuide = "fast, high-energy and brisk pace (1.15x speed)";
      else if (rate === "very_fast") rateGuide = "very fast, rapid-fire and urgent pace (1.3x speed)";

      let emotionGuide = "natural, professional narration tone";
      if (emotion === "cheerful") emotionGuide = "cheerful, bright, friendly, and happy tone";
      else if (emotion === "excited") emotionGuide = "enthusiastic, highly energetic, and excited tone";
      else if (emotion === "informative") emotionGuide = "clear, educational, precise, and helpful explanatory tone";
      else if (emotion === "serious") emotionGuide = "serious, professional, steady, and authoritative narration tone";
      else if (emotion === "whisper") emotionGuide = "soft, intimate, whispered, and close storytelling tone";
      else if (emotion === "dramatic") emotionGuide = "theatrical, intense, pacing-rich, and highly dramatic tone";
      else if (emotion === "scary") emotionGuide = "dark, spooky, slow-creeping, and suspenseful horror storytelling tone";

      const prompt = `You are an expert voice narrator. Perform the text below with the following direction:
- Voice Emotion/Style: ${emotionGuide}
- Pitch: ${pitchGuide}
- Speaking Speed: ${rateGuide}

Strict performance requirement: Speak ONLY the content that appears after "START NARRATION". Do NOT speak "START NARRATION" or "END NARRATION". Do NOT add introductory remarks, meta-commentary, bracketed cues, or concluding summaries. Only speak the literal script text.

START NARRATION:
${text}
END NARRATION`;

      let finalVoiceName = voiceName || "Kore";
      if (finalVoiceName && typeof finalVoiceName === "string") {
        finalVoiceName = finalVoiceName.charAt(0).toUpperCase() + finalVoiceName.slice(1).toLowerCase();
      }

      // Map Zephyr and any other unsupported/unknown voices to valid Gemini prebuilt voices
      const VALID_GEMINI_VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Aoede"];
      if (finalVoiceName === "Zephyr") {
        finalVoiceName = "Aoede";
      } else if (!VALID_GEMINI_VOICES.includes(finalVoiceName)) {
        finalVoiceName = "Kore";
      }

      // Call the Gemini TTS model (gemini-3.1-flash-tts-preview)
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview",
        contents: prompt,
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: finalVoiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error("Gemini returned an empty audio response. Your text might contain unsupported formats or trigger filters.");
      }

      res.json({ audioData: base64Audio });
    } catch (err: any) {
      console.error("TTS Generation Error:", err);
      let errMsg = err.message || "Failed to generate audio via Gemini TTS";
      
      if (
        errMsg.includes("RESOURCE_EXHAUSTED") || 
        errMsg.includes("quota") || 
        errMsg.includes("429") ||
        (err.status === 429)
      ) {
        errMsg = "Gemini TTS Quota Limit Exceeded. The Gemini Free Tier allows up to 10 TTS requests per day. Please try again later, or configure a paid API Key in Settings > Secrets to continue.";
      } else if (
        errMsg.includes("INVALID_ARGUMENT") || 
        errMsg.includes("400") ||
        (err.status === 400)
      ) {
        errMsg = "Invalid request arguments or voice style config. Please try a different prebuilt voice or adjust the text contents.";
      }
      
      res.status(err.status || 500).json({ error: errMsg });
    }
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite development middleware mounted.");
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log("Serving static production files from:", distPath);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express server listening on port ${PORT}`);
  });
}

startServer();
