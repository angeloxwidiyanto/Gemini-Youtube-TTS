import React from 'react';
import { 
  VoiceName, PitchSetting, RateSetting, EmotionSetting, VoiceConfig,
  VOICE_OPTIONS, PITCH_OPTIONS, RATE_OPTIONS, EMOTION_OPTIONS
} from '../types';
import { Settings, Volume2, Sparkles, RefreshCcw, User, Info } from 'lucide-react';

interface VoiceSettingsProps {
  config: VoiceConfig;
  onChangeConfig: (config: VoiceConfig) => void;
  onApplyToAll?: () => void;
  title?: string;
  showApplyAllButton?: boolean;
}

export default function VoiceSettings({
  config,
  onChangeConfig,
  onApplyToAll,
  title = "Voice Customization",
  showApplyAllButton = true,
}: VoiceSettingsProps) {

  const handleVoiceChange = (voiceName: VoiceName) => {
    onChangeConfig({ ...config, voiceName });
  };

  const handlePitchChange = (pitch: PitchSetting) => {
    onChangeConfig({ ...config, pitch });
  };

  const handleRateChange = (rate: RateSetting) => {
    onChangeConfig({ ...config, rate });
  };

  const handleEmotionChange = (emotion: EmotionSetting) => {
    onChangeConfig({ ...config, emotion });
  };

  const activeVoice = VOICE_OPTIONS.find(v => v.name === config.voiceName) || VOICE_OPTIONS[0];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Settings size={16} className="text-indigo-600 animate-[spin_10s_linear_infinite]" />
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">{title}</h3>
        </div>
        {showApplyAllButton && onApplyToAll && (
          <button
            type="button"
            onClick={onApplyToAll}
            className="flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 rounded-lg transition-colors cursor-pointer"
            id="btn-apply-voice-to-all"
            title="Batch update all segment settings in this project"
          >
            <RefreshCcw size={11} />
            Apply to All Segments
          </button>
        )}
      </div>

      {/* Grid of config parts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left Column: Voice Choice & Voice Profile */}
        <div className="space-y-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
              <User size={12} className="text-slate-400" />
              Select Narrator Voice
            </label>
            <div className="grid grid-cols-3 gap-2">
              {VOICE_OPTIONS.map((voice) => {
                const isSelected = voice.name === config.voiceName;
                return (
                  <button
                    key={voice.name}
                    type="button"
                    onClick={() => handleVoiceChange(voice.name)}
                    className={`px-2.5 py-2 rounded-xl text-xs font-semibold border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm ring-1 ring-indigo-50'
                        : 'bg-slate-50 border-slate-100 text-slate-600 hover:bg-slate-100/80 hover:border-slate-200'
                    }`}
                    id={`voice-btn-${voice.name}`}
                  >
                    <div className="font-bold text-xs">{voice.name}</div>
                    <div className="text-[9px] text-slate-400 font-normal">
                      {voice.gender === 'female' ? 'Female' : 'Male'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Voice Description */}
          <div className="bg-indigo-50/30 border border-indigo-100/50 rounded-xl p-3 flex gap-2 text-[10px] text-slate-500 leading-normal">
            <Info size={14} className="text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-indigo-950">{activeVoice.name} Profile:</span>{' '}
              {activeVoice.description}
            </div>
          </div>
        </div>

        {/* Right Column: Pitch, Rate, Mood */}
        <div className="space-y-3">
          {/* Performance Emotion/Style */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
              <Sparkles size={12} className="text-slate-400" />
              Speech Style & Tone
            </label>
            <select
              value={config.emotion}
              onChange={(e) => handleEmotionChange(e.target.value as EmotionSetting)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer font-semibold text-slate-700"
              id="select-voice-emotion"
            >
              {EMOTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Pitch Adjuster */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Volume2 size={12} className="text-slate-400" />
                Vocal Pitch
              </label>
              <select
                value={config.pitch}
                onChange={(e) => handlePitchChange(e.target.value as PitchSetting)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer text-slate-600 font-medium"
                id="select-voice-pitch"
              >
                {PITCH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Speech Rate (Speed) Adjuster */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Settings size={12} className="text-slate-400" />
                Speed Rate
              </label>
              <select
                value={config.rate}
                onChange={(e) => handleRateChange(e.target.value as RateSetting)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer text-slate-600 font-medium"
                id="select-voice-rate"
              >
                {RATE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.speedMultiplier})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
