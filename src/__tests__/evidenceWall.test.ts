import { describe, expect, it } from 'vitest';
import { lines } from '../world/evidenceInk';
import { boardHeight, boardWidth, evidenceWall, files, mounts, photograph, sheetHeight } from '../world/evidenceWall';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';

describe('physical evidence in 4B', () => {
  it('uses the same pin locations, rotated paper and UVs from the room and the journal', () => {
    const wall = new Mesh(new Atlas(false));
    evidenceWall(wall);
    const v = wall.data;
    const anchors = new Set<number>();
    for (let i = 0; i < v.length; i += stride) if (v[i + 11] === M.Board) {
      expect(v[i + 12]).toBe(Fx.None);
      expect(v[i + 6]).toBeCloseTo(v[i]! / 2.31 + .5);
      expect(v[i + 7]).toBeCloseTo((.5 - (v[i + 1]! - 1.904) / 1.35) * boardHeight / sheetHeight);
      expect(v[i + 7]).toBeLessThanOrEqual(.75);
      expect(v[i + 5]).toBeGreaterThan(.9);
    }
    for (const m of mounts) {
      const dx = m.pinX - m.x, dy = m.pinY - m.y;
      expect(Math.abs(dx * Math.cos(m.tilt) + dy * Math.sin(m.tilt))).toBeLessThan(m.w / 2);
      expect(dy * Math.cos(m.tilt) - dx * Math.sin(m.tilt)).toBeCloseTo(13 - m.h / 2);
      anchors.add(m.pinX + 4096 * m.pinY);
      for (const u of [-m.w / 2, m.w / 2]) for (const t of [-m.h / 2, m.h / 2]) {
        const x = m.x + u * Math.cos(m.tilt) - t * Math.sin(m.tilt);
        const y = m.y + u * Math.sin(m.tilt) + t * Math.cos(m.tilt);
        expect(x).toBeGreaterThan(0);
        expect(y).toBeGreaterThan(0);
        expect(x).toBeLessThan(boardWidth);
        expect(y).toBeLessThan(boardHeight);
        if (x > 412 && x < 1636) expect(y).toBeLessThan(950);
      }
    }
    expect(anchors.size).toBe(mounts.length);
    expect(files.length).toBe(12);
    expect((photograph.x / boardWidth - .5) * 2.31 + .484).toBeCloseTo(.48, 1);
    expect((.5 - photograph.y / boardHeight) * 1.35 + 1.904).toBeCloseTo(1.872, 1);
  });

  it('wraps timestamps and paths, limits very long notes and leaves the original string intact', () => {
    const count = (s: string) => Array.from(s).length;
    expect(lines('02:11:07  ·   Severity 5', 11, 2, count)).toEqual(['02:11:07 ·', 'Severity 5']);
    expect(lines('/etc/daemon.conf', 8, 2, count)).toEqual(['/etc/dae', 'mon.conf']);
    const label = '😀'.repeat(90), body = 'W'.repeat(1200);
    expect(lines(label, 6, 2, count)).toEqual(['😀'.repeat(6), '😀'.repeat(5) + '…']);
    expect(lines(body, 19, 3, count)).toEqual(['W'.repeat(19), 'W'.repeat(19), 'W'.repeat(18) + '…']);
    expect(lines('\n', 14, 1, count)).toEqual([]);
  });
});
