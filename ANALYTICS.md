# Skillcheck V4.0 · Analytics 운영 가이드

## 미리보기

skillcheck-v4.0.html을 열면 합성 데이터로 만든 Analytics가 먼저 표시됩니다. Today, 7 days, 30 days를 바꾸고 그래프의 지표를 선택하세요. 그래프 위에 마우스를 움직이거나 키보드 방향키로 날짜별 값을 확인할 수 있습니다. CSV는 현재 기간의 일별 수치를 내보냅니다. 왼쪽 메뉴에서 다른 기능을 검수할 수 있습니다.

오프라인 파일은 실제 이벤트를 전송하지 않습니다. 숫자는 고정된 예시입니다. 원본을 다시 생성하려면 프로젝트 루트에서 Python 가상환경과 Node 22.12 이상을 준비하고 아래 명령을 실행하세요.

```sh
npm --prefix web ci
npm --prefix web run build
python tools/preview.py
```

## Railway 웹 서비스

1. [DISCORD.md](DISCORD.md)에 따라 Discord 로그인과 PostgreSQL을 연결합니다. 로그인에 쓰는 계정의 Discord 사용자 ID를 확인합니다. Discord 앱의 Client ID와는 다릅니다.
2. 웹 서비스 Variables에 APP_ORIGIN을 https://skillcheck.here 로 설정하고 ANALYTICS_ADMIN_IDS에 본인의 숫자 사용자 ID를 넣습니다. 여러 명은 쉼표로 구분합니다. 비어 있으면 누구도 통계를 볼 수 없습니다. DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DEVICE_SECRET, DATABASE_URL은 유지합니다. 관리자 목록과 비밀값은 프론트엔드에 넣지 않습니다.
3. DB 백업과 GitHub Actions 결과를 확인한 후 배포합니다. 첫 DB 연결에서 usage_counts 테이블이 자동 생성됩니다. 백엔드와 웹을 같은 버전으로 배포하세요. 기존 시간별 정리 작업도 이 버전으로 갱신합니다. Railway의 별도 cron 서비스가 같은 DB를 사용하고 railway.cron.json을 읽도록 설정되어야 오래된 행이 지워집니다.
4. 관리자 계정으로 로그인한 후 왼쪽 Owner → Analytics 또는 https://skillcheck.here/#analytics 를 엽니다. 접속 직후 0건일 수 있습니다. 보고서는 열 때, 기간 변경 또는 Refresh를 누를 때 갱신됩니다.
5. 별도 시크릿 창에서 로그인하지 않고 Allow analytics를 누릅니다. 같은 보스로 두 번 Reveal을 누르고 한 번 Save to My progress를 누릅니다. 관리자 창에서 새로고침합니다. 다른 활동이 없을 때 브라우저 1개, 계산 2건, 저장 행동 1건이 증가합니다. 랭킹에 테스트 기록을 제출할 필요가 없습니다.
6. 일반 계정으로 /api/analytics/summary?days=7 요청 시 403인지 확인합니다. 운영 도메인과 APP_ORIGIN이 다르면 이벤트도 거부됩니다. 로컬에서는 기본 http://127.0.0.1:8000 을 사용하거나 Vite에 맞춰 APP_ORIGIN을 http://127.0.0.1:5173 으로 지정합니다.

## 해석

- 오늘을 포함한 UTC 날짜로 집계합니다. 7일과 30일의 Active browsers는 기간 전체에서 중복을 제거합니다. 일별 CSV의 방문 브라우저 수를 합산한 값과 다를 수 있습니다.
- Repeat browsers는 기간 내 서로 다른 UTC 날짜에 2일 이상 활동한 브라우저의 비율입니다. 가입 후 7일차 재방문율과는 다릅니다.
- From visit to save는 기간 중 계산한 브라우저와 계산과 저장을 모두 한 브라우저의 비율입니다. 순서나 같은 세션을 요구하지 않습니다. 저장 클릭은 클라우드 쓰기 성공을 보장하지 않습니다.
- 실제 제출 성공 응답 중 saved만 세며 duplicate는 제외합니다. 링크 복사나 PNG 생성은 실제 외부 공유를 뜻하지 않습니다. 로그인 완료는 신규 가입 수와 다릅니다. 티어 배치는 각 배치를 한 번씩 셉니다.
- 페이지 이동과 사용자 행동은 클라이언트에서 보고합니다. 동의 전 활동이나 전송 실패, 네트워크 차단은 집계되지 않습니다. 일반적인 봇 차단이나 결제 정산 근거로 사용할 수 없습니다. 계산 횟수와 랭킹 DB 기록 수는 다릅니다.
- 집계 대상은 동의한 브라우저입니다. 로그인한 관리자와 Global Privacy Control이 켜진 브라우저는 제외합니다. 브라우저나 쿠키가 바뀌면 다른 방문자로 집계될 수 있습니다. 관리자도 로그인 전 활동은 집계될 수 있습니다.

## 저장 및 접근 제어

POST /api/analytics/event는 허용한 이벤트명과 페이지 분류 또는 상대 ID만 받습니다. 같은 브라우저당 UTC 하루 600건을 넘으면 분석만 제한됩니다. 분석 데이터에는 Discord ID, 원본 IP, 공유 URL, 검색어, 회복 횟수, 토큰을 넣지 않습니다. 방문자 쿠키에서 랭킹과 별도의 가명 키를 생성합니다. 웹 서버 및 호스팅 로그는 별도로 관리하세요.

GET /api/analytics/summary는 매번 Discord 세션과 서버 측 관리자 목록을 확인합니다. days는 1, 7, 30만 허용합니다. CSV에는 날짜와 방문 브라우저, 조회, 계산 수만 들어갑니다. 외부 분석 서비스 없이 기존 DB를 사용합니다.

시간별 cleanup.py는 최근 30 UTC 날짜만 유지합니다. S3 백업 사본은 별도 수명 주기를 따릅니다. 하단 Analytics settings에서 거부하면 이후 수집이 중지됩니다. 기존 통계는 만료 시 삭제됩니다.
