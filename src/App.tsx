import { useEffect, useRef } from 'react';
import { TuiCompositor } from './ui/compositor';

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const crtRef = useRef<HTMLCanvasElement>(null);
  const imeRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const crt = crtRef.current;
    const ime = imeRef.current;
    if (!stage || !crt || !ime) return;

    const params = new URLSearchParams(window.location.search);
    const skipBoot = params.get('autostart') === '1';

    const compositor = new TuiCompositor(stage, crt, ime, { skipBoot });
    compositor.start();

    return () => {
      compositor.dispose();
    };
  }, []);

  return (
    <div ref={stageRef} className="tui-stage" data-testid="tui-stage">
      <canvas ref={crtRef} className="tui-crt-overlay" aria-hidden="true" />
      <textarea
        ref={imeRef}
        className="tui-ime-bridge"
        aria-label="Terminal keyboard input"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
      />
    </div>
  );
}
