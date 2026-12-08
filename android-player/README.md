# USB Audio Player — 안드로이드 설치형 앱

`../player/index.html`(웹 플레이어)을 그대로 품은 **설치형 안드로이드 앱**입니다.
웹 버전과 다른 점은 하나입니다 — **음악 폴더를 한 번만 고르면 그 권한이 영구히 저장**되어,
앱을 껐다 켜거나 폰을 재부팅해도 다시 폴더를 고르지 않아도 됩니다.

## 무엇이 들어 있나

| 구성 | 설명 |
|---|---|
| `app/src/main/assets/index.html` | 웹 플레이어 + 안드로이드 브릿지(`tools/android-bridge.js`). `tools/make_assets.py`로 생성합니다. |
| `Library.kt` | SAF 폴더 재귀 탐색(`DocumentsContract`), 메타데이터(`MediaMetadataRetriever`) 읽기, `library.json` 캐시 |
| `StreamServer.kt` | `127.0.0.1` 로컬 HTTP 서버 — 화면·음원 스트리밍(Range/206)·가사·앨범아트 |
| `MainActivity.kt` / `Bridge.kt` | WebView + `AndroidBridge` (폴더 선택, 재스캔, 뒤로가기, 재생 상태) |
| `PlaybackService.kt` | 화면이 꺼져도 재생이 끊기지 않도록 포그라운드 서비스 + wake lock |

### 화면을 로컬 서버에서 여는 이유
`WebViewAssetLoader`(https://appassets.androidplatform.net)로 화면을 열면 음원·가사를 `http://127.0.0.1`에서
가져올 때 출처가 달라 CORS·Private Network Access 문제가 생깁니다. 그래서 **화면과 음원을 같은
로컬 서버(http://127.0.0.1:8731)에서** 내려 줍니다. 포트는 8731부터 비어 있는 번호를 찾아 씁니다
(대개 늘 같은 포트라 재생목록·EQ 설정이 유지됩니다).

### 폴더 권한이 유지되는 방식
1. `ActivityResultContracts.OpenDocumentTree()`로 폴더 선택
2. `contentResolver.takePersistableUriPermission(uri, FLAG_GRANT_READ_URI_PERMISSION)` — 영구 저장
3. `SharedPreferences`에 treeUri 보관, 재실행 시 그대로 사용

### 빠른 스캔
- 1단계(수 초): `DocumentsContract.buildChildDocumentsUriUsingTree` 재귀 query로 파일 목록만 수집 →
  캐시 저장 → 화면에 목록이 바로 표시됩니다.
- 2단계(백그라운드): 곡마다 태그(제목·가수·앨범·장르·재생시간·비트레이트)와 샘플레이트/비트뎁스를 읽어
  `filesDir/library.json`에 저장합니다. 40곡마다 저장하므로 중간에 앱이 꺼져도 이어서 읽습니다.
  이미 읽은 곡은 다시 훑어도 태그를 다시 읽지 않습니다(크기·수정시각 비교).

## 빌드

```bash
# JDK 17, Android SDK(platform 35, build-tools 35.0.0) 필요
export JAVA_HOME=/path/to/jdk17
export ANDROID_HOME=/path/to/android-sdk
./gradlew assembleRelease      # 또는 assembleDebug
```

결과물: `app/build/outputs/apk/release/app-release.apk`

- 서명: `keystore.properties`(저장소에 올리지 않음)가 있으면 그 키로, 없으면 debug 키로 서명합니다.
  같은 키로 서명해야 새 버전이 기존 앱 위에 설치됩니다.
- `tools/make_assets.py`는 `../player/index.html`이 바뀌면 다시 실행해 주세요(웹 버전은 건드리지 않습니다).

## 웹 버전과의 관계
`../player/index.html`은 그대로 두었습니다. 앱 사본에만 `if (window.AndroidBridge)` 진입점을 가진
블록을 넣기 때문에, 웹(GitHub Pages)에서는 이 블록이 즉시 끝나고 예전과 똑같이 동작합니다.
