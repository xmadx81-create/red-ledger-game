// 로그인 설정. 모두 채우면 첫 화면에 로그인 버튼이 나온다. 만드는 순서: docs/로그인_설정_안내.md
// key에는 공개용 키(sb_publishable_ 또는 anon)만 넣는다. secret, service_role 키는 절대 넣지 않는다.
export const CLOUD = {
  url: 'https://pktohvfizdfaybxswvji.supabase.co',
  key: 'sb_publishable_hD65x_UCuQ9iCLKmLn-SJw_-SfTDVj2',
  providers: ['google'], // 설정을 마친 것만: 'kakao', 'google'
  operator: '백무결', // game/privacy.html에 적은 책임자와 같아야 한다
  contact: 'xmadx81@gmail.com', // 개인정보 문의를 받을 연락처
  region: '대한민국 (서울)', // 데이터베이스가 있는 나라 (Supabase 프로젝트의 Region)
  since: '2026-12-27', // 처리방침 시행일
};
