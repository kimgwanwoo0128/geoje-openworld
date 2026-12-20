# OKPO / 옥포 산책

거제시 옥포동의 실제 공개 공간정보를 이용한 모바일 중심 보행형 3D 오픈월드 프로토타입입니다.
게임의 모델과 화면은 독자적으로 제작한 저해상도 스타일이며, 상용 게임의 리소스를 사용하지 않습니다.

## 실행
정적 웹 서버에서 저장소 루트를 제공하면 됩니다. 로컬 PC 예시: `python -m http.server 8000` 후 브라우저에서 http://localhost:8000.
GitHub Pages가 활성화된 경우 Pages URL로 접속합니다. iPad Safari 터치 조작을 지원합니다.

- 왼쪽 조이스틱 / WASD: 보행 이동 (차량에서는 W/S 가속·후진, A/D 조향)
- 화면 드래그 / 방향키: 카메라 회전 (이동과 분리)
- 자동차 / E: 주변 도로에서 승차·하차
- 달리기 / Shift: 보행 속도 변경
- Space / 점프 버튼: 보행 중 점프 (공중에서 연속 점프 불가)
- 정지 / Space: 차량 속도 초기화
- 시점 / V: 3인칭과 1인칭 전환
- 메뉴: 화질, 감도, 위치 초기화
- 미니맵: 현재 위치와 주변 실제 도로

## 현재 데이터
- 지도 범위: 남 34.8805°, 서 128.6735°, 북 34.9095°, 동 128.7105° (사용자가 표시한 범위를 포함하도록 잡은 근사 직사각형).
- 도로 및 건물 윤곽은 OpenStreetMap API에서 받아 정리해 저장한 데이터입니다.
- 지형은 Mapzen / AWS Terrain Tiles의 Terrarium 표고를 128×128 격자로 샘플링했습니다.
- 실제 건물 높이 태그가 없는 경우 용도별 기본 높이로 추정합니다.
- 건물 외관/간판, 실내, 계단·교량·터널의 실제 입체 구조는 미구현입니다.
- 해안선은 OSM 해안선과 DEM을 이용한 격자 근사입니다. 고도 및 면처리 해상도에는 제한이 있습니다.

## 데이터 라이선스
- `data/okpo-*.json`: © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Attribution and license](https://www.openstreetmap.org/copyright).
- `data/terrain.json`: Mapzen / AWS Terrain Tiles, [source](https://registry.opendata.aws/terrain-tiles/), [data attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- 지도 생성 스크립트: `fetch_map.py`, `fetch_terrain.py`. 지형 생성에는 Python Pillow가 필요합니다.

## 추가 예정
주요 건물 외관 개선, 입구와 실내 모델, 충돌 처리 개선, 실제 도로 시설물, 구역 스트리밍 및 성능 최적화. 차량은 간단한 주행 모드로 구현되어 있으며 교통 AI와 사실적인 차량 물리는 추후 확장합니다.

## v0.3 지역 식별 개선
- 최고 차량 속도 100 km/h.
- OSM 공공 지명과 도로명, 아파트 단지명을 화면 및 미니맵에 표시합니다. 지명 버튼으로 끌 수 있습니다.
- 건물 용도별 외관, 실제 이름을 사용한 단순 간판, 산지 수목과 도로 조명은 절차적으로 생성한 근사 모델입니다. 간판의 정확한 디자인·외벽 위치, 가로등 및 수목 위치를 실측한 것은 아닙니다.
- 옥포로19길 OSM 보행로 구간에 옥포국제시장의 아치형 지붕을 근사 구현했습니다. 참고: 거제시 관광문화 (https://www.geoje.go.kr/user/smarttour/view.geoje?basicSid=361&menuCd=).
- 추가 OSM 공개 POI 파일: `data/landmarks.json` (ODbL). 생성: `fetch_landmarks.py`.

## v0.4 추가 건물 및 점프
- Overture Maps Buildings 2026-12-16.0의 영역 추출에서 기존 OSM에 겹치는 윤곽을 제거해 179개를 추가했습니다. 총 2,453개 윤곽(기존 2,274 + 추가 179)이며 실제 전수조사 결과가 아닙니다. 누락, 중복판정 오류, 타일 경계 단순화, 높이 추정의 한계가 있습니다.
- 원 데이터: [Overture Maps Foundation Buildings](https://docs.overturemaps.org/attribution/), ODbL 1.0. Overture Buildings 출처에는 © OpenStreetMap contributors, Esri Community Maps contributors, Microsoft Global ML Building Footprints, Google Open Buildings, USGS 3D Elevation Program, Qian Shi et al. East Asian Countries building data (doi:10.5281/zenodo.8174931), IGN BTN 2024 및 City of Vancouver가 포함됩니다. 상세 출처와 라이선스는 위 문서를 참고하세요.
- `data/extra-buildings.json`은 별도 ODbL 영역 추출이며 `fetch_extra_buildings.py`로 재생성할 수 있습니다. 런타임은 외부 벡터 타일 서비스를 호출하지 않습니다.
- 점프 높이는 약 1.18m의 게임용 설정입니다. 건물 점프 통과 및 지붕 위 착지는 아직 지원하지 않습니다.

### v0.5 — 8개 구역 중간 점검
- 옥포중앙로, 국제시장, 옥포로, 옥포대첩로, 국산1길, 성산로, 진목로 등 사용자 제공 사진을 참고한 41개 건물 외장 모델과 도로 표시.
- 사진은 배포 파일에 포함하지 않았으며, 건물 외형·간판은 사진에 보이는 특징을 바탕으로 제작한 독립적인 저폴리 근사 모델입니다. 정확한 현황 측량 자료는 아닙니다.
- 시작 화면과 설정에 구역 선택 및 이동 기능을 추가했습니다. 건물 내부 미구현.

### v0.6 — 건물/그래픽 재작업
- 5·6·7번 구역 대표 건물은 입체 곡면 유리, 돌출 외벽, 창틀, 간판, 차양 등 개별 방식으로 재설계했습니다. 원본 사진을 배포하지 않습니다.
- 벽돌 및 타일, 유리 반사, 도로 및 보도 표면, 건물 방향광과 지면 그림자 개선.
- 반도유보라 4개 동(최고 20층)을 추가하고 9번 구역으로 설정했습니다. 단지 배치는 공공 위치 및 규모를 바탕으로 한 근사치이며 정확한 동별 실측 형상은 아닙니다.
- 가시 구역 메시 분할 및 해상도 설정 개선. 나머지 구역의 세부 형상은 추후 작업 예정.
