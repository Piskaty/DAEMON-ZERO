import { describe, expect, it, vi } from 'vitest';
import { computeCellScissorInto } from '../render/cellUploads';
import { WebGL2Renderer } from '../render/webgl2';
import { FrameDamageTracker } from '../tui/damage';
import { AsciiFramebuffer } from '../tui/framebuffer';
import { gridAtScale } from '../tui/grid';
import { THEMES } from '../tui/palette';
import { TuiCompositor } from '../ui/compositor';

vi.mock(import('../tui/atlas'), async (load) => ({
  ...await load(),
  GlyphAtlas: class {
    constructor(_w: number, _h: number, readonly dpr: number) {}
  } as typeof import('../tui/atlas').GlyphAtlas,
}));

const tube = gridAtScale(665, 432, 4);
const native = gridAtScale(665, 432, 2);

function renderer() {
  const noop = () => {};
  const create = () => ({});
  const gl = {
    TEXTURE0: 10, TEXTURE1: 11, TEXTURE2: 12, TEXTURE_2D: 13,
    SCISSOR_TEST: 14, BLEND: 15, DEPTH_TEST: 16,
    createProgram: create, createShader: create, shaderSource: noop, compileShader: noop,
    getShaderParameter: () => true, getProgramParameter: () => true, attachShader: noop,
    linkProgram: noop, deleteShader: noop, getUniformLocation: create, useProgram: noop,
    createVertexArray: create, createTexture: create, createBuffer: create,
    bindFramebuffer: noop, bindBuffer: noop, bindVertexArray: noop, bindTexture: noop,
    vertexAttribIPointer: noop, vertexAttribPointer: noop, enableVertexAttribArray: noop,
    vertexAttribDivisor: noop, texImage2D: noop, texParameteri: noop, activeTexture: noop,
    bufferData: noop, bufferSubData: noop, viewport: noop, clearColor: noop, drawArrays: noop,
    uniform1i: noop, uniform1f: noop, uniform2f: noop, uniform4fv: noop,
    clear: vi.fn(), scissor: vi.fn(), enable: vi.fn(), disable: vi.fn(), drawArraysInstanced: vi.fn(),
  };
  const canvas = { getContext: () => gl, addEventListener: noop } as unknown as HTMLCanvasElement;
  const grid = new WebGL2Renderer();
  expect(grid.attach(canvas, native, THEMES[0]!)).toBe(true);
  const cells = new AsciiFramebuffer(tube.cols, tube.rows);
  const tracker = new FrameDamageTracker();
  const target = {};
  function draw(fb: WebGLFramebuffer | null = target, metrics = tube) {
    cells.charBuf[0] = cells.charBuf[0] === 65 ? 66 : 65;
    grid.render(cells, tracker.diff(cells), fb, metrics);
  }
  return { gl, grid, draw, cells };
}

describe('physical terminal damage', () => {
  it('unions spans, flips the row axis and clamps the guard pixel to either edge', () => {
    const cells = new AsciiFramebuffer(tube.cols, tube.rows);
    const tracker = new FrameDamageTracker();
    const clip: [number, number, number, number] = [0, 0, 0, 0];
    const update = () => computeCellScissorInto(tracker.diff(cells), tube, clip);
    expect(update()).toBe(false);
    expect(update()).toBe(false);
    cells.charBuf[0] = 65;
    cells.attrBuf[2 * tube.cols + 2] = 5;
    expect(update()).toBe(true);
    expect(clip).toEqual([0, 1535, 85, 170]);
    cells.charBuf[cells.size - 1] = 66;
    expect(update()).toBe(true);
    expect(clip).toEqual([2631, 23, 29, 58]);
    cells.charBuf[0] = 67;
    cells.charBuf[cells.size - 1] = 68;
    expect(update()).toBe(false);
  });

  it('only restricts opaque draws on the same persistent tube, restoring state on failure', () => {
    const { gl, grid, draw, cells } = renderer();
    draw();
    draw();
    expect(gl.scissor).toHaveBeenCalledWith(0, 1647, 29, 58);
    expect(gl.clear).toHaveBeenCalledTimes(1);
    expect(gl.disable).toHaveBeenLastCalledWith(gl.SCISSOR_TEST);
    gl.drawArraysInstanced.mockImplementationOnce(() => { throw Error('interrupted'); });
    expect(() => draw()).toThrow('interrupted');
    expect(gl.disable).toHaveBeenLastCalledWith(gl.SCISSOR_TEST);
    draw();
    grid.setTheme(THEMES[1]!);
    draw();
    grid.rebuildAtlas();
    draw();
    draw({});
    draw(null);
    draw(undefined, native);
    draw(undefined, native);
    draw();
    cells.addSwatch(2, 1, '#ffffff');
    draw();
    cells.customSwatches.length = 0;
    draw();
    expect(gl.enable).toHaveBeenCalledTimes(2);
    expect(gl.clear).toHaveBeenCalledTimes(gl.drawArraysInstanced.mock.calls.length - 2);
    draw();
    expect(gl.enable).toHaveBeenCalledTimes(3);
  });

  it('consumes repeated walk commands without invalidating the terminal or dropping pending changes', () => {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', { createElement: () => ({}) });
    vi.stubGlobal('location', { search: '' });
    try {
      const stage = { ownerDocument: document, getBoundingClientRect: () => ({ width: 800, height: 600 }) };
      const screen = new TuiCompositor(stage as HTMLElement, {} as HTMLTextAreaElement,
        { skipBoot: true, persist: false });
      vi.spyOn(screen['world'], 'key').mockReturnValue(true);
      const key = (repeat: boolean) => screen['beforeKey']({
        key: 'w', repeat, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(),
      } as unknown as KeyboardEvent);
      screen['dirty'] = false;
      expect(key(true)).toBe(true);
      expect(screen['dirty']).toBe(false);
      expect(key(false)).toBe(true);
      expect(key(true)).toBe(true);
      expect(screen['dirty']).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
