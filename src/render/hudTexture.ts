import { glState } from './glState';
import type { HudFrame } from './types';

// The room and workstation keep independent copies on the GPU. Reuse storage
// while the stick moves or keys change state, even on high-DPI screens.
export class HudTexture {
  readonly texture: WebGLTexture;
  private source?: HTMLCanvasElement;
  private width = 0;
  private height = 0;

  constructor(private gl: WebGL2RenderingContext) {
    this.texture = gl.createTexture()!;
    glState(gl).bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // The CRT sampler must be complete even on a desktop without a key strip.
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  bind(frame?: HudFrame) {
    const gl = this.gl;
    glState(gl).bindTexture(gl.TEXTURE_2D, this.texture);
    const pixels = frame?.pixels;
    if (pixels && (pixels.width !== this.width || pixels.height !== this.height)) {
      this.width = pixels.width;
      this.height = pixels.height;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } else if (pixels && (frame.changed || pixels !== this.source)) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }
    this.source = pixels;
  }
}
