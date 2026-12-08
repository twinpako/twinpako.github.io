# 📱 토익·다국어 스마트 단어장 — 안드로이드 설치 앱

피클 미니앱 `📚 토익·다국어 스마트 단어장`(`work/vocab-studio/`)을 **인터넷 없이도 그대로 쓰는 설치형 APK**로 만든 프로젝트입니다.
웹 앱 소스는 한 줄도 고치지 않고, APK 안에서만 붙는 어댑터(`web/android-native.js`)로 감쌌습니다.

- **패키지**: `net.twinpako.vocabstudio` · **앱 이름**: 토익 다국어 스마트 단어장 · **버전** 1.0(1)
- **minSdk 26**(안드로이드 8.0) / **targetSdk 35**(안드로이드 15)
- **결과물**: `/workspace/downloads/Toeic-Vocab-Studio.apk` (약 22MB)
- **서명 키**: `/workspace/keys/vocab-release.jks` (alias `vocab`) — 공개 저장소에 올리지 않습니다.
  같은 키로 서명해야 다음 버전이 덮어 설치됩니다.

## 무엇이 들어 있나

| 구성 | 설명 |
|---|---|
| `assets/` | 미니앱 원본(`index.html`, `vocab_data.js`, `v-vocab-1.js`, `dict.js`, `dictmeta.js`, `d-*.js` 12개 = 내장 사전 7종 28만 3,741어) |
| `web/android-native.js` | APK 전용 어댑터 — 아래 4가지 |
| `java/…/MainActivity.java` | WebView + `AndroidBridge`(발음·뒤로가기·로그) |
| `tools/make_assets.py` | `work/vocab-studio` → `assets/` 복사·패치 |
| `tools/gen_icons.py` | 런처 아이콘(적응형 포함) 생성 |
| `test/app_test.js` | 실제 크로미움에서 앱 화면을 돌리는 자동 검증 24항목 |
| `build.sh` | aapt2 + javac + d8 + apksigner 로 APK 빌드 (Gradle 불필요) |

## 설계 요점

### 1. 출처가 늘 같은 화면 → 학습 진도가 남는다
`https://appassets.androidplatform.net/assets/index.html` 로 내려 줍니다(`shouldInterceptRequest` + `AssetManager`).
포트가 매번 달라지는 `127.0.0.1` 서버를 쓰면 출처(origin)가 바뀌어 `localStorage` 진도가 사라지므로,
**고정된 가짜 https 출처**를 골랐습니다. `domStorageEnabled` 와 함께 진도·설정·북마크가 앱을 껐다 켜도 유지됩니다.

### 2. `api/` 는 기기 안에서 처리 (오프라인)
앱의 `fetch("api/...")` 를 `android-native.js` 가 가로채 그 자리에서 답합니다.

| 엔드포인트 | 원래 | APK 안에서 |
|---|---|---|
| `api/load` | 서버가 언어·사전 목록 | 내장 사전 7종 메타(정적 JSON) |
| `api/dict/search` | 다음/네이버 어학사전 | **내 단어장 3만 표제어 → 실사전(영한 8만·일한 3.6만·한중 4.2만)** 순서로 직접 검색 |
| `api/vocab/item` | 표제어 보강 | 이미 기기에 있어 아무 것도 하지 않음 |
| `api/neungryul/*` | 네이버 「능률 한영사전」 원문 | 인터넷 필요 → 안내 문구 + 실사전 한영(4만 9,757어) 안내 |
| `api/tts` | 서버가 만든 MP3 | 쓰지 않음 — 아래 3번 |

### 3. 발음은 기기 TTS
WebView 의 `speechSynthesis` 는 무음인 기기가 많아, `AndroidBridge.speak(text, lang, rate, id)` →
`TextToSpeech` 로 재생하고 `UtteranceProgressListener` 가 `window.__vsSpeakDone(id)` 로 끝을 알립니다.
언어(영·중·일·스·한)별 음성이 없으면 그 사실을 알려 주고, 응답이 없을 때를 대비한 안전 타이머도 있습니다.

### 4. 뒤로가기·인셋·텍스트 선택
- 뒤로가기: `OSK → 능률 사전 → 시트(단어·사전 상세) → 다른 탭 → 앱 내리기` 순서(`window.__vsBack`).
- 인셋: `systemBars ∪ displayCutout`, 아래는 `ime` 와 비교해 큰 값만큼 컨테이너를 띄웁니다(안드로이드 15 엣지투엣지 대응).
- `ACTION_PROCESS_TEXT`: 브라우저·메신저에서 단어를 길게 눌러 선택하면 메뉴에 **토익 다국어 스마트 단어장**이 뜨고,
  누르면 그 낱말을 바로 찾습니다(한글→지금 배우는 언어의 뜻, 가나→일본어, 한자→중국어, 라틴→영어).

## 빌드

```bash
bash build.sh          # assets 생성 → aapt2/javac/d8/apksigner → /workspace/downloads/Toeic-Vocab-Studio.apk
```

워크스페이스에 이미 있는 JDK 17(`toolchain/jdk-17.0.21.1+2`)·Android SDK 35(`toolchain/sdk`)를 그대로 씁니다.
`assets/` 는 `work/vocab-studio` 에서 매번 새로 만들기 때문에 저장소에 올리지 않습니다(`.gitignore`).

## 검증

```bash
NODE_PATH=/workspace/test/node_modules node test/app_test.js
```

실제 크로미움에서 `AndroidBridge` 를 흉내 낸 채 APK assets 를 그대로 실행합니다(24항목):
3만 표제어 로드 · 사전 카드 · 실사전 8만어 검색·본문 · 발음 브릿지 호출 · 뒤로가기 3단 ·
복습 답변 → localStorage 저장 → 새로고침 뒤 유지 · 텍스트 선택 검색(영/중/일/한) · 콘솔 오류 0건.
