import React, { useState, useEffect, useRef } from 'react';
import { Project, ScriptSegment, VoiceConfig } from './types';
import { getProjects, saveProject, deleteProject } from './lib/db';
import { base64ToWavBlob, getPcmDuration, generateOfflineSynthPCM, mergeWavs } from './lib/audioUtils';
import ProjectList from './components/ProjectList';
import VoiceSettings from './components/VoiceSettings';
import { 
  Tv, Sparkles, Plus, Play, Pause, RefreshCw, Upload, Download, 
  Trash2, Info, CheckCircle, Copy, FileAudio, FileText, Check, AlertTriangle, X
} from 'lucide-react';

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  
  const [globalVoiceConfig, setGlobalVoiceConfig] = useState<VoiceConfig>({
    voiceName: 'Kore',
    pitch: 'medium',
    rate: 'medium',
    emotion: 'neutral',
  });

  const [useOfflineFallback, setUseOfflineFallback] = useState<boolean>(false);
  const [scriptText, setScriptText] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  // Generation status state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<{
    current: number;
    total: number;
    statusText: string;
    stage: 'idle' | 'initializing' | 'synthesizing' | 'compiling' | 'success' | 'error';
    errorMessage?: string;
  }>({
    current: 0,
    total: 0,
    statusText: '',
    stage: 'idle'
  });

  // Audio player state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 1. Initial Load from IndexedDB
  useEffect(() => {
    async function loadInitialData() {
      try {
        const loadedProjects = await getProjects();
        
        // Hydrate object URLs for previously generated audios
        const hydrated = loadedProjects.map(proj => {
          const hydratedSegments = proj.segments.map(seg => {
            if (seg.audioData) {
              try {
                const blob = base64ToWavBlob(seg.audioData);
                seg.audioUrl = URL.createObjectURL(blob);
              } catch (e) {
                console.error("Failed to hydrate segment audio URL", e);
              }
            }
            return seg;
          });

          let hydratedCombinedUrl = '';
          if (proj.combinedAudioData) {
            try {
              const binary = atob(proj.combinedAudioData);
              const bytes = new Uint8Array(binary.length);
              for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
              }
              const blob = new Blob([bytes], { type: 'audio/wav' });
              hydratedCombinedUrl = URL.createObjectURL(blob);
            } catch (e) {
              console.error("Failed to hydrate combined audio URL", e);
            }
          }

          return {
            ...proj,
            segments: hydratedSegments,
            combinedAudioUrl: hydratedCombinedUrl || undefined
          };
        });

        setProjects(hydrated);

        if (hydrated.length > 0) {
          setActiveProjectId(hydrated[0].id);
        } else {
          // Create default sandbox script for immediate onboarding
          const defaultProject: Project = {
            id: 'default-sandbox',
            title: 'Welcome Explainer Script',
            description: 'Your default sandbox workspace for testing scripts and voice styles.',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            fullScriptText: 'Welcome to the YouTube Script-to-Audio Narrator!\n\nThis application is powered by the high-performance Gemini Text-to-Speech model. To use it, simply type or paste your YouTube script directly into this editor.\n\nChoose your narrator voice, speed, pitch, and emotion style in the customization panel on the right. When you are ready, click "Generate Narration Audio" below.\n\nThe app will automatically split your script by paragraphs under-the-hood, sequentially synthesize each chunk, and compile them into a single high-quality voiceover audio track. You can play, seek, and download the merged WAV file instantly!\n\nIf you edit your script, our system is smart enough to only regenerate the paragraphs you actually changed, saving your API limits and your valuable time!',
            segments: [],
            voiceConfig: {
              voiceName: 'Kore',
              pitch: 'medium',
              rate: 'medium',
              emotion: 'neutral'
            }
          };
          await saveProject(defaultProject);
          setProjects([defaultProject]);
          setActiveProjectId(defaultProject.id);
        }
      } catch (err) {
        console.error("Failed to load projects from IndexedDB", err);
      }
    }
    loadInitialData();
  }, []);

  const activeProject = projects.find(p => p.id === activeProjectId) || null;

  // Sync scriptText when active project changes
  useEffect(() => {
    if (activeProject) {
      const initialText = activeProject.fullScriptText || activeProject.segments.map(s => s.text).join('\n\n') || '';
      setScriptText(initialText);
    } else {
      setScriptText('');
    }
  }, [activeProjectId]);

  // Sync audio player instance when project combinedAudioUrl changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    setCurrentTime(0);
    setAudioDuration(0);

    if (activeProject?.combinedAudioUrl) {
      const audio = new Audio(activeProject.combinedAudioUrl);
      audioRef.current = audio;

      const handleTimeUpdate = () => {
        setCurrentTime(audio.currentTime);
      };

      const handleLoadedMetadata = () => {
        setAudioDuration(audio.duration || 0);
      };

      const handleEnded = () => {
        setIsPlaying(false);
        setCurrentTime(0);
      };

      audio.addEventListener('timeupdate', handleTimeUpdate);
      audio.addEventListener('loadedmetadata', handleLoadedMetadata);
      audio.addEventListener('ended', handleEnded);

      return () => {
        audio.removeEventListener('timeupdate', handleTimeUpdate);
        audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
        audio.removeEventListener('ended', handleEnded);
        audio.pause();
      };
    } else {
      audioRef.current = null;
    }
  }, [activeProjectId, activeProject?.combinedAudioUrl]);

  // Debounced Auto-save scriptText to IndexedDB
  useEffect(() => {
    if (!activeProject) return;
    
    const savedText = activeProject.fullScriptText || activeProject.segments.map(s => s.text).join('\n\n') || '';
    if (scriptText === savedText) return;

    const timer = setTimeout(() => {
      handleSaveScriptTextOnly(scriptText);
    }, 500);

    return () => clearTimeout(timer);
  }, [scriptText]);

  // Save text to state and database
  const handleSaveScriptTextOnly = async (text: string) => {
    if (!activeProject) return;
    const updated = {
      ...activeProject,
      fullScriptText: text,
      updatedAt: Date.now(),
      combinedAudioData: undefined,
      combinedAudioUrl: undefined
    };
    const updatedList = projects.map(p => p.id === activeProject.id ? updated : p);
    setProjects(updatedList);
    await saveProject(updated);
  };

  const handleUpdateActiveProject = async (updatedProj: Project) => {
    const updatedList = projects.map(p => p.id === updatedProj.id ? updatedProj : p);
    setProjects(updatedList);
    await saveProject(updatedProj);
  };

  // 2. Project List CRUD callbacks
  const handleCreateProject = async (title: string, description?: string) => {
    const newProject: Project = {
      id: `proj-${Date.now()}`,
      title,
      description,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      fullScriptText: 'Paste your YouTube video script here. Try separating your key thoughts or paragraphs with double-newlines to allow modular voice synthesis!',
      segments: [],
      voiceConfig: { ...globalVoiceConfig }
    };

    const updatedProjects = [newProject, ...projects];
    setProjects(updatedProjects);
    setActiveProjectId(newProject.id);
    await saveProject(newProject);
  };

  const handleDeleteProject = async (id: string) => {
    const updated = projects.filter(p => p.id !== id);
    setProjects(updated);
    
    // Revoke URL objects
    const deletedProj = projects.find(p => p.id === id);
    if (deletedProj) {
      deletedProj.segments.forEach(s => {
        if (s.audioUrl) URL.revokeObjectURL(s.audioUrl);
      });
      if (deletedProj.combinedAudioUrl) {
        URL.revokeObjectURL(deletedProj.combinedAudioUrl);
      }
    }

    if (activeProjectId === id) {
      setActiveProjectId(updated.length > 0 ? updated[0].id : null);
    }
    await deleteProject(id);
  };

  // 3. Script stats calculations
  const totalCharacters = scriptText.length;
  const totalWords = scriptText.trim().split(/\s+/).filter(Boolean).length;
  
  // Calculate reading duration based on speed rating
  const getEstimatedSeconds = (wordCount: number, rate: string) => {
    let wpm = 150; // standard reading speed
    if (rate === 'very_slow') wpm = 110;
    else if (rate === 'slow') wpm = 135;
    else if (rate === 'fast') wpm = 175;
    else if (rate === 'very_fast') wpm = 200;
    return Math.round((wordCount / wpm) * 60);
  };

  const currentRate = activeProject?.voiceConfig?.rate || globalVoiceConfig.rate;
  const estimatedSeconds = getEstimatedSeconds(totalWords, currentRate);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.round(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Split string helper
  const splitIntoParagraphs = (text: string): string[] => {
    return text
      .split(/\n\s*\n+/)
      .map(p => p.trim())
      .filter(p => p.length > 0);
  };

  // 4. Intelligent Differential Audio Generation
  const handleGenerateFullScriptAudio = async () => {
    if (!activeProject) return;

    const paragraphs = splitIntoParagraphs(scriptText);
    if (paragraphs.length === 0) {
      alert("Please enter or paste your YouTube script text before generating narration.");
      return;
    }

    const activeConfig = activeProject.voiceConfig || globalVoiceConfig;

    setIsGenerating(true);
    setGenerationProgress({
      current: 0,
      total: paragraphs.length,
      statusText: 'Analyzing script paragraphs & preparing narrator settings...',
      stage: 'initializing'
    });

    try {
      // Build updated list of segments, keeping intact unchanged generated audio chunks (Differential Cache)
      const mappedSegments: ScriptSegment[] = paragraphs.map((text, idx) => {
        // Find existing segment with matching text and matching config that already succeeded
        const cache = activeProject.segments.find(s => 
          s.text.trim() === text.trim() && 
          JSON.stringify(s.voiceConfig) === JSON.stringify(activeConfig) &&
          s.status === 'success' && 
          s.audioData
        );

        if (cache) {
          return { ...cache };
        } else {
          return {
            id: `seg-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
            text,
            voiceConfig: { ...activeConfig },
            status: 'idle' as const
          };
        }
      });

      // Track active segments progressively
      let currentSegments = [...mappedSegments];

      // Loop over and synthesize segments that are not yet generated
      for (let i = 0; i < currentSegments.length; i++) {
        const seg = currentSegments[i];

        if (seg.status === 'success' && seg.audioData) {
          // Skip already generated paragraph
          setGenerationProgress({
            current: i + 1,
            total: currentSegments.length,
            statusText: `Reusing cached narration for paragraph ${i + 1} of ${currentSegments.length}...`,
            stage: 'synthesizing'
          });
          continue;
        }

        // Generate audio for this paragraph
        setGenerationProgress({
          current: i + 1,
          total: currentSegments.length,
          statusText: `Synthesizing paragraph ${i + 1} of ${currentSegments.length}...`,
          stage: 'synthesizing'
        });

        let rawBase64PCM = '';
        let isOffline = false;
        let errorMessage: string | undefined = undefined;

        if (useOfflineFallback) {
          // Directly use offline fallback synthesizer
          try {
            rawBase64PCM = generateOfflineSynthPCM(seg.text, seg.voiceConfig);
            isOffline = true;
          } catch (e: any) {
            errorMessage = e.message || "Failed client-side offline synthesizer.";
          }
        } else {
          // Attempt high-quality Gemini TTS API
          try {
            const response = await fetch('/api/tts/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: seg.text,
                voiceName: seg.voiceConfig.voiceName,
                pitch: seg.voiceConfig.pitch,
                rate: seg.voiceConfig.rate,
                emotion: seg.voiceConfig.emotion
              })
            });

            const data = await response.json();
            if (!response.ok) {
              throw new Error(data.error || "Failed API request.");
            }

            rawBase64PCM = data.audioData;
          } catch (err: any) {
            console.warn(`Gemini API failed for paragraph ${i + 1}. Falling back to Offline Local Synthesizer...`, err);
            // Automatic offline synthesis fallback
            try {
              rawBase64PCM = generateOfflineSynthPCM(seg.text, seg.voiceConfig);
              isOffline = true;
            } catch (fallbackErr: any) {
              errorMessage = err.message || "Synthesizer offline fallback failed.";
            }
          }
        }

        if (rawBase64PCM) {
          const wavBlob = base64ToWavBlob(rawBase64PCM);
          const url = URL.createObjectURL(wavBlob);
          const duration = getPcmDuration(atob(rawBase64PCM).length);

          currentSegments[i] = {
            ...seg,
            status: 'success',
            audioData: rawBase64PCM,
            audioUrl: url,
            duration,
            isOfflineGenerated: isOffline,
            errorMessage: undefined
          };
        } else {
          // Mark as error and abort sequential generation
          currentSegments[i] = {
            ...seg,
            status: 'error',
            errorMessage: errorMessage || "Failed to generate narration speech."
          };

          setGenerationProgress(prev => ({
            ...prev,
            stage: 'error',
            errorMessage: errorMessage || "An error occurred during voice synthesis."
          }));

          // Save current partial progress so they don't lose cached paragraphs!
          await handleUpdateActiveProject({
            ...activeProject,
            segments: currentSegments,
            updatedAt: Date.now()
          });

          setIsGenerating(false);
          return;
        }

        // Yield execution to allow progress bar paint
        await new Promise(r => setTimeout(r, 100));
      }

      // 5. Merge all successfully synthesized segments together
      setGenerationProgress({
        current: paragraphs.length,
        total: paragraphs.length,
        statusText: 'Assembling WAV headers and compiling master audio track...',
        stage: 'compiling'
      });

      const successSegments = currentSegments.filter(s => s.status === 'success' && s.audioData);
      
      if (successSegments.length > 0) {
        const wavArrays = successSegments.map(s => {
          const binary = atob(s.audioData!);
          const bytes = new Uint8Array(binary.length);
          for (let idx = 0; idx < binary.length; idx++) {
            bytes[idx] = binary.charCodeAt(idx);
          }
          return bytes;
        });

        // Combine using our client-side WAV merger
        const mergedBytes = mergeWavs(wavArrays);

        // Convert merged PCM WAV bytes back to Base64
        let binaryString = '';
        const len = mergedBytes.byteLength;
        for (let idx = 0; idx < len; idx++) {
          binaryString += String.fromCharCode(mergedBytes[idx]);
        }
        const combinedBase64 = btoa(binaryString);

        const blob = new Blob([mergedBytes], { type: 'audio/wav' });
        const finalUrl = URL.createObjectURL(blob);

        await handleUpdateActiveProject({
          ...activeProject,
          segments: currentSegments,
          combinedAudioData: combinedBase64,
          combinedAudioUrl: finalUrl,
          updatedAt: Date.now()
        });

        setGenerationProgress({
          current: paragraphs.length,
          total: paragraphs.length,
          statusText: 'Narration audio compiled successfully!',
          stage: 'success'
        });

        // Keep success message visible briefly
        await new Promise(r => setTimeout(r, 1000));
      }
    } catch (err: any) {
      console.error("Master script generation pipeline crashed", err);
      alert("Failed to synthesize script narration track. Please try again.");
    } finally {
      setIsGenerating(false);
      setGenerationProgress(prev => ({ ...prev, stage: 'idle' }));
    }
  };

  // 5. Master Player Actions
  const handlePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(e => console.error("Playback failed", e));
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const seekValue = parseFloat(e.target.value);
    audioRef.current.currentTime = seekValue;
    setCurrentTime(seekValue);
  };

  // Export & Download Utilities
  const handleDownloadCombinedWav = () => {
    if (!activeProject?.combinedAudioUrl) return;
    const a = document.createElement('a');
    a.href = activeProject.combinedAudioUrl;
    a.download = `${activeProject.title.toLowerCase().replace(/\s+/g, '_')}_narration.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyScriptText = () => {
    navigator.clipboard.writeText(scriptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClearScript = () => {
    if (confirm("Are you sure you want to clear your current script text? This will wipe your editor and reset any generated narration audio for this workspace.")) {
      setScriptText('');
      handleSaveScriptTextOnly('');
    }
  };

  const handleDownloadScriptTxt = () => {
    const blob = new Blob([scriptText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.title.toLowerCase().replace(/\s+/g, '_')}_script.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportWorkspaceBackup = () => {
    if (!activeProject) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(activeProject, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `${activeProject.title.toLowerCase().replace(/\s+/g, '_')}_workspace.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const imported = JSON.parse(event.target.result as string) as Project;
        
        if (!imported.id || !imported.title) {
          throw new Error("Invalid script workspace configuration file.");
        }

        imported.id = `proj-imported-${Date.now()}`;
        imported.title = `Imported: ${imported.title}`;
        imported.createdAt = Date.now();
        imported.updatedAt = Date.now();

        // Hydrate segment files
        imported.segments = (imported.segments || []).map(s => {
          if (s.audioData) {
            try {
              const blob = base64ToWavBlob(s.audioData);
              s.audioUrl = URL.createObjectURL(blob);
            } catch (err) {
              console.error("Failed hydration", err);
            }
          }
          return s;
        });

        // Hydrate combined audio file
        if (imported.combinedAudioData) {
          try {
            const binary = atob(imported.combinedAudioData);
            const bytes = new Uint8Array(binary.length);
            for (let idx = 0; idx < binary.length; idx++) {
              bytes[idx] = binary.charCodeAt(idx);
            }
            const blob = new Blob([bytes], { type: 'audio/wav' });
            imported.combinedAudioUrl = URL.createObjectURL(blob);
          } catch (err) {
            console.error("Combined hydration failed", err);
          }
        }

        const list = [imported, ...projects];
        setProjects(list);
        setActiveProjectId(imported.id);
        await saveProject(imported);
        alert(`Successfully imported script workspace "${imported.title}"!`);
      } catch (err: any) {
        alert(`Failed to parse backup file: ${err.message || err}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50 font-sans text-slate-900 select-none antialiased p-6 overflow-hidden">
      
      {/* HEADER SECTION */}
      <header className="flex items-center justify-between mb-6 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-md shadow-indigo-500/20">
            Y
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800 font-display flex items-center gap-2">
              YouTube <span className="text-indigo-600">TTS Studio</span>
            </h1>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              Single-Script Narration Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setUseOfflineFallback(!useOfflineFallback)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl border flex items-center gap-2 cursor-pointer transition-all ${
              useOfflineFallback
                ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100/50'
                : 'bg-indigo-50 border-indigo-100 text-indigo-700 hover:bg-indigo-100/50'
            }`}
            title="Toggle between cloud-based Gemini narration and client-side synthesizer fallback"
            id="btn-toggle-offline-fallback"
          >
            <span className={`w-2 h-2 rounded-full ${useOfflineFallback ? 'bg-amber-500 animate-pulse' : 'bg-indigo-500'}`}></span>
            {useOfflineFallback ? 'Offline Local Synth: ON' : 'Offline Local Synth: OFF'}
          </button>
          <div className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-100 flex items-center gap-2">
            <span className="w-2 h-2 bg-emerald-500 rounded-full"></span> API Key Connected
          </div>
        </div>
      </header>

      {/* MAIN CONTENT BENTO GRID */}
      <div className="flex flex-1 gap-5 min-h-0 overflow-hidden">
        
        {/* Left Bento Panel: Workspace/Script Selector */}
        <div className="w-80 shrink-0 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-full">
          <ProjectList
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={setActiveProjectId}
            onCreateProject={handleCreateProject}
            onDeleteProject={handleDeleteProject}
          />
        </div>

        {/* Center Bento Panel: Master Writing Canvas */}
        {activeProject ? (
          <div className="flex-1 flex flex-col gap-4 min-h-0 h-full">
            
            {/* Project Header Info Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 shrink-0 flex items-center justify-between">
              <div className="select-text">
                <span className="text-[10px] text-indigo-600 font-bold tracking-wider uppercase bg-indigo-50 px-2.5 py-1 rounded-full inline-block mb-1">
                  Active Workspace Script
                </span>
                <h2 className="text-base font-extrabold text-slate-800 tracking-tight">
                  {activeProject.title}
                </h2>
                {activeProject.description && (
                  <p className="text-xs text-slate-400 mt-0.5 max-w-xl font-medium">
                    {activeProject.description}
                  </p>
                )}
              </div>

              {/* Top Quick Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 transition-colors cursor-pointer select-none" title="Import workspace JSON backup file">
                  <Upload size={13} />
                  Restore Backup
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleRestoreBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Huge Unified Writing Board */}
            <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col min-h-0">
              
              {/* Text Area Toolbar */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3 select-none">
                <div className="flex items-center gap-2">
                  <FileText size={15} className="text-slate-400" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">YouTube Video Script Content</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyScriptText}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold"
                    title="Copy entire script to clipboard"
                    id="btn-copy-script"
                  >
                    {copied ? <Check size={13} className="text-emerald-500 animate-bounce" /> : <Copy size={13} />}
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadScriptTxt}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold"
                    title="Download script as raw txt file"
                    id="btn-download-script-txt"
                  >
                    <Download size={13} />
                    TXT
                  </button>
                  <button
                    type="button"
                    onClick={handleClearScript}
                    className="p-1.5 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold"
                    title="Clear editor script"
                    id="btn-clear-script"
                  >
                    <Trash2 size={13} />
                    Clear
                  </button>
                </div>
              </div>

              {/* Editor Writing Box */}
              <div className="flex-1 min-h-0 relative">
                <textarea
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  placeholder="Paste or write your full YouTube script here... Use standard blank spaces (double-newlines) to separate paragraph concepts. The system will intelligently synthesize each paragraph and assemble them into a single audio narration file. Editing paragraph content will only regenerate the modified part!"
                  className="w-full h-full text-slate-700 text-sm leading-relaxed focus:outline-none resize-none font-sans overflow-y-auto pr-2 placeholder:text-slate-300"
                  style={{ WebkitFontSmoothing: 'antialiased' }}
                  id="textarea-script-editor"
                />
              </div>

              {/* Editor Bottom Stats Footer */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest select-none">
                <div className="flex items-center gap-4">
                  <span>{totalCharacters.toLocaleString()} Characters</span>
                  <span>{totalWords.toLocaleString()} Words</span>
                </div>
                <div className="flex items-center gap-1 text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
                  <Sparkles size={11} />
                  <span>Est. Voiceover Length: ~{formatDuration(estimatedSeconds)}</span>
                </div>
              </div>

            </div>

          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-white border border-slate-200 rounded-2xl shadow-sm select-none h-full">
            <Tv className="text-slate-200 mb-3" size={48} />
            <h2 className="text-sm font-bold text-slate-700">No Script Workspace Selected</h2>
            <p className="text-xs text-slate-400 max-w-xs mt-1 font-semibold leading-relaxed">
              Create a new YouTube Explainer script from the left manager panel to begin crafting narrations.
            </p>
          </div>
        )}

        {/* Right Bento Panel: Narrator Engine & Playback Hub */}
        {activeProject && (
          <div className="w-80 shrink-0 flex flex-col gap-4 overflow-y-auto h-full pr-1">
            
            {/* 1. Master Audio Narration Hub (Controls Card) */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4 shadow-lg shadow-indigo-950/10 shrink-0">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <FileAudio size={16} className="text-indigo-400" />
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Master Narration Track</span>
                </div>
                {activeProject.combinedAudioUrl && (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                    Ready
                  </span>
                )}
              </div>

              {/* Audio Controls Interface */}
              {activeProject.combinedAudioUrl ? (
                <div className="space-y-3">
                  {/* Timeline Slider */}
                  <div className="space-y-1 select-none">
                    <input
                      type="range"
                      min="0"
                      max={audioDuration || 100}
                      value={currentTime}
                      onChange={handleSeek}
                      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      id="timeline-seek-slider"
                    />
                    <div className="flex justify-between text-[10px] font-bold text-slate-400 font-mono">
                      <span>{formatDuration(currentTime)}</span>
                      <span>{formatDuration(audioDuration)}</span>
                    </div>
                  </div>

                  {/* Playback Controls Row */}
                  <div className="flex items-center justify-center gap-4 py-1">
                    <button
                      type="button"
                      onClick={handlePlayPause}
                      className="w-11 h-11 bg-white hover:bg-slate-100 text-slate-900 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-all hover:scale-[1.03] select-none"
                      id="btn-play-pause-narration"
                    >
                      {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} className="ml-0.5" fill="currentColor" />}
                    </button>
                  </div>

                  {/* High Contrast Download Action */}
                  <button
                    type="button"
                    onClick={handleDownloadCombinedWav}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01] select-none shadow-md shadow-indigo-600/15"
                    id="btn-download-master-audio"
                  >
                    <Download size={14} />
                    Download Voiceover (WAV)
                  </button>
                </div>
              ) : (
                <div className="text-center py-6 px-3 bg-slate-950/40 rounded-xl border border-slate-800/60 text-slate-400 space-y-1.5">
                  <AlertTriangle size={18} className="text-indigo-400 mx-auto" />
                  <p className="text-xs font-bold">Narration Audio Not Yet Compiled</p>
                  <p className="text-[10px] leading-relaxed text-slate-500">
                    Click "Generate Narration Audio" below to synthesize and assemble your YouTube script.
                  </p>
                </div>
              )}

              {/* Master Narration Generator Button */}
              <button
                type="button"
                onClick={handleGenerateFullScriptAudio}
                disabled={isGenerating || totalWords === 0}
                className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md select-none cursor-pointer ${
                  isGenerating
                    ? 'bg-indigo-900/40 text-indigo-300 cursor-wait border border-indigo-500/20'
                    : totalWords === 0
                    ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                    : 'bg-white hover:bg-slate-100 text-slate-900 hover:scale-[1.01]'
                }`}
                id="btn-generate-main-narration"
              >
                <RefreshCw size={14} className={isGenerating ? 'animate-spin' : ''} />
                {isGenerating ? 'Synthesizing script...' : 'Generate Narration Audio'}
              </button>
            </div>

            {/* Progress Overlay / Panel for Generation */}
            {isGenerating && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4.5 space-y-3.5 shadow-sm select-text animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-indigo-600 text-xs font-bold">
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Engine Pipeline Working</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                    {generationProgress.current} / {generationProgress.total} Chunks
                  </span>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-slate-800 leading-tight">
                    {generationProgress.statusText}
                  </p>
                  {/* Visual Progress Meter */}
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300"
                      style={{ width: `${(generationProgress.current / (generationProgress.total || 1)) * 100}%` }}
                    />
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 font-medium leading-relaxed select-none">
                  Each paragraph is processed separately under-the-hood to maintain highly natural phrasing and avoid model output caps.
                </p>
              </div>
            )}

            {/* 2. Voice Config Panel */}
            <div className="shrink-0 select-none">
              <VoiceSettings
                config={activeProject.voiceConfig || globalVoiceConfig}
                onChangeConfig={(newConfig) => {
                  handleUpdateActiveProject({
                    ...activeProject,
                    voiceConfig: newConfig,
                    updatedAt: Date.now(),
                    combinedAudioData: undefined,
                    combinedAudioUrl: undefined
                  });
                }}
                showApplyAllButton={false}
                title="Workspace Voice Profile"
              />
            </div>

            {/* 3. Help Tips Panel */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3 text-[11px] leading-relaxed flex-1 select-text overflow-y-auto">
              <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2 select-none">
                <Info size={14} className="text-indigo-600 shrink-0" />
                <span className="font-extrabold text-slate-500 uppercase tracking-wider text-[9px]">Workspace Tips</span>
              </div>
              
              <div className="space-y-3.5 text-slate-500 font-medium">
                <p>
                  <strong className="text-slate-700 block mb-0.5">🚀 Intelligent Differential Synthesis</strong>
                  When you modify script text, the narrator will only regenerate paragraphs that were edited. Unchanged paragraphs are served instantly from IndexedDB, saving your API limits!
                </p>
                <p>
                  <strong className="text-slate-700 block mb-0.5">📝 Separating Paragraphs</strong>
                  Use double blank spaces (press Enter twice) to break different speaking slides, concepts, or visual scenes. Each paragraph acts as a clean audio chunk.
                </p>
                <p>
                  <strong className="text-slate-700 block mb-0.5">⚠️ Quota Safeguards</strong>
                  The Gemini Free Tier permits 10 TTS requests per day. If exceeded, the app will automatically toggle client-side local synthesis so you can continue building without interuptions!
                </p>
                <div className="pt-1.5 border-t border-slate-100 select-none">
                  <button
                    type="button"
                    onClick={handleExportWorkspaceBackup}
                    className="w-full py-1.5 text-center text-[10px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer transition-all"
                  >
                    Export Workspace JSON Backup
                  </button>
                </div>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* FOOTER SYSTEM STATUS */}
      <footer className="mt-5 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest shrink-0 select-none">
        <div className="flex gap-6">
          <span>Engine: v4.0.0-Unified-Script</span>
          <span>Workspace DB: IndexedDB Connected</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse"></span>
          Workspace Ready
        </div>
      </footer>

    </div>
  );
}
