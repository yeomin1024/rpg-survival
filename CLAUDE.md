<!-- VERSION: v1.0.1 — 2026-12-29 — docs/WEAPONS.md 안내 추가 (게임 v7.1.0 기준) -->
# 폐허의 왕관 — 작업 지시서

새 세션은 이 문서를 먼저 읽고 이어서 작업한다. 사용자는 한국어로 요청하므로 **답변은 한국어**로 한다.

## 1. 지금 상태
- 게임 버전 **v9.1.0**(브랜치 `claude/nifty-maxwell-kvbpz5`, 기본 브랜치에는 아직 합치지 않음. 기본 브랜치는 v9.0.0). 바퀴 달린 이동 기지를 조립해 싸우는 3D 로그라이크 무한 서바이벌 웹 게임. 같은 엔진의 바다판(`/sea/`, 3D 가 기본, `?view=2d` 는 2D)이 함께 있다. 유저 + AI 합쳐 20명.
- 저장소 기본 브랜치는 `claude/busy-johnson-nx4tmb` 다. 2026-12-31 에 `claude/festive-shannon-e6uglp` 의 작업(v8.1.0~v9.0.0)을 여기에 합쳤다.
- 새 작업은 기본 브랜치의 최신 상태에서 시작한다. 기본 브랜치에 합치기와 PR 은 사용자가 요청할 때만 한다. 합치지 않고 끝낸 작업이 있으면 그 브랜치 이름과 버전을 여기에 적는다.
- 저장소는 **공개**다. 이메일·개인정보·토큰을 커밋하지 않는다.
- 무기·강화 정리표는 `docs/WEAPONS.md`. 부품 수치나 강화 규칙을 바꾸면 함께 고친다.
- 규칙 설명은 `README.md`, 버전별 변경과 수치는 `CHANGELOG.md`, 조정 가능한 수치는 `public/shared/data.js`.
- 순수 JS ES 모듈. 빌드 단계 없음. Node 18+, 의존성은 `ws` 하나. Three.js 0.169.0 은 `public/vendor/` 에 포함.

## 2. 파일 지도
| 파일 | 역할 |
|---|---|
| `public/shared/data.js` | `VERSION`, `RULES`, 부품·직업·몬스터·아이템·상자 수치, 좌표 보정 `wd` |
| `public/shared/sim.js` | 권위 게임 엔진 `Game` (30Hz). 이동·전투·꾸러미·전리품·안전구역·`snapshot`. 유저 명령은 `COMMANDS` |
| `public/shared/build.js` | 본체 칸, 배치 규칙 `whyNot`, 자동 장착 `autoSpot`, 자리 만들기 `roomFor`, 벽 이음새 `wallMask` |
| `public/shared/bot.js` | AI `think` (0.12초마다) |
| `public/shared/log.js` | 구조화 로그 |
| `public/js/main.js` | 입력, 화면 전환, 도움말 표 |
| `public/js/touch.js` | 터치 조작 `Touch`(스틱·시점·확대), 버튼 `press`, 잘린 가장자리 `watchEdges` |
| `public/js/full.js` | 전체 화면 켜고 끄기, 켤 수 없을 때 안내 |
| `public/js/render.js` | 3D 화면 `View`: 카메라, 이어진 맵 보정 `unwrap`, 효과, 클릭 대상 `pick`, 사거리 `reach`, 가까울 때만 쓰는 글씨 `overlay` |
| `public/js/models.js` | 부품 모델 (코드로 생성), 벽 `wall`, 칸 맞춤 `clampBox` |
| `public/js/arms.js` | 무기 모델 `ARMS`, 포구 위치 `tip`, 바다 전용 `seaArms`, 조합·등급별 장식 `KIT`, 차지한 칸에 맞추기 `fit`·`ROOM` |
| `public/js/fx.js` | 효과 `Fx`: 발사·탄·폭발·광선·베기·사거리 원·전리품 강조. 입자는 인스턴스로 한 번에 그린다 |
| `public/js/ui.js` | HUD, 상점, 배치도 정비(`map`·`partInfo`·`fuseInfo`·`cellInfo`·`homeInfo`), 상자 결과 |
| `public/js/net.js` | 솔로 `LocalConn` (브라우저에서 엔진 실행), 온라인 `WsConn` |
| `public/js/settings.js` | 설정 창: 화면 품질, 혼자 하기 테스트 설정. 실제 처리는 `sim.js` 의 `COMMANDS.test` (`sandbox` 판에서만) |
| `public/sea/` | 바다판. 공통 `theme.js`(이름·용어)·`boot.js`(화면 고르기). 3D: `view3d.js`(`render.js` 의 `View` 상속)·`water.js`(물 셰이더, 물 높이 `heightAt`)·`ship3d.js`(단계별 선체)·`models3d.js`. 2D: `view2d.js`·`art.js`. `main.js`·`ui.js`·엔진은 공용 |
| `public/js/text.js` | 화면 문구 통로 `tx()`. 새 화면 문장은 여기를 거치고, 새 용어는 `sea/theme.js` 에도 넣는다 |
| `server/index.js`, `server/room.js` | 온라인 방 (WebSocket). 2틱마다 스냅샷 |
| `test/sim.test.js`, `test/server.test.js` | 규칙·서버 테스트 76개 (`test/rules91.test.js`, `test/rules90.test.js`, `test/rules85.test.js`, `test/sea.test.js`, `test/sandbox.test.js`, `test/ship.test.js`, `test/touch.test.js`, `test/full.test.js` 포함) |
| `test/simulate.js` | AI 20명 대전 요약 |
| `tools/` | 화면 확인·버전 비교·페이지 폴더 만들기 도구 (3장) |

