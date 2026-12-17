<p align="center"><img src="rhwp-studio/public/moageul.svg" width="96" alt="모아글 아이콘"></p>

# 모아글

**한글이 없어도 HWP 문서를 — 설치 없이 브라우저에서 열고, 고치고, HWP로 저장합니다.**

맥이나 한글이 깔려 있지 않은 PC에서 HWP·HWPX 파일을 열어 고치고, 새 문서를 만들어 HWP로 저장합니다. 보고서·회의록·공문 서식, 받은 문서 요약, 기기 안 AI 초안도 있습니다. 파싱·편집·저장·AI 작성이 모두 브라우저 안에서 일어나며 서버로 문서를 보내지 않습니다. [rhwp](https://github.com/edwardkim/rhwp) 기반, MIT 라이선스.

당장 HWP 문서를 써야 하는데 쓸 도구가 없어서 만들었습니다.

**[바로 쓰기 → moonyth.app/tools/moageul](https://moonyth.app/tools/moageul)** · 설치·가입 없음 · Chrome·Edge 데스크톱 권장 · 원하면 앱으로 설치해 오프라인·.hwp 파일 연결까지

**한국어** · [English](README.en.md)

![받은 공문을 열어 요청 사항과 기한을 찾고, 회신 공문을 새 문서로 여는 과정](docs/demo.gif)

*받은 공문 열기 → 요청 사항·제출 기한 찾기 → 회신 초안 → 새 문서. 데모는 WebGPU 없이 기본 회신 서식으로 진행했고, 연습용 가상 공문을 썼습니다.*

## 무엇을 하나요

| 기능 | 하는 일 |
|---|---|
| 열기·편집·저장 | HWP/HWPX 열기, 글자·문단·표·그림 편집, HWP/HWPX 사본 저장. 저장 전에 사본을 다시 열어 본문·개체·쪽 배치를 비교합니다 |
| 새 문서·실무 서식 | 빈 문서나 업무 보고서·회의록·행사 계획서·협조 공문 서식으로 바로 시작. 스타일, 공문식 자동 번호, 미리보기 있는 찾아 바꾸기 |
| 받은 문서 요약 | 최대 300쪽에서 요청 사항·제출 기한·제출 서류 후보를 원문 쪽 번호와 함께 보여 줍니다 |
| AI 초안 | 보고서·회의록·공문 초안을 기기 안의 모델(Qwen3-1.7B, WebGPU)로 씁니다. 첫 실행에 약 1GB를 내려받습니다 |
| 공문 회신 초안 | 받은 공문에서 제목·시행 정보·요청 사항을 찾아 회신 작성을 시작합니다. 자동 발송은 없습니다 |
| 공문 교정 | 선택한 문단의 표현을 고칠 제안과 이유를 보여 주고, 고른 항목만 적용합니다 |
| 탐색·누름틀 | 쪽·제목·책갈피 이동, 빈 누름틀만 골라 보기 |
| 앱 설치(PWA) | Chrome·Edge에서 앱으로 설치하면 인터넷 없이 열리고, .hwp·.hwpx 파일을 앱으로 바로 엽니다 |

자세한 사용법은 [docs/usage.md](docs/usage.md), 되는 것과 안 되는 것은 [docs/supported-features.md](docs/supported-features.md), 다음 계획은 [docs/roadmap.md](docs/roadmap.md)에 있습니다.

## rhwp와의 관계

모아글은 [rhwp](https://github.com/edwardkim/rhwp)(Edward Kim, MIT) v0.9.2의 엔진과 Studio 편집기 위에 문서 작성·실무 기능을 더한 배포판입니다. 문서 엔진에는 [engine/rhwp-0.9.2.patch](engine/rhwp-0.9.2.patch)의 수정 사항을 적용했고, 버그 수정은 원 저장소에 기여할 계획입니다. HWP 뷰어·편집기 자체나 브라우저 확장, VS Code 확장이 필요하면 rhwp를 먼저 보세요.

## 내 컴퓨터에서 실행

Node.js 22 이상이 필요합니다.

```sh
git clone https://github.com/Jaden-CHI/moageul.git
cd moageul
npm run setup   # 엔진(WASM)을 GitHub Releases에서 받아 SHA-256 확인 + 의존성 설치
npm run build
npm start       # http://127.0.0.1:7810
```

macOS에서는 `node scripts/launch.mjs`가 서버를 켜고 브라우저를 엽니다. 서버는 127.0.0.1에만 바인딩하며 GET/HEAD만 처리합니다. 개발 서버는 `npm run dev`입니다.

엔진을 직접 빌드하려면 Rust(wasm32 타깃)와 wasm-bindgen 0.2.127을 설치하고 `scripts/build-engine.sh`를 실행하세요. rhwp를 고정 커밋으로 받아 패치를 적용합니다.

## 지원 범위와 한계 (0.2.0)

- HWP/HWPX 열기, 새 문서, 텍스트 편집, 기존 서식·표 편집 도구, HWP/HWPX 사본 다운로드.
- 입력 파일 100MB 상한. 이 수치가 모든 100MB 문서의 성능을 보장하지는 않습니다.
- 암호 문서의 저장은 차단합니다. 암호가 의도치 않게 제거된 사본을 만들지 않습니다.
- 외부 AI·hwpctrl 플러그인·외부 웹폰트·URL로 문서 자동 열기를 비활성화했습니다. 정적 서버는 127.0.0.1에만 바인딩하고 GET/HEAD만 처리합니다. 편집기 페이지는 외부 연결을 차단합니다. 초안·회신·요약 전용 작업 스레드에서만 Hugging Face와 해당 CDN의 모델 파일 다운로드를 허용합니다. 생성 중에는 입력을 외부로 보내지 않습니다.
- 복잡한 공공기관 양식, 중첩 표, 수식, 개체, 글꼴, 인쇄 레이아웃의 한컴 한글과의 완전한 호환성은 보장하지 않습니다. 손실 보고가 0건이어도 외형까지 동일하다는 뜻은 아닙니다.
- 실제 macOS 두벌식의 기본 조합·공백·줄바꿈·조합 중 삭제와 HWP/HWPX 저장 보존을 일부 확인했습니다. Windows IME는 미검증입니다. 한컴 한글에서는 예제 저장본 1개와 공개 공문 1개의 원본·HWPX 저장본을 읽기 전용으로 확인했습니다. 전체 문서의 서식 호환 검증은 별도로 필요합니다. 좁은 화면에서 상단 제어는 사용할 수 있지만 문서 본문은 고정 지면이므로 확대/축소 또는 가로 이동이 필요합니다.

## 검증

```sh
npm test          # 저장 실패·취소·변경 경합
npm start         # 별도 터미널에서 유지
npm run test:e2e  # 실제 빌드에서 열기·수정·다운로드·재열기
npm run test:pwa  # 앱 설치 조건, 서비스 워커, 서버를 끈 뒤 시작 (서버를 직접 띄우고 끕니다)
```

브라우저 테스트는 `CHROME_PATH`로 Chrome 위치를 지정할 수 있습니다. 공공기관 공개 문서 56개로 한 호환성 검사는 `npm run corpus:fetch` 후 `npm run test:corpus`로 재현합니다. 단계별 검증 기록은 [docs/reports/](docs/reports/)에 있습니다. 데모 GIF는 `scripts/make-demo.mjs`와 `scripts/make-demo-gif.sh`로 다시 만듭니다.

## 폴더 구조

- `rhwp-studio/` — 편집기(TypeScript·Vite). 모아글 고유 화면과 기능은 `rhwp-studio/src/personal/`
- `engine/` — rhwp 엔진 패치와 엔진 배포본 정보(`engine.json`)
- `scripts/` — 로컬 서버, 실행기, 엔진 내려받기·빌드, 고지 생성, 웹 패키지
- `assets/fonts/` — 재배포 가능한 글꼴 40개와 라이선스
- `tests/` — 저장·편집·서식·AI·호환성 시험
- `docs/` — 사용법, 지원 범위, 검증 보고서

## 라이선스

MIT. rhwp의 저작권 고지를 함께 유지합니다. 글꼴(OFL 등), AI 모델(Apache-2.0)과 그 밖의 구성 요소는 각자의 라이선스를 따릅니다. [NOTICE.md](NOTICE.md) · [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)

본 제품은 한컴의 HWP 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다. [한컴 공개 규격과 사용 조건](https://www.hancom.com/support/downloadCenter/hwpOwpml) · 모아글은 한글과컴퓨터와 관계가 없는 독립 프로젝트입니다.

---

Made by [Lunafrost](https://moonyth.app) · 같은 계열의 문서 도구: [도큐봄](https://docubom.com) · [Lunafrost AI 도구 모음](https://moonyth.app/tools)
