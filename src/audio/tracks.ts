/** BGM定義。すべて本作用の単純なパターン。数字は基音からの半音差（16進不可・'.'は休符） */
export interface Track { bpm: number; root: number; wave: OscillatorType; bass: string[]; lead: string[]; kick: string; snare: string; hat: string; gain: number }
const seq = (s: string) => s.trim().split(/\s+/);

export const TRACKS: Record<string, Track> = {
  title: { bpm: 92, root: 45, wave: 'sawtooth', gain: 0.8, kick: 'x.....x.x.......', snare: '....x.......x..x', hat: '..x...x...x...x.',
    bass: seq('0 . . 0 . . 3 . 5 . . 5 . 3 . -2'), lead: seq('12 . . . 15 . 17 . . . 12 . 10 . . . 12 . . . 15 . 19 . . . 17 . 15 . . .') },
  akiba: { bpm: 126, root: 48, wave: 'square', gain: 0.75, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
    bass: seq('0 . 0 12 . 0 7 . -3 . -3 9 . -3 4 . 5 . 5 17 . 5 12 . 7 . 7 19 . 7 11 .'), lead: seq('16 . 19 . 21 . 19 16 . . 12 . 14 . 16 . 17 . 16 . 14 . 12 . 14 . . 19 . . 23 .') },
  office: { bpm: 108, root: 40, wave: 'triangle', gain: 0.9, kick: 'x.......x..x....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx',
    bass: seq('0 . . 0 . 1 . . 0 . . 6 . 5 . .'), lead: seq('. . 24 . . 23 . . . . 18 . . . . . . . 24 . . 25 . . . . 30 . 29 . . .') },
  bossM: { bpm: 116, root: 38, wave: 'sawtooth', gain: 0.85, kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    bass: seq('0 0 . 0 0 . 0 . 3 3 . 3 1 . 1 .'), lead: seq('12 . 12 . 12 . . 13 12 . 12 . 12 . . 15 12 . 12 . 12 . . 18 17 . 15 . 13 . . .') },
  bossC: { bpm: 138, root: 41, wave: 'square', gain: 0.75, kick: 'x...x...x...x.x.', snare: '....x..x....x...', hat: 'xxx.xxx.xxx.xxx.',
    bass: seq('0 . 12 . 0 . 11 . 0 . 10 . 0 . 9 .'), lead: seq('24 23 . 19 . . 24 23 . 18 . . 24 . 26 . 27 26 . 23 . . 20 . 19 . 18 . 17 . . .') },
  bossG: { bpm: 152, root: 36, wave: 'sawtooth', gain: 0.85, kick: 'x.x.x.x.x.x.x.x.', snare: '..x...x...x...xx', hat: 'x...x...x...x...',
    bass: seq('0 . 0 0 3 . 3 3 5 . 5 5 7 . 5 3'), lead: seq('12 . . 12 15 . 17 . 19 . . . 17 . 15 . 12 . . 12 15 . 19 . 22 . . 19 24 . . .') },
  bossH: { bpm: 132, root: 33, wave: 'sawtooth', gain: 0.9, kick: 'x..x..x.x..x..xx', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    bass: seq('0 0 0 . 1 . 0 0 0 . 6 . 5 . 3 .'), lead: seq('24 . . . 25 . . . 24 . 22 . 18 . . . 24 . . . 30 . . . 29 . 27 . 25 . . .') },
  bossH2: { bpm: 164, root: 35, wave: 'sawtooth', gain: 0.9, kick: 'x.xx..x.x.xx..x.', snare: '....x..x....x.x.', hat: 'xxxxxxxxxxxxxxxx',
    bass: seq('0 0 12 0 1 1 13 1 0 0 12 0 6 5 3 1'), lead: seq('24 . 25 24 . 22 . 18 24 . 25 24 . 30 . 29 24 . 25 24 . 22 . 18 17 . 18 . 22 . 25 .') },
  result: { bpm: 112, root: 48, wave: 'square', gain: 0.75, kick: 'x...x...x...x...', snare: '....x.......x.x.', hat: '..x...x...x...x.',
    bass: seq('0 . . 0 . . 7 . 5 . . 5 . . 7 .'), lead: seq('12 . 16 . 19 . . . 24 . . 23 . 19 . . 17 . 21 . 24 . . . 19 . 23 . 24 . . .') },
};
