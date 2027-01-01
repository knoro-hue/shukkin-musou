/** 名前を出す。「役職 名前」は、役職を小さく、名前を大きくする */
export function putName(e: Element, name: string) {
  const at = name.lastIndexOf(' ');
  e.textContent = '';
  if (at > 0) {
    const s = document.createElement('small');
    s.className = 'post';
    s.textContent = name.slice(0, at);
    e.append(s);
  }
  e.append(name.slice(at + 1));
}
/** HTML に入れても崩れない文字にする */
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
