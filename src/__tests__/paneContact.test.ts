import { describe, expect, it } from 'vitest';
import { Condensation, paneWidth, signatureSize } from '../world/condensation';
import { PaneContact, withinReach } from '../world/paneContact';
import { throughGlass } from '../world/sight';
import { start, type Pose } from '../world/space';
import { railBed, washerRunning } from '../world/buildingSound';
import { apartment } from '../world/state';

const eye: Pose = { eye: [-.19, 1.52, -2.52], yaw: 0, pitch: 0 };
const reach = throughGlass(eye, 0)!;
const pixel = (x: number, y: number) =>
  4 * (Math.floor((x + 4) * 256) + paneWidth * Math.floor((y - .64) * 256));

describe('the inside of a cold window', () => {
  it('uses the same travel, mullion, height and blind restrictions as the arm', () => {
    expect(withinReach(eye, reach, 0)).toBe(true);
    expect(withinReach(eye, reach, 1)).toBe(false);
    expect(withinReach(eye, [-.755, 1.55, -3.012], 0)).toBe(false);
    expect(withinReach(eye, [-.1, .9, -3.012], 0)).toBe(false);
    expect(withinReach(start(), reach, 0)).toBe(false);
  });
  it('leaves an unbroken wake under sparse input and refogs without rendering', () => {
    const film = new Condensation();
    expect(film.data).toBeUndefined();
    film.advance(1);
    film.fog(0, 1.55, .28, .23, .95);
    film.drag(-.21, 1.5, .21, 1.6, .009, .95);
    const data = film.data!;
    for (let i = 0; i <= 50; i++)
      expect(data[pixel(-.21 + .42 * i / 50, 1.5 + .1 * i / 50)]).toBeGreaterThan(220);
    const id = pixel(0, 1.55);
    expect(data[id + 2]).toBeGreaterThan(227);
    expect(data.slice(id + 1, id + 24).some((v, i) => i % 4 === 0 && v > 45)).toBe(true);
    film.advance(7);
    expect(data[id]).toBeGreaterThan(150);
    expect(data[id + 2]).toBeLessThan(110);
    film.advance(37);
    expect(data[id]).toBe(0);
    expect(film.active).toBe(false);
    film.reset();
    expect(film.data).toBeUndefined();
  });
  it('timestamps a path without overwriting earlier crossings or stretching its aspect', () => {
    const film = new Condensation();
    expect(film.remember([{ x: .1, y: 1.52, t: 0 }, { x: .105, y: 1.52, t: 1 }])).toBe(false);
    expect(film.remember([{ x: -.2, y: 1.52, t: 0 }, { x: .2, y: 1.52, t: 1 }, { x: -.2, y: 1.52, t: 2 }])).toBe(true);
    const at = (x: number, y: number) => film.data![4 * (y * paneWidth + x) + 3]!;
    const center = signatureSize / 2;
    expect(at(7, center)).toBe(1);
    expect(at(center, center)).toBeGreaterThan(50);
    expect(at(center, center)).toBeLessThan(76);
    expect(at(center, center + 5)).toBe(0);
  });
  it.each([15, 30, 60, 144])('finishes a short tap with no signal or stranded cuff at %i Hz', hz => {
    const pane = new PaneContact();
    expect(pane.begin(0, eye, reach, 0)).toBe(true);
    let contacts = 0;
    for (let i = 1; i < hz * 2; i++) {
      pane.advance(i / hz, eye, 0, i < hz * .09, true, false, true, 0);
      contacts += Number(pane.contactSound);
    }
    expect(contacts).toBe(1);
    expect(pane.active).toBe(false);
    expect(pane.hand[0]).toBe(0);
    expect(pane.field.active).toBe(true);
    expect(pane.responding).toBe(false);
  });
  it.each([false, true])('plays back the actual stroke once, with reduced motion set to %s', calm => {
    const pane = new PaneContact();
    pane.begin(0, eye, reach, 0);
    let contacts = 0, replies = 0, drew = false;
    for (let i = 1; i <= 300; i++) {
      const time = i / 60;
      const yaw = time < .5 ? 0 : .312 * Math.sin((time - .5) * 4);
      pane.advance(time, { ...eye, yaw }, 0, time < 2.2, true, calm, true, 0);
      contacts += Number(pane.contactSound);
      replies += Number(pane.answerSound);
      drew ||= pane.drawing && pane.travelLength > .2;
      if (calm && pane.hand[0]) throw Error('unrequested arm movement');
    }
    expect(contacts).toBe(1);
    expect(replies).toBe(1);
    expect(drew).toBe(true);
    expect(pane.responding).toBe(true);
    expect(pane.signal[1]).toBe(1);
    pane.advance(5.1, eye, 0, false, true, calm, false, 0);
    expect(pane.responding).toBe(false);
  });
});

describe('building sound', () => {
  it('takes movement, circuit changes and direction into account', () => {
    const a = railBed(eye, -12, 6), b = railBed(eye, 12, 6);
    expect(a.rate).toBeGreaterThan(b.rate);
    expect(a.x).toBeLessThan(b.x);
    expect(railBed(eye, 0, 0).level).toBe(0);
    expect(railBed(eye, 63, 8).level).toBe(0);
    const s = apartment();
    expect(washerRunning(s)).toBe(true);
    s.pending = 6;
    expect(washerRunning(s)).toBe(false);
    s.pending = 18;
    s.morning = 'phase-zero';
    expect(washerRunning(s)).toBe(false);
  });
});
