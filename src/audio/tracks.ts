/** 曲の一覧。sec は1周の長さ、keep は離れて戻ったときに続きから流すか。音源は public/bgm、出典は CREDITS.md */
const list = {
  title: { sec: 108.3871 },
  town: { sec: 87.6522, keep: true },
  office: { sec: 83.4783, keep: true },
  home: { sec: 97.2161 },
  fight: { sec: 89.1429 },
  boss: { sec: 80.1 },
  leader: { sec: 113.6689 },
  exec: { sec: 66.2069 },
  throne: { sec: 123.4286 },
  joker: { sec: 42.4779 },
  last: { sec: 108 },
  rage: { sec: 112 },
  result: { sec: 93.1786 },
};
export type TrackId = keyof typeof list;
export const TRACKS: Record<TrackId, { sec: number; keep?: boolean }> = list;
export const TRACK_IDS = Object.keys(list) as TrackId[];
/** 音源の前後に足してある、反対側の端の長さ（tools/bgm/convert.py） */
export const LEAD = 0.25;
