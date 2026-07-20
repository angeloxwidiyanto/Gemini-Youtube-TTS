import React, { useState, useRef, useEffect } from 'react';
import { ScriptSegment, VoiceConfig, VOICE_OPTIONS, PITCH_OPTIONS, RATE_OPTIONS, EMOTION_OPTIONS } from '../types';
import { 
  Play, Pause, Trash2, RefreshCw, Sparkles, CheckCircle2, 
  XCircle, ChevronDown, ChevronUp, Plus, Sliders, VolumeX, Volume2
} from 'lucide-react';
import { formatDuration } from '../lib/audioUtils';

interface SegmentCardProps {
  key?: string;
  segment: ScriptSegment;
  index: number;
  onUpdateText: (id: string, text: string) => void;
  onUpdateConfig: (id: string, config: VoiceConfig) => void;
  onGenerate: (id: string, forceOffline?: boolean) => void | Promise<void>;
  onDelete: (id: string) => void;
  onAddBelow: (id: string) => void;
}

export default function SegmentCard({
  segment,
  index,
  onUpdateText,
  onUpdateConfig,
  onGenerate,
  onDelete,
  onAddBelow,
}: SegmentCardProps) {
  const [showConfig, setShowConfig] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // If the audio URL changes, reset player
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    }
  }, [segment.audioUrl]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const handlePlayPause = () => {
    if (!segment.audioUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(segment.audioUrl);
      
      audioRef.current.addEventListener('timeupdate', () => {
        if (audioRef.current) {
          const current = audioRef.current.currentTime;
          const duration = audioRef.current.duration || segment.duration || 1;
          setCurrentTime(current);
          setProgress((current / duration) * 100);
        }
      });

      audioRef.current.addEventListener('ended', () => {
        setIsPlaying(false);
        setProgress(0);
        setCurrentTime(0);
      });
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      // Pause any other playing audio on the page first (cooperative play)
      const allAudios = document.querySelectorAll('audio');
      allAudios.forEach((aud) => aud.pause());
      
      audioRef.current.play().catch(err => {
        console.error("Audio playback failed", err);
      });
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const value = parseFloat(e.target.value);
    const duration = audioRef.current.duration || segment.duration || 0;
    const newTime = (value / 100) * duration;
    audioRef.current.currentTime = newTime;
    setProgress(value);
    setCurrentTime(newTime);
  };

  const handleVoiceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onUpdateConfig(segment.id, {
      ...segment.voiceConfig,
      voiceName: e.target.value as any
    });
  };

  const handlePitchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onUpdateConfig(segment.id, {
      ...segment.voiceConfig,
      pitch: e.target.value as any
    });
  };

  const handleRateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onUpdateConfig(segment.id, {
      ...segment.voiceConfig,
      rate: e.target.value as any
    });
  };

  const handleEmotionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onUpdateConfig(segment.id, {
      ...segment.voiceConfig,
      emotion: e.target.value as any
    });
  };

  const wordCount = segment.text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div 
      className={`bg-white rounded-2xl border transition-all ${
        segment.status === 'generating' 
          ? 'border-indigo-300 ring-2 ring-indigo-50/50 shadow-sm' 
          : 'border-slate-200 hover:shadow-md'
      }`}
      id={`segment-card-${segment.id}`}
    >
      {/* Header index / status */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 bg-slate-50/50 rounded-t-2xl select-none">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-slate-400 bg-slate-200/60 px-2 py-0.5 rounded-full">
            #{index}
          </span>
          <span className="text-[10px] font-medium text-slate-500">
            {wordCount} words
          </span>
        </div>

        {/* Status indicator */}
        <div className="flex items-center gap-2">
          {segment.status === 'idle' && (
            <span className="text-[10px] text-slate-400 font-medium">Draft</span>
          )}
          {segment.status === 'generating' && (
            <span className="text-[10px] text-indigo-600 font-semibold flex items-center gap-1 animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
              Generating audio...
            </span>
          )}
          {segment.status === 'success' && (
            <div className="flex items-center gap-2">
              {segment.isOfflineGenerated && (
                <span className="text-[9px] bg-amber-50 text-amber-700 border border-amber-200/50 font-bold px-1.5 py-0.5 rounded-md flex items-center gap-1 select-none">
                  <Sparkles size={8} className="text-amber-500" />
                  Local Synth
                </span>
              )}
              <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 size={12} className="text-emerald-500" />
                Ready ({formatDuration(segment.duration || 0)})
              </span>
            </div>
          )}
          {segment.status === 'error' && (
            <span className="text-[10px] text-rose-600 font-semibold flex items-center gap-1">
              <XCircle size={12} className="text-rose-500" />
              Failed
            </span>
          )}
        </div>
      </div>

      {/* Script input area */}
      <div className="p-4 space-y-3">
        <textarea
          value={segment.text}
          onChange={(e) => onUpdateText(segment.id, e.target.value)}
          placeholder="Paste or write your narration paragraph here..."
          className="w-full text-xs text-slate-700 placeholder-slate-400 bg-transparent focus:outline-none focus:ring-0 leading-relaxed resize-none h-24"
          disabled={segment.status === 'generating'}
          id={`textarea-segment-${segment.id}`}
        />

        {/* Individual voice config overrides */}
        <div className="border-t border-slate-100/80 pt-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowConfig(!showConfig)}
              className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              id={`btn-toggle-config-${segment.id}`}
            >
              <Sliders size={11} className={showConfig ? 'text-indigo-600' : ''} />
              <span>Voice Override ({segment.voiceConfig.voiceName})</span>
              {showConfig ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>

            {/* Quick Generate trigger */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onGenerate(segment.id)}
                disabled={segment.status === 'generating' || !segment.text.trim()}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  segment.status === 'generating'
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm hover:scale-[1.01]'
                }`}
                id={`btn-generate-segment-${segment.id}`}
              >
                <RefreshCw size={11} className={segment.status === 'generating' ? 'animate-spin' : ''} />
                {segment.status === 'success' ? 'Regenerate Audio' : 'Generate Audio'}
              </button>
            </div>
          </div>

          {showConfig && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 p-3 bg-slate-50/70 border border-slate-100 rounded-lg animate-in fade-in slide-in-from-top-1 duration-200">
              {/* Voice select */}
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">Voice</label>
                <select
                  value={segment.voiceConfig.voiceName}
                  onChange={handleVoiceChange}
                  className="w-full text-[10px] p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer"
                >
                  {VOICE_OPTIONS.map(v => (
                    <option key={v.name} value={v.name}>{v.name}</option>
                  ))}
                </select>
              </div>

              {/* Style select */}
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">Style</label>
                <select
                  value={segment.voiceConfig.emotion}
                  onChange={handleEmotionChange}
                  className="w-full text-[10px] p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer"
                >
                  {EMOTION_OPTIONS.map(e => (
                    <option key={e.value} value={e.value}>{e.label}</option>
                  ))}
                </select>
              </div>

              {/* Pitch select */}
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">Pitch</label>
                <select
                  value={segment.voiceConfig.pitch}
                  onChange={handlePitchChange}
                  className="w-full text-[10px] p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer"
                >
                  {PITCH_OPTIONS.map(p => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>

              {/* Speed rate select */}
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">Speed</label>
                <select
                  value={segment.voiceConfig.rate}
                  onChange={handleRateChange}
                  className="w-full text-[10px] p-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white cursor-pointer"
                >
                  {RATE_OPTIONS.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Error Output block */}
      {segment.status === 'error' && segment.errorMessage && (
        <div className="px-4 py-3 bg-rose-50 border-t border-rose-100 text-[10px] text-rose-600 leading-normal flex flex-col gap-2 select-text">
          <div className="flex items-start gap-1.5">
            <XCircle size={12} className="shrink-0 mt-0.5 text-rose-400" />
            <div>{segment.errorMessage}</div>
          </div>
          <div className="pl-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onGenerate(segment.id)}
              className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-rose-200 text-rose-700 font-bold rounded-lg transition-colors cursor-pointer text-[9px]"
            >
              Retry Gemini API
            </button>
            <button
              type="button"
              onClick={() => onGenerate(segment.id, true)}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg transition-colors cursor-pointer text-[9px] flex items-center gap-1.5 shadow-sm"
            >
              <Sparkles size={10} />
              Use Offline Local Synth (Free & Instant)
            </button>
          </div>
        </div>
      )}

      {/* Audio playback player (if success) */}
      {segment.status === 'success' && segment.audioUrl && (
        <div className="px-4 py-3 bg-emerald-50/40 border-t border-slate-100 rounded-b-2xl flex items-center gap-3">
          <button
            type="button"
            onClick={handlePlayPause}
            className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full transition-transform hover:scale-105 shadow-sm shrink-0 cursor-pointer"
            id={`btn-play-audio-${segment.id}`}
          >
            {isPlaying ? <Pause size={12} /> : <Play size={12} className="translate-x-0.5" />}
          </button>

          {/* Player controls */}
          <div className="flex-1 flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 w-8 select-none">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min="0"
              max="100"
              value={progress}
              onChange={handleSeek}
              className="flex-1 accent-emerald-600 cursor-pointer h-1 rounded-lg bg-slate-200 appearance-none"
            />
            <span className="text-[10px] font-mono text-slate-500 w-8 text-right select-none">
              {formatDuration(segment.duration || 0)}
            </span>
          </div>

          {/* Mini active equalizer animation when playing */}
          {isPlaying && (
            <div className="flex items-end gap-0.5 h-3 w-5 select-none shrink-0" title="Audio playing">
              <span className="w-0.5 bg-emerald-500 animate-[bounce_0.8s_infinite_100ms] h-full rounded-sm"></span>
              <span className="w-0.5 bg-emerald-500 animate-[bounce_0.8s_infinite_300ms] h-2/3 rounded-sm"></span>
              <span className="w-0.5 bg-emerald-500 animate-[bounce_0.8s_infinite_500ms] h-5/6 rounded-sm"></span>
            </div>
          )}
        </div>
      )}

      {/* Segment action margins (Insert/Delete) */}
      <div className="px-4 py-2 border-t border-slate-100/50 bg-slate-50/20 rounded-b-2xl flex justify-between select-none">
        <button
          type="button"
          onClick={() => onDelete(segment.id)}
          className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-all cursor-pointer"
          title="Delete Segment"
          id={`btn-delete-segment-${segment.id}`}
        >
          <Trash2 size={13} />
        </button>

        <button
          type="button"
          onClick={() => onAddBelow(segment.id)}
          className="flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-indigo-600 hover:bg-indigo-50/50 px-2 py-0.5 rounded-lg transition-all cursor-pointer"
          title="Add Segment Below"
          id={`btn-add-segment-below-${segment.id}`}
        >
          <Plus size={11} />
          Add Below
        </button>
      </div>
    </div>
  );
}
