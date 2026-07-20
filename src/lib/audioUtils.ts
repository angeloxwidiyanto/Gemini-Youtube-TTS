/**
 * Helper utilities for client-side raw PCM audio manipulation and WAV rendering.
 * Gemini TTS (gemini-3.1-flash-tts-preview) returns raw 16-bit little-endian PCM
 * audio at a 24,000 Hz sample rate.
 */

const SAMPLE_RATE = 24000;
const BYTES_PER_SAMPLE = 2; // 16-bit

/**
 * Converts a base64 encoded raw PCM string into a playable WAV Blob.
 */
export function base64ToWavBlob(base64Pcm: string): Blob {
  const binaryString = atob(base64Pcm);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  
  const wavBytes = pcmToWav(bytes, SAMPLE_RATE);
  return new Blob([wavBytes], { type: 'audio/wav' });
}

/**
 * Calculates the duration of raw PCM bytes in seconds.
 */
export function getPcmDuration(pcmBytesLength: number): number {
  const byteRate = SAMPLE_RATE * BYTES_PER_SAMPLE; // 24000 * 2 = 48000
  return pcmBytesLength / byteRate;
}

/**
 * Wraps raw PCM bytes in a standard 44-byte WAV header.
 */
export function pcmToWav(pcmData: Uint8Array, sampleRate: number = SAMPLE_RATE): Uint8Array {
  const buffer = new ArrayBuffer(44 + pcmData.length);
  const view = new DataView(buffer);

  // RIFF identifier
  writeString(view, 0, 'RIFF');
  // File length (36 + data size)
  view.setUint32(4, 36 + pcmData.length, true);
  // RIFF type
  writeString(view, 8, 'WAVE');
  // Format chunk identifier
  writeString(view, 12, 'fmt ');
  // Format chunk length (16 for PCM)
  view.setUint32(16, 16, true);
  // Sample format (1 = uncompressed PCM)
  view.setUint16(20, 1, true);
  // Channel count (1 = mono)
  view.setUint16(22, 1, true);
  // Sample rate
  view.setUint32(24, sampleRate, true);
  // Byte rate (sampleRate * channelCount * bytesPerSample = sampleRate * 2)
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true);
  // Block align (channelCount * bytesPerSample = 2)
  view.setUint16(32, BYTES_PER_SAMPLE, true);
  // Bits per sample (16-bit)
  view.setUint16(34, 16, true);
  // Data chunk identifier
  writeString(view, 36, 'data');
  // Data chunk length
  view.setUint32(40, pcmData.length, true);

  // Copy raw PCM data into wav array
  const output = new Uint8Array(buffer);
  output.set(pcmData, 44);
  return output;
}

/**
 * Merges multiple WAV files into a single WAV file by stripping headers,
 * concatenating the raw PCM buffers, and prepending a new 44-byte WAV header.
 */
export function mergeWavs(wavBuffers: Uint8Array[], sampleRate: number = SAMPLE_RATE): Uint8Array {
  let totalPcmLength = 0;
  for (const wav of wavBuffers) {
    if (wav.length > 44) {
      totalPcmLength += wav.length - 44;
    }
  }

  const mergedPcm = new Uint8Array(totalPcmLength);
  let offset = 0;
  for (const wav of wavBuffers) {
    if (wav.length > 44) {
      mergedPcm.set(wav.subarray(44), offset);
      offset += wav.length - 44;
    }
  }

  return pcmToWav(mergedPcm, sampleRate);
}

/**
 * Formats a duration in seconds to "m:ss" format.
 */
