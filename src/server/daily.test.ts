import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getDailyEdition, toUtcDateKey } from '../shared/daily';
import {
  generateShadowplayPuzzle,
  isShadowplaySolved,
  canPlacePieces,
} from '../shared/games/shadowplay';
import {
  createInitialDraftGrid,
  evaluateDraftGrid,
  generateDraftPuzzle,
} from '../shared/games/draft';
import {
  generateBankshotPuzzle,
  simulateBankshot,
} from '../shared/games/bankshot';
import {
  computeFulcrumTilt,
  generateFulcrumPuzzle,
} from '../shared/games/fulcrum';

function getConsecutiveDateKeys(count: number): string[] {
  const start = Date.UTC(2026, 11, 1);
  return Array.from({ length: count }, (_, idx) =>
    toUtcDateKey(new Date(start + idx * 86_400_000))
  );
}

void describe('Daily puzzle generators (60-day verification)', () => {
  const dates = getConsecutiveDateKeys(60);

  void it('produces sequential daily edition numbers', () => {
    const ed1 = getDailyEdition('2026-12-01');
    const ed2 = getDailyEdition('2026-12-02');
    assert.equal(ed2.editionNumber, ed1.editionNumber + 1);
  });

  void it('Shadowplay generates 60 non-solved, valid, solvable puzzles', () => {
    for (const dateKey of dates) {
      const puzzle = generateShadowplayPuzzle(dateKey);
      assert.equal(canPlacePieces(puzzle.initialPieces), true);
      assert.equal(canPlacePieces(puzzle.solutionPieces), true);
      assert.equal(
        isShadowplaySolved(
          puzzle.initialPieces,
          puzzle.targetLeft,
          puzzle.targetRight
        ),
        false,
        `Shadowplay ${dateKey} started already solved`
      );
      assert.equal(
        isShadowplaySolved(
          puzzle.solutionPieces,
          puzzle.targetLeft,
          puzzle.targetRight
        ),
        true,
        `Shadowplay ${dateKey} solution failed`
      );
    }
  });

  void it('Draft generates 60 calibrated 12-tile puzzles with valid ranks', () => {
    for (const dateKey of dates) {
      const puzzle = generateDraftPuzzle(dateKey);
      assert.equal(puzzle.deck.length, 12);
      assert.equal(puzzle.peaks.length, 2);
      assert.ok(puzzle.thresholds.bronze < puzzle.thresholds.silver);
      assert.ok(puzzle.thresholds.silver < puzzle.thresholds.gold);
      const grid = createInitialDraftGrid(puzzle);
      const evalStart = evaluateDraftGrid(grid);
      assert.equal(evalStart.totalScore, 0);
    }
  });

  void it('Bankshot generates 60 verified solvable puzzles where straight shot fails', () => {
    for (const dateKey of dates) {
      const puzzle = generateBankshotPuzzle(dateKey);
      const raw = simulateBankshot(puzzle, [], 4);
      assert.equal(
        raw.hitBell,
        false,
        `Bankshot ${dateKey} hit bell without bumpers`
      );
      const solved = simulateBankshot(puzzle, puzzle.solutionBumpers, 7);
      assert.equal(
        solved.hitBell,
        true,
        `Bankshot ${dateKey} solution missed bell`
      );
      assert.ok(puzzle.tokens.length >= 2);
    }
  });

  void it('Fulcrum generates 60 tilted puzzles with an exact 0.0 degree solution', () => {
    for (const dateKey of dates) {
      const puzzle = generateFulcrumPuzzle(dateKey);
      assert.ok(
        Math.abs(puzzle.initialAngleDeg) >= 4.5,
        `Fulcrum ${dateKey} initial tilt too small: ${puzzle.initialAngleDeg}`
      );
      const solved = computeFulcrumTilt(puzzle, puzzle.solutionNotches);
      assert.equal(
        solved.torque,
        0,
        `Fulcrum ${dateKey} solution torque non-zero: ${solved.torque}`
      );
      assert.equal(solved.angleDeg, 0);
    }
  });
});
