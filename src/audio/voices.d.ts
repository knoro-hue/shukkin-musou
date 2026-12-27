/** 声の束の一覧（人物 → 武器。武器を選ばない声は空文字）。vite.config.ts が voice フォルダから作る */
declare module 'virtual:voices' {
  type One = import('../../tools/voice/pack').Pack;
  export type Pack = One;
  const files: Record<string, Record<string, One>>;
  export default files;
}
