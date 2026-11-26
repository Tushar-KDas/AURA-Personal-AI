import React, { useEffect, useState } from 'react';
import { Archive, FolderPlus, Plus, Search, Trash2 } from 'lucide-react';
import type { ProjectItem, ProjectTask } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

export const ProjectsPage: React.FC = () => {
  const { refreshTasks, pushToast } = useAura();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [projectTasks, setProjectTasks] = useState<ProjectTask[]>([]);
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('AI & Software');
  const [newDesc, setNewDesc] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadProjects = async () => {
    const list = await window.aura.projects.list({ search: search || undefined, status: 'all' });
    setProjects(list);
    if (!selectedId && list.length > 0) setSelectedId(list[0].id);
  };

  const loadTasksForProject = async (pid: string) => {
    const list = await window.aura.tasks.list({ projectId: pid });
    setProjectTasks(list);
  };

  useEffect(() => {
    void loadProjects();
  }, [search]);

  useEffect(() => {
    if (selectedId) void loadTasksForProject(selectedId);
    else setProjectTasks([]);
  }, [selectedId]);

  const selectedProject = projects.find((p) => p.id === selectedId) ?? null;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await window.aura.projects.create({
      name: newName.trim(),
      category: newCategory.trim() || 'General',
      description: newDesc.trim(),
      status: 'active',
      priority: 'medium',
      notes: '',
      memorySummary: '',
    });
    if (res.ok && res.project) {
      setNewName('');
      setNewDesc('');
      await loadProjects();
      setSelectedId(res.project.id);
      pushToast('success', 'Project Created', res.project.name);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16, height: 'calc(100vh - 102px)' }}>
      {/* Left Project List & Add Form */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>My Projects</div>

        <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <input
            className="aura-input"
            placeholder="New project name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <input
            className="aura-input"
            placeholder="Category (e.g. YouTube, Design, AI)"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <input
            className="aura-input"
            placeholder="Short description..."
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
          />
          <button type="submit" className="aura-btn-primary">
            <FolderPlus size={15} />
            <span>Add Project</span>
          </button>
        </form>

        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input
            className="aura-input"
            style={{ paddingLeft: 30, fontSize: 12.5 }}
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              style={{
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: 12,
                border: `1px solid ${p.id === selectedId ? 'var(--accent-primary)' : 'rgba(255,106,26,0.16)'}`,
                background: p.id === selectedId ? 'rgba(255,106,26,0.16)' : 'rgba(13,6,4,0.45)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 13.5 }}>{p.name}</span>
                <span className="aura-badge">{p.status}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                {p.category} &bull; Priority: {p.priority}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right Project Details */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
        {!selectedProject ? (
          <div style={{ margin: 'auto', color: 'var(--text-secondary)', textAlign: 'center' }}>
            Create or select a project on the left so AURA can track progress, notes, and tasks for you.
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 21 }}>{selectedProject.name}</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {selectedProject.description || 'No description'} &bull; Updated{' '}
                  {new Date(selectedProject.updatedAt).toLocaleString()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  className="aura-select"
                  style={{ width: 130 }}
                  value={selectedProject.status}
                  onChange={async (e) => {
                    await window.aura.projects.update(selectedProject.id, {
                      status: e.target.value as ProjectItem['status'],
                    });
                    await loadProjects();
                  }}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
                <button
                  type="button"
                  className="aura-btn-glass"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={async () => {
                    await window.aura.projects.update(selectedProject.id, { status: 'archived' });
                    await loadProjects();
                  }}
                >
                  <Archive size={13} />
                  <span>Archive</span>
                </button>
                {confirmDeleteId === selectedProject.id ? (
                  <button
                    type="button"
                    className="aura-btn-danger"
                    onClick={async () => {
                      await window.aura.projects.delete(selectedProject.id);
                      setConfirmDeleteId(null);
                      setSelectedId(null);
                      await loadProjects();
                    }}
                  >
                    Confirm Delete
                  </button>
                ) : (
                  <button
                    type="button"
                    className="aura-btn-danger"
                    onClick={() => setConfirmDeleteId(selectedProject.id)}
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                Where Did We Leave Off? (Project Memory Summary — read by AURA)
              </label>
              <textarea
                className="aura-textarea"
                rows={2}
                placeholder="Summarize current milestone so AURA knows exactly where you stopped..."
                value={selectedProject.memorySummary}
                onChange={(e) => {
                  const val = e.target.value;
                  setProjects((prev) =>
                    prev.map((p) => (p.id === selectedProject.id ? { ...p, memorySummary: val } : p)),
                  );
                }}
                onBlur={() =>
                  void window.aura.projects.update(selectedProject.id, {
                    memorySummary: selectedProject.memorySummary,
                  })
                }
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                Detailed Project Notes
              </label>
              <textarea
                className="aura-textarea"
                rows={5}
                placeholder="Write project notes, links, architecture thoughts..."
                value={selectedProject.notes}
                onChange={(e) => {
                  const val = e.target.value;
                  setProjects((prev) => prev.map((p) => (p.id === selectedProject.id ? { ...p, notes: val } : p)));
                }}
                onBlur={() =>
                  void window.aura.projects.update(selectedProject.id, { notes: selectedProject.notes })
                }
              />
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Project Tasks</div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTaskTitle.trim()) return;
                  await window.aura.tasks.create({
                    projectId: selectedProject.id,
                    title: newTaskTitle.trim(),
                    priority: 'medium',
                  });
                  setNewTaskTitle('');
                  await loadTasksForProject(selectedProject.id);
                  await refreshTasks();
                }}
                style={{ display: 'flex', gap: 8, marginBottom: 10 }}
              >
                <input
                  className="aura-input"
                  placeholder="Add task to this project..."
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
                <button type="submit" className="aura-btn-primary">
                  <Plus size={15} />
                  <span>Add Task</span>
                </button>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {projectTasks.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 11,
                      background: 'rgba(13,6,4,0.55)',
                      border: '1px solid rgba(255,106,26,0.16)',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={t.completed}
                        onChange={async () => {
                          await window.aura.tasks.update(t.id, { completed: !t.completed });
                          await loadTasksForProject(selectedProject.id);
                          await refreshTasks();
                        }}
                      />
                      <span style={{ textDecoration: t.completed ? 'line-through' : 'none', color: t.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                        {t.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="aura-icon-btn"
                      style={{ width: 26, height: 26 }}
                      onClick={async () => {
                        await window.aura.tasks.delete(t.id);
                        await loadTasksForProject(selectedProject.id);
                        await refreshTasks();
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
