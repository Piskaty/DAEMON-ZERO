import { describe, expect, it } from 'vitest';
import { sleepingCat } from '../world/cat';
import { catBed, catPoseInto } from '../world/catMotion';
import { invitation, raisedToe } from '../world/catPaw';
import { CatTouch } from '../world/catTouch';
import { frameFloats, offset } from '../world/frameUniforms';
import { Atlas, Fx, Mesh, stride } from '../world/mesh';
import { add, sub, type Vec } from '../world/space';

describe('the cat returns the gesture', () => {
  it('pins its endpoint to the dorsal fur of the actual, planted front toes', () => {
    const mesh = new Mesh(new Atlas(false));
    sleepingCat(mesh);
    const data = mesh.data;
    const toe = add(catBed, raisedToe(0, 0));
    let closest = Infinity;
    for (let i = 0; i < data.length; i += stride) {
      if (data[i + 12] !== Fx.CatPaw || data[i + 8]! < .75 || data[i + 10]! < .985) continue;
      const p: Vec = [data[i]!, data[i + 1]!, data[i + 2]!];
      closest = Math.min(closest, Math.hypot(...sub(toe, p)));
    }
    expect(closest).toBeLessThan(.00001);
    expect(invitation[1] - raisedToe(0, 0)[1]).toBeGreaterThan(.1);
  });

  it.each([8, 15, 30, 60, 144])('keeps the offered fingertip and paw together with one tap and landing at %i Hz', fps => {
    const pet = new CatTouch(), data = new Float32Array(frameFloats);
    expect(pet.action).toBe('Pet cat');
    pet.begin(0, 0, false);
    let taps = 0, landings = 0, contact = 0, strokes = 0, memories = 0;
    let low = Infinity, peak = 0;
    for (let i = 0; i < 7 * fps; i++) {
      const now = i / fps;
      if (i === fps) {
        expect(pet.action).toBe('Offer a finger');
        expect(pet.begin(now, 1, false)).toBe(false);
        expect(pet.action).toBe('Another stroke');
      }
      pet.advance(now, true, false);
      catPoseInto(data, now, 0, 0, 1, false, undefined, pet);
      if (pet.brush) strokes++;
      if (pet.remember) memories++;
      if (pet.tap) {
        taps++;
        expect(pet.squeeze).toBeGreaterThan(.8);
      }
      if (pet.land) {
        landings++;
        expect(taps).toBe(1);
        expect(pet.lift).toBeLessThan(.031);
      }
      const foot = raisedToe(data[offset.catReach]!, data[offset.catReach + 1]!);
      low = Math.min(low, foot[1]);
      peak = Math.max(peak, foot[1]);
      if (pet.squeeze === 1) {
        contact++;
        const pad = data.slice(offset.catOffer, offset.catOffer + 3);
        add(catBed, foot).forEach((value, k) => expect(pad[k]).toBeCloseTo(value, 6));
        expect(data[offset.catTouch + 3]).toBe(1);
        expect(data[offset.catAim + 3]).toBeLessThan(0);
        expect(pet.action).toBe('');
      }
    }
    expect(low).toBeGreaterThan(.018);
    expect(peak).toBeGreaterThan(.13);
    expect(contact).toBeGreaterThan(0);
    expect([strokes, memories, taps, landings]).toEqual([3, 1, 1, 1]);
    expect(pet.action).toBe('Pet cat');
    expect(data.slice(offset.catReach, offset.catReach + 4)).toEqual(new Float32Array(4));
    expect(data[offset.catOffer + 3]).toBeGreaterThan(0);
    expect(pet.comb(7.7)).toBe(0);
  });

  it('allows spontaneous responses only once the player has earned trust', () => {
    for (const trust of [0, 1, 2, 3]) {
      const pet = new CatTouch();
      pet.begin(0, trust, false);
      let taps = 0;
      for (let i = 0; i < 420; i++) {
        pet.advance(i / 60, true, false);
        if (pet.tap) taps++;
      }
      expect(taps).toBe(trust === 3 ? 1 : 0);
    }
  });

  it('allows withdrawal before and after the return gesture without an extra sound', () => {
    for (const departing of [4.73, 5.19]) {
      const pet = new CatTouch();
      pet.begin(0, 0, false);
      pet.begin(1.11, 1, false);
      pet.advance(departing, true, false);
      expect(pet.tap).toBe(departing > 5);
      pet.advance(departing + .02, false, false);
      expect(pet.action).toBe('');
      pet.advance(departing + .44, false, false);
      expect(pet.land).toBe(departing > 5);
      expect(pet.active || pet.tap || pet.lift).toBeFalsy();
      pet.advance(departing + .55, false, false);
      expect(pet.land).toBe(false);
    }
  });

  it('clears the moving pose on a reduced-motion switch and accepts a quiet greeting', () => {
    const pet = new CatTouch(), data = new Float32Array(frameFloats);
    pet.begin(0, 3, false);
    pet.advance(4.09, true, false);
    catPoseInto(data, 4.09, 0, 0, 1, false, undefined, pet);
    expect(data[offset.catReach]).toBeGreaterThan(.95);
    pet.advance(4.1, true, true);
    expect(pet.land || pet.active || pet.tap).toBe(false);
    catPoseInto(data, 4.1, 0, 0, 1, true, undefined, pet);
    expect(data.slice(offset.catReach, offset.catReach + 8)).toEqual(new Float32Array(8));
    pet.begin(5, 3, true);
    pet.advance(5.1, true, true);
    expect(pet.remember).toBe(true);
    expect(pet.action).toBe('');
    expect(pet.comb(5.1)).toBe(0);
    expect(pet.offer + pet.lift + pet.squeeze + pet.extend).toBe(0);
  });
});
