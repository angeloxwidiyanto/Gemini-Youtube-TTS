import React, { useState } from 'react';
import { Sparkles, FileText, Split, RefreshCcw } from 'lucide-react';

interface ScriptSplitterProps {
  onSplitScript: (segments: string[]) => void;
  isLoading?: boolean;
}

export default function ScriptSplitter({
  onSplitScript,
  isLoading = false,
}: ScriptSplitterProps) {
  const [scriptText, setScriptText] = useState('');
  const [splitMethod, setSplitMethod] = useState<'paragraph' | 'double-newline'>('paragraph');

  const handleSplit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scriptText.trim()) return;

    let parts: string[] = [];

    if (splitMethod === 'paragraph') {
      // Split by any newline, then filter out empty lines or short lines
      parts = scriptText
        .split('\n')
        .map(p => p.trim())
        .filter(p => p.length > 0);
    } else {
      // Split by double newline (logical sections)
      parts = scriptText
        .split(/\n\s*\n/)
        .map(p => p.trim())
        .filter(p => p.length > 0);
    }

    if (parts.length > 0) {
      onSplitScript(parts);
      setScriptText('');
    }
  };

  const handleLoadExample = () => {
    const exampleScript = `Hey everyone! Welcome back to the channel. Today, we are deep diving into some of the most mind-blowing physics mysteries of the cosmos.
    
Did you know that ninety-five percent of our universe is made up of dark matter and dark energy? We literally can't see it, touch it, or measure it directly. Yet, it controls the expansion of everything!

If you are excited to explore these black hole secrets, make sure to hit that subscribe button and ring the bell so you never miss an episode. Let's get right into it!`;
    
    setScriptText(exampleScript.replace(/ {4}/g, ''));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3 select-none">
        <div className="flex items-center gap-2">
          <Split size={16} className="text-indigo-600 animate-pulse" />
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Script Ingestion & Auto-Splitter</h3>
        </div>
        <button
          type="button"
          onClick={handleLoadExample}
          className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100/80 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          id="btn-load-example-script"
        >
          Load YouTube Example Script
        </button>
      </div>

      <form onSubmit={handleSplit} className="space-y-3">
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1 select-none">
            <FileText size={12} className="text-slate-400" />
            Paste your complete YouTube script below:
          </label>
          <textarea
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            placeholder="Introduce your hook, main content, and call-to-action here. Logical line breaks will automatically become individual narration segments..."
            className="w-full text-xs p-3.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 h-40 font-sans text-slate-700 leading-relaxed bg-slate-50/20"
            disabled={isLoading}
            id="textarea-script-ingestion"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 select-none">
          {/* Splicing options */}
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Split Mode:</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold cursor-pointer">
                <input
                  type="radio"
                  name="splitMethod"
                  checked={splitMethod === 'paragraph'}
                  onChange={() => setSplitMethod('paragraph')}
                  className="accent-indigo-600 cursor-pointer w-3.5 h-3.5"
                />
                <span>Every line break</span>
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold cursor-pointer">
                <input
                  type="radio"
                  name="splitMethod"
                  checked={splitMethod === 'double-newline'}
                  onChange={() => setSplitMethod('double-newline')}
                  className="accent-indigo-600 cursor-pointer w-3.5 h-3.5"
                />
                <span>Double newline (sections)</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={!scriptText.trim() || isLoading}
            className={`flex items-center gap-1 px-4.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer ${
              !scriptText.trim() || isLoading
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-slate-900 hover:bg-slate-800 text-white hover:scale-[1.01]'
            }`}
            id="btn-split-and-import"
          >
            <Sparkles size={13} />
            Split & Create Segments
          </button>
        </div>
      </form>
    </div>
  );
}
