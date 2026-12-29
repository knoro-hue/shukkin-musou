/** 別ファイルで配る素材の一覧。vite.config.ts が tools/kit/pack.ts から作る */
declare module 'virtual:kit' {
  const index: Record<string, import('../../tools/kit/pack').Item>;
  export default index;
}
