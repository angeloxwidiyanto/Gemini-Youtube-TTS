import React, { useState } from 'react';
import { Project } from '../types';
import { Plus, Folder, Trash2, Calendar, FileText, Music } from 'lucide-react';
import { formatDuration } from '../lib/audioUtils';

interface ProjectListProps {
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onCreateProject: (title: string, description?: string) => void;
  onDeleteProject: (id: string) => void;
}

export default function ProjectList({
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
}: ProjectListProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateProject(newTitle.trim(), newDesc.trim() || undefined);
    setNewTitle('');
    setNewDesc('');
    setIsCreating(false);
  };

  const getProjectStats = (project: Project) => {
    const totalSegments = project.segments.length;
    const generatedSegments = project.segments.filter(s => s.status === 'success');
    const totalDuration = project.segments.reduce((acc, s) => acc + (s.duration || 0), 0);
    const wordCount = project.segments.reduce((acc, s) => acc + s.text.trim().split(/\s+/).filter(Boolean).length, 0);

    return {
      totalSegments,
      generatedSegments: generatedSegments.length,
      totalDuration,
      wordCount,
    };
  };

  return (
    <div className="flex flex-col h-full bg-white select-none">
      <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center shrink-0">
        <h2 className="font-bold text-xs text-slate-600 uppercase tracking-wider">My Scripts</h2>
        <button
          onClick={() => setIsCreating(!isCreating)}
          className="p-1 hover:bg-slate-200 rounded-md text-slate-500 transition-colors cursor-pointer"
          title="Create New Project"
          id="btn-toggle-create-project"
        >
          <Plus size={18} />
        </button>
      </div>

      <div className="p-4 shrink-0 border-b border-slate-100 bg-white">
        {isCreating && (
          <form onSubmit={handleSubmit} className="space-y-3 bg-slate-50/50 p-3.5 rounded-xl border border-slate-200 shadow-sm animate-in fade-in duration-200">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Project Title</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="YouTube Explainer script..."
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                required
                autoFocus
                id="input-project-title"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Description (Optional)</label>
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Intro hook, sponsorship segment..."
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 h-14 resize-none"
                id="input-project-desc"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-3 py-1.5 text-[10px] font-semibold text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-[10px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer transition-all"
              >
                Create
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
        {projects.length === 0 ? (
          <div className="text-center py-10 px-4">
            <Folder className="mx-auto text-slate-300 mb-2" size={32} />
            <p className="text-xs text-slate-500 font-medium">No projects created yet.</p>
            <p className="text-[11px] text-slate-400 mt-1">Click the + button to create your first script workspace.</p>
          </div>
        ) : (
          projects.map((project) => {
            const isActive = project.id === activeProjectId;
            const stats = getProjectStats(project);
            
            return (
              <div
                key={project.id}
                id={`project-item-${project.id}`}
                onClick={() => onSelectProject(project.id)}
                className={`group relative p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-indigo-50 border-indigo-100 shadow-sm ring-1 ring-indigo-50'
                    : 'bg-transparent border-transparent hover:bg-slate-50 hover:border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2 pr-6">
                  <div>
                    <h3 className={`text-xs font-bold truncate ${isActive ? 'text-indigo-900 font-bold' : 'text-slate-700'}`}>
                      {project.title}
                    </h3>
                    {project.description && (
                      <p className={`text-[10px] truncate mt-0.5 max-w-[180px] ${isActive ? 'text-indigo-600 font-medium' : 'text-slate-400'}`}>
                        {project.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-slate-100/60 pt-2 text-[10px]">
                  <div className="flex items-center gap-2 text-slate-400">
                    <span className="flex items-center gap-0.5" title="Script words">
                      <FileText size={10} />
                      {stats.wordCount} words
                    </span>
                    <span className="flex items-center gap-0.5" title="Audio length">
                      <Music size={10} />
                      {stats.generatedSegments}/{stats.totalSegments} narrations
                    </span>
                  </div>
                  {stats.totalDuration > 0 && (
                    <span className={`font-semibold bg-slate-100 px-1.5 py-0.5 rounded-full text-[9px] ${isActive ? 'bg-indigo-100/60 text-indigo-700' : 'text-slate-500'}`}>
                      {formatDuration(stats.totalDuration)}
                    </span>
                  )}
                </div>

                {/* Delete button (hidden by default, visible on hover) */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Are you sure you want to delete the project "${project.title}"? This cannot be undone.`)) {
                      onDeleteProject(project.id);
                    }
                  }}
                  className="absolute right-2 top-3 p-1 rounded hover:bg-red-50 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  title="Delete Project"
                  id={`btn-delete-project-${project.id}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-[10px] text-slate-400 flex flex-col gap-1 select-text shrink-0">
        <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
          <div className="w-2/3 h-full bg-indigo-500"></div>
        </div>
        <p className="text-[9px] text-slate-500 mt-1 text-center uppercase tracking-widest font-bold">Storage: 42.5 MB / 100 MB</p>
      </div>
    </div>
  );
}
