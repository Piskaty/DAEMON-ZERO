import { describe, expect, it } from 'vitest';
import { contactHeight, contactWidth, packContact, readContact, stationPrint, validContact } from '../game/contactPrint';
import { normalizeJournal } from '../game/journal';
import { GameEngine } from '../game/store';
import { Photography } from '../world/photography';
import { StationObservation } from '../world/sight';
import { start } from '../world/space';

const camera = new Photography();
camera.aim();
camera.advance(1, true);

describe('Metro East contact print', () => {
  it('requires both subjects inside one lens crop at the exposure, independent of the observation history', () => {
    const o = new StationObservation(), p = start(1.6);
    const wide = camera.focalLength(1, 1.6);
    expect(o.photograph(p, wide, 1.6, 0, 4.8)).toBe('service');
    expect(o.photograph(p, wide, 1.6, 0, 7.08)).toBe('service');
    expect(o.ready).toBe(false);
    o.observe(p, 1.73, 1.6, 0, 7.08, .3);
    expect(o.ready).toBe(true);
    expect(o.photograph(p, wide, 1.6, 0, 41)).toBe('station');
    expect(o.photograph(p, wide, 1.6, 1, 7.08)).toBe('');
    expect(o.photograph(p, wide * 3, 1.6, 0, 7.08)).toBe('train');
    expect(o.photograph({ ...p, yaw: Math.PI }, wide, 1.6, 0, 7.08)).toBe('');
  });

  it('allows a close portrait shot and a wide shot split by a mullion', () => {
    const o = new StationObservation();
    const p = { ...start(), eye: [-.149, 1.52, -.649] as [number, number, number] };
    expect(o.photograph(p, camera.focalLength(1, 1.6), 1.6, 0, 7.08)).toBe('service');
    const close = { ...p, eye: [-.231, 1.52, -2.445] as [number, number, number], yaw: .173, pitch: -.082 };
    expect(o.photograph(close, camera.focalLength(1, .48), .48, 0, 7.08)).toBe('service');
  });

  const rgba = new Uint8ClampedArray(contactWidth * contactHeight * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = i % 4 === 3 ? 255 : (i * 13 + (i >> 10)) % 256;
  const contact = packContact(rgba);
  it('bounds colour error and rejects malformed or unbounded images on import', () => {
    expect(validContact(contact)).toBe(true);
    const dest = new Uint8ClampedArray(rgba.length);
    expect(readContact(contact, dest)).toBe(true);
    expect(dest.every((v, i) => Math.abs(rgba[i]! - v) <= (i % 4 === 1 ? 2 : 4))).toBe(true);
    for (const bad of [null, 42, '', contact + contact, '!' + contact.slice(1)]) {
      expect(validContact(bad)).toBe(false);
      const { pins } = normalizeJournal({ pins: [{ id: stationPrint, label: 'test', body: 'test', contact: bad }] });
      expect(pins[0]?.contact).toBeUndefined();
    }
  });

  it('keeps one removable picture across reloads without verifying an operation', () => {
    const game = new GameEngine({ persist: false, skipBoot: true, startMissionId: 'm01-shift-zero' });
    const n = game.night;
    expect(n.fileStationPrint(contact, 3, '02:14')).toBe(true);
    expect(n.fileStationPrint(contact, 4, '02:14')).toBe(false);
    const saved = normalizeJournal(n.data);
    expect(saved.pins.find(p => p.id === stationPrint)?.contact === contact).toBe(true);
    expect(game.missionCompleted).toBe(false);
    expect(game.save.apartment?.platform).toBe(false);
    n.removePin(stationPrint);
    expect(n.fileStationPrint(contact, 6, '02:15')).toBe(true);
    expect(game.save.apartment?.clues.filter(s => s === 'Metro East')).toHaveLength(1);
    game.save.apartment!.platform = true;
    n.removePin(stationPrint);
    expect(n.fileStationPrint(contact, 7, '02:21')).toBe(false);
  });
});
