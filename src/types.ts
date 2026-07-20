export type VoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Aoede';

export type PitchSetting = 'very_low' | 'low' | 'medium' | 'high' | 'very_high';

export type RateSetting = 'very_slow' | 'slow' | 'medium' | 'fast' | 'very_fast';

export type EmotionSetting = 
  | 'neutral' 
  | 'cheerful' 
  | 'excited' 
  | 'informative' 
  | 'serious' 
  | 'whisper' 
  | 'dramatic' 
  | 'scary';

export interface VoiceConfig {
  voiceName: VoiceName;
  pitch: PitchSetting;
  rate: RateSetting;
  emotion: EmotionSetting;
}

export interface ScriptSegment {
  id: string;
  text: string;
  voiceConfig: VoiceConfig;
  audioData?: string; // base64 encoded PCM data
  audioUrl?: string;  // client-side object URL
  duration?: number;  // duration in seconds
  status: 'idle' | 'generating' | 'success' | 'error';
  errorMessage?: string;
  isOfflineGenerated?: boolean;
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  segments: ScriptSegment[];
  fullScriptText?: string; // the raw dumped youtube script
  voiceConfig?: VoiceConfig; // workspace-level narrator voice settings
  combinedAudioData?: string; // base64 encoded merged WAV data
  combinedAudioUrl?: string;  // client-side object URL
}

export interface VoiceOption {
  name: VoiceName;
  gender: 'male' | 'female';
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { name: 'Kore', gender: 'female', description: 'Clear, engaging, and professional. Great for explanatory videos.' },
  { name: 'Puck', gender: 'male', description: 'Energetic, warm, and friendly. Excellent for reviews or gaming.' },
  { name: 'Aoede', gender: 'female', description: 'Clear, expressive, and natural. Ideal for narrations or stories.' },
  { name: 'Charon', gender: 'male', description: 'Deep, resonant, and serious. Perfect for suspense or tech news.' },
  { name: 'Fenrir', gender: 'female', description: 'Bold, expressive, and lively. Great for entertainment or stories.' },
];

export const PITCH_OPTIONS: { value: PitchSetting; label: string; description: string }[] = [
  { value: 'very_low', label: 'Very Low', description: 'Deep, commanding bass tones' },
  { value: 'low', label: 'Low', description: 'Subtly deeper, relaxed tones' },
  { value: 'medium', label: 'Medium', description: 'Standard natural voice pitch' },
  { value: 'high', label: 'High', description: 'Livelier, slightly higher voice' },
  { value: 'very_high', label: 'Very High', description: 'High-pitched, enthusiastic energy' },
];

export const RATE_OPTIONS: { value: RateSetting; label: string; speedMultiplier: string }[] = [
  { value: 'very_slow', label: 'Very Slow', speedMultiplier: '0.75x' },
  { value: 'slow', label: 'Slow', speedMultiplier: '0.9x' },
  { value: 'medium', label: 'Medium (Normal)', speedMultiplier: '1.0x' },
  { value: 'fast', label: 'Fast', speedMultiplier: '1.15x' },
  { value: 'very_fast', label: 'Very Fast', speedMultiplier: '1.3x' },
];

export const EMOTION_OPTIONS: { value: EmotionSetting; label: string; promptGuide: string }[] = [
  { value: 'neutral', label: 'Neutral', promptGuide: 'in a natural, neutral narration tone' },
  { value: 'cheerful', label: 'Cheerful', promptGuide: 'in a cheerful, bright, and happy tone' },
  { value: 'excited', label: 'Excited / Energetic', promptGuide: 'in an enthusiastic, highly energetic, and excited tone' },
  { value: 'informative', label: 'Informative / Explanatory', promptGuide: 'in a clear, precise, and highly informative educational tone' },
  { value: 'serious', label: 'Serious / Professional', promptGuide: 'in a serious, professional, and authoritative narration tone' },
  { value: 'whisper', label: 'Intimate / Soft Whisper', promptGuide: 'in a soft, intimate, whispered storytelling tone' },
  { value: 'dramatic', label: 'Dramatic / Intense', promptGuide: 'in a theatrical, intense, and highly dramatic narration tone' },
  { value: 'scary', label: 'Spooky / Suspenseful', promptGuide: 'in a dark, spooky, and suspenseful horror storytelling tone' },
];
