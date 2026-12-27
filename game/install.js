// 홈 화면에 추가하기(앱 설치).
let ready = null; // 브라우저가 준 설치 창. 크롬, 엣지, 삼성 인터넷에서만 온다.
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ready = e; });
addEventListener('appinstalled', () => { ready = null; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

export const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// 설치 창을 띄운다. 띄울 수 없으면 false: 직접 추가하는 방법을 안내해야 한다.
export async function install() {
  if (!ready) return false;
  const e = ready;
  ready = null;
  await e.prompt();
  return true;
}

export function howTo(ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1) {
  if (/KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER\(inapp/i.test(ua)) return ['지금은 다른 앱 안에서 열린 화면이라 추가할 수 없어요.', "메뉴에서 '다른 브라우저로 열기'를 누르세요.", '열린 화면에서 홈 화면에 추가하기를 다시 누르세요.'];
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return ['아이폰과 아이패드에서는 직접 추가해야 해요.', '공유 버튼(네모에서 화살표가 위로 나온 모양)을 누르세요.', "'홈 화면에 추가'를 누르세요. 안 보이면 아래로 내려 보세요."];
  if (/Android/.test(ua)) return ['브라우저 메뉴에서 추가할 수 있어요.', '화면 위나 아래의 메뉴(점 세 개 또는 줄 세 개)를 누르세요.', "'홈 화면에 추가' 또는 '앱 설치'를 누르세요."];
  if (/Firefox/.test(ua)) return ['파이어폭스에서는 앱으로 설치하지 못할 수 있어요.', '크롬이나 엣지에서 이 게임을 여세요.', '홈 화면에 추가하기를 다시 누르세요.'];
  if (/Macintosh/.test(ua) && !/Chrome|Edg/.test(ua)) return ['사파리에서는 직접 추가해야 해요.', "화면 맨 위 메뉴에서 '파일'을 누르세요.", "'Dock에 추가'를 누르세요."];
  return ['브라우저에서 앱으로 설치할 수 있어요.', '주소창 오른쪽의 설치 아이콘을 누르세요.', "안 보이면 브라우저 메뉴에서 '앱 설치' 또는 '바로가기 만들기'를 찾으세요."];
}
