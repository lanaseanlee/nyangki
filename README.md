# 냥키

자료를 넣으면 문제를 내 주는 고양이 암기장. 설치해서 앱처럼 쓰고, 인터넷이 없어도 풀 수 있어요.

- `docs/` : 실제로 열리는 앱 (GitHub Pages: main 브랜치의 /docs)
- `source/` : 원본 코드. `cd source && python3 build.py` 를 하면 `source/dist/pwa`가 만들어져요.
- `firestore.rules` : 로그인한 본인만 자기 기록을 읽고 쓰게 하는 규칙

## 계정 켜기 (Firebase, 무료 요금제)

`setup/firebase.py`를 Google Cloud Shell에서 실행하면 아래 1, 3, 4, 5번을 한 번에 해 줘요. 직접 하려면 이 순서대로 하세요.

1. https://console.firebase.google.com 에서 프로젝트를 만들어요. 결제 수단은 연결하지 않아도 돼요.
2. 웹 앱(`</>`)을 추가하고, 나온 `firebaseConfig` 값을 `docs/config.js`의 `firebase:`에 넣어요. 다시 빌드할 때 지워지지 않게 `source/src-pwa/config.js`에도 똑같이 넣어요.
3. Authentication에서 Google과 이메일/비밀번호 로그인을 켜고, 승인된 도메인에 `내아이디.github.io`를 추가해요.
4. Firestore Database를 만들고, 규칙 탭에 `firestore.rules` 내용을 붙여넣어 게시해요.
5. 파일에서 카드를 자동으로 만들려면 AI Logic에서 Gemini Developer API를 켜요.

설정 전에는 로그인 버튼이 숨겨지고, 카드와 기록은 각 기기에만 저장돼요.

## 함께 쓴 것

글꼴 Jua (SIL Open Font License), PDF.js (Apache License 2.0), Firebase JS SDK (Apache License 2.0)

## 잠근 덱
`docs/p/`에는 주인만 풀 수 있게 AES-256-GCM으로 잠근 덱이 들어 있어요. 앱은 `#key=` 링크로 열쇠를 한 번 받으면 새 덱을 저절로 받아 와요. 덱을 넣을 때는 `NYANGKI_KEY=<열쇠> node source/lock.mjs docs 덱.json`을 써요. 열쇠와 원래 덱 파일은 저장소에 넣지 않아요.
