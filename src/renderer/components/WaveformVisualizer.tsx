import React from 'react';

interface WaveformVisualizerProps {
  level: number;
  active: boolean;
  bars?: number;
  maxHeight?: number;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  level,
  active,
  bars = 32,
  maxHeight = 32,
}) => {
  const normalized = Math.min(1, Math.max(0, level * 4.2));

  return (
    <div className="waveform-bars" aria-hidden="true">
      {Array.from({ length: bars }).map((_, idx) => {
        const centerDist = Math.abs(idx - (bars - 1) / 2) / (bars / 2);
        const envelope = 1 - centerDist * 0.72;
        const ripple = active ? Math.abs(Math.sin((idx + 1) * 0.65 + normalized * 12)) * 0.35 + 0.65 : 0.15;
        const height = active ? Math.max(4, Math.round(maxHeight * envelope * Math.max(0.14, normalized) * ripple)) : 4;
        return (
          <span
            key={idx}
            className="waveform-bar"
            style={{
              height: `${height}px`,
              opacity: active ? 0.6 + envelope * 0.4 : 0.25,
            }}
          />
        );
      })}
    </div>
  );
};
