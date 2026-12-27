// 감나무: 업이 높을수록 잎이 무성하고, 모은 감이 많을수록 열매가 늘어난다.
const LEAVES = [[150,62],[118,74],[184,72],[96,98],[208,96],[136,96],[168,98],[76,122],[226,120],[116,122],[190,124],[150,124],[60,146],[242,144],[96,148],[210,148],[132,146],[172,146],[78,170],[226,168],[150,40],[120,50],[182,48],[108,166],[196,166]];
const FRUITS = [[132,84],[176,86],[104,112],[200,110],[152,108],[82,138],[220,136],[122,134],[182,136],[150,60],[66,160],[236,158]];

export function tree(karma, gam) {
  const leaves = Math.round(4 + ((karma + 10) / 20) * (LEAVES.length - 4));
  const fruits = Math.min(FRUITS.length, Math.floor(gam / 50));
  const color = karma < 0 ? ['#a08a55', '#8a7443'] : ['#5f8a45', '#456b34'];
  return `<svg class="tree" viewBox="20 10 260 230" role="img" aria-label="감나무. 업 ${karma}, 열매 ${fruits}개">
    <ellipse cx="150" cy="226" rx="92" ry="8" fill="#c3d3dc"/>
    <g fill="none" stroke="#5b4636" stroke-linecap="round">
      <path d="M150 226C146 190 154 160 150 100" stroke-width="13"/>
      <path d="M150 172C126 158 104 160 80 142M151 158C176 148 198 150 222 134" stroke-width="7"/>
      <path d="M150 130C136 114 122 112 108 96M150 122C166 108 180 106 194 92M150 104L150 58" stroke-width="5"/>
    </g>
    ${LEAVES.slice(0, leaves).map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="22" ry="14" fill="${color[i % 2]}" transform="rotate(${(i * 47) % 60 - 30} ${x} ${y})"/>`).join('')}
    ${FRUITS.slice(0, fruits).map(([x, y]) => `<g><circle cx="${x}" cy="${y}" r="9" fill="#e4572e"/><path d="M${x - 6} ${y - 7}l6 3 6-3-6-3z" fill="#2f4a24"/></g>`).join('')}
  </svg>`;
}
