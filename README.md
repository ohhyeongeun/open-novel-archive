# 오현근 오픈소스 웹소설 서재 (Open Novel Archive)

문피아 등 폐쇄형 플랫폼 대신, **누구나 로그인·결제 없이 자유롭게 읽고 공유할 수 있는 오픈소스 웹소설 아카이브 및 정적 리더**입니다.

- **작가**: 오현근 (Hyeon-Geun Oh · [@ohhyeongeun](https://github.com/ohhyeongeun))
- **웹 리더 코드 라이선스**: **MIT License** (`LICENSE`)
- **소설 본문·설정집 라이선스**: **CC-BY-4.0** (`LICENSE-CONTENT`)
- **AI 협업 집필 고지**: [`AI-DISCLOSURE.md`](AI-DISCLOSURE.md)

## 수록 작품 (8개 시리즈/컬렉션 · 총 515편 · 약 278만 자 · 100% 본문 수록)

> **현재 JSON 업로드 현황**: 카탈로그의 **515편 전편(100%)**이 본문 JSON(`data/episodes/`, `embedded: true`)으로 업로드되어 바로 열람할 수 있습니다. (웹 리더에서 `**굵게**`, `*기울임*`, `* * *`/`___` 장면 구분선, `> 인용`, 목록, `` `코드` `` 마크다운 문법을 XSS-safe DOM 렌더링으로 지원합니다.)

| 시리즈 / 컬렉션 | 상태 / 범위 | 수록 회차 |
| :--- | :--- | :--- |
| **한반도 변동기록** | 연재중 (통합·리부트) | 프롤로그 + 1화 ~ 7화 **전편 (8편)** (`data/episodes/hanbando/`) |
| **좌천된 국정원 분석관이 대체역사로 출근함** | 완결 (본편 250화 + 외전 50화) | 1화 ~ 300화 **전편 (300편)** (`data/episodes/jwachon/`) |
| **이토의 아들 - 제국의 장부** | 완결 (200화) | 1화 ~ 200화 **전편 (200편)** (`data/episodes/ito/`) |
| **마법에는 이유가 있어야 한다** | 1편 완결 (하드판타지·과학 마법, AI 협업 단편) | 단편 완결 (`data/episodes/magic-physics/001.json`) |
| **단편·파일럿 컬렉션 (문피아 기획작)** | 3편 완결 (헌터·힐링·아포칼립스, AI 협업 단편) | 단편 1~3 완결 (`data/episodes/munpia-shorts/001~003.json`) |
| **오리온 팔 단편 컬렉션** | 1편 완결 (하드 SF·크리스마스) | `실버벨의 크리스마스` (`data/episodes/orions-arm-shorts/001.json`) |
| **단편 문학선** | 1편 완결 (현대 단편소설) | `소금꽃 피는 쇠` (`data/episodes/literary-shorts/001.json`) |
| **초기 습작 노트** | 2022 Drive 초안 | `글로벌 엘리트가 되었다` (`data/episodes/early-drafts/001.json`) |

### 설정집·기획서·제외 항목 안내
- **한반도 변동기록 통합 설정집 v1.2** 핵심 요약: [`docs/worldbuilding.md`](docs/worldbuilding.md), [`data/worldlines.json`](data/worldlines.json)
- **좌천된 국정원 분석관이 대체역사로 출근함 외전 회차 구성 (251~300화)**: [`docs/jwachon-ext-outline-251-300.md`](docs/jwachon-ext-outline-251-300.md)
- 기타 확인된 기획 초안: `전문직의 신 (작품 기획서)`
- **저작권·프라이버시 제외 항목**:
  - `Yosef Okada Journal entry` (Google Drive 공유 시트): 제3자 소유의 EVE Online(CCP Games) 공식 로어 번역 자료이므로 저작권 보호를 위해 제외했습니다.
  - `신이 되는 법` (제3자 저작 비문학 에세이): 외부 저자 저작물이므로 저작권 보호를 위해 공개 저장소에서 제외했습니다.
  - 책 스캔 OCR 텍스트, 팬픽·지인 대본, 개인 메모, 자격증명, 연락처·주소 포함 문서, 스크린샷, 수업 자료 등 비공개 파일은 모두 제외했습니다.

## GitHub Pages 활성화 방법 (1단계)

이 저장소는 별도의 GitHub Actions 워크플로우 없이 **`main` 브랜치 루트(`/`)**에서 바로 GitHub Pages로 배포되도록 구성되어 있습니다.

1. 저장소 **Settings → Pages** 이동
2. **Build and deployment → Source**를 `Deploy from a branch`로 선택
3. **Branch**를 `main` / `/ (root)`로 지정하고 **Save** 클릭
4. 배포 완료 주소: `https://ohhyeongeun.github.io/open-novel-archive/`

## 내 컴퓨터(로컬 PC)에 있는 나머지 원고 추가하기

Google Drive에 미동기화된 로컬 원고(예: **`이토의 아들 - 제국의 장부` 1~101화**, **`좌천된 국정원 분석관이 대체역사로 출근함` 나머지 회차**, 기타 공개 희망 단편 등)는 아래 스크립트로 손쉽게 JSON 인덱스로 변환해 추가할 수 있습니다.

```bash
python3 scripts/build_catalog.py \
  --series ito \
  --input "/내_PC의_원고_폴더/이토의_아들" \
  --out data
```

> **주의**: 개인정보, 자격증명, 사적 메모, 스크린샷, 수업 자료 등 공개에 적합하지 않은 파일은 업로드 전에 제외해 주세요.
