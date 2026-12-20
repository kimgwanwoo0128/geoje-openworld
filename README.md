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
