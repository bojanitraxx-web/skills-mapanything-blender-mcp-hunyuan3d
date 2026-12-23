import { layout, locate } from '../core/timeline.ts';
import type { Project, Shot } from '../core/types.ts';
import { MediaPool, type Status } from './media.ts';
import { Renderer, type Options } from './renderer.ts';

/** Draws any instant of a project. The preview and the export both go through here. */
export class Director {
  renderer: Renderer; pool: MediaPool;
  constructor(public canvas: HTMLCanvasElement, status: Status, onRelief: () => void) { this.renderer = new Renderer(canvas); this.pool = new MediaPool(this.renderer, status, onRelief); }

  private async one(shot: Shot, s: number, w: number, h: number, opt: Options, frame: number, to: 'screen' | 'a' | 'b', exact: boolean, playing: boolean) {
    const m = await this.pool.media(shot, s, exact, playing); m.title = this.pool.title(shot, s, w, h);
    this.renderer.shot(shot, s, w, h, m, opt, frame, to);
  }
  async frame(project: Project, t: number, w: number, h: number, opt: Options, frame: number, mode: { exact?: boolean; playing?: boolean } = {}) {
    const p = locate(layout(project.shots).slots, t), exact = !!mode.exact, playing = !!mode.playing;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    if (!p.next) return this.one(p.slot.shot, p.s, w, h, opt, frame, 'screen', exact, playing);
    await this.one(p.slot.shot, p.s, w, h, opt, frame, 'a', exact, playing);
    await this.one(p.next.shot, p.sNext, w, h, opt, frame, 'b', exact, playing);
    this.renderer.join(p.next.mode, p.k, w, h);
  }
  async still(shot: Shot, s: number, w: number, h: number): Promise<ImageData> { const m = await this.pool.media(shot, s, true); return this.renderer.grab(shot, s, w, h, m); }
}
