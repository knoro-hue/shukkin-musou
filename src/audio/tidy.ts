/** いま鳴っている（つないだまま外していない）音の数 */
export const sounding = { n: 0 };

/**
 * 鳴り終わったら、音源とその先の部品を全て外す。
 * つないだままにすると、鳴り終わった後も出口側から参照され、同じ技を繰り返すほど音の処理が重くなる。
 * 音源の onended はここで使うので、他では上書きしない。
 */
export function tidy(source: AudioScheduledSourceNode, ...after: AudioNode[]) {
  sounding.n++;
  source.onended = () => {
    sounding.n--;
    source.onended = null;
    for (const n of [source, ...after]) n.disconnect();
  };
}
