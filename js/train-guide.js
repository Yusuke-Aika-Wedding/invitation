/* Venue train guide — checked 2026-11-29 (JST), intended visit 2027-03-21.
 * Sources below are the maintenance register. Recheck before the wedding:
 * platform assignments, construction, formations and escalator direction can change.
 * Official maps establish gates/platforms; JR car positions are from a separately
 * credited photographic field survey, NOT an official railway recommendation.
 * Missing/conflicting positions are deliberately null, never inferred from a map's scale.
 */
(() => {
  'use strict';
  const sources = {
    hotel: ['ホテル公式・徒歩時間', 'https://www.kimptonshinjuku.com/jp/hotel-faq/'],
    jr: ['JR東日本・新宿駅構内図', 'https://www.jreast.co.jp/estation/stations/866.html'],
    jrGates: ['JR東日本・改札口情報', 'https://www.jreast.co.jp/estation/station/info.aspx?StationCD=866'],
    jrWorks: ['JR東日本・地下通路工事', 'https://www.jreast.co.jp/info/2025/20251125_to01.pdf'],
    yamanote: ['乗車位置の調査資料（非公式・写真付き）', 'https://wadattsu261.com/content/shinjuku-yamanote-chuoslowhome-info/'],
    saikyo: ['乗車位置の調査資料（非公式・写真付き）', 'https://wadattsu261.com/content/shinjuku-saikyohome-info/'],
    shonan: ['乗車位置の調査資料（非公式・写真付き）', 'https://wadattsu261.com/content/shinjuku-shonanshinjukuline-info/'],
    chuo: ['乗車位置の調査資料（非公式・写真付き）', 'https://wadattsu261.com/content/shinjuku-chuohome-info/'],
    odakyu: ['小田急電鉄・ホーム図', 'https://www.odakyu.jp/station/shinjuku/homeview/'],
    keio: ['京王電鉄・新宿駅構内図', 'https://www.keio.co.jp/global/routes/stations/shinjuku/'],
    metro: ['東京メトロ・新宿駅構内図', 'https://www.tokyometro.jp/station/shinjuku/yardmap/index_print.html'],
    metroPosition: ['東京メトロ・のりかえ出口案内', 'https://www.tokyometro.jp/station/line_marunouchi/position.html'],
    toei: ['東京都交通局・新宿駅', 'https://www.kotsu.metro.tokyo.jp/subway/stations/shinjuku.html'],
    tocho: ['東京都交通局・都庁前駅', 'https://www.kotsu.metro.tokyo.jp/subway/stations/tochomae.html']
  };
  /* Audit notes:
   * Hotel FAQ explicitly says South Exit / Koshu-kaido gate 12 min, A4 8 min.
   * Odakyu 001h.jpg, 001h-GSE.jpg, 001h-MSE.jpg, 001h-EXE.jpg under
   * https://www.odakyu.jp/station/data/o5oaa10000000k1h-img/ were visually read.
   * General ground 10-car: car 4; underground 10-car: cars 3/6,
   * underground 8-car: cars 1/4. GSE: car 1; MSE/EXE 10-car: car 4.
   * Short MSE/EXE consists do not align with the same stair; not recommended here.
   * Odakyu announces IC-only central underground JR transfer gate in March 2027;
   * this guide uses the public South gate and does not use that transfer gate.
   * Metro position images could not be retrieved; do not claim verified car numbers.
   * Oedo third-party guides conflict on cars at tracks 3/4; omit all car recommendations.
   * A4 closure notice sub_i_2025121912335_h_01.pdf applies ONLY to 2026-01-17.
   * Keio older terminal PDF dated 2020 is not used for current car recommendations.
   * JR limited-express arrival tracks/consists vary; no universal car recommendation.
   */
  const checked = '2026年11月29日';
  const range = count => Array.from({ length: count }, (_, i) => i + 1);
  // Cars are left-to-right in the diagram; arrow is the arrival direction at Shinjuku.
  const formation = (label, count, recommended, direction, access, door = '') => ({
    label, cars: range(count), recommended, direction, access, door
  });
  const south = { station: '新宿駅', gate: '南改札 → 南口', walk: '南口から徒歩約12分',
    path: '南口から甲州街道を西新宿方面へ。ホテルの位置は下のGoogle Mapsでご確認ください。' };
  const viaSouth = { station: '新宿駅', walk: 'JR新宿駅南口を目安に、そこから徒歩約12分',
    path: '改札から南口までの移動時間は別途かかります。甲州街道を西新宿方面へお進みください。' };
  const unknown = 'おすすめの号車・ドア位置は確認できていないため指定していません。ホームの出口案内をご確認ください。';
  const jrRoute = (id, name, survey, directions, note = '') => ({ id, name, ...south,
    sources: ['jr', survey], directions, note,
    evidence: '号車は写真付きの調査資料による目安です。鉄道会社の公式指定ではありません。' });
  const routes = [
    jrRoute('yamanote', 'JR山手線', 'yamanote', [
      { from: '池袋・上野方面から', arrival: '内回り・14番線', formations: [formation('11両編成', 11, [10], 'right', '南改札方面の上り階段・エスカレーター', '10号車4番ドア付近')] },
      { from: '渋谷・品川方面から', arrival: '外回り・15番線', formations: [formation('11両編成', 11, [10], 'left', '南改札方面の上り階段・エスカレーター', '10号車2番ドア付近')] }
    ]),
    jrRoute('saikyo', 'JR埼京線', 'saikyo', [
      { from: '大宮・池袋方面から', arrival: '大崎方面行き／新宿止まり', formations: [
        formation('1番線到着・10両編成', 10, [3], 'right', '南改札方面の上り階段・エスカレーター', '3号車3番ドア付近'),
        formation('2番線到着・10両編成', 10, [2], 'right', '南改札方面の上り階段・エスカレーター', '2号車3番ドア付近')
      ] },
      { from: '大崎・りんかい線・相鉄線方面から', arrival: '3・4番線到着の場合', formations: [formation('10両編成', 10, [2], 'left', '南改札方面の上り階段。エスカレーターは時間帯で向きが変わります。', '2号車1番ドア付近')], note: '新宿止まりは2番線に到着する場合もあります。この場合のおすすめ位置は未確認です。' }
    ], '埼京線と湘南新宿ラインでは、同じホームでも停車位置が異なります。車内の到着番線案内をご確認ください。'),
    jrRoute('shonan', 'JR湘南新宿ライン', 'shonan', [
      { from: '大宮・高崎・宇都宮方面から', arrival: '南行・1番線到着の場合', formations: [
        formation('15両編成', 15, [13], 'left', '南改札方面の上り階段・エスカレーター', '13号車1番ドア付近'),
        formation('10両編成', 10, [8], 'left', '南改札方面の上り階段・エスカレーター', '8号車1番ドア付近')
      ], note: '2番線到着時のおすすめ位置は未確認です。南改札の表示に従ってお進みください。' },
      { from: '横浜・逗子・小田原方面から', arrival: '北行・3・4番線', formations: [
        formation('15両編成', 15, [12], 'right', '南改札方面の上り階段。エスカレーターは時間帯で向きが変わります。', '12号車4番ドア付近'),
        formation('10両編成', 10, [9], 'right', '南改札方面の上り階段。エスカレーターは時間帯で向きが変わります。', '9号車4番ドア付近')
      ] }
    ]),
    jrRoute('chuo', 'JR中央線快速', 'chuo', [
      { from: '立川・八王子・高尾方面から', arrival: '東京方面行き・7・8番線', formations: [formation('12両編成', 12, [6], 'left', '南改札方面の上り階段・エスカレーター', '6号車4番ドア付近')] },
      { from: '東京・御茶ノ水方面から', arrival: '高尾方面行き・11・12番線', formations: [formation('12両編成', 12, [7], 'right', '南改札方面の上りエスカレーター', '7号車1番ドア付近')] }
    ], 'グリーン車（4・5号車）ではなく、普通車の乗車位置をご案内しています。'),
    jrRoute('sobu', 'JR中央・総武線各駅停車', 'yamanote', [
      { from: '三鷹・中野方面から', arrival: '千葉方面行き・13番線', formations: [formation('10両編成', 10, [2], 'left', '南改札方面の上り階段・エスカレーター', '2号車3番ドア付近')] },
      { from: '千葉・秋葉原方面から', arrival: '三鷹方面行き・16番線', formations: [formation('10両編成', 10, [2], 'right', '南改札方面の上り階段・エスカレーター', '2号車3番ドア付近')] }
    ]),
    { id: 'limited', name: 'JR中央本線（特急）', ...south, sources: ['jr'], directions: [
      { from: '松本・甲府・河口湖方面から', arrival: 'あずさ・かいじ・富士回遊', note: '到着番線・列車・編成で便利な位置が異なるため、号車は指定していません。到着後「南改札」方面の階段・エスカレーターをご利用ください。9・10番線以外に到着する列車もあります。' }
    ] },
    { id: 'odakyu', name: '小田急線', ...viaSouth, gate: '小田急南口改札 → 新宿駅南口方面', sources: ['odakyu'], directions: [
      { from: '小田原・藤沢・唐木田方面から', arrival: '一般車', formations: [
        formation('地上ホーム・10両編成', 10, [4], 'right', '「南口」表示の上り階段'),
        formation('地下ホーム・10両編成', 10, [3, 6], 'right', '「南口」表示の上り階段'),
        formation('地下ホーム・8両編成', 8, [1, 4], 'right', '「南口」表示の上り階段')
      ] },
      { from: '箱根湯本・小田原方面などから', arrival: '特急ロマンスカー', formations: [
        formation('GSE・7両編成', 7, [1], 'right', '南口方面の階段・エスカレーター付近'),
        formation('MSE／EXE・10両編成', 10, [4], 'right', '南口方面の階段・エスカレーター付近')
      ], note: 'MSE／EXEの6両・4両などの短い編成は、10両と停車位置が異なります。おすすめ号車は指定せず、降車後に南口の表示をご確認ください。' }
    ], note: '号車は小田急公式ホーム図から読み取れる目安です。ドア番号は指定していません。JR線への連絡改札には入らず、小田急南口改札から外へお進みください。' },
    { id: 'keio', name: '京王線', ...viaSouth, gate: 'ルミネ口改札 → 南口方面', sources: ['keio'], directions: [
      { from: '京王八王子・高尾山口・橋本方面から', arrival: '京王線新宿駅', note: '「ルミネ口」方面の階段をご利用ください。改札の利用時間は公式図で6:30〜22:00です。' }
    ], note: unknown },
    { id: 'keio-new', name: '京王新線', ...viaSouth, gate: '京王新線口改札 → 南口方面', sources: ['keio', 'toei'], directions: [
      { from: '笹塚・幡ヶ谷・初台方面から', arrival: '新線新宿駅・5番線方面', note: '地下ホームから「京王新線口」方面の階段・エスカレーターで改札階へ。改札外の「南口」案内をご確認ください。' }
    ], note: unknown },
    { id: 'marunouchi', name: '東京メトロ丸ノ内線', ...viaSouth, gate: '丸ノ内線の改札 → JR新宿駅南口方面', sources: ['metro', 'metroPosition'], directions: [
      { from: '池袋・東京・銀座方面から', arrival: '荻窪・方南町方面行き・1番線', note: 'ホームから階段・エスカレーターで改札階へ。改札を出て、JR新宿駅南口方面の案内に従ってください。' },
      { from: '荻窪・中野坂上方面から', arrival: '池袋方面行き・2番線', note: 'ホームから改札階へ上がり、改札外の南口方面の案内をご確認ください。' }
    ], note: `${unknown} 丸ノ内線から南口までは駅構内・改札外の移動があります。JRの改札内へ入る必要はありません。` },
    { id: 'shinjuku', name: '都営新宿線', ...viaSouth, gate: '京王新線口改札 → 南口方面', sources: ['toei', 'keio'], directions: [
      { from: '本八幡・市ヶ谷・九段下方面から', arrival: '新宿駅・4番線方面', note: '「京王新線口」方面の階段・エスカレーターで改札階へ。京王線への乗り換えは不要です。改札を出て南口方面へお進みください。' }
    ], note: unknown },
    { id: 'oedo', name: '都営大江戸線', station: '都庁前駅', gate: '改札 → A4出口', walk: 'A4出口から徒歩約8分',
      path: '地上に出てホテルへ。下のGoogle Mapsで徒歩経路をご確認ください。', sources: ['tocho'], directions: [
        { from: '光が丘・練馬方面から', arrival: '都庁前駅で下車', note: '新宿・六本木方面行きで都庁前へ。ホームから改札階へ上がり、A4出口へお進みください。' },
        { from: '六本木・大門方面から', arrival: '都庁前駅で下車', note: '光が丘方面行きで都庁前へ。新宿駅の次の駅です。ホームから改札階へ上がり、A4出口へお進みください。' },
        { from: '飯田橋・新宿西口方面から', arrival: '都庁前行きの終点で下車', note: '新宿西口駅では降りず、都庁前駅へ。到着ホームから改札階へ上がり、A4出口へお進みください。' }
      ], note: unknown }
  ];
  const root = document.getElementById('trainGuide');
  if (!root) return;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const link = key => {
    const node = el('a', '', sources[key][0]);
    node.href = sources[key][1]; node.target = '_blank'; node.rel = 'noopener';
    return node;
  };
  const toggle = document.getElementById('trainGuideToggle');
  const panel = document.getElementById('trainGuidePanel');
  const select = document.getElementById('trainRoute');
  const result = document.getElementById('trainRouteResult');
  const status = document.getElementById('trainRouteStatus');
  routes.forEach(route => {
    const option = el('option', '', route.name); option.value = route.id; select.append(option);
  });
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    panel.setAttribute('aria-hidden', String(!open));
    panel.classList.toggle('is-open', open);
  });
  function diagram(item) {
    const figure = el('figure', 'train-figure');
    figure.append(el('figcaption', '', item.label));
    figure.append(el('p', 'train-recommendation', `おすすめ：${item.recommended.join('・')}号車`));
    const summary = `${item.label}。${item.direction === 'left' ? '左' : '右'}向きに進行。おすすめは${item.recommended.join('・')}号車。`;
    const illustration = el('div', 'train-illustration');
    illustration.setAttribute('role', 'img'); illustration.setAttribute('aria-label', summary);
    const arrow = item.direction === 'left' ? '← 進行方向' : '進行方向 →';
    illustration.append(el('div', `train-direction train-direction-${item.direction}`, arrow));
    const cars = el('div', 'train-cars');
    item.cars.forEach(number => {
      const recommended = item.recommended.includes(number);
      const car = el('span', `train-car${recommended ? ' is-recommended' : ''}`);
      car.append(el('span', 'train-car-number', String(number)), el('span', 'train-car-mark', recommended ? '★' : ''));
      cars.append(car);
    });
    illustration.append(cars);
    figure.append(illustration);
    figure.append(el('p', 'train-diagram-note', '図の番号は号車です。左から右へ、上の段から順に並びます。★がおすすめです。'));
    if (item.door) figure.append(el('p', 'train-door', item.door));
    figure.append(el('p', '', item.access));
    return figure;
  }
  select.addEventListener('change', () => {
    result.replaceChildren();
    const route = routes.find(item => item.id === select.value);
    status.textContent = route ? `${route.name}の案内を表示しました` : '';
    if (!route) return;
    result.append(el('h5', 'train-route-name', route.name));
    const destination = el('div', 'train-destination');
    destination.append(el('strong', '', `${route.station}で下車`), el('p', '', route.gate), el('p', 'train-walk', route.walk));
    result.append(destination);
    route.directions.forEach(direction => {
      const block = el('div', 'train-bound');
      block.append(el('h6', '', `${direction.from}お越しの方`), el('p', 'train-platform', direction.arrival));
      (direction.formations || []).forEach(item => block.append(diagram(item)));
      if (direction.note) block.append(el('p', '', direction.note));
      result.append(block);
    });
    if (route.note) result.append(el('p', 'train-detail-note', route.note));
    result.append(el('p', 'train-detail-note', route.path));
    if (route.evidence) result.append(el('p', 'train-evidence', route.evidence));
    const refs = el('div', 'train-sources');
    route.sources.forEach(key => refs.append(link(key)));
    result.append(refs);
  });
  document.getElementById('trainChecked').textContent = `${checked} 確認`;
})();