## 3. 실행과 확인
```bash
npm install
```
```bash
npm start
```
`http://localhost:3000`. 환경변수 `PORT`, `LOG_LEVEL=DEBUG|INFO|WARN|ERROR|SILENT`.

```bash
npm test
```
```bash
npm run simulate -- 4 normal 1
```
- 테스트는 1~2분 걸린다. 두 테스트 파일을 병렬로 돌리면 빠르다.
- 시뮬레이션은 인자가 `[분] [난이도] [시드]`. 긴 시간은 1분 안에 끝나지 않으니 시드를 나눠 병렬로 돌린다. 직업 균형은 몇 판으로 단정하지 않는다.
- `node --check` 는 브라우저 오류를 못 잡는다. 화면을 바꾸면 Playwright(설치돼 있음, Chromium 은 `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`)로 PC 크기와 `devices['iPhone 13']` 에서 `pageerror` 를 확인하고 스크린샷을 본다. 페이지에서 `window.__game()` 으로 `conn.game`, `view`, `snap` 에 접근한다.
- 확인 도구: 먼저 서버를 켜고 `URL=http://localhost:3000 OUT=<그림 폴더>` 를 준다. 그림은 직접 열어 보고 다듬는다(사용자가 화면 품질을 중요하게 본다).
  - `tools/screens.mjs pt,ls,pc,d2,ld`: 휴대폰 세로·가로, PC, 2D, 육지판의 전투·아이템·배치도·부품·강화·빈칸 화면과 오류
  - `tools/touch.mjs`: 아이템 창, 방향패드, 돌진, 배치도의 강화·옮기기·놓기를 실제 터치로 누르기
  - `tools/fight.mjs`: 전투·필살기 효과. `tools/arms.mjs`: 무기·등급·조합 모델 표
  - `tools/compare.mjs <폴더 절대 경로> <분> <시드>`: 밸런스 전후 비교(서버 필요 없음). 이전 버전은 `git worktree add <폴더> <커밋>` 으로 꺼낸다
- GPU 가 없는 컨테이너의 프레임 수치는 실제 성능이 아니다.

