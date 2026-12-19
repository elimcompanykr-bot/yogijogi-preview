/* 요기조기 서버(Supabase) 설정 — 이 파일 한 곳만 채우면 서버 모드로 켜져요.
   url: Supabase 프로젝트 URL (예: https://abcd1234.supabase.co)
   anonKey: Project Settings → API → anon public 키 (공개용 키라 사이트에 넣어도 돼요. service_role 키는 절대 넣지 마세요)
   둘 중 하나라도 비어 있으면 지금처럼 '이 기기에만 저장' 모드로 그대로 동작해요. */
window.YOGI_SUPABASE = { url: '', anonKey: '' };

/* 운영자 정보 — 모든 페이지 하단·약관·개인정보처리방침의 '추후 기재' 자리에 들어가요(비어 있으면 '추후 기재' 그대로). */
window.YOGI_OPERATOR = { name: '', owner: '', bizNo: '', address: '', contact: '', effective: '' };   // effective = 약관 시행일(예: 2027년 1월 1일)
