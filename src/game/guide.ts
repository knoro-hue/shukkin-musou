import { GUIDE, WORDS, type WordId } from '../config/guide';

/** いまの場面。もちゃが何を言えるか */
export interface Scene {
  /** 場面の目印。変わったら、goal を話し直す。戦いでは手番ごとに変わる */ key: string;
  /** 今やることの説明 */ goal: WordId | null;
  /** 当てはまる助言。先にあるものほど大切 */ tips: WordId[];
  /** 戦いの命令を選んでいる間。助言をすぐに出す */ fight: boolean;
}

/**
 * 進行役のもちゃ。場面が変わったら行き先を教え、間が空いたら役に立つ助言をする。
 * 同じ助言は、その日のうち（戦いでは1戦のうち）は繰り返さない
 */
export class Guide {
  /** いま吹き出しに出している言葉 */ now: WordId | null = null;
  private left = 0;
  private key = '';
  /** 場面が変わってからの秒数と、最後に話し終えてからの秒数 */ private since = 0;
  private quiet = 0;
  private told = false;
  private said = new Set<WordId>();
  /** もう自己紹介を済ませたか */ met = true;
  constructor(
    /** 声を出す */ private voice: (id: WordId) => void,
    /** 自己紹介を終えた */ private greeted: () => void = () => {},
  ) {}

  /** 日が変わった・戦いが始まった：言った助言を忘れる */
  fresh() {
    this.said.clear();
    this.key = '';
  }
  private speak(id: WordId) {
    this.now = id;
    this.left = GUIDE.hold + WORDS[id].length * GUIDE.perChar;
    this.said.add(id);
    this.voice(id);
  }
  hush() {
    this.now = null;
    this.left = 0;
    this.quiet = 0;
  }
  /** 吹き出しを押した：次の助言。言い尽くしたら、今やることをもう一度 */
  next(s: Scene | null) {
    if (!s) return;
    const tip = s.tips.find((t) => !this.said.has(t) && t !== this.now);
    if (tip) this.speak(tip);
    else if (this.now && this.now !== s.goal) {
      for (const t of s.tips) this.said.delete(t);
      if (s.goal) this.speak(s.goal);
      else this.hush();
    } else if (s.tips.length) {
      for (const t of s.tips) this.said.delete(t);
      this.speak(s.tips.find((t) => t !== this.now) ?? s.tips[0]);
    } else this.hush();
  }
  /** 案内の札を押した：今やることの説明 */
  explain(s: Scene | null) {
    if (s?.goal) this.speak(s.goal);
  }
  /** 毎コマ呼ぶ。s が null の間は黙る */
  update(dt: number, s: Scene | null) {
    if (!s) {
      if (this.now) this.hush();
      return;
    }
    if (s.key !== this.key) {
      this.key = s.key;
      this.since = 0;
      this.told = false;
      if (s.fight && this.now) this.hush();
    }
    this.since += dt;
    if (this.now) {
      this.left -= dt;
      if (this.left <= 0) this.hush();
      // 行き先が変わったら、前の話の途中でも切り上げる
      else if (this.told || s.fight) return;
    } else this.quiet += dt;
    if (s.fight) {
      if (this.told || this.since < 0.25) return;
      this.told = true;
      const tip = s.tips.find((t) => !this.said.has(t));
      if (tip) this.speak(tip);
      return;
    }
    if (!this.met && this.since >= GUIDE.wait) {
      this.met = true;
      this.greeted();
      this.speak('hello');
      return;
    }
    if (!this.told) {
      if (this.now === 'hello' || this.since < GUIDE.wait) return;
      this.told = true;
      if (s.goal) this.speak(s.goal);
      return;
    }
    if (this.now) return;
    if (s.goal && this.since > GUIDE.again) {
      this.since = 0;
      this.speak(s.goal);
      return;
    }
    if (this.quiet < GUIDE.gap) return;
    const tip = s.tips.find((t) => !this.said.has(t));
    if (tip) this.speak(tip);
  }
}