## 4. 사용자가 정한 게임 요구사항 (바꾸라고 하기 전까지 유지)
- 시작할 때 아무것도 고르지 않는다. 무기 3개를 무작위로 받는다(직업 3종도 무작위). 유저끼리 서바이벌, 기지 파괴 시 재료·아이템·돈을 떨어뜨림.
- 기지는 선원실(옛 코어, 크게 3×2칸) + 본체(부서지지 않음) + 전방향 바퀴(부서지지 않음, 최소 4개). 부품끼리 칸을 침범하지 않게, 모습도 칸 안에. 블록은 없고 벽으로.
- 정비는 클래시 오브 클랜 같은 배치도(5×5 정도에서 시작)에서 칸을 골라 능력치를 보고 강화한다. 최대한 간단하고 편하게.
- 부스터는 강화되지 않는다.
- 글씨는 가까이 갔을 때만 최소한으로.
- 무한 모드. 죽으면 처음부터 다시 시작.
- 레벨업 선택창 없음(강화는 자동). 보호 시간 없음(상시 공격 가능). 레벨업은 빠르지 않게.
- 돌진 피해는 무게 기준 이상일 때만. 그 기준은 높게.
- 몬스터는 유저를 따라다니지 않는다. 일반몹 + 중간몹·보스 꾸러미. 던전 없음.
- 정비는 어디서나. 안전구역은 포탈 없이 키(T)로 이동: 일정 시간 유저와 공격을 주고받지 않았을 때만, 이동 동작 3초.
- 안전구역은 별도 공간이고 블록 아바타로 걷는다. 상점 이용.
- 체력 낮은 부품은 빨갛게 깜박임. 기지 전체 파괴율은 막대로만. 선원실은 안 맞으면 서서히 회복.
- 본체 증가 칸은 레벨이 오를수록 줄어 최소 1칸. 이동 속도·사거리는 저레벨이 좋고 고레벨이 나쁘게. 저레벨이 살 만해야 한다.
- 로블록스식 3인칭 시점, 앞뒤가 함께 보이게, 멀리까지 보이게. 커서는 회전만, 거리·높이는 스크롤.
- 클릭한 대상만 공격. 맵은 양쪽 끝이 이어짐. AI 19명, 수준 높게.
- 근거리 무기는 없다(삭제 요청). 기본 무기는 공격력·공격속도·탄막·범위 가운데 하나에 특화.
- 강화는 직접 고른 재료로만(자동 강화 금지, 같은 무기 여러 개 장착 가능). 속성 조합마다 모습이 다르고, 등급이 오를수록 확률은 낮아지고 모습·크기·차지하는 칸은 커지게.
- 화면에 맵·정비 버튼·보스 시간·왼쪽 위 체력 표시를 두지 않는다. 돈·전투력은 아이콘으로 간소하게.
- 휴대폰 방향패드는 오른쪽에 고정, 스킬·아이템은 왼쪽. 아이템은 버튼 하나를 누른 뒤 작은 창에서 고른다. 필살기·돌진은 단 부품마다 고유 스킬.
- 상자는 기지 강화 / 1회용 두 종류가 비슷하게 나옴.
- 부품은 다양하게.
- 휴대폰: 앱의 상단 줄에 화면이 잘리지 않게, 이동과 시점 전환이 불편하지 않게.
- 휴대폰에서 메뉴줄 없이 화면을 꽉 채워 할 수 있게(전체 화면 버튼, 홈 화면 앱).
- 사용자는 **안드로이드** 휴대폰의 Chrome 에서 바다 3D판 페이지로 해 본다.
- 테스트용 설정(혼자 하기): 무기·아이템 자유롭게 얻기, 상대 수와 움직임(정지·행동) 고르기.
- 사거리는 테두리 없이 나는 옅은 하얀색, 적은 모두 옅은 빨간색으로 칠하고, 사거리는 너무 길지 않게.
- 배끼리 겹치지 않게. 레벨이 하나 오를 때마다 배 전체가 조금씩 커지게.
- 낮은 단계 던전(꾸러미)은 전투력이 높은 사람이 풀지 못하게.
- 무기·발사·폭발 연출은 최대한 고품질로. 떨어진 아이템은 눈에 잘 띄게.
- 무게가 기준보다 가벼울수록 빠르게. 돌진은 게이지 방식이고 가벼울수록 많이 쓸 수 있게.
- 상점 대기 시간은 낮은 레벨은 없고 레벨이 오를수록 길게, 최대도 너무 길지 않게.
- 바다 3D판: 물은 실제로 출렁이고 흐르게, 배는 물에 떠서 움직이게, 본체는 배 모양이고 그 갑판 위에 부품을 배치, 레벨에 따라 배의 크기와 모양이 위엄 있게 커지게.

