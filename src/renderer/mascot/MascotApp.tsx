import React, { useEffect, useRef, useState } from 'react';
import type { AssistantState } from '../../shared/types/index.js';
import { RobotMascotSvg } from './RobotMascotSvg.js';

const STATE_LABELS: Record<AssistantState, string> = {
  ready: 'Ready',
  connecting: 'Connecting...',
  listening: 'Listening...',
  thinking: 'Thinking...',
  speaking: 'Speaking...',
  interrupted: 'Listening...',
  reconnecting: 'Reconnecting...',
  disconnected: 'Disconnected',
  error: 'Attention',
  offline: 'Offline',
};

export const MascotApp: React.FC = () => {
  const [state, setState] = useState<AssistantState>('ready');
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    pointerId: number;
    startMouseX: number;
    startMouseY: number;
    startWinX: number;
    startWinY: number;
    moved: boolean;
  } | null>(null);
  const justDraggedRef = useRef(false);

  useEffect(() => {
    const unsub = window.aura.events.onAssistantState((ev) => {
      setState(ev.status);
    });
    return unsub;
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      e.preventDefault();
      void window.aura.mascot.openContextMenu();
      return;
    }
    if (e.button === 0) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = {
        pointerId: e.pointerId,
        startMouseX: e.screenX,
        startMouseY: e.screenY,
        startWinX: window.screenX,
        startWinY: window.screenY,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.screenX - drag.startMouseX;
    const dy = e.screenY - drag.startMouseY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      setDragging(true);
    }
    if (drag.moved) {
      void window.aura.mascot.setPosition(Math.round(drag.startWinX + dx), Math.round(drag.startWinY + dy));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (e.button !== 0 || !drag || e.pointerId !== drag.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = drag.moved;
    dragStartRef.current = null;
    setDragging(false);
    if (wasMoved) {
      justDraggedRef.current = true;
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 250);
    } else {
      void window.aura.mascot.triggerAction('activate');
    }
  };

  const handleDoubleClick = () => {
    if (justDraggedRef.current) return;
    void window.aura.mascot.triggerAction('open-dashboard');
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="AURA Floating Mascot — click to talk, drag to move, double-click for dashboard, right-click for menu"
      title="Click to talk • Drag to move • Double-click for Dashboard • Right-click for menu"
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
        position: 'relative',
        cursor: dragging ? 'grabbing' : 'pointer',
        userSelect: 'none',
        touchAction: 'none',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragStartRef.current = null;
        setDragging(false);
      }}
      onDoubleClick={handleDoubleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void window.aura.mascot.triggerAction('activate');
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        void window.aura.mascot.openContextMenu();
      }}
    >
      <div>
        <RobotMascotSvg state={state} size={92} />
      </div>

      <div
        style={{
          marginTop: 2,
          padding: '3px 10px',
          borderRadius: 999,
          fontSize: 11,
          fontWeight: 600,
          background: 'rgba(13, 6, 4, 0.85)',
          border: '1px solid rgba(255, 106, 26, 0.45)',
          color: '#F6EEE8',
          backdropFilter: 'blur(10px)',
          opacity: hovered || state !== 'ready' ? 1 : 0,
          transition: 'opacity 0.18s ease',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        {STATE_LABELS[state]}
      </div>
    </div>
  );
};
