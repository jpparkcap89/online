/* 로그인 없이 둘러보기용 예시 자료입니다. 실제 자료는 로그인하면 서버에서 불러옵니다. */
window.DEMO = {
  settings: {
    schoolName: '율포초등학교', mainTitle: '온라인 교무실',
    notices: [{ text: '(예시) 율포초 온라인 교무실이 새 화면으로 바뀌었어요.', show: true }],
    adminContact: '수석교사'
  },
  menu: [
    { name: '월중 행사', e: '📅', sub: '이번 달 학교 행사 한눈에', url: '' },
    { name: '정보화기기 유지보수 관리', e: '🛠️', sub: '고장·수리 접수', url: '' },
    { name: '2026 연수 등록부', e: '🎓', sub: '연수 이수 등록', url: '' }
  ],
  depts: [],
  apps: [
    { id: 'd1', dept: '교무기획부', cat: '학사', title: '(예시) 학사일정 시트', type: 'sheet', desc: '연간 학사일정', owner: '', url: '' },
    { id: 'd2', dept: '교무기획부', cat: '출결', title: '(예시) 출결 관련 서류 모음', type: 'drive', desc: '결석계·체험학습 신청서', owner: '', url: '' },
    { id: 'd3', dept: '교육과정부', cat: '평가', title: '(예시) 평가 계획 제출', type: 'form', desc: '', owner: '', url: '' },
    { id: 'd4', dept: '정보과학부', cat: '기기', title: '(예시) 정보화기기 고장 접수', type: 'app', desc: '', owner: '', url: '' },
    { id: 'd5', dept: '보건실', cat: '안내', title: '(예시) 감염병 대응 안내', type: 'doc', desc: '', owner: '', url: '' },
    { id: 'd6', dept: '급식실', cat: '식단', title: '(예시) 이달의 식단표', type: 'web', desc: '', owner: '', url: '' }
  ]
};
