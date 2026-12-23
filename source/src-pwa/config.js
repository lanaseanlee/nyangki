// Firebase 콘솔 → 프로젝트 설정 → 내 앱에서 받은 값을 firebase 안에 붙여넣으면 로그인이 켜져요.
// 이 값은 공개돼도 되는 값이에요. 기록은 firestore.rules가 지켜요.
window.NYANGKI_CLOUD = {
  firebase: {
    apiKey: 'AIzaSyAC3GIDN8-EWBrJvTYJL9wODnyZzEIuVuE',
    authDomain: 'nyangki-7fb4bd.firebaseapp.com',
    projectId: 'nyangki-7fb4bd',
    storageBucket: 'nyangki-7fb4bd.firebasestorage.app',
    messagingSenderId: '829019979838',
    appId: '1:829019979838:web:0b9017c0bfd82e3ffed16f',
  },
  // AI로 카드 만들기 (Firebase 콘솔에서 AI Logic을 켠 뒤에만 동작). 쓰지 않으려면 둘 다 []
  // 앞의 모델이 막히거나 늦으면 다음 모델을 써요. fast는 보통, deep은 '더 꼼꼼하게'
  fast: ['gemini-3.5-flash-lite', 'gemini-3.6-flash'],
  deep: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
  // 앱 확인(App Check)용 reCAPTCHA Enterprise 사이트 키. 공개돼도 되는 값이에요
  recaptchaKey: '6LfBN08uAAAAADshcnh4_CaTEyrVQjGVxXQZnfiC',
};
