// Холст и рабочее поле 1600×900: масштабируется целиком, по краям продолжается эмаль.
import { Application, Container } from 'pixi.js';

export const W = 1600;
export const H = 900;

export interface Stage {
  app: Application;
  /** Поле 1600×900. */
  root: Container;
  /** Видимая область в координатах поля: шире поля, если окно шире. */
  view: { x: number; y: number; w: number; h: number; scale: number };
  onResize(f: () => void): () => void;
}

export async function createStage(): Promise<Stage> {
  const app = new Application();
  await app.init({
    preference: 'webgl', resizeTo: window, antialias: true, autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1), background: 0x7fd9c8, powerPreference: 'high-performance',
  });
  document.body.appendChild(app.canvas);
  const root = new Container();
  app.stage.addChild(root);
  const listeners = new Set<() => void>();
  const stage: Stage = { app, root, view: { x: 0, y: 0, w: W, h: H, scale: 1 }, onResize: (f) => { listeners.add(f); return () => { listeners.delete(f); }; } };
  const layout = (): void => {
    const { width, height } = app.screen;
    const scale = Math.min(width / W, height / H);
    root.scale.set(scale);
    root.position.set((width - W * scale) / 2, (height - H * scale) / 2);
    stage.view = { x: -root.x / scale, y: -root.y / scale, w: width / scale, h: height / scale, scale };
    for (const f of listeners) f();
  };
  app.renderer.on('resize', layout);
  layout();
  return stage;
}
