import React, { useState, useRef, useEffect } from 'react';
import { Project } from '../types';
import { 
  Download, FileAudio, FileText, Settings, Play, Pause, 
  Sparkles, CheckCircle, HelpCircle, Archive, AlertTriangle
} from 'lucide-react';
import { mergeWavs, formatDuration } from '../lib/audioUtils';

interface ExportPanelProps {
  project: Project;
  onUpdateCombinedAudio: (combinedBase64: string, combinedUrl: string) => void;
}

export default function ExportPanel({
  project,
  onUpdateCombinedAudio,
}: ExportPanelProps) {
  const [isCompiling, setIsCompiling] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const readySegments = project.segments.filter(s => s.status === 'success' && s.audioData);
  const totalSegments = project.segments.length;
  const isReadyToCompile = readySegments.length > 0;

  useEffect(() => {
    // Stop audio on unmount or project change
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [project.id]);

  const handleCompile = async () => {
    if (!isReadyToCompile) return;
    setIsCompiling(true);

    try {
      // Small artificial timeout for visual feedback
      await new Promise(resolve => setTimeout(resolve, 800));

      // 1. Gather all raw WAV Uint8Arrays from segments
      const wavArrays: Uint8Array[] = readySegments.map(s => {
        const binary = atob(s.audioData!);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
      });

      // 2. Merge them using our client-side wav utility
      const mergedWavBytes = mergeWavs(wavArrays);

      // 3. Convert back to base64 for state storage
      let binary = '';
      const len = mergedWavBytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(mergedWavBytes[i]);
      }
      const mergedBase64 = btoa(binary);

      // 4. Create object URL for local playback
      const blob = new Blob([mergedWavBytes], { type: 'audio/wav' });
      const objectUrl = URL.createObjectURL(blob);

      onUpdateCombinedAudio(mergedBase64, objectUrl);
    } catch (err) {
      console.error("WAV Compile failed", err);
      alert("Failed to compile audio segments. Please try again.");
    } finally {
      setIsCompiling(false);
    }
  };

  const handlePlayPause = () => {
    if (!project.combinedAudioUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(project.combinedAudioUrl);
      
      audioRef.current.addEventListener('timeupdate', () => {
        if (audioRef.current) {
          const current = audioRef.current.currentTime;
          const duration = audioRef.current.duration || 1;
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
      // Pause any other playing audio on the page
      const allAudios = document.querySelectorAll('audio');
      allAudios.forEach((aud) => aud.pause());

      audioRef.current.play().catch(err => {
        console.error("Merged playback failed", err);
      });
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const value = parseFloat(e.target.value);
    const duration = audioRef.current.duration || 0;
    const newTime = (value / 100) * duration;
    audioRef.current.currentTime = newTime;
    setProgress(value);
    setCurrentTime(newTime);
  };

  // Downloads the full compiled audio file
  const handleDownloadAudio = () => {
    if (!project.combinedAudioUrl) return;
    const a = document.createElement('a');
    a.href = project.combinedAudioUrl;
    a.download = `${project.title.toLowerCase().replace(/\s+/g, '_')}_narration.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Downloads script as a .txt file
  const handleDownloadScript = () => {
    const scriptText = project.segments.map((s, i) => `[Segment #${i + 1} - Voice: ${s.voiceConfig.voiceName}]\n${s.text}`).join('\n\n');
    const blob = new Blob([scriptText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/\s+/g, '_')}_script.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Backup project configuration in JSON format
  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(project, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `${project.title.toLowerCase().replace(/\s+/g, '_')}_workspace.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const totalDuration = readySegments.reduce((acc, s) => acc + (s.duration || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3 select-none">
        <Download size={16} className="text-indigo-600 animate-[bounce_2s_infinite]" />
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Compilation & Export</h3>
      </div>

      <div className="space-y-4">
        {/* Compilation Stats */}
        <div className="bg-slate-50 border border-slate-100 p-3.5 rounded-xl text-xs space-y-2 select-none">
          <div className="flex justify-between font-semibold text-slate-600">
            <span>Total script segments:</span>
            <span className="text-slate-800 font-bold">{totalSegments}</span>
          </div>
          <div className="flex justify-between font-semibold text-slate-600">
            <span>Audio ready to merge:</span>
            <span className={`${readySegments.length === totalSegments ? 'text-emerald-600' : 'text-amber-600'} font-bold`}>
              {readySegments.length} of {totalSegments} chunks
            </span>
          </div>
          {readySegments.length < totalSegments && (
            <div className="flex items-start gap-1.5 text-[10px] text-amber-600 bg-amber-50 p-2.5 rounded-lg border border-amber-100/60 leading-normal">
              <AlertTriangle size={12} className="shrink-0 mt-0.5" />
              <span>Some segments are missing audio. Merging will only compile the ready {readySegments.length} segments.</span>
            </div>
          )}
          <div className="border-t border-slate-200/60 pt-2 flex justify-between font-bold text-slate-800">
            <span>Total Combined Duration:</span>
            <span>{formatDuration(totalDuration)}</span>
          </div>
        </div>

        {/* Compile Master Audio Action */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCompile}
            disabled={!isReadyToCompile || isCompiling}
            className={`w-full py-2.5 rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              !isReadyToCompile || isCompiling
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200/40'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:scale-[1.01]'
            }`}
            id="btn-compile-master"
          >
            <Sparkles size={13} className={isCompiling ? 'animate-pulse' : ''} />
            {isCompiling ? 'Compiling segments...' : 'Compile Full Narration Track'}
          </button>
        </div>

        {/* Master Audio Playback Controls */}
        {project.combinedAudioUrl && (
          <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-4.5 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 select-none">
              <div className="flex items-center gap-1">
                <CheckCircle size={14} className="text-emerald-500 animate-bounce" />
                <span>Master Narration Compiled!</span>
              </div>
              <span className="font-mono text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                {formatDuration(totalDuration)}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handlePlayPause}
                className="p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full transition-transform hover:scale-105 shadow-md cursor-pointer shrink-0"
                id="btn-play-master"
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} className="translate-x-0.5" />}
              </button>

              <div className="flex-1 flex items-center gap-2">
                <span className="text-[10px] font-mono text-emerald-800 w-8 select-none font-bold">
                  {formatDuration(currentTime)}
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={progress}
                  onChange={handleSeek}
                  className="flex-1 accent-emerald-600 cursor-pointer h-1 rounded bg-slate-200 appearance-none"
                />
                <span className="text-[10px] font-mono text-emerald-800 w-8 text-right select-none font-bold">
                  {formatDuration(totalDuration)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Master Actions panel */}
        <div className="grid grid-cols-1 gap-2 pt-1 select-none">
          <button
            type="button"
            onClick={handleDownloadAudio}
            disabled={!project.combinedAudioUrl}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border cursor-pointer ${
              !project.combinedAudioUrl
                ? 'bg-slate-50 border-slate-200/50 text-slate-300 cursor-not-allowed'
                : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 shadow-sm'
            }`}
            id="btn-download-master-audio"
          >
            <FileAudio size={14} className="text-slate-500" />
            Download Compiled Audio (WAV)
          </button>

          <button
            type="button"
            onClick={handleDownloadScript}
            disabled={project.segments.length === 0}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border cursor-pointer ${
              project.segments.length === 0
                ? 'bg-slate-50 border-slate-200/50 text-slate-300 cursor-not-allowed'
                : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 shadow-sm'
            }`}
            id="btn-download-full-script"
          >
            <FileText size={14} className="text-slate-500" />
            Download Complete Script (.TXT)
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            disabled={project.segments.length === 0}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border cursor-pointer ${
              project.segments.length === 0
                ? 'bg-slate-50 border-slate-200/50 text-slate-300 cursor-not-allowed'
                : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 shadow-sm'
            }`}
            id="btn-download-json-workspace"
          >
            <Archive size={14} className="text-slate-500" />
            Export Workspace Backup (.JSON)
          </button>
        </div>
      </div>
    </div>
  );
}
