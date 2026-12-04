import { useEffect, useRef, useState } from 'react';
import type { GameId } from '../../shared/types';

type DioramaProps = {
  gameId: GameId;
  active: boolean;
  compact?: boolean | undefined;
  pointerOffset?: { x: number; y: number } | undefined;
};

function ShadowplayDiorama({
  active,
  pointerOffset = { x: 0, y: 0 },
}: Omit<DioramaProps, 'gameId'>) {
  const shiftX = active ? pointerOffset.x * 8 : 0;
  const shiftY = active ? pointerOffset.y * 5 : 0;

  return (
    <svg
      viewBox="0 0 220 124"
      className="w-full h-full select-none overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sp-stone-l" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ECE6DA" />
          <stop offset="100%" stopColor="#D6CEC0" />
        </linearGradient>
        <linearGradient id="sp-stone-r" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#DDD5C7" />
          <stop offset="100%" stopColor="#C4BCAE" />
        </linearGradient>
        <linearGradient id="sp-floor" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F5F1E8" />
          <stop offset="100%" stopColor="#E4DDD0" />
        </linearGradient>
        <linearGradient id="sp-lamp-cone" x1="0%" y1="100%" x2="80%" y2="0%">
          <stop offset="0%" stopColor="#F8D27A" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#F8D27A" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Plinth ambient shadow */}
      <polygon
        points="110,64 36,95 110,122 184,95"
        fill="rgba(0, 0, 0, 0.16)"
      />

      {/* Architectural stone gallery walls */}
      <polygon points="110,12 38,42 38,88 110,58" fill="url(#sp-stone-l)" />
      <polygon points="110,12 182,42 182,88 110,58" fill="url(#sp-stone-r)" />
      <line x1="110" y1="12" x2="110" y2="58" stroke="rgba(0,0,0,0.12)" strokeWidth="1" />

      {/* Floor tiles */}
      <polygon points="110,58 38,88 110,115 182,88" fill="url(#sp-floor)" />
      <line x1="74" y1="73" x2="146" y2="101.5" stroke="rgba(0,0,0,0.08)" strokeWidth="1" />
      <line x1="146" y1="73" x2="74" y2="101.5" stroke="rgba(0,0,0,0.08)" strokeWidth="1" />

      {/* Warm desk-lamp ray */}
      <polygon points="24,106 86,68 122,74 44,114" fill="url(#sp-lamp-cone)" />

      {/* Cast wall silhouettes */}
      <g
        style={{
          transform: `translate(${(shiftX * 0.35).toFixed(1)}px, ${(shiftY * 0.25).toFixed(1)}px)`,
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <polygon points="56,36 78,27 78,64 56,73" fill="rgba(26,24,22,0.75)" />
        <polygon points="78,41 96,33.5 96,57 78,64" fill="rgba(184, 62, 37, 0.65)" />
      </g>

      <g
        style={{
          transform: `translate(${(shiftX * -0.35).toFixed(1)}px, ${(shiftY * 0.25).toFixed(1)}px)`,
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <polygon points="124,28 146,37 146,64 124,55" fill="rgba(26,24,22,0.72)" />
        <polygon points="146,48 164,55.5 164,75 146,67.5" fill="rgba(46, 107, 79, 0.68)" />
      </g>

      {/* Real shaded wooden/terracotta blocks (zero cartoon outline) */}
      <g
        style={{
          transform: `translate(${(shiftX * 0.5).toFixed(1)}px, ${(active ? -4 + shiftY * 0.4 : 0).toFixed(1)}px)`,
          transition: 'transform 240ms cubic-bezier(0.22, 1.4, 0.36, 1)',
        }}
      >
        <polygon points="102,72 120,79.5 102,87 84,79.5" fill="rgba(0,0,0,0.16)" />
        <polygon points="102,62 120,69.5 102,77 84,69.5" fill="#DF6E54" />
        <polygon points="84,69.5 102,77 102,94 84,86.5" fill="#C4482D" />
        <polygon points="102,77 120,69.5 120,86.5 102,94" fill="#8C2F1C" />
      </g>

      <g
        style={{
          transform: `translate(${(shiftX * -0.3).toFixed(1)}px, ${(active ? -5 : 0).toFixed(1)}px)`,
          transition: 'transform 280ms cubic-bezier(0.22, 1.4, 0.36, 1)',
        }}
      >
        <polygon points="134,56 151,63 134,70 117,63" fill="rgba(0,0,0,0.16)" />
        <polygon points="134,46 150,53 134,60 118,53" fill="#E3B353" />
        <polygon points="118,53 134,60 134,88 118,81" fill="#BD8826" />
        <polygon points="134,60 150,53 150,81 134,88" fill="#8A6016" />
      </g>
    </svg>
  );
}

function DraftDiorama({
  active,
  pointerOffset = { x: 0, y: 0 },
}: Omit<DioramaProps, 'gameId'>) {
  const spread = active ? 1 : 0;
  const tilt = pointerOffset.x * 4;

  const tiles = [
    {
      x: 34 - spread * 6,
      y: 30 + spread * 2,
      rot: -10 - spread * 4 + tilt * 0.4,
      bg: '#D5E3D8',
      edge: '#AABEA9',
      type: 'pine',
    },
    {
      x: 74 - spread * 2,
      y: 22 - spread * 2,
      rot: -3 - spread * 1 + tilt * 0.6,
      bg: '#D4E0EB',
      edge: '#A3B7CA',
      type: 'river',
    },
    {
      x: 114 + spread * 2,
      y: 23 - spread * 3,
      rot: 4 + spread * 2 + tilt * 0.6,
      bg: '#F2DDD5',
      edge: '#C7ACA3',
      type: 'cottage',
    },
    {
      x: 152 + spread * 6,
      y: 32 + spread * 2,
      rot: 11 + spread * 4 + tilt * 0.4,
      bg: '#F2E7CA',
      edge: '#C4B795',
      type: 'meadow',
    },
  ] as const;

  return (
    <svg viewBox="0 0 220 124" className="w-full h-full select-none overflow-visible" aria-hidden="true">
      {tiles.map((t, idx) => (
        <g
          key={t.type}
          style={{
            transform: `translate(${t.x}px, ${t.y}px) rotate(${t.rot.toFixed(1)}deg)`,
            transformOrigin: '19px 28px',
            transition: `transform ${220 + idx * 35}ms cubic-bezier(0.22, 1.4, 0.36, 1)`,
          }}
        >
          {/* Realistic ceramic tile depth shadow */}
          <rect x="2" y="6" width="38" height="54" rx="6" fill="rgba(0,0,0,0.16)" />
          <rect x="0" y="3" width="38" height="54" rx="6" fill={t.edge} />
          <rect x="0" y="0" width="38" height="54" rx="6" fill={t.bg} />
          <rect x="0.7" y="0.7" width="36.6" height="52.6" rx="5.5" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1" />

          {t.type === 'pine' && (
            <g>
              <ellipse cx="19" cy="41" rx="11" ry="3.2" fill="rgba(40,68,52,0.18)" />
              <polygon points="19,12 9,28 29,28" fill="#46785A" />
              <polygon points="19,20 8,37 30,37" fill="#2F5940" />
              <rect x="17" y="37" width="4" height="6" fill="#694322" />
            </g>
          )}
          {t.type === 'river' && (
            <g>
              <path d="M7,12 C25,22 12,33 31,45" fill="none" stroke="#36628A" strokeWidth="7.5" strokeLinecap="round" />
              <path d="M7,12 C25,22 12,33 31,45" fill="none" stroke="#B6D6F0" strokeWidth="2.2" strokeDasharray="3 5" strokeLinecap="round" />
            </g>
          )}
          {t.type === 'cottage' && (
            <g>
              <path d="M25,13 Q27,9 25,6" fill="none" stroke="#8C8378" strokeWidth="1.5" strokeLinecap="round" className="animate-smoke" />
              <rect x="23" y="12" width="4" height="7" fill="#8C3420" />
              <polygon points="19,12 7,26 31,26" fill="#C2472D" />
              <rect x="10" y="26" width="18" height="16" rx="1.5" fill="#FBF8F1" />
              <rect x="16" y="32" width="6" height="10" fill="#784C2E" />
              <rect x="12.5" y="29" width="3.5" height="3.5" fill="#E8B950" />
            </g>
          )}
          {t.type === 'meadow' && (
            <g>
              <path d="M6,40 Q19,32 32,40" fill="#BDD4A3" />
              <circle cx="13" cy="24" r="3.8" fill="#E8BA46" />
              <circle cx="25" cy="30" r="3.6" fill="#C4482D" />
              <circle cx="20" cy="16" r="3" fill="#FBF8F1" />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

function BankshotDiorama({ active }: Omit<DioramaProps, 'gameId'>) {
  const [phase, setPhase] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPhase((prev) => (prev + dt * (active ? 0.95 : 0.44)) % 1);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [active]);

  let bx: number;
  let by: number;
  if (phase < 0.45) {
    const t = phase / 0.45;
    bx = 42 + (76 - 42) * t;
    by = 90 + (30 - 90) * t;
  } else {
    const t = (phase - 0.45) / 0.55;
    bx = 76 + (172 - 76) * t;
    by = 30 + (62 - 30) * t;
  }
  const hitBell = phase > 0.88;

  return (
    <svg viewBox="0 0 220 124" className="w-full h-full select-none" aria-hidden="true">
      <defs>
        <linearGradient id="walnut-rail" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7A4C2E" />
          <stop offset="100%" stopColor="#4F2F1B" />
        </linearGradient>
        <radialGradient id="baize-surface" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#235C46" />
          <stop offset="100%" stopColor="#133427" />
        </radialGradient>
        <radialGradient id="chrome-ball" cx="35%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#D4DCE3" />
          <stop offset="100%" stopColor="#6D7C8C" />
        </radialGradient>
        <radialGradient id="brass-chime" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FBE192" />
          <stop offset="70%" stopColor="#C48924" />
          <stop offset="100%" stopColor="#7D520D" />
        </radialGradient>
      </defs>

      {/* Drop shadow & Walnut rail */}
      <rect x="12" y="13" width="196" height="102" rx="12" fill="rgba(0,0,0,0.22)" />
      <rect x="12" y="10" width="196" height="102" rx="12" fill="url(#walnut-rail)" />
      <rect x="13" y="11" width="194" height="100" rx="11" fill="none" stroke="rgba(255,235,205,0.22)" strokeWidth="1.2" />

      {/* Baize playfield */}
      <rect x="20" y="18" width="180" height="86" rx="7" fill="url(#baize-surface)" />
      <rect x="20" y="18" width="180" height="86" rx="7" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="1.5" />

      <polyline points="42,90 76,30 172,62" fill="none" stroke="rgba(255,250,235,0.34)" strokeWidth="1.5" strokeDasharray="3 5" />

      {/* Oak block */}
      <rect x="102" y="68" width="38" height="16" rx="4" fill="rgba(0,0,0,0.28)" />
      <rect x="100" y="65" width="38" height="16" rx="4" fill="#8C593B" />

      {/* Angled brass bumper */}
      <line x1="60" y1="39" x2="94" y2="19" stroke="rgba(0,0,0,0.35)" strokeWidth="9" strokeLinecap="round" />
      <line x1="60" y1="37" x2="94" y2="17" stroke="#DDA53C" strokeWidth="6" strokeLinecap="round" />

      {/* Brass bell */}
      {hitBell && (
        <circle cx="172" cy="62" r="19" fill="none" stroke="#F8D878" strokeWidth="1.5" opacity="0.65" />
      )}
      <circle cx="173" cy="64" r="11" fill="rgba(0,0,0,0.3)" />
      <circle cx="172" cy="62" r={hitBell ? 12.5 : 11} fill="url(#brass-chime)" />
      <circle cx="172" cy="62" r="3.5" fill="#2A1D09" />

      {/* Cannon socket */}
      <circle cx="42" cy="90" r="6" fill="#C48924" />
      <circle cx="42" cy="90" r="2.2" fill="#2A1D09" />

      {/* Chrome steel ball */}
      <circle cx={bx + 2} cy={by + 3} r="5.5" fill="rgba(0,0,0,0.32)" />
      <circle cx={bx} cy={by} r="5.5" fill="url(#chrome-ball)" />
    </svg>
  );
}

function FulcrumDiorama({
  active,
  pointerOffset = { x: 0, y: 0 },
}: Omit<DioramaProps, 'gameId'>) {
  const [idleTick, setIdleTick] = useState(0);

  useEffect(() => {
    if (active) return;
    let id = 0;
    const step = (now: number) => {
      setIdleTick(Math.sin(now / 950) * 2.4);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [active]);

  const angle = active
    ? Math.max(-10, Math.min(10, pointerOffset.x * 11))
    : -3.2 + idleTick;

  return (
    <svg viewBox="0 0 220 124" className="w-full h-full select-none" aria-hidden="true">
      <defs>
        <linearGradient id="brass-metallic" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F5D376" />
          <stop offset="55%" stopColor="#C48824" />
          <stop offset="100%" stopColor="#7C5310" />
        </linearGradient>
        <linearGradient id="walnut-base" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#855537" />
          <stop offset="100%" stopColor="#583520" />
        </linearGradient>
      </defs>

      {/* Protractor arc */}
      <path d="M72,62 A38,38 0 0,1 148,62" fill="none" stroke="rgba(0,0,0,0.16)" strokeWidth="1.5" />
      <line x1="110" y1="22" x2="110" y2="29" stroke="#2C6B4F" strokeWidth="2.4" strokeLinecap="round" />

      {/* Base shadow & pedestal */}
      <ellipse cx="110" cy="108" rx="70" ry="4.5" fill="rgba(0,0,0,0.16)" />
      <rect x="44" y="94" width="132" height="12" rx="5" fill="url(#walnut-base)" />
      <polygon points="110,58 93,94 127,94" fill="url(#brass-metallic)" />

      {/* Beam */}
      <g
        style={{
          transform: `rotate(${angle.toFixed(1)}deg)`,
          transformOrigin: '110px 58px',
          transition: 'transform 260ms cubic-bezier(0.22, 1.4, 0.36, 1)',
        }}
      >
        <line x1="110" y1="53" x2="110" y2="30" stroke="#C94429" strokeWidth="2" strokeLinecap="round" />
        <rect x="30" y="53" width="160" height="9" rx="4.5" fill="#F0EAE0" />
        <rect x="30" y="53" width="160" height="3" rx="1.5" fill="rgba(255,255,255,0.7)" />
        <polygon points="44,53 48,33 63,33 67,53" fill="url(#brass-metallic)" />
        <rect x="134" y="36" width="16" height="17" rx="3" fill="#B8442C" />
        <circle cx="170" cy="44" r="8.5" fill="#2C6B4F" />
        <circle cx="110" cy="58" r="3.2" fill="#26221E" />
      </g>

      {/* Level readout */}
      <rect
        x="88"
        y="9"
        width="44"
        height="18"
        rx="5"
        fill={Math.abs(angle) < 1.2 ? '#20382B' : '#1E221E'}
      />
      <text
        x="110"
        y="21"
        textAnchor="middle"
        fill={Math.abs(angle) < 1.2 ? '#A6E6BD' : '#E2E9DA'}
        fontSize="9.5"
        fontWeight="700"
        fontFamily="JetBrains Mono Variable, monospace"
      >
        {Math.abs(angle).toFixed(1)}°
      </text>
    </svg>
  );
}

export function BannerDiorama({
  gameId,
  active,
  pointerOffset,
}: DioramaProps) {
  if (gameId === 'shadowplay') {
    return <ShadowplayDiorama active={active} pointerOffset={pointerOffset} />;
  }
  if (gameId === 'draft') {
    return <DraftDiorama active={active} pointerOffset={pointerOffset} />;
  }
  if (gameId === 'bankshot') {
    return <BankshotDiorama active={active} />;
  }
  return <FulcrumDiorama active={active} pointerOffset={pointerOffset} />;
}
