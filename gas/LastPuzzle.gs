/** 公開日時は「公開設定」のDear Guest 結婚式終了日時（日本時間）です */
const PUZZLE_SETTINGS_SHEET = '公開設定';
const THANKS_VISITS_SHEET = '来場感謝サイト訪問記録';
const THANKS_VISIT_HEADERS = ['訪問日時', 'ID', 'ゲスト名', '入力された合言葉', '紐付け方法', '訪問ID', '公開後訪問日時', '使用ヒント数'];

function doGet(e) {
  const params = (e && e.parameter) || {};
  try {
    if (!params.action || params.action === 'status') {
      try {
        const result = getStatus_(params.guestId);
        result.dearGuest = getDearGuestState_(result.guestId);
        recordLoginServer_(params, 'success', '');
        return output_(result, params.callback);
      } catch (error) {
        recordLoginServer_(params, 'failure', error.message || String(error));
        throw error;
      }
    }
    if (params.action === 'publicInfo') {
      const { start, end } = getWeddingSchedule_();
      const now = new Date();
      return output_({ ok: true, startAt: start ? start.toISOString() : '', phase: dearGuestPhase_(now, start, end), serverTime: now.toISOString() }, params.callback);
    }
    if (params.action === 'recordLogin') return output_(recordLoginClient_(params), params.callback);
    if (params.action === 'submitUnverified') return output_(submitUnverifiedResponse_(params), params.callback);
    if (params.action === 'puzzleHints') return output_(puzzleHints_(params), params.callback);
    if (params.action === 'lastPuzzle') return output_(getLastPuzzle_(params.guestId), params.callback);
    if (params.action === 'recordThanksVisit') return output_(recordThanksVisit_(params), params.callback);
    return doGetInvitation_(e);
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return output_({ ok: false, error: error.message || String(error) }, params.callback);
  }
}