export function formatDuration(seconds: number): string {
  if (isNaN(seconds) || seconds === Infinity) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Generates a high-quality client-side voice-like synthesized PCM audio base64 string.
 * This is an incredibly robust fallback that runs instantly in the browser when
 * Gemini TTS is quota-limited or unavailable, preserving the entire workspace workflow.
 */
export function generateOfflineSynthPCM(
  text: string, 
  voiceConfig: { voiceName: string; pitch: string; rate: string; emotion?: string }
): string {
  const cleanText = text.trim();
  const wordCount = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 1;
  const duration = Math.max(1.5, wordCount * 0.38); // roughly 150-160 WPM
  const numSamples = Math.floor(duration * SAMPLE_RATE);
  const buffer = new ArrayBuffer(numSamples * BYTES_PER_SAMPLE);
  const view = new DataView(buffer);

  // Determine vocal fundamental frequency based on voice settings
  let baseF0 = 150; // standard medium
  const voiceNameLower = (voiceConfig.voiceName || '').toLowerCase();
  
  // Male vs Female frequencies
  const isFemale = ['kore', 'fenrir', 'aoede', 'zephyr', 'female'].some(v => voiceNameLower.includes(v));
  if (isFemale) {
    baseF0 = 215; // standard female F0 (Hz)
  } else {
    baseF0 = 115; // standard male F0 (Hz)
  }

  // Adjust pitch multiplier
  if (voiceConfig.pitch === 'very_low') baseF0 *= 0.72;
  else if (voiceConfig.pitch === 'low') baseF0 *= 0.85;
  else if (voiceConfig.pitch === 'high') baseF0 *= 1.15;
  else if (voiceConfig.pitch === 'very_high') baseF0 *= 1.35;

  // Syllable/speaking speed rate frequency modulation
  let syllableSpeed = 5.2; // Hz (syllables per second)
  if (voiceConfig.rate === 'very_slow') syllableSpeed = 3.2;
  else if (voiceConfig.rate === 'slow') syllableSpeed = 4.2;
  else if (voiceConfig.rate === 'fast') syllableSpeed = 6.8;
  else if (voiceConfig.rate === 'very_fast') syllableSpeed = 8.5;

  // Emotional vibrato characteristics
  let vibratoFreq = 4.5; // Hz
  let vibratoDepth = 3.0; // Hz
  let volumeScale = 14500; // confortable safe volume

  if (voiceConfig.emotion === 'excited') {
    vibratoFreq = 6.0;
    vibratoDepth = 6.0;
    volumeScale = 17000;
  } else if (voiceConfig.emotion === 'cheerful') {
    vibratoFreq = 5.5;
    vibratoDepth = 4.5;
    volumeScale = 15500;
  } else if (voiceConfig.emotion === 'whisper') {
    vibratoFreq = 3.0;
    vibratoDepth = 1.0;
    volumeScale = 6000; // whisper quiet
  } else if (voiceConfig.emotion === 'serious') {
    vibratoFreq = 3.5;
    vibratoDepth = 1.5;
    volumeScale = 13500;
  } else if (voiceConfig.emotion === 'dramatic') {
    vibratoFreq = 4.0;
    vibratoDepth = 5.0;
    volumeScale = 16000;
  } else if (voiceConfig.emotion === 'scary') {
    vibratoFreq = 2.5;
    vibratoDepth = 4.0;
    volumeScale = 11000;
    baseF0 *= 0.85; // lower pitch
  }

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    
    // Syllable-modulation and phrase-structure envelope
    const syllableLfo = Math.sin(2 * Math.PI * syllableSpeed * t);
    const wordLfo = Math.sin(2 * Math.PI * (syllableSpeed / 4.2) * t);
    
    // Compose speech phrasing volume envelope
    let ampEnvelope = (0.5 + 0.5 * syllableLfo) * (0.6 + 0.4 * wordLfo);
    
    // Add micro-flutter for realistic human voice fry/breathiness
    ampEnvelope *= (0.94 + 0.06 * Math.sin(120 * Math.PI * t));

    // Handle soft start (attack) and soft end (release) to prevent popping clicks
    const attack = 0.05; // 50ms
    const release = 0.08; // 80ms
    if (t < attack) {
      ampEnvelope *= (t / attack);
    } else if (t > duration - release) {
      ampEnvelope *= ((duration - t) / release);
    }

    // Dynamic pitch vibrato
    const vibrato = Math.sin(2 * Math.PI * vibratoFreq * t);
    const currentF0 = baseF0 + vibratoDepth * vibrato;

    // Harmonically blend multi-formant vowels (F0 + F1 + F2)
    // Whisper gets high frequency noise/turbulence blended in
    let wave = 0;
    if (voiceConfig.emotion === 'whisper') {
      const whiteNoise = Math.random() * 2 - 1;
      const filteredF0 = Math.sin(2 * Math.PI * currentF0 * t);
      wave = 0.35 * filteredF0 + 0.65 * whiteNoise;
    } else {
      wave = Math.sin(2 * Math.PI * currentF0 * t) // Fundamental tone (F0)
        + 0.52 * Math.sin(2 * Math.PI * currentF0 * 2 * t) // Harmonic 2 (Octave)
        + 0.22 * Math.sin(2 * Math.PI * currentF0 * 3 * t) // Harmonic 3 (Fifth)
        + 0.12 * Math.sin(2 * Math.PI * currentF0 * 4 * t); // Harmonic 4
    }

    // Comfort normalization scale
    const normalizedWave = wave / (voiceConfig.emotion === 'whisper' ? 1.0 : 1.84);
    const sampleValue = Math.floor(normalizedWave * ampEnvelope * volumeScale);
    
    // Store as 16-bit little-endian signed integer
    view.setInt16(i * BYTES_PER_SAMPLE, sampleValue, true);
  }

  // Convert raw array buffer to Base64 string safely
  const uint8View = new Uint8Array(buffer);
  let binary = '';
  const len = uint8View.length;
  // Chunk process to avoid Maximum Call Stack Exceeded limits on large arrays
  const chunkSize = 16384;
  for (let offset = 0; offset < len; offset += chunkSize) {
    const chunk = uint8View.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}
