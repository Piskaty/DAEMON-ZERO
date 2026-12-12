import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './index.css';
import { TuiCompositor } from './ui/compositor';

const stage = document.querySelector<HTMLElement>('.tui-stage')!;
const crt = stage.querySelector('canvas')!;
const ime = stage.querySelector('textarea')!;
const skipBoot = new URLSearchParams(location.search).get('autostart') === '1';
// Optional local review of verified saves from the campaign solver. Never touch the player's storage.
const review = import.meta.env.DEV && new URLSearchParams(location.search).get('review4b');
const game = new TuiCompositor(stage, crt, ime, { skipBoot, persist: review ? false : undefined });
async function start() {
  if (import.meta.env.DEV && review) {
    const fixtures = import.meta.glob<string>('../coverage/review4b/*.txt', {
      query: '?raw',
      import: 'default',
    });
    const data = await fixtures['../coverage/review4b/' + review + '.txt']?.();
    if (data && !game.game.importSaveBase64(data)) throw Error('Could not restore review save ' + review);
    if (!data && review !== 'illustrated' && review !== 'opening')
      console.warn('Missing review save ' + review + '. Generate it with DZ_REVIEW_4B=1 bun run test.');
    if (review === 'illustrated') game.game.renderMode = 'canvas2d';
  }
  game.start();
}
void start();

if (import.meta.hot) import.meta.hot.dispose(() => game.dispose());
