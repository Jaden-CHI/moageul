# NOTICE — 출처와 라이선스

모아글(moageul)은 MIT 라이선스로 배포합니다([LICENSE](LICENSE)). 함께 들어 있는 구성 요소에는 각자의 라이선스가 적용됩니다.

## rhwp

모아글은 [rhwp](https://github.com/edwardkim/rhwp) v0.9.2(커밋 `c5208776a4d6c53eb228ad240a5253f79934eb19`, MIT, Copyright (c) 2025-2026 Edward Kim)를 기반으로 합니다.

- `rhwp-studio/`, `rhwp-shared/`, `npm/`, `src/renderer/`, `assets/`, `vendor/`는 rhwp에서 가져온 파일과 모아글이 고친 파일이 섞여 있습니다. 모아글이 새로 만든 화면과 기능은 주로 `rhwp-studio/src/personal/`에 있습니다.
- 엔진(WASM)은 rhwp v0.9.2에 [engine/rhwp-0.9.2.patch](engine/rhwp-0.9.2.patch)를 적용해 빌드한 것입니다. 빌드본은 GitHub Releases로 배포하며, [scripts/build-engine.sh](scripts/build-engine.sh)로 직접 빌드할 수 있습니다.
- rhwp와 그 의존 구성 요소의 고지는 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)와 엔진 배포본의 `notices/`에 그대로 보존합니다.

## 한컴 HWP 문서 형식

본 제품은 한컴의 HWP 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다. [한컴 공개 규격과 사용 조건](https://www.hancom.com/support/downloadCenter/hwpOwpml)

모아글은 한글과컴퓨터와 관계가 없는 독립 프로젝트입니다. "한글", "HWP"는 해당 권리자의 상표입니다. 이 고지는 특허 사용 허락이나 공식 제휴를 뜻하지 않습니다.

## 글꼴

`assets/fonts/`의 글꼴 파일 40개는 SIL Open Font License 1.1(38개)과 GUST Font License·LPPL 계열(수식용 2개)입니다. 글꼴별 출처·대체 대상은 [assets/fonts/FONTS.md](assets/fonts/FONTS.md), 라이선스 원문은 [assets/fonts/licenses/](assets/fonts/licenses/)에 있습니다. 글꼴은 MIT로 재허가하지 않으며, OFL의 예약 글꼴 이름(Reserved Font Name) 조건을 따릅니다.

주요 글꼴: Pretendard, Noto Sans KR·Noto Serif KR, 나눔고딕·나눔명조·나눔고딕코딩, D2Coding, 고운바탕·고운돋움, 카페24 써라운드·슈퍼매직, 해피니스 산스, Latin Modern Math, Noto Sans Math, Noto Sans Symbols 2.

## 기기 내 AI

AI 초안·회신·요약은 사용자의 브라우저 안에서만 실행됩니다. 모델 가중치는 저장소에 넣지 않으며, 처음 사용할 때 Hugging Face에서 내려받습니다.

| 구성 요소 | 라이선스 | 출처 |
|---|---|---|
| WebLLM 0.2.89 | Apache-2.0 | https://github.com/mlc-ai/web-llm |
| Qwen3-1.7B (MLC 4비트 변환본) | Apache-2.0 | https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC |
| `rhwp-studio/src/personal/qwen3-1.7b.wasm` (모델 실행 라이브러리) | Apache-2.0 | https://github.com/mlc-ai/binary-mlc-llm-libs |

## 브랜드

"모아글" 이름과 앱 아이콘(`rhwp-studio/public/moageul.svg`, 여기서 만든 `rhwp-studio/public/icons/`의 PNG, `moageul-editorial.png`)은 Lunafrost Studio의 표시입니다. 코드는 MIT로 자유롭게 쓸 수 있지만, 수정판을 배포할 때는 다른 이름과 아이콘을 사용해 주세요.
