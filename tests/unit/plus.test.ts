import { FATIGUE } from '../../src/config/fatigue';
import { TRAIN } from '../../src/config/training';
import { caresLeft, feed, tend } from '../../src/life/cats';
import { tire } from '../../src/life/fatigue';
import { actsLeft, cook, drill, wash } from '../../src/life/training';
import { describe, expect, it } from 'vitest';
import { KINDS, NODE_IDS, RANK_MAX, SHARD_IDS } from '../../src/config/arms';
import { REWARD } from '../../src/config/battle';
import { DELTA, LIFE } from '../../src/config/life';
import { PATH_IDS } from '../../src/config/crystal';
import { PLUS } from '../../src/config/plus';
import type { Step, Talk } from '../../src/story/types';
import { JOBS } from '../../src/life/jobs';
import { deliver, meeting, offer, overtime } from '../../src/story/script';
import { armState, rankUp } from '../../src/life/arms';
import { draw } from '../../src/life/gacha';
import { foeLevel } from '../../src/life/level';
import { newLife, reviveLife } from '../../src/life/life';
import { canLight, nextOf } from '../../src/life/crystal';
import { empower, perfect, refill } from '../../src/life/plus';

describe('強くてニューゲーム', () => {
  it('武器は全系統・全種類、結晶盤は全部灯っている', () => {
    const l = empower(newLife(1));
    for (const id of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
      expect(l.owned).toContain(id);
      expect(armState(l, id).bag.length).toBe(KINDS[id].length);
    }
    for (const p of PATH_IDS) expect(nextOf(l, p), p).toBeNull();
    expect(canLight(l)).toBe(false);
  });
  it('使っても元に戻り、最高まで鍛え続けられる', () => {
    const l = empower(newLife(1));
    while (armState(l, l.gear).rank < RANK_MAX) {
      expect(rankUp(l, l.gear)).toBe('');
      refill(l);
    }
    for (let i = 0; i < 5; i++) {
      expect(draw(l, 10)).toHaveLength(10);
      refill(l);
    }
    expect([l.money, l.gems]).toEqual([PLUS.money, PLUS.gems]);
    for (const id of SHARD_IDS) expect(l.shards[id]).toBeGreaterThanOrEqual(PLUS.shards);
    expect(perfect(l, 'fists')).toBe('');
    expect(armState(l, 'fists').nodes).toEqual(NODE_IDS);
    expect(perfect(l, 'fists')).not.toBe('');
  });
  it('鍛錬・シャワー・料理・猫の世話の回数と疲労度は、補充しても元に戻らない', () => {
    const l = empower(newLife(1));
    drill(l, 'str');
    wash(l);
    cook(l);
    feed(l, 0);
    tend(l, 'play');
    tend(l, 'brush');
    tire(l, 'overtime');
    const was = [actsLeft(l), l.washed, l.ate, caresLeft(l), l.tired];
    refill(l);
    expect([actsLeft(l), l.washed, l.ate, caresLeft(l), l.tired]).toEqual(was);
    expect(was).toEqual([TRAIN.nights - 1 + TRAIN.meal.acts, 1, 1, 0, FATIGUE.add.overtime]);
  });
  it('敵は主人公より弱く、保存しても印が残る', () => {
    const l = reviveLife(JSON.parse(JSON.stringify(empower(newLife(1)))));
    expect(l.plus).toBe(true);
    expect(foeLevel(l, 'boss')).toBeLessThan(l.lv - 10);
  });
  it('ふつうの始め方では、何も増えず、一気に鍛えることもできない', () => {
    const l = newLife(1),
      was = JSON.stringify(l);
    refill(l);
    expect(JSON.stringify(l)).toBe(was);
    expect(perfect(l, 'fists')).not.toBe('');
  });
});

describe('上司を殴る', () => {
  it('一度の戦利品が、半年分の減給を上回る', () => {
    const loss = -((DELTA.punch.pay[0] + DELTA.punch.pay[1]) / 2 / LIFE.payDays) * 125,
      got = (REWARD.chief.yen[0] + REWARD.chief.yen[1]) / 2;
    expect(got).toBeGreaterThan(loss);
    expect(REWARD.chief.yen[0]).toBeGreaterThan(REWARD.collector.yen[1]);
  });
  it('仕事と残業の会話では、手を出す選択肢に必ず印が付く', () => {
    const seen = (t: Talk) => {
      const out: Step[] = [];
      for (let r = t.next(0); !r.done; r = t.next(0)) out.push(r.value);
      return out.filter((s) => s.k === 'ask');
    };
    const c = () => ({ life: newLife(3), evening: false, fit: true, after: {}, heal() {}, spirit() {} });
    const all = [
      ...JOBS.flatMap((j) => [
        ...seen(offer(j)(c())),
        ...(j.kind === 'errand' ? seen(deliver(j)(c())) : j.kind === 'meeting' ? seen(meeting(j)(c())) : []),
      ]),
      ...seen(overtime('M')(c())),
    ];
    expect(all.length).toBeGreaterThan(10);
    for (const s of all) expect(s.k === 'ask' && s.options[s.hit!]).toMatch(/^殴/);
  });
});
