// 분야 검사에 쓰는 가짜 문제. 실제 문제가 아니다.
const lines = (name) => Array.from({ length: 10 }, (_, i) => `${name} 시험 문제 ${i + 1}? | 맞음${i} | 틀림가 | 틀림나 | 틀림다`).join('\n');
export const TOPIC = { id: 9, name: '시험 분야' };
export const STAGES = [1, 2].map((stage) => ({ stage, name: `시험 ${stage}단계`, easy: lines(`${stage}쉬움`), normal: lines(`${stage}보통`), hard: lines(`${stage}어려움`) }));
