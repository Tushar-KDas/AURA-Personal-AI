import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAura } from '../hooks/useAuraContext.js';

export const TasksPage: React.FC = () => {
  const { tasks, refreshTasks } = useAura();
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await window.aura.tasks.create({ title: title.trim(), priority, projectId: null });
    setTitle('');
    await refreshTasks();
  };

  const visible = tasks.filter((t) => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Task Manager &amp; Reminders</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Track daily personal tasks and reminders synced with Overview and AURA&apos;s assistant context.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {(['all', 'pending', 'completed'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={filter === f ? 'aura-btn-primary' : 'aura-btn-glass'}
              style={{ padding: '7px 14px', fontSize: 12.5, textTransform: 'capitalize' }}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleAdd} className="aura-card" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <input
          className="aura-input"
          placeholder="Add a personal task or reminder..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <select
          className="aura-select"
          style={{ width: 140 }}
          value={priority}
          onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
        >
          <option value="low">Low Priority</option>
          <option value="medium">Medium</option>
          <option value="high">High Priority</option>
        </select>
        <button type="submit" className="aura-btn-primary">
          <Plus size={15} />
          <span>Add Task</span>
        </button>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {visible.length === 0 ? (
          <div className="aura-card" style={{ color: 'var(--text-secondary)' }}>No tasks in this view yet.</div>
        ) : (
          visible.map((t) => (
            <div
              key={t.id}
              className="aura-card"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px' }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 11, cursor: 'pointer', flex: 1 }}>
                <input
                  type="checkbox"
                  checked={t.completed}
                  onChange={async () => {
                    await window.aura.tasks.update(t.id, { completed: !t.completed });
                    await refreshTasks();
                  }}
                />
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    textDecoration: t.completed ? 'line-through' : 'none',
                    color: t.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                  }}
                >
                  {t.title}
                </span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="aura-badge">{t.priority}</span>
                <button
                  type="button"
                  className="aura-icon-btn"
                  onClick={async () => {
                    await window.aura.tasks.delete(t.id);
                    await refreshTasks();
                  }}
                  aria-label="Delete task"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
