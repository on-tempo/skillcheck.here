# V3.2 Discord 로그인 연결

1. [Discord Developer Portal](https://discord.com/developers/applications)에서 New Application으로 Skillcheck를 만듭니다. 봇 초대는 필요 없습니다.
2. OAuth2의 Redirects에 아래 주소를 정확히 추가하고 저장합니다.

   `https://skillcheck.here/api/account/callback`

3. Railway의 웹 서비스 Variables에 다음 세 값을 추가합니다. 비밀키는 Railway에만 입력하세요. Git, 채팅, 스크린샷, VITE_ 환경변수에 넣지 마세요.

| 이름 | 값 |
| --- | --- |
| APP_ORIGIN | https://skillcheck.here |
| DISCORD_CLIENT_ID | Discord OAuth2의 Client ID |
| DISCORD_CLIENT_SECRET | Discord OAuth2의 Client Secret |

4. 기존 DATABASE_URL과 DEVICE_SECRET은 유지합니다. 배포 전에 DB 백업을 확인하세요. 첫 연결 때 login_sessions와 private_progress를 생성할 권한이 필요합니다.
5. 배포 후 https://skillcheck.here 에서 Log in with Discord를 누릅니다. 처음 들어간 빈 계정에는 Copy guest records로 이 브라우저의 기록을 복사할 수 있습니다. 원래 게스트 기록은 그대로 남습니다. 공용 기기에서는 본인 기록인지 확인하세요.
6. 체크리스트를 변경하고 Saved to your account 표시를 확인합니다. 시크릿 창에서 같은 계정으로 다시 로그인해 기록을 확인합니다. My progress에서 Log out을 누르면 현재 세션만 종료됩니다.

## 동작 범위

- 로컬 HTML 미리보기는 게스트 모드입니다. 실제 로그인에는 API 서버가 필요합니다.
- 로컬 통합 확인 시 APP_ORIGIN은 http://127.0.0.1:8000 으로 설정하고 같은 주소 뒤에 /api/account/callback 을 붙인 URL을 Discord에 추가합니다. 환경변수는 서버 시작 전에 설정합니다. .env를 자동으로 읽지 않습니다.
- V3.1과 같은 브라우저와 도메인에서 게스트 기록을 읽습니다. 다른 기기나 도메인에서 옮기려면 JSON 내보내기와 복원을 사용합니다. 복원은 현재 프로필을 교체합니다.
- 계정의 기록과 티어표는 수정 시 자동 저장됩니다. 다른 기기의 변경 내용은 새로고침 후 반영됩니다. 충돌 시 JSON을 내려받고 새로고침하세요. 자동 병합하지 않습니다. 프로필당 저장 한도는 직렬화한 JSON 기준 4 MB입니다.
- Discord identify 권한만 요청합니다. 계정 ID와 세션용 표시 이름을 저장하며 OAuth 토큰은 저장하지 않습니다. 로그인 세션은 14일간 유효합니다. 로그아웃은 기록 삭제와 별개입니다. 공개 랭킹은 이전과 동일하게 익명 제출만 사용합니다.
- PostgreSQL 전체 백업에는 개인 기록과 세션 테이블도 포함됩니다. 백업 접근 권한과 보관 기간을 점검하고, 운영 백업 복원 후에는 login_sessions를 비워 이전 세션이 다시 활성화되지 않게 하세요.
- Discord 인증 응답은 backend/test_accounts.py에서 모의 처리합니다. 실제 왕복 로그인은 배포 후 확인하세요.

[Discord OAuth2 문서](https://docs.discord.com/developers/topics/oauth2)
