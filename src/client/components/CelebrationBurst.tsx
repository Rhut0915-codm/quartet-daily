import type { CSSProperties } from 'react';

type ConfettiStyle = CSSProperties & {
  '--tx': string;
  '--ty': string;
  '--rot': string;
};

const CONFETTI_PIECES = [
  { tx: '-110px', ty: '-95px', rot: '-140deg', color: '#C84B31', size: 7 },
  { tx: '-75px', ty: '-120px', rot: '110deg', color: '#F4C95D', size: 8 },
  { tx: '-35px', ty: '-130px', rot: '-80deg', color: '#3E6B52', size: 6 },
  { tx: '25px', ty: '-128px', rot: '95deg', color: '#36597A', size: 7 },
  { tx: '72px', ty: '-115px', rot: '-120deg', color: '#C84B31', size: 8 },
  { tx: '108px', ty: '-88px', rot: '150deg', color: '#F4C95D', size: 7 },
  { tx: '-96px', ty: '45px', rot: '90deg', color: '#3E6B52', size: 6 },
  { tx: '98px', ty: '52px', rot: '-95deg', color: '#36597A', size: 7 },
  { tx: '-48px', ty: '-80px', rot: '160deg', color: '#B87A1E', size: 6 },
  { tx: '48px', ty: '-78px', rot: '-155deg', color: '#3E6B52', size: 7 },
] as const;

export function CelebrationBurst() {
  return (
    <div
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      {CONFETTI_PIECES.map((piece, idx) => {
        const style: ConfettiStyle = {
          width: `${piece.size}px`,
          height: `${piece.size}px`,
          backgroundColor: piece.color,
          borderRadius: idx % 2 === 0 ? '2px' : '999px',
          border: '1px solid #201C18',
          '--tx': piece.tx,
          '--ty': piece.ty,
          '--rot': piece.rot,
        };
        return (
          <span key={idx} className="animate-confetti absolute" style={style} />
        );
      })}
    </div>
  );
}
