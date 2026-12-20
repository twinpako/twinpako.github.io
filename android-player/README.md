# 음악창고 — 안드로이드 설치형 앱

`../player/index.html`(웹 플레이어)을 그대로 품은 **설치형 안드로이드 앱**입니다.
웹 버전과 다른 점은 하나입니다 — **음악 폴더를 한 번만 고르면 그 권한이 영구히 저장**되어,
앱을 껐다 켜거나 폰을 재부팅해도 다시 폴더를 고르지 않아도 됩니다.

## 무엇이 들어 있나

| 구성 | 설명 |
|---|---|
| `app/src/main/assets/index.html` | 웹 플레이어 + 안드로이드 브릿지(`tools/android-bridge.js`). `tools/make_assets.py`로 생성합니다. |
| `Library.kt` | SAF 폴더 재귀 탐색(`DocumentsContract`), 메타데이터(`MediaMetadataRetriever`) 읽기, `library.json` 캐시 (IO 백그라운드) |
| `LyricsFetcher.kt` / `LyricsParser.kt` | 3차 가사 소스 — Google 백그라운드 WebView(구글 내장 가사 박스·렌더된 결과 링크), 네이버 가사정보 패널, Bugs 가사 등에서 광고·메뉴·저작권을 걷어내고 가사 본문 줄만 정제 추출(Dispatchers.IO) |
| `GoogleLyricsExtractor.kt` | 구글 검색을 실제로 렌더링하는 비표시 1×1 백그라운드 WebView(JS 켜짐, 모바일 Chrome UA, 8초 타임아웃) — `[data-lyricid]`/`jsname="YS01Ge"`/`data-attrid*="lyrics"` 가사 박스와 렌더된 검색 결과 링크를 회수 |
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

### 가사·노래방 (핵심 기능)
- 파일명/태그에서 트랙번호·연도·`(Live)`·`[320kbps]` 같은 잡음을 걷어내고 **가수 + 곡명**만 뽑아 검색합니다.
- ① `.lrc` / 파일 내장 가사 → ② LRCLIB(싱크 우선, 후보 선택·검색어 수정 재검색) → ③ Kotlin 백그라운드 헬퍼가
  **Google 백그라운드 WebView(1.2)**로 구글 검색을 실제로 렌더링해 구글 내장 가사 박스에서 바로 추출하고, 없으면 렌더된 검색 결과 상위 링크(Bugs·Melon·Genie·Musixmatch·Genius·블로그) → 네이버 가사정보 패널 → Bugs 가사 → 다음·Bing 순으로 **가사 본문 줄만** 정제해 반환(결과는 WebView localStorage 캐시).
  '다시 찾기'나 검색어 수정 재검색은 같은 곡이라도 캐시를 건너뛰고 매번 새 `reqId`로 다시 검색합니다.
- 🎤 노래방 전체화면: 큰 글씨 색 채움 싱크 가사, 줄 터치 점프, 일반 가사 자동/수동 스크롤, 글자 크기 조절.
- 🎤 보컬 줄이기(MR): Web Audio 스테레오 L−R 위상 반전(저역 180Hz 이하는 유지). Web Audio를 못 쓰면 원곡으로 안전 폴백.
- 🎤 유튜브 노래방: 정제 검색어로 `youtube.com/results?search_query=...`를 외부 YouTube 앱/브라우저로 엽니다(임베드 아님 → Error 150/153 없음).

### 빠른 스캔
- 1단계(수 초): `DocumentsContract.buildChildDocumentsUriUsingTree` 재귀 query로 파일 목록만 수집 →
  캐시 저장 → 화면에 목록이 바로 표시됩니다(가상 스크롤로 3,000곡도 화면 주변 행만 DOM 유지).
- 2단계(백그라운드, `Dispatchers.IO`): 곡마다 태그(제목·가수·앨범·장르·재생시간·비트레이트)와 샘플레이트/비트뎁스를 읽어
  `filesDir/library.json`에 저장합니다. 150곡마다 저장하므로 중간에 앱이 꺼져도 이어서 읽습니다.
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
