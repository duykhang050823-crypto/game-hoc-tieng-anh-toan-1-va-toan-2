import React from 'react';
import type { VisualCueType } from '../types/game';

interface Props {
  cue?: VisualCueType;
  label?: string;
  size?: number;
  className?: string;
}

/**
 * High-clarity vector SVG Dual-Coding diagrams for Primary Math concepts
 * (Zero raw emojis — precision geometric artwork matching our 3D clay-pastel palette).
 */
export const MathVisualSvg: React.FC<Props> = ({ cue, label, size = 68, className = '' }) => {
  const s = size;

  if (!cue || cue === 'number') {
    const text = label ?? '123';
    const fontScale =
      text.length >= 10 ? 0.16 : text.length >= 7 ? 0.2 : text.length >= 4 ? 0.26 : 0.36;
    return (
      <div
        className={`inline-flex items-center justify-center rounded-2xl border-2 border-[#bce0ee] bg-[#eef8fc] px-1.5 text-center font-math font-bold leading-tight text-[#0d8291] ${className}`}
        style={{ width: s, height: s, fontSize: Math.max(10, Math.round(s * fontScale)) }}
      >
        <span className="break-words">{text}</span>
      </div>
    );
  }

  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {cue === 'circle' && (
        <>
          <circle cx="40" cy="40" r="28" fill="#f2643d" stroke="#c94723" strokeWidth="4" />
          <circle cx="40" cy="40" r="18" stroke="#fff8ec" strokeWidth="2.5" strokeDasharray="5 4" />
        </>
      )}
      {cue === 'semicircle' && (
        <path
          d="M12 52 A28 28 0 0 1 68 52 Z"
          fill="#ffb830"
          stroke="#c98006"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      )}
      {cue === 'triangle' && (
        <>
          <polygon
            points="40,12 12,64 68,64"
            fill="#4cc38a"
            stroke="#1f8555"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="14" r="4" fill="#ffb830" />
          <circle cx="14" cy="63" r="4" fill="#ffb830" />
          <circle cx="66" cy="63" r="4" fill="#ffb830" />
        </>
      )}
      {cue === 'square' && (
        <rect
          x="16"
          y="16"
          width="48"
          height="48"
          rx="4"
          fill="#0d8291"
          stroke="#095f6b"
          strokeWidth="4"
        />
      )}
      {cue === 'rectangle' && (
        <rect
          x="10"
          y="22"
          width="60"
          height="36"
          rx="4"
          fill="#4da8f2"
          stroke="#2675b8"
          strokeWidth="4"
        />
      )}
      {cue === 'quadrilateral' && (
        <>
          <polygon
            points="18,22 60,16 66,58 14,62"
            fill="#f2643d"
            stroke="#c94723"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {[
            [18, 22],
            [60, 16],
            [66, 58],
            [14, 62],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="4.2" fill="#ffb830" />
          ))}
        </>
      )}
      {cue === 'trapezoid' && (
        <polygon
          points="24,20 56,20 68,60 12,60"
          fill="#ffb830"
          stroke="#c98006"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      )}
      {cue === 'oval' && (
        <ellipse cx="40" cy="40" rx="31" ry="20" fill="#d96b96" stroke="#a6436a" strokeWidth="4" />
      )}
      {cue === 'crescent' && (
        <path
          d="M50 14 A27 27 0 1 0 50 66 A21 21 0 1 1 50 14 Z"
          fill="#ffb830"
          stroke="#c98006"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      )}
      {cue === 'kite' && (
        <>
          <polygon
            points="40,10 62,34 40,70 18,34"
            fill="#f2643d"
            stroke="#c94723"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <line x1="40" y1="12" x2="40" y2="68" stroke="#fff8ec" strokeWidth="2.5" />
          <line x1="20" y1="34" x2="60" y2="34" stroke="#fff8ec" strokeWidth="2.5" />
        </>
      )}
      {cue === 'star' && (
        <polygon
          points="40,10 48,30 70,32 53,46 58,68 40,56 22,68 27,46 10,32 32,30"
          fill="#ffb830"
          stroke="#c98006"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      )}
      {cue === 'heart' && (
        <path
          d="M40 66 C18 50 12 36 12 26 C12 16 20 12 28 12 C34 12 38 16 40 20 C42 16 46 12 52 12 C60 12 68 16 68 26 C68 36 62 50 40 66 Z"
          fill="#e5484d"
          stroke="#b32a30"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      )}
      {cue === 'arrow' && (
        <polygon
          points="10,31 44,31 44,17 70,40 44,63 44,49 10,49"
          fill="#0d8291"
          stroke="#095f6b"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      )}
      {cue === 'cross' && (
        <polygon
          points="31,12 49,12 49,31 68,31 68,49 49,49 49,68 31,68 31,49 12,49 12,31 31,31"
          fill="#2ca86e"
          stroke="#1d8052"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      )}
      {cue === 'pie' && (
        <path
          d="M40 40 L66 28 A29 29 0 1 1 48 12 Z"
          fill="#f2643d"
          stroke="#c94723"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      )}
      {cue === 'cube' && (
        <>
          <polygon points="40,12 66,26 40,40 14,26" fill="#ff9878" stroke="#c94723" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="14,26 40,40 40,68 14,54" fill="#f2643d" stroke="#c94723" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="66,26 40,40 40,68 66,54" fill="#d94e2a" stroke="#a63618" strokeWidth="3" strokeLinejoin="round" />
        </>
      )}
      {cue === 'rectangular_prism' && (
        <>
          <polygon points="34,18 70,26 46,42 10,34" fill="#52c1cf" stroke="#095f6b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="10,34 46,42 46,64 10,56" fill="#0d8291" stroke="#095f6b" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="70,26 46,42 46,64 70,48" fill="#0a6773" stroke="#074c54" strokeWidth="3" strokeLinejoin="round" />
        </>
      )}
      {cue === 'sphere' && (
        <>
          <circle cx="40" cy="40" r="28" fill="#4da8f2" stroke="#2675b8" strokeWidth="3.5" />
          <ellipse cx="40" cy="40" rx="28" ry="10" stroke="#fff8ec" strokeWidth="2.5" strokeDasharray="5 4" />
          <circle cx="30" cy="29" r="6" fill="#ffffff" fillOpacity="0.45" />
        </>
      )}
      {cue === 'line_segment' && (
        <>
          <line x1="14" y1="40" x2="66" y2="40" stroke="#0d8291" strokeWidth="6" strokeLinecap="round" />
          <circle cx="14" cy="40" r="7" fill="#f2643d" stroke="#fff8ec" strokeWidth="2.5" />
          <circle cx="66" cy="40" r="7" fill="#f2643d" stroke="#fff8ec" strokeWidth="2.5" />
        </>
      )}
      {cue === 'line' && (
        <>
          <line x1="12" y1="40" x2="68" y2="40" stroke="#4da8f2" strokeWidth="5.5" />
          <polygon points="8,40 19,32 19,48" fill="#ffb830" />
          <polygon points="72,40 61,32 61,48" fill="#ffb830" />
        </>
      )}
      {cue === 'broken_lines' && (
        <>
          <polyline
            points="12,56 30,22 50,52 68,24"
            stroke="#f2643d"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[
            [12, 56],
            [30, 22],
            [50, 52],
            [68, 24],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="5" fill="#ffb830" stroke="#17304f" strokeWidth="2" />
          ))}
        </>
      )}
      {cue === 'point' && (
        <>
          <circle cx="40" cy="40" r="22" stroke="#ffb830" strokeWidth="3.5" strokeDasharray="5 4" />
          <circle cx="40" cy="40" r="10" fill="#f2643d" />
        </>
      )}
      {cue === 'clock' && (
        <>
          <circle cx="40" cy="40" r="28" fill="#fffdf7" stroke="#0d8291" strokeWidth="5" />
          <line x1="40" y1="40" x2="40" y2="21" stroke="#17304f" strokeWidth="4" strokeLinecap="round" />
          <line x1="40" y1="40" x2="55" y2="40" stroke="#f2643d" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="40" cy="40" r="4" fill="#ffb830" />
        </>
      )}
      {cue === 'ruler' && (
        <>
          <rect x="8" y="27" width="64" height="26" rx="4" fill="#ffb830" stroke="#c98006" strokeWidth="3.5" />
          {[18, 27, 36, 45, 54, 63].map((x, idx) => (
            <line
              key={x}
              x1={x}
              y1="27"
              x2={x}
              y2={idx % 2 === 0 ? '41' : '36'}
              stroke="#17304f"
              strokeWidth="2.8"
            />
          ))}
          {label && (
            <text x="40" y="50" textAnchor="middle" fill="#17304f" fontSize="11" fontWeight="800">
              {label}
            </text>
          )}
        </>
      )}
      {cue === 'beaker' && (
        <>
          <path d="M22 16 H58 L55 66 H25 Z" fill="#e6f6ff" stroke="#0d8291" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M24 38 H56 L54 64 H26 Z" fill="#4da8f2" />
          <line x1="30" y1="30" x2="42" y2="30" stroke="#0d8291" strokeWidth="2.5" />
          <line x1="30" y1="46" x2="42" y2="46" stroke="#fffdf7" strokeWidth="2.5" />
          {label && (
            <text x="40" y="61" textAnchor="middle" fill="#fffdf7" fontSize="12" fontWeight="800">
              {label}
            </text>
          )}
        </>
      )}
      {cue === 'scale' && (
        <>
          <line x1="40" y1="18" x2="40" y2="66" stroke="#a66a3c" strokeWidth="5" strokeLinecap="round" />
          <rect x="24" y="62" width="32" height="7" rx="3" fill="#a66a3c" />
          <line x1="16" y1="30" x2="64" y2="24" stroke="#ffb830" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M10 46 H26 L23 53 H13 Z" fill="#f2643d" />
          <path d="M54 40 H70 L67 47 H57 Z" fill="#0d8291" />
        </>
      )}
      {cue === 'bar_chart' && (
        <>
          <line x1="12" y1="64" x2="68" y2="64" stroke="#17304f" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="17" y="40" width="12" height="24" rx="2" fill="#f2643d" />
          <rect x="34" y="20" width="12" height="44" rx="2" fill="#0d8291" />
          <rect x="51" y="30" width="12" height="34" rx="2" fill="#ffb830" />
        </>
      )}
      {cue === 'tally' && (
        <>
          {[18, 30, 42, 54].map((x) => (
            <line key={x} x1={x} y1="18" x2={x} y2="62" stroke="#17304f" strokeWidth="5" strokeLinecap="round" />
          ))}
          <line x1="12" y1="54" x2="66" y2="24" stroke="#f2643d" strokeWidth="5.5" strokeLinecap="round" />
        </>
      )}
      {cue === 'prob_jar' && (
        <>
          <rect x="25" y="10" width="30" height="9" rx="3" fill="#d99b66" stroke="#a66a3c" strokeWidth="2.5" />
          <rect x="18" y="19" width="44" height="49" rx="10" fill="#e6f6ff" stroke="#0d8291" strokeWidth="3.5" />
          <circle cx="32" cy="54" r="7" fill="#f2643d" />
          <circle cx="48" cy="54" r="7" fill="#ffb830" />
          <circle cx="40" cy="40" r="7" fill="#2ca86e" />
          <circle cx="32" cy="30" r="6" fill="#f2643d" />
        </>
      )}
      {cue === 'fraction_half' && (
        <>
          <circle cx="40" cy="40" r="27" fill="#fffdf7" stroke="#17304f" strokeWidth="3.5" />
          <path d="M40 13 A27 27 0 0 1 40 67 Z" fill="#f2643d" />
          <line x1="40" y1="13" x2="40" y2="67" stroke="#17304f" strokeWidth="3" />
        </>
      )}
      {cue === 'fraction_third' && (
        <>
          <circle cx="40" cy="40" r="27" fill="#fffdf7" stroke="#17304f" strokeWidth="3.5" />
          <path d="M40 40 L40 13 A27 27 0 0 1 63 53 Z" fill="#0d8291" />
          <line x1="40" y1="40" x2="40" y2="13" stroke="#17304f" strokeWidth="2.8" />
          <line x1="40" y1="40" x2="63" y2="53" stroke="#17304f" strokeWidth="2.8" />
          <line x1="40" y1="40" x2="17" y2="53" stroke="#17304f" strokeWidth="2.8" />
        </>
      )}
      {cue === 'fraction_fourth' && (
        <>
          <circle cx="40" cy="40" r="27" fill="#fffdf7" stroke="#17304f" strokeWidth="3.5" />
          <path d="M40 40 L40 13 A27 27 0 0 1 67 40 Z" fill="#2ca86e" />
          <line x1="40" y1="13" x2="40" y2="67" stroke="#17304f" strokeWidth="2.8" />
          <line x1="13" y1="40" x2="67" y2="40" stroke="#17304f" strokeWidth="2.8" />
        </>
      )}
      {cue === 'plus' && (
        <path d="M40 18 V62 M18 40 H62" stroke="#2ca86e" strokeWidth="10" strokeLinecap="round" />
      )}
      {cue === 'minus' && (
        <path d="M18 40 H62" stroke="#f2643d" strokeWidth="10" strokeLinecap="round" />
      )}
      {cue === 'times' && (
        <path d="M22 22 L58 58 M58 22 L22 58" stroke="#0d8291" strokeWidth="10" strokeLinecap="round" />
      )}
      {cue === 'divide' && (
        <>
          <path d="M18 40 H62" stroke="#e89b14" strokeWidth="9" strokeLinecap="round" />
          <circle cx="40" cy="22" r="6" fill="#e89b14" />
          <circle cx="40" cy="58" r="6" fill="#e89b14" />
        </>
      )}
      {cue === 'equals' && (
        <path d="M18 31 H62 M18 49 H62" stroke="#17304f" strokeWidth="9" strokeLinecap="round" />
      )}
      {cue === 'greater' && (
        <polyline points="22,20 58,40 22,60" stroke="#f2643d" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {cue === 'less' && (
        <polyline points="58,20 22,40 58,60" stroke="#0d8291" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
};
