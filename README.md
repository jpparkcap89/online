# 율포초 온라인 교무실 (업무달력형 화면)

정적 웹사이트(HTML·CSS·JS)입니다. GitHub Pages 등에 그대로 올리면 동작합니다.

- **부서별 자료실 · 공지 · 주요 메뉴**: 기존 on.yulpo.es.kr 과 같은 구글 Apps Script 서버(`js/config.js`의 `API_URL`)에서 교직원 비밀번호로 로그인해 불러옵니다.
- **업무달력 · 할 일 · 다가오는 마감 · 개인 메모 · 즐겨찾기 · 업무 바로가기**: 각자 브라우저(localStorage)에 저장됩니다. 사용자 메뉴에서 파일로 내보내기/가져오기 할 수 있습니다.
- 관리(공지·주요 메뉴·부서 편집, 자료 삭제)는 기존 관리 화면에서 합니다.

로컬 미리보기: `python3 -m http.server` 후 http://localhost:8000

## 새 서버 (gas/Code.gs)

새 구글 시트 + Apps Script로 서버를 옮길 때 사용합니다. 기존 API와 같은 요청 형식에 **학교 공동 일정(Events 시트)** 을 더했습니다.
설정 순서는 `gas/Code.gs` 맨 위 주석에 있습니다. 배포 후 나온 /exec 주소를 `js/config.js`의 `API_URL`에 넣으면 됩니다.
