import { range } from './space';

// The station desk has an early 104-key ANSI board with four stepped
// profiles. All positions are in switch pitches, measured from Esc.
export const keyPitch = .01905;
export const firstSwitch = 136;
export interface Switch {
  face: string;
  left: number;
  top: number;
  width: number;
  height: number;
  row: number;
}
function makeSwitches() {
  const keys: Switch[] = [];
  function row(r: number, x: number, ...parts: (string | [string, number, number?])[]) {
    for (const part of parts) {
      const [face, width, height] = typeof part === 'string' ? [part, 1, 1] : part;
      keys.push({ face, left: x, top: r === 0 ? 0 : r + .5, width, height: height ?? 1, row: r });
      x += width;
    }
  }
  row(0, 0, 'Esc');
  for (let bank = 0; bank < 3; bank++)
    row(0, 2 + bank * 4.5, ...Array.from({ length: 4 }, (_, i) => 'F' + (i + 1 + bank * 4)));
  row(0, 15.5, 'Prt', 'Scr', 'Pau');
  row(1, 0, ...'~1234567890-=', ['Back', 2]);
  row(2, 0, ['Tab', 1.5], ...'QWERTYUIOP[]', ['\\', 1.5]);
  row(3, 0, ['Caps', 1.75], ..."ASDFGHJKL;'", ['Enter', 2.25]);
  row(4, 0, ['Shift', 2.25], ...'ZXCVBNM,./', ['Shift', 2.75]);
  row(5, 0, ['Ctrl', 1.25], ['◆', 1.25], ['Alt', 1.25], ['', 6.25],
    ['Alt', 1.25], ['◆', 1.25], ['Fn', 1.25], ['Ctrl', 1.25]);
  row(1, 15.5, 'Ins', 'Home', 'PgUp');
  row(2, 15.5, 'Del', 'End', 'PgDn');
  row(4, 16.5, '↑');
  row(5, 15.5, '←', '↓', '→');
  row(1, 19, 'Num', '/', '*', '-');
  row(2, 19, ...'789', ['+', 1, 2]);
  row(3, 19, ...'456');
  row(4, 19, ...'123', ['Enter', 1, 2]);
  row(5, 19, ['0', 2], '.');
  return keys;
}
export const switches = makeSwitches();
export function switchId(face: string) {
  const index = switches.findIndex(key => key.face === face);
  return index < 0 ? -1 : firstSwitch + index;
}

// The same two strokes as the second keyboard on the audio bus. Its
// 04:17 signature can also be watched from beside the desk.
const secondTypist = [...'0417'].map(switchId);
export function remoteStroke(time: number) {
  const pair = Math.floor(time / 1.71);
  const phase = time - pair * 1.71;
  const second = phase >= .166;
  const elapsed = phase - (second ? .166 : 0);
  const travel = range(elapsed, 0, .026) - range(elapsed, .056, .127);
  return { key: secondTypist[(pair * 2 + Number(second)) % 4]!, travel: .0038 * travel };
}
