export type DeskTheme = 'linen' | 'dark' | 'teal' | 'botanical' | 'amber';

export type PlayerPrefs = {
  deskTheme: DeskTheme;
  bankshotGuide: boolean;
  draftTwoTap: boolean;
  reducedMotion: boolean;
};

const PREFS_KEY = 'quartet:prefs:v1';

const DEFAULT_PREFS: PlayerPrefs = {
  deskTheme: 'linen',
  bankshotGuide: true,
  draftTwoTap: false,
  reducedMotion: false,
};

const VALID_THEMES: readonly DeskTheme[] = [
  'linen',
  'dark',
  'teal',
  'botanical',
  'amber',
];

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_PREFS;
    const rec = parsed as Partial<PlayerPrefs>;
    const deskTheme: DeskTheme =
      typeof rec.deskTheme === 'string' &&
      VALID_THEMES.some((t) => t === rec.deskTheme)
        ? (rec.deskTheme as DeskTheme)
        : 'linen';
    return {
      deskTheme,
      bankshotGuide:
        typeof rec.bankshotGuide === 'boolean' ? rec.bankshotGuide : true,
      draftTwoTap:
        typeof rec.draftTwoTap === 'boolean' ? rec.draftTwoTap : false,
      reducedMotion:
        typeof rec.reducedMotion === 'boolean' ? rec.reducedMotion : false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(next: PlayerPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage unavailability
  }
}
