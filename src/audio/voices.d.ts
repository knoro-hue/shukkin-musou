/** public/voice にある音源の一覧。人物の id → 拡張子を除いた名前 → ファイル名。vite.config.ts がビルドのときに作る */
declare module 'virtual:voices' {
  const files: Record<string, Record<string, string>>;
  export default files;
}