## 5. 작업 방식 (사용자 지정)
1. 고치기 전에 요청을 이해한 대로 요약하고, 현재 버전 → 목표 버전을 말한다.
2. **바꾼 파일마다** 맨 위 `VERSION: vX.Y.Z — 날짜 — 설명` 갱신. `data.js` 의 `VERSION`, `package.json`, `package-lock.json`(2곳)도 함께. CSS·HTML 주석은 닫는 표시(`*/`, `-->`)를 지우지 않게 주의.
3. `CHANGELOG.md` 맨 위에 버전·날짜·이유·바뀐 함수/모듈·수치의 이전 → 이후를 적는다. 위험도 높은 밸런스 수치 변경은 반드시 따로 밝힌다.
4. 주요 동작은 `log.info('STAGE', {...})` 로 남긴다. 현재 STAGE: INIT, WORLD, COMBAT, PICK, BUILD, ITEM, SHOP, ROOM, NET, SERVER, RENDER. 틱 안의 반복에서 행마다 찍지 않는다.
5. 새 규칙에는 테스트를 추가하고, 신호·전투 규칙을 바꾸면 전후를 비교해 보고한다. 난수는 `Game` 의 시드 난수 `this.R()` 만 쓴다.
6. 끝나면 바꾼 함수/줄을 짚어 알리고, 확인하지 못한 것은 확인하지 못했다고 말한다. 요청이 오류나 불공정(미래 정보 사용 등)을 만들면 구현 전에 알린다.
7. 테스트를 건너뛰라는 요청이 있으면 그 작업에서는 따른다.

## 6. 주의할 코드 규칙
- 맵은 토러스다. 필드 좌표 차이는 **반드시 `wd(a - b)`** 로 계산한다(거리·각도·카메라·AI 모두). 위치는 `wall()` 에서 표준 범위로 접는다.
- 화면은 `render.js` 의 `unwrap` 이 받은 좌표를 내 기지에서 가까운 쪽으로 옮긴다. 스냅샷에 새 좌표 필드를 추가하면 `unwrap` 에도 추가한다.
- 안전구역은 `zone = SAFE`, `LOUNGE.cx` 만큼 떨어진 별도 공간이다. 필드 로직은 `!p.zone` / `!p.foot` 을 확인한다.
- `shared/` 는 브라우저(솔로)와 서버가 같이 쓴다. Node 전용 코드를 넣지 않는다.
- 부품 수치를 바꾸면 `bot.js`(무기 선택), `ui.js`(설명), `models.js`(모델), `build.js`(자동 장착), `sea/theme.js`(바다 이름)·`sea/models3d.js`(바다 3D 모델)·`sea/art.js`(2D 그림)도 확인한다. 새 무기는 `PARTS` + `fireOne` + `PART_MODEL` + `shot` 효과(3D `render.js`, 2D `view2d.js`)가 필요하다.
- 테스트에서는 몬스터를 고정(`spd: 0` 등)하고 다른 유저를 멀리 둔다. 무작위 배회 때문에 흔들린 적이 있다.

- 부품은 y=1 한 층, 바퀴는 y=-1 에만 있다. 선원실과 4등급부터의 무기는 여러 칸을 차지한다. 칸으로 부품을 찾을 때는 `parts.get(key())` 대신 `partAt`, 차지한 칸은 `footOf`, 가운데는 `midOf`. 부품을 놓거나 옮길 때는 등급(`lv`)과 자기 자신(`skip`)을 `whyNot`·`autoSpot` 에 넘긴다. 재료 속성 `mx` 는 `mixOf` 를 거친다.
- 새 모델은 차지한 칸 안에 들어가야 한다(`test/rules91.test.js` 가 확인). 싸우는 화면에 새 글씨를 더하지 않는다. 필요하면 `NEAR_TXT` 거리 안에서만.
- 화면 품질 단계는 `render.js` 의 `QUALITY`. 바다 3D판은 `hull`·`flag`·`fit`·`spot`·`trim`·`bob`·`waveGLSL`·`floatAt`·`sway`·`wake`·`env`·`world`·`lounge` 만 덮어쓰므로, `render.js` 에서 이 이름이나 인자를 바꾸면 `view3d.js` 도 고친다.
- 본체 모양은 두 가지다: 네모(`hull='land'`, 육지판·바다 2D판)와 배(`hull='ship'`, 바다 3D판, `parts.ship`). 칸은 `cellsOf`, 충돌 상자는 `boxOf`, 배치 규칙은 `whyNot` 을 거친다. 배 부품은 규칙의 칸과 보이는 자리가 다를 수 있다(`spot`).
- `water.js` 의 파도 식은 셰이더와 `heightAt` 이 같아야 배가 물에 뜬다. 상수 `W` 만 고친다.
- 선체 외곽선은 `build.js` 의 `hullLines` 하나다. 충돌(`sim.js` `overlap`)과 화면(`ship3d.js`)이 같이 쓴다. 배 좌표 ↔ 맵 좌표는 크기 배율 `p.sz` 가 들어가므로 `world`·`local`·`edge` 를 거친다.
- 자주 부르는 거리 계산은 `Math.hypot` 대신 `hyp`/`Math.sqrt` 를 쓴다(엔진 시간 약 20% 차이).
- 게임 중 버튼은 `press()` 로 터치를 직접 받는다. `click` 은 다른 손가락이 닿아 있으면 생기지 않는다.
- `viewport-fit=cover` 를 다시 넣지 않는다. Claude 앱이 페이지를 상단 줄 밑에 그려 화면이 잘린다. 가장자리 여백은 `--t`·`--b` 를 쓴다.

