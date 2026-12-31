/** 帯の上下のふちに沿って走る電撃。折れ線を3通り描いておき、CSS が切り替えて瞬かせる */
export function sparks(): string {
  const n = (v: number) => v.toFixed(0),
    r = (a: number) => (Math.random() - 0.5) * a;
  const bolt = (y0: number, y1: number) => {
    let d = `M-20 ${y0}`,
      forks = '';
    for (let x = 20; x <= 1020; x += 22 + Math.random() * 34) {
      const y = y0 + ((y1 - y0) * x) / 1000 + r(70);
      d += `L${n(x)} ${n(y)}`;
      if (Math.random() < 0.22)
        forks += `M${n(x)} ${n(y)}l${n(12 + Math.random() * 22)} ${n(r(150))}l${n(8 + Math.random() * 18)} ${n(r(110))}`;
    }
    return [d, forks];
  };
  // 帯の形（.band の clip-path）と同じ傾き
  const one = () => {
    const [a, f] = bolt(160, 0),
      [b, g] = bolt(1000, 840);
    return `<g><path class="glow" d="${a}${b}"/><path class="core" d="${a}${b}"/><path class="fork" d="${f}${g}"/></g>`;
  };
  return `<svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${one()}${one()}${one()}</svg>`;
}
