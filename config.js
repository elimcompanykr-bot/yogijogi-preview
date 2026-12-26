/* 요기조기 서버(Supabase) 설정 — 이 파일 한 곳만 채우면 서버 모드로 켜져요.
   url: Supabase 프로젝트 URL (예: https://abcd1234.supabase.co)
   anonKey: Project Settings → API → anon public 키 (공개용 키라 사이트에 넣어도 돼요. service_role 키는 절대 넣지 마세요)
   둘 중 하나라도 비어 있으면 지금처럼 '이 기기에만 저장' 모드로 그대로 동작해요. */
window.YOGI_SUPABASE = { url: 'https://zssznhciodbilbjovkxt.supabase.co', anonKey: 'sb_publishable_urG1Uo-foVXfs9FO05sw-g_RawtxPkY', google: true };

/* 운영자 정보 — 모든 페이지 하단·약관·개인정보처리방침의 '추후 기재' 자리에 들어가요(비어 있으면 '추후 기재' 그대로). */
window.YOGI_OPERATOR = { name: '종합건설엘림(주)', owner: '백혜숙', bizNo: '611-81-20595', address: '울산광역시 중구 다운5길 38-3', contact: '010-3389-2092 · ssaa5888@naver.com', effective: '2026-12-23' };   // effective = 약관 시행일(예: 2027년 1월 1일)

/* 12/20 대표 지시: 예시(가짜) 공간·구해요 글은 실제 사이트에서 숨김. true로 바꾸면 다시 보임 */
window.YOGI_SHOW_SAMPLES = false;

/* 1220pu: 문의 알림(웹 푸시) 공개키 — 공개용이라 사이트에 있어도 됨. 개인키는 서버(Edge Function 시크릿)에만 */
window.YOGI_PUSH = { vapidPublicKey: 'BJf2DsvTAUfZpMxxKuUG4uWex4z57JR0l6hPD5lC0ZUZW4i3mrD_yaotJpqGWeDEl6nL-dLxP0YJy-GrsELnL5U' };

/* R58: 개인정보처리방침 2027-01-02 시행 — 날짜는 여기 한 곳만. 시행 전엔 이용 기록(log_event)·실제 월세 입력을 하지 않음.
   noticeUntil 이후엔 첫 화면 사전 공지 한 줄을 숨김(시각은 KST 00:00을 UTC로 적음) */
window.YOGI_POLICY = { start: '2027-01-01T15:00:00Z', noticeUntil: '2027-01-08T15:00:00Z', live() { return Date.now() >= Date.parse(this.start); }, noticeOn() { return Date.now() < Date.parse(this.noticeUntil); } };
