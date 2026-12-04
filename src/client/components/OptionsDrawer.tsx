import { getDailyEdition, getPreviousDateKey } from '../../shared/daily';
import { isSoundMuted, playTap, toggleSoundMuted } from '../lib/audio';
import type { DeskTheme, PlayerPrefs } from '../lib/prefs';

type OptionsDrawerProps = {
  open: boolean;
  onClose: () => void;
  prefs: PlayerPrefs;
  onChangePrefs: (next: PlayerPrefs) => void;
  todayKey: string;
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  onToggleMute: () => void;
};

const THEME_SWATCHES: readonly {
  id: DeskTheme;
  label: string;
  deskColor: string;
  rimColor: string;
}[] = [
  { id: 'linen', label: 'Cocoa Coral', deskColor: '#2C1B12', rimColor: '#C95446' },
  { id: 'dark', label: 'Midnight Dark', deskColor: '#111217', rimColor: '#7D3EA3' },
  { id: 'teal', label: 'Ocean Teal', deskColor: '#10242B', rimColor: '#1DA7B6' },
  { id: 'botanical', label: 'Forest Olive', deskColor: '#1A2416', rimColor: '#5D8F28' },
  { id: 'amber', label: 'Honey Gold', deskColor: '#271310', rimColor: '#DF8A1B' },
];

export function OptionsDrawer({
  open,
  onClose,
  prefs,
  onChangePrefs,
  todayKey,
  selectedDateKey,
  onSelectDateKey,
  onToggleMute,
}: OptionsDrawerProps) {
  if (!open) return null;

  const recentDates: string[] = [];
  const seenEditions = new Set<number>();
  let cursor = todayKey;
  for (let i = 0; i < 6; i++) {
    const ed = getDailyEdition(cursor);
    if (seenEditions.has(ed.editionNumber)) break;
    seenEditions.add(ed.editionNumber);
    recentDates.push(cursor);
    cursor = getPreviousDateKey(cursor);
  }

  const muted = isSoundMuted();

  return (
    <div
      className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="animate-card-enter w-full max-w-md console-chassis rounded-2xl p-4 flex flex-col gap-3.5 relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-black/15 pb-2">
          <span className="ribbon-tag px-3 py-0.5 rounded-md font-display font-bold text-sm uppercase tracking-wide">
            Settings
          </span>
          <button
            type="button"
            onClick={() => {
              playTap();
              onClose();
            }}
            className="amber-btn px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer"
          >
            Done
          </button>
        </div>

        <div>
          <div className="font-mono-num text-[10px] uppercase tracking-wider text-(--ink-muted) mb-1.5 font-bold">
            Color Theme
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {THEME_SWATCHES.map((sw) => {
              const active = prefs.deskTheme === sw.id;
              return (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => {
                    playTap();
                    onChangePrefs({ ...prefs, deskTheme: sw.id });
                  }}
                  className={`press-btn rounded-xl p-1.5 flex flex-col items-center gap-1 cursor-pointer ${
                    active ? 'ring-2 ring-[#74A82B]' : ''
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-black/25"
                      style={{ backgroundColor: sw.deskColor }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-black/25"
                      style={{ backgroundColor: sw.rimColor }}
                    />
                  </div>
                  <span className="text-[10px] font-bold leading-tight text-center">
                    {sw.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              toggleSoundMuted();
              onToggleMute();
            }}
            className="cream-well rounded-xl px-3 py-2 flex items-center justify-between text-xs font-bold cursor-pointer"
          >
            <span>Audio</span>
            <span
              className={`font-mono-num text-[10px] px-2 py-0.5 rounded font-extrabold ${
                muted ? 'lcd-pill' : 'bg-[#74A82B] text-white'
              }`}
            >
              {muted ? 'OFF' : 'ON'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTap();
              onChangePrefs({ ...prefs, bankshotGuide: !prefs.bankshotGuide });
            }}
            className="cream-well rounded-xl px-3 py-2 flex items-center justify-between text-xs font-bold cursor-pointer"
          >
            <span>Aim Guide</span>
            <span
              className={`font-mono-num text-[10px] px-2 py-0.5 rounded font-extrabold ${
                prefs.bankshotGuide ? 'bg-[#74A82B] text-white' : 'lcd-pill'
              }`}
            >
              {prefs.bankshotGuide ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTap();
              onChangePrefs({ ...prefs, draftTwoTap: !prefs.draftTwoTap });
            }}
            className="cream-well rounded-xl px-3 py-2 flex items-center justify-between text-xs font-bold cursor-pointer"
          >
            <span>Draft 2-Tap</span>
            <span
              className={`font-mono-num text-[10px] px-2 py-0.5 rounded font-extrabold ${
                prefs.draftTwoTap ? 'bg-[#74A82B] text-white' : 'lcd-pill'
              }`}
            >
              {prefs.draftTwoTap ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTap();
              onChangePrefs({ ...prefs, reducedMotion: !prefs.reducedMotion });
            }}
            className="cream-well rounded-xl px-3 py-2 flex items-center justify-between text-xs font-bold cursor-pointer"
          >
            <span>Calm Motion</span>
            <span
              className={`font-mono-num text-[10px] px-2 py-0.5 rounded font-extrabold ${
                prefs.reducedMotion ? 'bg-[#74A82B] text-white' : 'lcd-pill'
              }`}
            >
              {prefs.reducedMotion ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono-num text-[10px] uppercase tracking-wider text-(--ink-muted) font-bold">
              Recent Editions
            </span>
            {selectedDateKey !== todayKey && (
              <span className="font-mono-num text-[10px] font-bold text-[#C95446]">
                Archive Practice
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {recentDates.map((dk, idx) => {
              const ed = getDailyEdition(dk);
              const active = dk === selectedDateKey;
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => {
                    playTap();
                    onSelectDateKey(dk);
                  }}
                  className={`rounded-lg py-1.5 px-2 text-left cursor-pointer ${
                    active ? 'amber-btn' : 'press-btn'
                  }`}
                >
                  <div className="font-mono-num text-[10px] font-bold">
                    {idx === 0
                      ? 'TODAY'
                      : `#${String(ed.editionNumber).padStart(3, '0')}`}
                  </div>
                  <div className="text-[10px] opacity-85">{ed.dateLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