// 初回のみ実行。既存のゲスト、出欠、投票、メールトリガーは変更しません。
function setupLastPuzzle() {
  assertDedicatedExecutionAccount_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const book = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId);
    if (!book.getSheetByName(PUZZLE_SETTINGS_SHEET)) {
      const sheet = book.insertSheet(PUZZLE_SETTINGS_SHEET);
      sheet.getRange('A1:C3').setValues([
        ['設定項目', '設定値（日本時間）', '説明'],
        ['Dear Guest 結婚式開始日時', new Date(APP_CONFIG.weddingDateIso), 'Dear Guestの切替とCountdownの終了・非表示に使用します'],
        ['Dear Guest 結婚式終了日時', new Date(APP_CONFIG.receptionEndIso), 'Dear Guestの切替 The Last Puzzleと来場感謝サイトの公開に使用します空欄は非公開']
      ]);
      sheet.getRange('B2:B3').setNumberFormat('yyyy/mm/dd hh:mm');
      sheet.getRange('B2:B3').setNote('日本時間編集後は通常30秒以内に反映しますメール送信日時には影響しません');
      sheet.getRange('A1:C1').setBackground('#eeeeee').setFontWeight('bold');
      sheet.setFrozenRows(1);
      sheet.setColumnWidth(1, 245);
      sheet.setColumnWidth(2, 210);
      sheet.setColumnWidth(3, 460);
      sheet.getRange('A2:C3').setWrap(true);
    }
    if (!book.getSheetByName(THANKS_VISITS_SHEET)) {
      const sheet = book.insertSheet(THANKS_VISITS_SHEET);
      sheet.getRange(1, 1, 1, THANKS_VISIT_HEADERS.length).setValues([THANKS_VISIT_HEADERS]).setBackground('#eeeeee').setFontWeight('bold');
      sheet.setFrozenRows(1);
      sheet.setColumnWidths(1, 5, 180);
      sheet.setColumnWidth(5, 260);
      sheet.setColumnWidth(6, 310);
      sheet.getRange('A:A').setNumberFormat('yyyy/mm/dd hh:mm:ss');
      sheet.getRange('B1').setNote('同じタブで直前に認証したIDです本人確認・来場証明ではありません認証履歴がない場合はID入力後に記録します');
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function puzzleReleaseDate_(value) {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const text = String(value || '').trim();
  if (!text) return null;
  if (/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/.test(text)) {
    try { return Utilities.parseDate(text, APP_CONFIG.timeZone, 'yyyy/MM/dd HH:mm'); } catch (_) { return null; }
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const date = new Date(text);
  return isNaN(date.getTime()) ? null : date;
}

function getLastPuzzle_(guestIdRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  const record = guestId ? findGuestRecord_(getMainSheet_(), guestId) : null;
  if (!record) throw new Error('ゲスト情報が見つかりません');
  const { start, end: release } = getWeddingSchedule_();
  const now = new Date();
  const published = Boolean(release && now.getTime() >= release.getTime());
  const response = { ok: true, startAt: start ? start.toISOString() : '', published: published, releaseAt: release ? release.toISOString() : '', serverTime: now.toISOString(), dearGuest: getDearGuestState_(guestId, now), invitationMessage: record.values.invitationMessage || '', goshugiPayCompleted: record.values.goshugiPay === '振込完了', goshugiPayHidden: record.values.goshugiPay === '非表示' };
  response.prediction = isCompleted_(record.values) && normalizeAttendance_(record.values.reception) === '出席'
    ? buildPredictionState_(guestId) : null;
  response.solved = published && response.dearGuest.thanksVisited;
  response.rank = response.dearGuest.puzzleRank;
  response.hintCount = getThanksVisitState_(guestId, release, now).hintCount;
  if (published) {
    response.examples = [
      { name: '白戸祐輔 の場合', code: 'w5w4j9qE → base' },
      { name: '大貫愛佳 の場合', code: 'y3pByDd8 → ball' }
    ];
    response.question = 'では あなたは？';
  }
  return response;
}

function recordThanksVisit_(params) {
  const keyword = String(params.keyword || '').replace(/\s+/g, '').toLowerCase();
  if (['joy', 'love', 'happy'].indexOf(keyword) === -1) throw new Error('合言葉を確認してください');
  const eventId = String(params.eventId || '');
  if (!/^[a-zA-Z0-9-]{16,64}$/.test(eventId)) throw new Error('訪問IDが不正です');
  const guestId = normalizeGuestId_(params.guestId);
  const record = guestId ? findGuestRecord_(getMainSheet_(), guestId) : null;
  if (!record) {
    const { end } = getWeddingSchedule_();
    return { ok: false, needsGuestId: true, published: Boolean(end && Date.now() >= end.getTime()) };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).getSheetByName(THANKS_VISITS_SHEET);
    if (!sheet) throw new Error('訪問記録の準備ができていません');
    const lastRow = sheet.getLastRow();
    const visits = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, 8).getValues() : [];
    const { end } = getWeddingSchedule_();
    const now = new Date();
    const published = Boolean(end && now.getTime() >= end.getTime());
    const existingIndex = visits.findIndex(row => String(row[5]) === eventId);
    if (existingIndex !== -1) {
      if (String(visits[existingIndex][1]) !== String(record.values.id)) return { ok: false, retryWithNewEvent: true };
      // 同じ訪問IDで公開前から再訪した場合も、初回日時と順位は変更しません。
      const openedAt = puzzleReleaseDate_(visits[existingIndex][6]);
      if (published && (!openedAt || openedAt.getTime() < end.getTime())) {
        sheet.getRange(1, 7).setValue(THANKS_VISIT_HEADERS[6]);
        sheet.getRange(existingIndex + 2, 7).setValue(now).setNumberFormat('yyyy/mm/dd hh:mm:ss');
        visits[existingIndex][6] = now;
        SpreadsheetApp.flush();
      }
      return thanksVisitResult_(visits, existingIndex);
    }
    const safeText = value => /^[=+@-]/.test(String(value)) ? "'" + value : String(value);
    const newVisit = [
      now, safeText(record.values.id), safeText(record.values.name || ''),
      keyword, '確認済みのゲストID', eventId, published ? now : '', readPuzzleHints_(guestId).opened.length
    ];
    sheet.getRange(1, 7).setValue(THANKS_VISIT_HEADERS[6]);
    sheet.getRange(1, 8).setValue(THANKS_VISIT_HEADERS[7]);
    sheet.appendRow(newVisit);
    visits.push(newVisit);
    SpreadsheetApp.flush();
    return thanksVisitResult_(visits, visits.length - 1);
  } finally {
    lock.releaseLock();
  }
}

// 同じゲストの再訪は初回順位を返す。ID不明の訪問は訪問ID単位で数える。
// シートの追記順を正解到達順とし、読み取りから追記まで同じロック内で処理する。
function thanksVisitRank_(visits, targetIndex) {
  const ranks = new Map();
  for (let index = 0; index <= targetIndex; index += 1) {
    const row = visits[index];
    const id = String(row[1] || '');
    const eventId = String(row[5] || '');
    if (!eventId) continue;
    const key = id && id !== 'ID不明' ? 'guest:' + id : 'visit:' + eventId;
    if (!ranks.has(key)) ranks.set(key, ranks.size + 1);
    if (index === targetIndex) return ranks.get(key);
  }
  throw new Error('解答順位を確認できませんでした');
}

// 公開前の解答も先に記録する。再訪時は同じゲストの初回到達日時で判定する。
function thanksVisitResult_(visits, targetIndex) {
  const target = visits[targetIndex];
  const id = String(target[1] || '');
  const first = id && id !== 'ID不明' ? visits.find(row => String(row[1]) === id && row[5]) : target;
  const { end } = getWeddingSchedule_();
  const now = new Date();
  const solvedAt = puzzleReleaseDate_(first[0]);
  return {
    ok: true, recorded: true, rank: thanksVisitRank_(visits, targetIndex),
    published: Boolean(end && now.getTime() >= end.getTime()),
    hintCount: Number(first[7]) || 0,
    earlySolved: Boolean(end && solvedAt && solvedAt.getTime() < end.getTime()),
    releaseAt: end ? end.toISOString() : '', serverTime: now.toISOString()
  };
}

