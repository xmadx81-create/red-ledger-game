// 정답이 한 번호에 몰리지 않도록 문제 네 개마다 정답 자리를 1~4번에 한 번씩 둔다.
// 날짜가 아니라 문제에 따라 정해지므로 대결하는 두 사람은 같은 순서를 본다.
export function shuffled(items, seed) {
  const out = [...items];
  let x = seed * 7919 + 104729;
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 48271) % 2147483647;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function place(right, wrongs, index, seed) {
  const size = wrongs.length + 1;
  const slots = shuffled(Array.from({ length: size }, (_, i) => i), seed + Math.floor(index / size));
  const answer = slots[index % size];
  const options = shuffled(wrongs, seed + index);
  options.splice(answer, 0, right);
  return { options, answer };
}
