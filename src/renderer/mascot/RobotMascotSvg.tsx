import React from 'react';
import type { AssistantState } from '../../shared/types/index.js';

interface RobotMascotSvgProps {
  state: AssistantState;
  size?: number;
  audioLevel?: number;
}

export const RobotMascotSvg: React.FC<RobotMascotSvgProps> = ({ state, size = 86, audioLevel = 0 }) => {
  const isListening = state === 'listening';
  const isThinking = state === 'thinking' || state === 'connecting' || state === 'reconnecting';
  const isSpeaking = state === 'speaking';
  const isError = state === 'error' || state === 'offline';

  const antennaColor = isListening
    ? '#FFB05C'
    : isThinking
      ? '#FF8A36'
      : isSpeaking
        ? '#34D399'
        : isError
          ? '#F87171'
          : '#FF6A1A';

  const screenColor = isError ? '#421614' : '#FF6A1A';
  const ringScale = 1 + Math.min(0.22, audioLevel * 0.6);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="mascot-float"
      aria-label={`AURA mascot (${state})`}
    >
      <defs>
        <radialGradient id="auraGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={antennaColor} stopOpacity="0.45" />
          <stop offset="100%" stopColor={antennaColor} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="whiteShell" x1="20" y1="20" x2="100" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#F2E9E4" />
          <stop offset="100%" stopColor="#D6C6BD" />
        </linearGradient>
        <linearGradient id="orangeVisor" x1="32" y1="42" x2="88" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isError ? '#7F1D1D' : '#FF8A36'} />
          <stop offset="100%" stopColor={screenColor} />
        </linearGradient>
      </defs>

      {/* Ambient halo */}
      <circle
        cx="60"
        cy="66"
        r={46 * ringScale}
        fill="url(#auraGlow)"
      />

      {/* Listening pulse ring */}
      {isListening && (
        <circle
          cx="60"
          cy="66"
          r="44"
          stroke="#FF8A36"
          strokeWidth="2.2"
          className="mascot-ring"
        />
      )}

      {/* Antenna stem & glowing tip */}
      <line x1="60" y1="15" x2="60" y2="27" stroke="#E7DCD5" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="12" r="6.5" fill={antennaColor} />
      <circle cx="60" cy="12" r="3" fill="#FFF7ED" />

      {/* Side ear pods */}
      <rect x="13" y="54" width="12" height="24" rx="6" fill="#E8DDD7" stroke="#FF6A1A" strokeWidth="1.5" />
      <rect x="95" y="54" width="12" height="24" rx="6" fill="#E8DDD7" stroke="#FF6A1A" strokeWidth="1.5" />
      <circle cx="17" cy="66" r="2.5" fill={antennaColor} />
      <circle cx="103" cy="66" r="2.5" fill={antennaColor} />

      {/* Main glossy white head shell */}
      <rect
        x="21"
        y="27"
        width="78"
        height="72"
        rx="28"
        fill="url(#whiteShell)"
        stroke="rgba(255, 138, 54, 0.5)"
        strokeWidth="1.5"
      />

      {/* Top specular highlight */}
      <ellipse cx="60" cy="34" rx="22" ry="4" fill="rgba(255,255,255,0.75)" />

      {/* Inner dark rim + glowing orange visor screen */}
      <rect x="29" y="38" width="62" height="50" rx="20" fill="#2A120A" />
      <rect
        x="32"
        y="41"
        width="56"
        height="44"
        rx="17"
        fill="url(#orangeVisor)"
        stroke={isThinking ? '#FFF3E0' : 'rgba(255, 224, 190, 0.5)'}
        strokeWidth="1.2"
      />

      {/* Expressive crisp white pill eyes */}
      {isThinking ? (
        <g>
          <circle cx="46" cy="60" r="4" fill="#FFFFFF" style={{ animation: 'mascot-think-dots 0.9s infinite 0s' }} />
          <circle cx="60" cy="60" r="4" fill="#FFFFFF" style={{ animation: 'mascot-think-dots 0.9s infinite 0.2s' }} />
          <circle cx="74" cy="60" r="4" fill="#FFFFFF" style={{ animation: 'mascot-think-dots 0.9s infinite 0.4s' }} />
        </g>
      ) : (
        <g>
          <rect
            x="42"
            y={isListening ? '52' : '54'}
            width="8"
            height={isListening ? '14' : '12'}
            rx="4"
            fill="#FFFFFF"
            className="mascot-eye"
          />
          <rect
            x="70"
            y={isListening ? '52' : '54'}
            width="8"
            height={isListening ? '14' : '12'}
            rx="4"
            fill="#FFFFFF"
            className="mascot-eye"
          />
        </g>
      )}

      {/* Minimal curved smile / animated speaking mouth */}
      {isSpeaking ? (
        <ellipse
          cx="60"
          cy="73"
          rx="7"
          ry="4.2"
          fill="#FFFFFF"
          className="mascot-mouth-speaking"
        />
      ) : isError ? (
        <path d="M52 75 Q60 70 68 75" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      ) : (
        <path d="M52 72 Q60 78 68 72" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      )}
    </svg>
  );
};
