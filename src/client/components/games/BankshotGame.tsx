import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ARENA_HEIGHT,
  ARENA_MARGIN,
  ARENA_WIDTH,
  computeFirstBouncePreview,
  generateBankshotPuzzle,
  getBumperEndpoints,
  simulateBankshot,
  type Bumper,
  type SimulationResult,
} from '../../../shared/games/bankshot';
import type { MedalTier } from '../../../shared/types';
import {
  playBellWin,
  playBumperPing,
  playRotate,
  playTap,
  playTokenChime,
  playVictory,
  playWoodClack,
} from '../../lib/audio';

type BankshotGameProps = {
  dateKey: string;
  showAimGuide: boolean;
  onStatusChange: (label: string) => void;
  onComplete: (payload: {
    score: number;
    medal: MedalTier;
    summaryText: string;
    metricLabel: string;
    attempts: number;
    shareGrid: string;
  }) => void;
};

type SparkParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};

type RippleEffect = {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
};

export function BankshotGame({
  dateKey,
  showAimGuide,
  onStatusChange,
  onComplete,
}: BankshotGameProps) {
  const puzzle = useMemo(() => generateBankshotPuzzle(dateKey), [dateKey]);
  const [bumpers, setBumpers] = useState<Bumper[]>(() => puzzle.initialBumpers);
  const [selectedBumperId, setSelectedBumperId] = useState<string>(
    () => puzzle.initialBumpers[0]?.id ?? 'b1'
  );
  const [shots, setShots] = useState(0);
  const [firing, setFiring] = useState(false);
  const [missNote, setMissNote] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragModeRef = useRef<{
    bumperId: string;
    mode: 'move' | 'rotate';
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const animStateRef = useRef<{
    active: boolean;
    sim: SimulationResult | null;
    startTimeMs: number;
    lastMissPath: Array<{ x: number; y: number }>;
    stepCursor: number;
    triggeredEvents: Set<number>;
    collectedIds: Set<string>;
    bellLit: boolean;
    recoil: number;
    sparks: SparkParticle[];
    ripples: RippleEffect[];
  }>({
    active: false,
    sim: null,
    startTimeMs: 0,
    lastMissPath: [],
    stepCursor: 0,
    triggeredEvents: new Set(),
    collectedIds: new Set(),
    bellLit: false,
    recoil: 0,
    sparks: [],
    ripples: [],
  });
  const completedRef = useRef(false);
  const shotsRef = useRef(0);
  const bumpersRef = useRef(bumpers);
  const selectedIdRef = useRef(selectedBumperId);
  const previewPathRef = useRef<Array<{ x: number; y: number }>>([]);
  const showGuideRef = useRef(showAimGuide);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    showGuideRef.current = showAimGuide;
  }, [showAimGuide]);

  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);

  useEffect(() => {
    bumpersRef.current = bumpers;
  }, [bumpers]);

  useEffect(() => {
    selectedIdRef.current = selectedBumperId;
  }, [selectedBumperId]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onStatusChange(`Shots ${shots} · Par ${puzzle.parShots}`);
  }, [onStatusChange, puzzle.parShots, shots]);

  const previewPath = useMemo(
    () => computeFirstBouncePreview(puzzle, bumpers),
    [bumpers, puzzle]
  );

  useEffect(() => {
    previewPathRef.current = previewPath;
  }, [previewPath]);

  useEffect(() => {
    let rafId = 0;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = ARENA_WIDTH * dpr;
      const targetH = ARENA_HEIGHT * dpr;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Mahogany frame with subtle grain gradient
      const railGrad = ctx.createLinearGradient(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      railGrad.addColorStop(0, '#966141');
      railGrad.addColorStop(0.5, '#7F4E31');
      railGrad.addColorStop(1, '#683E25');
      ctx.fillStyle = railGrad;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      // Inner bevel highlight on wood rail
      ctx.strokeStyle = 'rgba(255, 240, 214, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, ARENA_WIDTH - 4, ARENA_HEIGHT - 4);

      // Corner brass rivets
      const rivets = [
        [9, 9],
        [ARENA_WIDTH - 9, 9],
        [9, ARENA_HEIGHT - 9],
        [ARENA_WIDTH - 9, ARENA_HEIGHT - 9],
      ] as const;
      for (const [rx, ry] of rivets) {
        const rg = ctx.createRadialGradient(rx - 1, ry - 1, 0.5, rx, ry, 4);
        rg.addColorStop(0, '#FCE08B');
        rg.addColorStop(1, '#A66D14');
        ctx.fillStyle = rg;
        ctx.strokeStyle = '#201C18';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rx, ry, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Rich Emerald Billiard Baize Felt
      const feltGrad = ctx.createRadialGradient(
        ARENA_WIDTH * 0.5,
        ARENA_HEIGHT * 0.42,
        20,
        ARENA_WIDTH * 0.5,
        ARENA_HEIGHT * 0.5,
        245
      );
      feltGrad.addColorStop(0, '#27644D');
      feltGrad.addColorStop(1, '#163B2D');
      ctx.fillStyle = feltGrad;
      ctx.strokeStyle = '#1B1917';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(
        ARENA_MARGIN,
        ARENA_MARGIN,
        ARENA_WIDTH - ARENA_MARGIN * 2,
        ARENA_HEIGHT - ARENA_MARGIN * 2,
        10
      );
      ctx.fill();
      ctx.stroke();

      // Inner stitched brass thread line
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 201, 93, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.roundRect(
        ARENA_MARGIN + 6,
        ARENA_MARGIN + 6,
        ARENA_WIDTH - (ARENA_MARGIN + 6) * 2,
        ARENA_HEIGHT - (ARENA_MARGIN + 6) * 2,
        7
      );
      ctx.stroke();
      ctx.restore();

      // Subtle baize diamond markers
      ctx.fillStyle = 'rgba(250, 244, 230, 0.14)';
      for (let gx = 44; gx < ARENA_WIDTH - 28; gx += 32) {
        for (let gy = 44; gy < ARENA_HEIGHT - 28; gy += 32) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const anim = animStateRef.current;
      if (anim.recoil > 0) anim.recoil = Math.max(0, anim.recoil - 0.55);

      // Fading chalk line from last missed shot (unique aiming aid)
      if (!anim.active && anim.lastMissPath.length > 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(250, 244, 230, 0.22)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([2, 6]);
        ctx.beginPath();
        const m0 = anim.lastMissPath[0];
        if (m0) ctx.moveTo(m0.x, m0.y);
        for (let i = 2; i < anim.lastMissPath.length; i += 2) {
          const mp = anim.lastMissPath[i];
          if (mp) ctx.lineTo(mp.x, mp.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // First-bounce sightline
      const curPreview = previewPathRef.current;
      if (showGuideRef.current && !anim.active && curPreview.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(250, 244, 230, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        const first = curPreview[0];
        if (first) ctx.moveTo(first.x, first.y);
        for (let i = 1; i < curPreview.length; i++) {
          const p = curPreview[i];
          if (p) ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Carved Oak Obstacles with soft felt drop shadow & highlight bevel
      for (const rect of puzzle.obstacles) {
        ctx.fillStyle = 'rgba(32, 28, 24, 0.16)';
        ctx.beginPath();
        ctx.roundRect(rect.x + 2, rect.y + 4, rect.w, rect.h, 5);
        ctx.fill();

        const woodGrad = ctx.createLinearGradient(
          rect.x,
          rect.y,
          rect.x,
          rect.y + rect.h
        );
        woodGrad.addColorStop(0, '#966141');
        woodGrad.addColorStop(1, '#6D4329');
        ctx.fillStyle = woodGrad;
        ctx.strokeStyle = '#201C18';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 244, 224, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(rect.x + 5, rect.y + 3);
        ctx.lineTo(rect.x + rect.w - 5, rect.y + 3);
        ctx.stroke();
      }

      // Brass Tokens with radial metallic sheen
      for (const token of puzzle.tokens) {
        if (anim.collectedIds.has(token.id)) continue;
        ctx.save();
        ctx.fillStyle = 'rgba(32, 28, 24, 0.15)';
        ctx.beginPath();
        ctx.arc(token.x + 1.5, token.y + 2.5, token.radius, 0, Math.PI * 2);
        ctx.fill();

        const tg = ctx.createRadialGradient(
          token.x - 3,
          token.y - 3,
          1,
          token.x,
          token.y,
          token.radius
        );
        tg.addColorStop(0, '#FFE89E');
        tg.addColorStop(1, '#C98E24');
        ctx.fillStyle = tg;
        ctx.strokeStyle = '#201C18';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(token.x, token.y, token.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#7A5410';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(token.x, token.y, token.radius - 3.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Chime Bell
      {
        const b = puzzle.bell;
        const r = b.radius + (anim.bellLit ? 3 : 0);
        ctx.save();
        ctx.fillStyle = 'rgba(32, 28, 24, 0.18)';
        ctx.beginPath();
        ctx.arc(b.x + 2, b.y + 3.5, r, 0, Math.PI * 2);
        ctx.fill();

        const bg = ctx.createRadialGradient(
          b.x - 5,
          b.y - 5,
          2,
          b.x,
          b.y,
          r
        );
        bg.addColorStop(0, anim.bellLit ? '#FFF4B8' : '#FCE08B');
        bg.addColorStop(0.65, '#C88D2A');
        bg.addColorStop(1, '#8F5F14');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#201C18';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(32, 28, 24, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r - 5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#201C18';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stepped Brass Launcher Cannon
      {
        const l = puzzle.launcher;
        const rad = (l.angleDeg * Math.PI) / 180;
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(rad);
        ctx.translate(-anim.recoil, 0);
        ctx.fillStyle = '#36597A';
        ctx.strokeStyle = '#201C18';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-9, -7.5, 25, 15, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#D49E35';
        ctx.fillRect(11, -7.5, 5, 15);
        ctx.strokeRect(11, -7.5, 5, 15);
        ctx.restore();

        ctx.fillStyle = '#201C18';
        ctx.beginPath();
        ctx.arc(l.x, l.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E0A53C';
        ctx.beginPath();
        ctx.arc(l.x, l.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Movable Brass Bumpers
      for (const bumper of bumpersRef.current) {
        const isSelected = bumper.id === selectedIdRef.current;
        const { a, b } = getBumperEndpoints(bumper);

        if (isSelected && !anim.active) {
          ctx.save();
          ctx.strokeStyle = 'rgba(184, 122, 30, 0.34)';
          ctx.lineWidth = 19;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = 'rgba(32,28,24,0.22)';
        ctx.lineWidth = 10.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x + 1, a.y + 3.5);
        ctx.lineTo(b.x + 1, b.y + 3.5);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = '#201C18';
        ctx.lineWidth = 11.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = isSelected ? '#F5C45A' : '#CA8E2B';
        ctx.lineWidth = 7.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Center pivot pin
        ctx.fillStyle = '#201C18';
        ctx.beginPath();
        ctx.arc(bumper.x, bumper.y, 2.5, 0, Math.PI * 2);
        ctx.fill();

        if (isSelected && !anim.active) {
          for (const endPt of [a, b]) {
            ctx.fillStyle = '#FFFDF8';
            ctx.strokeStyle = '#201C18';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(endPt.x, endPt.y, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Simulation playback driven by real wall-clock elapsed time (~1.4s max)
      if (anim.active && anim.sim) {
        const sim = anim.sim;
        const elapsedSec = Math.max(0, (now - anim.startTimeMs) / 1000);
        const nextCursor = Math.min(
          sim.path.length - 1,
          Math.floor(elapsedSec * 320)
        );
        anim.stepCursor = nextCursor;

        sim.events.forEach((ev, idx) => {
          if (!anim.triggeredEvents.has(idx) && ev.stepIndex <= nextCursor) {
            anim.triggeredEvents.add(idx);
            if (ev.kind === 'token' && ev.tokenId) {
              anim.collectedIds.add(ev.tokenId);
              playTokenChime(anim.collectedIds.size - 1);
              anim.ripples.push({
                x: ev.x,
                y: ev.y,
                radius: 6,
                alpha: 0.9,
                color: '#F3C754',
              });
              for (let s = 0; s < 8; s++) {
                const ang = (Math.PI * 2 * s) / 8;
                anim.sparks.push({
                  x: ev.x,
                  y: ev.y,
                  vx: Math.cos(ang) * 2.2,
                  vy: Math.sin(ang) * 2.2,
                  life: 1,
                  color: '#F3C754',
                });
              }
            } else if (ev.kind === 'bumper') {
              playBumperPing();
              anim.ripples.push({
                x: ev.x,
                y: ev.y,
                radius: 4,
                alpha: 0.85,
                color: '#C58B2A',
              });
              for (let s = 0; s < 6; s++) {
                const ang = (Math.PI * 2 * s) / 6;
                anim.sparks.push({
                  x: ev.x,
                  y: ev.y,
                  vx: Math.cos(ang) * 1.9,
                  vy: Math.sin(ang) * 1.9,
                  life: 1,
                  color: '#FFFDF8',
                });
              }
            } else if (ev.kind === 'wall' || ev.kind === 'obstacle') {
              playWoodClack();
              anim.ripples.push({
                x: ev.x,
                y: ev.y,
                radius: 4,
                alpha: 0.6,
                color: '#36597A',
              });
            } else if (ev.kind === 'bell') {
              anim.bellLit = true;
              playBellWin();
              anim.ripples.push({
                x: ev.x,
                y: ev.y,
                radius: 10,
                alpha: 1,
                color: '#F3C754',
              });
              for (let s = 0; s < 14; s++) {
                const ang = (Math.PI * 2 * s) / 14;
                anim.sparks.push({
                  x: ev.x,
                  y: ev.y,
                  vx: Math.cos(ang) * 3.1,
                  vy: Math.sin(ang) * 3.1,
                  life: 1,
                  color: '#F3C754',
                });
              }
            }
          }
        });

        const trailStart = Math.max(0, nextCursor - 20);
        ctx.save();
        ctx.strokeStyle = 'rgba(54, 89, 122, 0.32)';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const tp0 = sim.path[trailStart];
        if (tp0) ctx.moveTo(tp0.x, tp0.y);
        for (let i = trailStart + 1; i <= nextCursor; i++) {
          const tp = sim.path[i];
          if (tp) ctx.lineTo(tp.x, tp.y);
        }
        ctx.stroke();
        ctx.restore();

        const pos = sim.path[nextCursor];
        if (pos) {
          ctx.fillStyle = 'rgba(32, 28, 24, 0.2)';
          ctx.beginPath();
          ctx.arc(pos.x + 1.5, pos.y + 3, puzzle.marbleRadius, 0, Math.PI * 2);
          ctx.fill();

          const mg = ctx.createRadialGradient(
            pos.x - 2.5,
            pos.y - 2.5,
            1,
            pos.x,
            pos.y,
            puzzle.marbleRadius
          );
          mg.addColorStop(0, '#FFFFFF');
          mg.addColorStop(0.7, '#DCE3EA');
          mg.addColorStop(1, '#798A9C');
          ctx.fillStyle = mg;
          ctx.strokeStyle = '#201C18';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, puzzle.marbleRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        if (nextCursor >= sim.path.length - 1) {
          anim.active = false;
          setFiring(false);
          if (sim.hitBell && !completedRef.current) {
            completedRef.current = true;
            const tokensGot = sim.collectedTokenIds.length;
            const totalTokens = puzzle.tokens.length;
            const shotCount = shotsRef.current;
            const medal: MedalTier =
              shotCount <= puzzle.parShots && tokensGot === totalTokens
                ? 'gold'
                : shotCount <= puzzle.parShots + 1 || tokensGot >= 2
                  ? 'silver'
                  : 'bronze';
            const score = Math.max(
              350,
              650 +
                tokensGot * 120 -
                Math.max(0, shotCount - puzzle.parShots) * 90
            );
            const tokenRow = puzzle.tokens
              .map((t) => (sim.collectedTokenIds.includes(t.id) ? '🪙' : '⚪'))
              .join('');

            playVictory();
            window.setTimeout(() => {
              onCompleteRef.current({
                score,
                medal,
                summaryText:
                  tokensGot === totalTokens
                    ? 'Clean Bank & All Coins!'
                    : 'Chime Struck!',
                metricLabel: `${shotCount} shot${shotCount === 1 ? '' : 's'} · ${tokensGot}/${totalTokens} coins · ${sim.bounces} bounce${sim.bounces === 1 ? '' : 's'}`,
                attempts: shotCount,
                shareGrid: `${tokenRow} 🔔 (${sim.bounces} bank${sim.bounces === 1 ? '' : 's'})`,
              });
            }, 460);
          } else if (!sim.hitBell) {
            anim.lastMissPath = sim.path;
            setMissNote(true);
          }
        }
      }

      // Ripples & sparks
      for (let i = anim.ripples.length - 1; i >= 0; i--) {
        const rp = anim.ripples[i];
        if (!rp) continue;
        rp.radius += 1.6;
        rp.alpha -= 0.035;
        if (rp.alpha <= 0) {
          anim.ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = rp.alpha;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = anim.sparks.length - 1; i >= 0; i--) {
        const sp = anim.sparks[i];
        if (!sp) continue;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life -= 0.05;
        if (sp.life <= 0) {
          anim.sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = sp.life;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [puzzle]);

  const toArenaCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * ARENA_WIDTH,
      y: ((clientY - rect.top) / rect.height) * ARENA_HEIGHT,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (firing || completedRef.current) return;
    const pt = toArenaCoords(e.clientX, e.clientY);

    const sel = bumpers.find((b) => b.id === selectedBumperId);
    if (sel) {
      const { a, b } = getBumperEndpoints(sel);
      if (
        Math.hypot(pt.x - a.x, pt.y - a.y) < 16 ||
        Math.hypot(pt.x - b.x, pt.y - b.y) < 16
      ) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragModeRef.current = {
          bumperId: sel.id,
          mode: 'rotate',
          offsetX: 0,
          offsetY: 0,
        };
        setMissNote(false);
        return;
      }
    }

    for (const bumper of bumpers) {
      const { a, b } = getBumperEndpoints(bumper);
      const distCenter = Math.hypot(pt.x - bumper.x, pt.y - bumper.y);
      const distA = Math.hypot(pt.x - a.x, pt.y - a.y);
      const distB = Math.hypot(pt.x - b.x, pt.y - b.y);
      if (distCenter < 26 || distA < 18 || distB < 18) {
        if (selectedBumperId !== bumper.id) playTap();
        setSelectedBumperId(bumper.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        dragModeRef.current = {
          bumperId: bumper.id,
          mode: distA < 16 || distB < 16 ? 'rotate' : 'move',
          offsetX: pt.x - bumper.x,
          offsetY: pt.y - bumper.y,
        };
        setMissNote(false);
        return;
      }
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragModeRef.current;
    if (!drag || firing) return;
    const pt = toArenaCoords(e.clientX, e.clientY);

    setBumpers((prev) =>
      prev.map((b) => {
        if (b.id !== drag.bumperId) return b;
        if (drag.mode === 'rotate') {
          const deg = Math.round(
            (Math.atan2(pt.y - b.y, pt.x - b.x) * 180) / Math.PI
          );
          return { ...b, angleDeg: deg };
        }
        const nx = Math.max(
          ARENA_MARGIN + 24,
          Math.min(ARENA_WIDTH - ARENA_MARGIN - 24, pt.x - drag.offsetX)
        );
        const ny = Math.max(
          ARENA_MARGIN + 24,
          Math.min(ARENA_HEIGHT - ARENA_MARGIN - 24, pt.y - drag.offsetY)
        );
        return { ...b, x: nx, y: ny };
      })
    );
  };

  const handlePointerUp = () => {
    dragModeRef.current = null;
  };

  const rotateSelectedBy = (delta: number) => {
    if (firing || completedRef.current) return;
    playRotate();
    setMissNote(false);
    setBumpers((prev) =>
      prev.map((b) =>
        b.id === selectedBumperId
          ? { ...b, angleDeg: ((b.angleDeg + delta + 180) % 360) - 180 }
          : b
      )
    );
  };

  const fireShot = useCallback(() => {
    if (firing || completedRef.current) return;
    playTap();
    setMissNote(false);
    const sim = simulateBankshot(puzzle, bumpers, 5);
    setShots((s) => s + 1);
    setFiring(true);
    const prevChalk = animStateRef.current.lastMissPath;
    animStateRef.current = {
      active: true,
      sim,
      startTimeMs: performance.now(),
      lastMissPath: prevChalk,
      stepCursor: 0,
      triggeredEvents: new Set(),
      collectedIds: new Set(),
      bellLit: false,
      recoil: 5,
      sparks: [],
      ripples: [],
    };
  }, [bumpers, firing, puzzle]);

  const selectedBumper = bumpers.find((b) => b.id === selectedBumperId);

  return (
    <div className="w-full max-w-[368px] flex flex-col items-center gap-2 select-none">
      <div className="relative w-full max-w-[336px] console-chassis rounded-2xl p-1.5 flex items-center justify-center">
        <canvas
          ref={canvasRef}
          style={{ width: '100%', aspectRatio: '360 / 420' }}
          className="block rounded-xl touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
        {missNote && (
          <div className="animate-card-enter absolute top-3 left-1/2 -translate-x-1/2 lcd-pill text-[11px] font-medium px-3 py-1 rounded-full whitespace-nowrap pointer-events-none">
            Missed bell — slide or angle bumpers
          </div>
        )}
      </div>

      {/* Bumper angle & Fire dock */}
      <div className="w-full console-chassis rounded-2xl p-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 shrink-0">
          {bumpers.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                playTap();
                setSelectedBumperId(b.id);
              }}
              data-selected={b.id === selectedBumperId ? 'true' : 'false'}
              className="cartridge-key px-2 h-8 rounded-lg font-mono-num text-xs font-bold cursor-pointer"
            >
              B{idx + 1}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={firing}
            onClick={() => rotateSelectedBy(-15)}
            className="press-btn h-8 px-1.5 rounded-lg font-mono-num text-[10px] sm:text-[11px] font-semibold cursor-pointer"
          >
            -15°
          </button>
          <button
            type="button"
            disabled={firing}
            onClick={() => rotateSelectedBy(-5)}
            className="press-btn h-8 px-1.5 rounded-lg font-mono-num text-[10px] sm:text-[11px] font-semibold cursor-pointer"
          >
            -5°
          </button>
          <span className="font-mono-num text-[10px] sm:text-[11px] text-(--ink-muted) min-w-[28px] text-center">
            {selectedBumper ? `${selectedBumper.angleDeg}°` : '0°'}
          </span>
          <button
            type="button"
            disabled={firing}
            onClick={() => rotateSelectedBy(5)}
            className="press-btn h-8 px-1.5 rounded-lg font-mono-num text-[10px] sm:text-[11px] font-semibold cursor-pointer"
          >
            +5°
          </button>
          <button
            type="button"
            disabled={firing}
            onClick={() => rotateSelectedBy(15)}
            className="press-btn h-8 px-1.5 rounded-lg font-mono-num text-[10px] sm:text-[11px] font-semibold cursor-pointer"
          >
            +15°
          </button>
        </div>

        <button
          type="button"
          disabled={firing}
          onClick={fireShot}
          className="hw-action h-8 px-2.5 sm:px-3 rounded-xl text-xs font-bold shrink-0 cursor-pointer ml-auto"
        >
          {firing ? 'Rolling…' : 'Strike!'}
        </button>
      </div>
    </div>
  );
}
