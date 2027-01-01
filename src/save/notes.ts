import type { GearId } from '../config/weapons';

/** 木人道場で書く、技ごとの感想。遊んでいる保存とは別に、この端末へ残す */
export const VERDICTS = { good: '良い', fair: 'ふつう', fix: '直す' } as const;
export type Verdict = keyof typeof VERDICTS;
export const TAGS = ['動き', 'カメラ', '速さ', '当たり', '光', '音・声', '相手の反応', '服・髪'] as const;
export type Tag = (typeof TAGS)[number];
/** 技の種類。t0〜t6 は技の1〜7番目、solo は技の最後の1つ。unit は昔の書き込みだけに残る */
export type MoveKey = 'attack' | `t${number}` | 'solo' | 'unit' | 'arte';

export interface Note {
  id: string;
  /** 書いた時刻 */ at: string;
  /** 遊んでいた版 */ build: string;
  hero: string;
  gear: GearId;
  key: MoveKey;
  move: string;
  /** 技を選んでからの秒数（体の時計。止め絵の間は進まない） */ t: number;
  /** そのときの段階と、姿勢の名前@素材の秒 */ phase: string;
  pose: string;
  /** 木人の数 */ foes: number;
  verdict: Verdict;
  tags: Tag[];
  text: string;
}

const KEY = 'shukkin-musou-notes';

/** 読めない行は飛ばす */
const valid = (n: unknown): n is Note => {
  const q = n as Partial<Note> | null;
  return (
    !!q && typeof q.id === 'string' && typeof q.move === 'string' && typeof q.t === 'number' && !!q.gear && !!q.key
  );
};
const load = (): Note[] => {
  try {
    const L: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(L) ? L.filter(valid) : [];
  } catch {
    return [];
  }
};

class NoteBook {
  list: Note[] = load();
  /** 保存できたか。できない環境では、画面を閉じるまでだけ残る */ kept = true;
  private flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.list));
      this.kept = true;
    } catch {
      this.kept = false;
    }
  }
  add(n: Omit<Note, 'id' | 'at'>) {
    this.list.push({ id: Math.random().toString(36).slice(2, 9), at: new Date().toISOString(), ...n });
    this.flush();
  }
  drop(id: string) {
    this.list = this.list.filter((n) => n.id !== id);
    this.flush();
  }
  clear() {
    this.list = [];
    this.flush();
  }
  of(gear: GearId, key: MoveKey) {
    return this.list.filter((n) => n.gear === gear && n.key === key);
  }
}
export const notes = new NoteBook();

/** 人が読める一覧と、機械が読む行を1つの文章にする。そのまま Claude に貼って渡せる */
export function pack(L: readonly Note[], name: (g: GearId) => string): string {
  const order = [...L].sort((a, b) => a.gear.localeCompare(b.gear) || a.key.localeCompare(b.key) || a.t - b.t);
  return [
    `# 技の感想　${L.length}件`,
    'この感想を読み取って、ゲームに取り込んでください。',
    '',
    ...order.map(
      (n, i) =>
        `${i + 1}. [${name(n.gear)}] ${n.move}　${n.t.toFixed(2)}秒 ${n.phase}　${VERDICTS[n.verdict]}${n.tags.length ? `　${n.tags.join('/')}` : ''}${n.text ? `\n   ${n.text.replace(/\n/g, '\n   ')}` : ''}`,
    ),
    '',
    '---data',
    ...order.map((n) => JSON.stringify(n)),
  ].join('\n');
}
/** pack した文章から、感想を取り出す。前後に別の文章が付いていてもよい */
export const unpack = (s: string): Note[] =>
  s.split('\n').flatMap((l) => {
    if (!l.trimStart().startsWith('{')) return [];
    try {
      const n: unknown = JSON.parse(l);
      return valid(n) ? [n] : [];
    } catch {
      return [];
    }
  });
