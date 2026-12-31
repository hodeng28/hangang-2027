# 2027 한강 불꽃놀이

소원을 적고 쏘아 올리면 한강 위로 2027년 불꽃이 터지는 3D 웹페이지.

**보러 가기: https://hodeng28.github.io/hangang-2027/**

- 쏘기 버튼, 화면, 스페이스바 중 아무거나 한 번 누르면 다리 조명이 무지개로 차오르고 불꽃이 터집니다.
- 피날레는 다섯 가지(`classic` `gold` `cosmos` `bloom` `bull`)가 섞여 나옵니다. `?show=gold`처럼 주소에 붙여 고를 수도 있습니다.
- 소원을 적으면 하늘에 불꽃 글자로 나타납니다. 적은 소원은 저장하거나 전송하지 않습니다.
- 2027년 1월 1일 0시(한국 시간)에는 자동으로 터집니다.
- 풍경은 한강의 명소를 한 화면에 모은 것으로, 실제 위치와는 다릅니다.

## 실시간 채팅

`src/chat-config.js`에 Supabase의 Project URL과 Publishable key를 넣으면 켜집니다. 비워두면 나타나지 않습니다.
Supabase Realtime Broadcast로 메시지를 중계만 하고 저장하지 않습니다. 라이브러리(MIT)는 `vendor/supabase/`에 포함했습니다.

## 로컬 실행

```bash
python3 -m http.server 8000
```

빌드 과정이 없습니다. [three.js](https://threejs.org) r170(MIT)을 `vendor/`에 포함했습니다.