## 7. 게임 페이지(claude.ai 아티팩트) 갱신
- 주소 https://claude.ai/artifact/7oMPvNzAvQLGyAda74pUzz (slug `370f9d46-5e96-4f48-9e5a-ef516e0ccb77`, 소유자만 볼 수 있음). 솔로 모드만 동작한다.
- 아티팩트 도구가 있으면: `list_files` → `get_artifact` 로 live version 확인 → `publish_files` 에 `base_version`, label `vX.Y.Z`, 바뀐 `public/` 파일만 넘긴다(`as` 는 `public/` 기준 상대 경로, 예 `js/main.js`). 사용자에게는 "게시"가 아니라 "업데이트"라고 말한다.
- 도구가 없거나 권한이 없으면 사용자에게 알리고, 새 페이지를 만들지는 먼저 묻는다.
- 바다 3D판은 별도 페이지다: https://claude.ai/artifact/9xRxwoWWEdJVqGAUbLe1FZ (slug `488666ce-a58b-4c47-b5c2-5959f90d30c4`, v9.1.0). 첫 파일 `index.html` 은 `public/sea/index.html` 에서 경로만 바꾼 것이다: `../style.css` → `style.css`, `sea.css` → `sea/sea.css`, `boot.js` → `sea/boot.js`, 2D·육지판 링크 제거, `홈 화면 앱` 주석과 그 다음 줄(manifest·아이콘·메타) 제거, `<title>` 뒤에 `claude:search` 메타 추가. `sea/index.html`·`sea/view2d.js`·`sea/art.js` 는 넣지 않는다. 나머지는 `public/` 그대로. `node tools/page.mjs <새 폴더>` 가 이 폴더를 만든다. 올리기 전 그 폴더를 정적 서버로 열어 오류를 확인하고, 바뀐 파일만 넘긴다. 마지막으로 올린 버전 id 는 `1798697635-7858`.
- 페이지는 외부 호스트를 못 부르므로 자원은 모두 상대 경로. `alert`/`confirm` 금지.

## 8. 남은 일과 알려진 점
- 2026-12-31 까지 받은 요청은 모두 구현했다. 진행 중이던 작업은 없다.
- **실제 휴대폰에서 확인하지 못한 것**: 상단 줄 잘림, 전체 화면, 오른쪽 고정 패드와 왼쪽 버튼 배치, 프레임. 사용자의 반응을 듣고 고친다.
- v9.1.0 밸런스는 AI 3분 × 시드 3개로 봤다(CHANGELOG). 긴 판에서 다시 재야 한다. 특히 볼 것: 무작위 무기 3개의 운 차이, 시작 전투력 약 75 와 1단계 제한(중간몹 300), 10등급 무기의 세기, 전투력 격차.
- 엔진 시간: v9.1.0 약 5.2~5.5ms/틱(4개를 함께 돌린 3분 측정, 같은 조건의 v9.0.0 은 약 4.9ms).
- 육지판에는 근거리 삭제, 속성 무기, 새 화면 배치가 똑같이 적용되지만 확인은 PC 화면 위주로 했다.
- GitHub Pages(홈 화면 앱용)는 사용자가 저장소 설정에서 켜야 한다. 켰는지는 확인하지 못했다. 방법은 README 의 "화면 꽉 채우기"와 v8.4.0 기록을 본다. 켜면 주소를 아는 누구나 할 수 있다.
- 육지판 게임 페이지(slug `370f9d46…`)에는 2026-12-30 기준 다른 브랜치(`claude/confident-hypatia-m3psjh`)의 v8.0.0 이 올라가 있고 `sea/` 가 없다. 이 브랜치로 덮어쓰면 그 결과가 사라지므로 먼저 사용자에게 묻는다.
- v4.0.0 때 받은 요구 목록이 2번부터 시작해 **1번 항목은 받은 적이 없다**.
