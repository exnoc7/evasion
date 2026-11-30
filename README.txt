회피의 달인 - 폰에 설치하기 (GitHub Pages, 무료)

1. github.com 에서 계정을 만들고 로그인합니다.
2. 오른쪽 위 + 버튼 > New repository
   - Repository name: evasion (원하는 영어 이름)
   - Public 선택 > Create repository
3. 만들어진 저장소 화면에서 "uploading an existing file" 링크를 누릅니다.
4. 이 압축을 푼 폴더 안의 내용물(index.html, manifest.webmanifest, sw.js, icons 폴더)을
   통째로 끌어다 놓고, 아래 Commit changes 를 누릅니다.
   (폴더째가 아니라 '폴더 안의 파일들'을 올려야 합니다.)
5. 저장소 위쪽 Settings > 왼쪽 메뉴 Pages
   - Source: Deploy from a branch
   - Branch: main, 폴더: / (root) > Save
6. 1~2분 뒤 같은 화면 위쪽에 주소가 뜹니다.
   https://내아이디.github.io/evasion/

폰에 설치
- 안드로이드(크롬): 주소를 열고 > 메뉴(⋮) > "앱 설치" 또는 "홈 화면에 추가"
- 아이폰(사파리): 주소를 열고 > 공유 버튼 > "홈 화면에 추가"
홈 화면의 주황색 아이콘으로 실행하면 주소창 없이 전체 화면으로, 가로로 실행됩니다.
한 번 열어 두면 인터넷이 없어도 실행됩니다.

게임을 고친 뒤 업데이트하려면
- 저장소에서 Add file > Upload files 로 새 index.html 을 올려 덮어쓰면 됩니다.
- 폰에서는 인터넷이 연결된 상태로 한 번 실행하면 자동으로 새 버전이 적용됩니다.