// 初回到達の順位と、公開後に実際に開いたかを別々に判定します。
function getThanksVisitState_(guestId, end, now) {
  const sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).getSheetByName(THANKS_VISITS_SHEET);
  const rows = sheet && sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues() : [];
  const matching = rows.filter(row => String(row[1]) === guestId && row[5]);
  const firstIndex = rows.findIndex(row => String(row[1]) === guestId && row[5]);
  const before = matching.some(row => {
    const date = puzzleReleaseDate_(row[0]);
    return Boolean(end && date && date.getTime() < end.getTime());
  });
  const after = matching.some(row => [row[0], row[6]].some(value => {
    const date = puzzleReleaseDate_(value);
    return Boolean(end && date && date.getTime() >= end.getTime() && date.getTime() <= now.getTime());
  }));
  const solvedGuests = new Set(rows.filter(row => {
    const date = puzzleReleaseDate_(row[0]);
    return row[1] && row[1] !== 'ID不明' && row[5] && date && date.getTime() <= now.getTime();
  }).map(row => String(row[1])));
  return { solvedCount: solvedGuests.size, hintCount: firstIndex < 0 ? null : Number(rows[firstIndex][7]) || 0, thanksVisited: after, thanksVisitedBefore: before, puzzleRank: firstIndex < 0 ? null : thanksVisitRank_(rows, firstIndex) };
}

const PUZZLE_HINTS_SHEET = '謎解きヒント記録';
const PUZZLE_HINT_TEXTS = [
  'アルファベットと数字の列 \nどこかで使ったような...',
  '2つずつ区切って考えるといいみたい！',
  '大文字は次のように変換してみよう\nA → 10, B → 11, C → 12, ... , J → 19\n16進法... いや G, H, I, Jが含まれている人も\nいるみたいだから20進法の考え方だね',
  '「a1」→「b」\n「a2」→「c」だよ！\nもうそろそろ分かったかな？',
  '変換してできた文字列をそのままIDに入力してみて！'
];

function readPuzzleHints_(guestId) {
  const sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).getSheetByName(PUZZLE_HINTS_SHEET);
  const rows = sheet && sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues() : [];
  const index = rows.findIndex(row => String(row[0]) === guestId);
  if (index < 0) return { sheet: sheet, row: 0, firstSeen: null, opened: [] };
  const opened = String(rows[index][2] || '').split(',').map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 5);
  return { sheet: sheet, row: index + 2, firstSeen: puzzleReleaseDate_(rows[index][1]), opened: Array.from(new Set(opened)) };
}

// 閲覧開始とヒント開封はサーバー時刻で記録し、端末を変えても引き継ぎます。
function puzzleHints_(params) {
  const guestId = normalizeGuestId_(params.guestId);
  if (!guestId || !findGuestRecord_(getMainSheet_(), guestId)) throw new Error('ゲスト情報が見つかりません');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = new Date();
    const { end } = getWeddingSchedule_();
    if (!end || now.getTime() < end.getTime()) throw new Error('まだ公開されていません');
    const state = readPuzzleHints_(guestId);
    if (!state.sheet) {
      state.sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).insertSheet(PUZZLE_HINTS_SHEET);
      state.sheet.appendRow(['ID', '問題の初回表示日時', '開いたヒント番号']);
      state.sheet.setFrozenRows(1);
      state.sheet.getRange('B:B').setNumberFormat('yyyy/mm/dd hh:mm:ss');
    }
    if (!state.firstSeen) {
      state.firstSeen = now;
      state.sheet.appendRow([guestId, now, '']);
      state.row = state.sheet.getLastRow();
    }
    const hint = Number(params.hint);
    if (hint) {
      if (!Number.isInteger(hint) || hint < 1 || hint > 5) throw new Error('ヒントを確認してください');
      if (now.getTime() - state.firstSeen.getTime() < hint * 5 * 60 * 1000) throw new Error('ヒントの解禁までお待ちください');
      if (!state.opened.includes(hint)) {
        state.opened.push(hint);
        state.opened.sort((a, b) => a - b);
        state.sheet.getRange(state.row, 3).setValue(state.opened.join(','));
      }
    }
    SpreadsheetApp.flush();
    return { ok: true, firstSeen: state.firstSeen.toISOString(), serverTime: now.toISOString(),
      opened: state.opened, hints: state.opened.map(n => ({ number: n, text: PUZZLE_HINT_TEXTS[n - 1] })) };
  } finally {
    lock.releaseLock();
  }
}
