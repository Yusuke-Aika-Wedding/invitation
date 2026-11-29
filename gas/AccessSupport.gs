/** ログイン履歴と未認証回答。通常のゲスト一覧には書き込みません。 */
const LOGIN_HISTORY_SHEET = 'ログイン履歴';
const UNVERIFIED_RESPONSE_SHEET = '未認証の出欠回答';
const LOGIN_HEADERS = ['試行ID', '試行日時', '入力ID', '入力方法', 'GAS認証結果', '画面結果', 'GASエラー詳細', '画面エラー詳細', '更新日時'];
const UNVERIFIED_HEADERS = ['ID', 'ゲスト名', 'メールアドレス', '挙式出欠', '披露宴出欠', 'アレルギー', '回答日時', '確認メール送信日時', '1週間前リマインド送信日時', '前日リマインド送信日時', '更新日時', 'メッセージ', '参加ありがとうメール送信日時', 'Dear Guestメッセージ', '受付番号', '確認状況', 'メール状態', '回答照合値'];

function setupAccessSupport() {
  assertDedicatedExecutionAccount_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const book = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId);
    createSupportSheet_(book, LOGIN_HISTORY_SHEET, LOGIN_HEADERS);
    const sheet = createSupportSheet_(book, UNVERIFIED_RESPONSE_SHEET, UNVERIFIED_HEADERS);
    sheet.getRange('A1').setNote('A:Nはゲスト一覧と同じ列順です。IDは空欄のため、既存ゲストのIDを上書きしないでください。氏名・メール・出欠・アレルギーはB:F、メッセージはLから必要な項目のみ転記してください。自動照合・自動転記は行いません。');
    sheet.getRange('P1').setNote('確認後に「転記済み」へ変更してください。確認メールは受付のみを案内し、回答確定を意味しません。');
    sheet.hideColumns(18);
    SpreadsheetApp.flush();
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
function createSupportSheet_(book, name, headers) {
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    if (sheet.getMaxColumns() < headers.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#eeeeee');
    sheet.setFrozenRows(1);
    sheet.setColumnWidths(1, headers.length, 180);
  }
  return sheet;
}
function supportText_(value, max) {
  const text = String(value == null ? '' : value).slice(0, max || 1000);
  // 入力を数式として実行しない。
  return /^[=+@-]/.test(text) ? "'" + text : text;
}
function supportEventId_(value) {
  const id = String(value || '');
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(id)) throw new Error('受付番号を確認できませんでした');
  return id;
}
function findSupportRow_(sheet, column, id) {
  if (sheet.getLastRow() < 2) return 0;
  const cell = sheet.getRange(2, column, sheet.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).useRegularExpression(false).findNext();
  return cell ? cell.getRow() : 0;
}
function writeLoginHistory_(event, server) {
  const id = supportEventId_(event.attemptId);
  const lock = LockService.getScriptLock();
  lock.waitLock(3000);
  try {
    const sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).getSheetByName(LOGIN_HISTORY_SHEET);
    if (!sheet) throw new Error('ログイン履歴の準備ができていません');
    let row = findSupportRow_(sheet, 1, id);
    const values = row ? sheet.getRange(row, 1, 1, LOGIN_HEADERS.length).getValues()[0] : [id, '', '', '', '', '', '', '', ''];
    if (!row) {
      row = sheet.getLastRow() + 1;
      const occurred = new Date(event.occurredAt || '');
      values[1] = isNaN(occurred.getTime()) ? new Date() : occurred;
      values[2] = supportText_(event.inputId === undefined ? event.guestId : event.inputId, 128);
      values[3] = event.mode === 'automatic' ? '自動' : '手入力';
    }
    if (server) {
      values[4] = event.result === 'success' ? '成功' : '失敗';
      values[6] = supportText_(event.detail, 500);
    } else {
      const labels = { started: '確認開始', success: 'ログイン成功', failure: '失敗', bypass: '未ログインで閲覧' };
      if (!labels[event.result]) throw new Error('ログイン記録の形式を確認してください');
      // 遅れて届いた開始イベントで完了状態を上書きしない。
      if (event.result !== 'started' || !values[5]) {
        values[5] = labels[event.result];
        values[7] = supportText_(event.detail, 500);
      }
    }
    values[8] = new Date();
    sheet.getRange(row, 1, 1, values.length).setValues([values]);
    sheet.getRange(row, 2).setNumberFormat('yyyy/mm/dd hh:mm:ss');
    sheet.getRange(row, 9).setNumberFormat('yyyy/mm/dd hh:mm:ss');
    return { ok: true };
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
function recordLoginServer_(params, result, detail) {
  if (!params.attemptId) return;
  try { writeLoginHistory_({ ...params, result, detail }, true); }
  catch (error) { console.error('ログイン履歴保存失敗: ' + error.message); }
}
function recordLoginClient_(params) {
  return writeLoginHistory_(params, false);
}
function submitUnverifiedResponse_(params) {
  const id = supportEventId_(params.submissionId);
  const name = String(params.name || '').trim();
  const email = String(params.email || '').trim();
  const ceremony = normalizeAttendance_(params.ceremonyAttendance);
  const reception = normalizeAttendance_(params.receptionAttendance);
  const choice = String(params.allergyChoice || '');
  const details = String(params.allergyDetails || '').trim();
  const message = String(params.message || '').trim();
  if (!name || name.length > 100) throw new Error('氏名は100文字以内で入力してください');
  if (!isValidEmail_(email)) throw new Error('メールアドレスを確認してください');
  if (!ceremony || !reception) throw new Error('挙式・披露宴それぞれの出欠を選択してください');
  if (!['あり', 'なし'].includes(choice) || (choice === 'あり' && !details)) throw new Error('アレルギーの内容を確認してください');
  if (details.length > 2000 || message.length > 4000) throw new Error('入力内容が長すぎます内容を短くしてお試しください');
  const allergy = choice === 'なし' ? 'なし' : details;
  const fingerprint = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([name, email, ceremony, reception, allergy, message]), Utilities.Charset.UTF_8));
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).getSheetByName(UNVERIFIED_RESPONSE_SHEET);
    if (!sheet) throw new Error('回答受付の準備ができていません');
    let row = findSupportRow_(sheet, 15, id);
    if (row) {
      const saved = sheet.getRange(row, 1, 1, UNVERIFIED_HEADERS.length).getValues()[0];
      if (saved[17] !== fingerprint) throw new Error('この受付番号で別の回答を受付済みです新郎新婦にご連絡ください');
      return { ok: true, receiptId: id, emailSent: Boolean(saved[7]), duplicate: true };
    }
    assertDedicatedExecutionAccount_();
    const now = new Date();
    row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, UNVERIFIED_HEADERS.length).setValues([[
      '', supportText_(name), supportText_(email), ceremony, reception, supportText_(allergy, 2000), now, '', '', '', now, supportText_(message, 4000), '', '', id, '未確認', '送信前', fingerprint
    ]]);
    sheet.getRange(row, 7, 1, 5).setNumberFormat('yyyy/mm/dd hh:mm:ss');
    SpreadsheetApp.flush();
    // 回答保存とメール送信の結果を区別。メール失敗後も回答を二重受付しない。
    let emailSent = false;
    try {
      assertConfirmationEmailReady_(email);
      const subject = '【出欠回答受付】Yusuke & Aika Wedding';
      const body = `${name} 様\n\nご回答を受け付けました\n新郎新婦が内容を確認いたします\n\n【挙式】${ceremony}\n【披露宴】${reception}\n【アレルギー】${allergy}\n【メッセージ】${message || 'なし'}\n\n受付番号：${id}\n\n招待状URL：\n${getInvitationUrl_()}\n\nYusuke & Aika`;
      sendWeddingEmail_({ to: email, subject, body, htmlBody: buildHtmlMail_(subject, body, getInvitationUrl_()) });
      sheet.getRange(row, 8).setValue(new Date());
      sheet.getRange(row, 17).setValue('送信済み');
      emailSent = true;
    } catch (error) {
      sheet.getRange(row, 17).setValue(supportText_('送信失敗: ' + error.message, 500));
    }
    return { ok: true, receiptId: id, emailSent };
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}
