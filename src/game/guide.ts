import { GUIDE, WORDS, type WordId } from '../config/guide';

/** もちゃの吹き出し。呼ばれたときだけ話し、自分からは話しかけない。物語の台詞は story/ の会話で言う */
export class Guide {
  /** いま吹き出しに出している言葉 */ now: WordId | null = null;
  private left = 0;
  speak(id: WordId) {
    this.now = id;
    this.left = GUIDE.hold + WORDS[id].length * GUIDE.perChar;
  }
  hush() {
    this.now = null;
  }
  /** 毎コマ呼ぶ。話せない場面では消す */
  update(dt: number, free: boolean) {
    this.left -= dt;
    if (!free || this.left <= 0) this.hush();
  }
}
