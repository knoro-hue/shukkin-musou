import type { SkillId } from './grow';

/** 土日の過ごし方。1日に1つ選び、対応する能力の経験がたまる */
export type RestId = 'relax' | 'outing' | 'game' | 'sport';
export interface RestDef {
  name: string;
  skill: SkillId;
  cost: number;
  /** やる気の回復 */ spirit: number;
  note: string;
  /** 過ごした後の一言。毎回どれかが出る */ after: string[];
}
export const RESTS: Record<RestId, RestDef> = {
  relax: {
    name: '一日中のんびり',
    skill: 'tough',
    cost: 0,
    spirit: 40,
    note: 'よく寝て、体を休める',
    after: [
      '昼に起きて、夕方に起きた。体が軽い。',
      '天井の染みと仲良くなった。疲れが抜けた。',
      '布団から出なかった。これも立派な仕事だ。',
    ],
  },
  outing: {
    name: '遊びに行く',
    skill: 'talk',
    cost: 4_000,
    spirit: 100,
    note: '人と話して、口がなめらかに',
    after: [
      '友人に上司の話をしたら、店中が笑った。',
      '店員さんと30分も話し込んだ。舌が回る。',
      '初対面の人と意気投合。名刺は出さなかった。',
    ],
  },
  game: {
    name: 'ゲームをする',
    skill: 'work',
    cost: 0,
    spirit: 30,
    note: '集中力と段取りが身につく',
    after: [
      '気づけば夜。この集中力を仕事に使いたい。',
      '徹夜で攻略。段取りだけは完璧になった。',
      '全国3位。会社では誰にも言えない。',
    ],
  },
  sport: {
    name: '公園で体を動かす',
    skill: 'power',
    cost: 0,
    spirit: 20,
    note: '素振りと腕立てで鍛える',
    after: [
      '素振り500回。犬と子どもが見ていた。',
      '腕立ての最中に、上司の顔が浮かんだ。',
      '鉄棒と和解した。腕がぱんぱんだ。',
    ],
  },
};
export const REST_IDS = Object.keys(RESTS) as RestId[];
/** 次の段階までに要る休日の回数。段階が高いほど増える */
export const restNeed = (lv: number) => 1 + Math.floor(lv / 3);
