# 오늘 한 판 (가제)

하루 5분, 친구와 퀴즈·퍼즐로 겨루고 이긴 사람이 보상을 나누는 모바일 웹 게임입니다.
규칙과 계획은 `docs/새게임_기획서_v0.2.md`에 있습니다.

## 실행

Node.js 22 이상이 필요하며, 설치할 패키지는 없습니다.

```bash
npm start   # http://localhost:5173
npm test    # 규칙·링크·기록 테스트
npm run test:server  # 서버 채점 테스트 (시험용 PostgreSQL 필요, tests/server/run.mjs 참고)
```

## 구조

| 파일 | 역할 |
|---|---|
| `game/stairs.js` | 천 계단의 규칙: 난이도, 문제 수, 보스 퀴즈, 칭호, 보상, 배지. 기획은 `docs/천계단_기획서_v0.5.md` |
| `game/first.js`, `game/daily.js` | 1~50계단과 친구 대결 문제. `tools/make_questions.mjs`가 비공개 저장소의 문제로 만들므로 직접 고치지 않는다 |
| `game/history.js` | 2026-12-29부터 나흘 동안 친구 대결에 낸 문제. 보낸 도전장을 채점하는 데 쓴다 |
| `game/img/place/` | 꾸미기 배경. 원본은 `assets/generated/places/`, 변환은 `tools/make_places.py` |
| `game/wear.js`, `game/img/wear/` | 캐릭터 꾸미기: 선택지, 열리는 계단, 글 알아듣기와 부위 그림. 원본은 `assets/generated/parts/`, 변환은 `tools/make_looks.py` |
| `manifest.webmanifest`, `sw.js`, `game/install.js`, `tools/make_icon.cjs` | 홈 화면에 추가(앱 설치), 인터넷 없이 열기, 앱 아이콘. 배포할 때 `index.html`, `game/`과 함께 복사한다 |
| `game/cloud.js`, `game/config.js`, `supabase/setup.sql` | SNS 로그인과 기록 저장. 설정 순서는 `docs/로그인_설정_안내.md`, 설정 전에는 버튼이 나오지 않는다 |
| `supabase/setup.sql`, `tools/make_questions.mjs`, `tests/server/` | 서버 채점과 전체 랭킹, 문제 등록, 조작 시도 검사. 설계는 `docs/서버채점_설계서.md`. **51계단부터의 정답은 이 공개 저장소에 두지 않는다** |
| `game/content.js` | 퍼즐과 속마음 질문 30일치, 날짜별 구성, 보기 순서 섞기 |
| `game/rules.js` | 점수, 보상 배분, 업, MBTI (수치를 바꿀 때 수정) |
| `game/link.js` | 도전 링크 만들기와 검사 |
| `game/store.js` | 브라우저 저장과 보상 반영 |
| `game/app.js`, `game/styles.css` | 화면과 디자인 |
| `game/art.js`, `game/img/` | 도트 그림 (`tools/make_pixel_art.py`로 원본 이미지에서 생성) |
| `game/font/` | Galmuri 글꼴 (SIL OFL 1.1) |

빌드 과정이 없어 저장소 루트를 정적 웹 호스팅에 그대로 올리면 됩니다.

## 첫 버전의 한계

- 서버가 없어 결과와 결정을 링크로 직접 주고받아야 합니다.
- 기록은 브라우저마다 따로 저장됩니다.
- 링크는 암호화되지 않아 내용을 보거나 고칠 수 있습니다. 상금이 걸린 대결에는 쓰지 마세요.

## 공개 주소

- 게임: https://mg13xmadx.github.io/ (저장소 `MG13XMADX/mg13xmadx.github.io`)
- 배포할 때 `index.html`과 `game/`을 위 저장소의 `main`에 그대로 복사한다.
- 이전 주소 https://xmadx81-create.github.io/red-ledger-game/ 는 새 주소로 자동 이동한다.
