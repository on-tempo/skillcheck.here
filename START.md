# skillcheck.here 실행하기

프로젝트 루트에서 Node.js 22와 Python 3.12 이상을 사용합니다.

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
npm --prefix web ci
npm --prefix web run build
cd backend
uvicorn app:app --host 127.0.0.1 --port 8000 --no-proxy-headers
```

브라우저에서 http://127.0.0.1:8000 을 엽니다. 종료는 Ctrl+C입니다.
로컬 기본 저장소는 SQLite입니다. 운영 DB에 연결할 필요가 없습니다.

- 처음 카드는 예시입니다. 횟수를 입력하고 클리어를 확인한 뒤 Reveal을 누릅니다.
- Reveal은 점수를 계산하고 순위를 조회합니다. 기록을 저장하지 않습니다.
- Contribute this clear를 눌러야 기록을 저장합니다.
- 같은 보스·Charmless·Demon Bell 조건의 기록이 20개 미만이면 현재 수집 개수를 표시합니다.
- 입력을 수정하면 다시 Reveal해야 새 결과를 공유할 수 있습니다.

## 검사

프로젝트 루트에서 가상환경을 활성화한 뒤 실행합니다.

```sh
npm --prefix web run build
(cd backend && python test_api.py)
python -m unittest discover -s backup -p 'test_*.py' -v
```

PostgreSQL 통합 검사는 GitHub Actions의 별도 테스트 DB에서 실행합니다.
로컬 실행 방법은 backend/README.md에 있습니다. 운영 DB 주소를 테스트에 넣지 마세요.

## 화면 개발

API 서버를 켜둔 상태에서 다른 터미널에서 `npm --prefix web run dev`를 실행합니다.
개발 화면은 http://127.0.0.1:5173 입니다. 8000번 화면은 마지막 빌드 결과입니다.
배포 설정은 DEPLOYMENT.md, 백업 설정은 backup/README.md를 확인하세요.
