/** 転記を確認した行だけ、通常回答と共通の確認メールを送ります。 */
const MANUAL_CONFIRMATION = {
  actionColumn: 16,
  statusColumn: 17,
  actionHeader: '確認メール操作',
  statusHeader: '確認メール操作結果',
  send: '確認メールを送る'
};

// 専用アカウントで一度実行。既存の回答や他のトリガーは変更しません。
function setupManualConfirmation() {
  assertDedicatedExecutionAccount_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMainSheet_();
    if (sheet.getMaxColumns() < 17) sheet.insertColumnsAfter(sheet.getMaxColumns(), 17 - sheet.getMaxColumns());
    const headers = sheet.getRange(1, 16, 1, 2).getValues()[0];
    const expected = [MANUAL_CONFIRMATION.actionHeader, MANUAL_CONFIRMATION.statusHeader];
    headers.forEach((header, index) => {
      if (header && header !== expected[index]) throw new Error('P:Q列は使用中です。既存列は上書きしません');
      if (!header && sheet.getLastRow() > 1 && sheet.getRange(2, 16 + index, sheet.getLastRow() - 1, 1).getValues().some(row => row[0] !== '')) {
        throw new Error('P:Q列にデータがあります。既存データは上書きしません');
      }
    });
    sheet.getRange(1, 16, 1, 2).setValues([expected]).setFontWeight('bold').setBackground('#f8e9df');
    sheet.getRange(1, 16).setNote('B:GとLを転記し、宛先・出欠を確認してから1行ずつ選択してください。Aの既存IDとHの送信記録は上書きしないでください。');
    sheet.getRange(1, 17).setNote('送信済みは再送しません。「送信処理中」「要確認」は送信結果が不明なため自動再送しません。専用アカウントの送信済みメールを確認してください。');
    const validation = SpreadsheetApp.newDataValidation().requireValueInList([MANUAL_CONFIRMATION.send], true).setAllowInvalid(false).build();
    sheet.getRange(2, 16, sheet.getMaxRows() - 1, 1).setDataValidation(validation);
    sheet.setColumnWidth(16, 200);
    sheet.setColumnWidth(17, 360);
    sheet.getRange(2, 17, sheet.getMaxRows() - 1, 1).clearDataValidations().setNumberFormat('@').setWrap(true);
    if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'handleManualConfirmationEdit')) {
      ScriptApp.newTrigger('handleManualConfirmationEdit').forSpreadsheet(APP_CONFIG.spreadsheetId).onEdit().create();
    }
    SpreadsheetApp.flush();
    Logger.log('確認メール操作を設定しました。メール送信は行っていません。');
  } finally {
    lock.releaseLock();
  }
}

function handleManualConfirmationEdit(e) {
  if (!e || !e.range || !e.source || e.source.getId() !== APP_CONFIG.spreadsheetId) return;
  const range = e.range;
  const sheet = range.getSheet();
  // 一括貼り付けや転記だけでは送らない。単一セルの明示操作に限定。
  if (sheet.getName() !== APP_CONFIG.sheetName || range.getRow() < 2 || range.getColumn() !== MANUAL_CONFIRMATION.actionColumn || range.getNumRows() !== 1 || range.getNumColumns() !== 1 || e.value !== MANUAL_CONFIRMATION.send) return;
  assertDedicatedExecutionAccount_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const headers = sheet.getRange(1, 16, 1, 2).getValues()[0];
    if (headers[0] !== MANUAL_CONFIRMATION.actionHeader || headers[1] !== MANUAL_CONFIRMATION.statusHeader) throw new Error('確認メール操作の列を確認してください');
    if (range.getValue() !== MANUAL_CONFIRMATION.send) return;
    sendManualConfirmationRow_(sheet, range.getRow());
    range.clearContent();
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

// 呼び出し元でScriptLockを保持すること。通常回答も同じロックを使用。
function sendManualConfirmationRow_(sheet, rowNumber) {
  const result = sheet.getRange(rowNumber, MANUAL_CONFIRMATION.statusColumn);
  const previous = String(result.getValue() || '');
  const values = rowToObject_(sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0]);
  if (values.confirmationSentAt) {
    result.setValue('送信済み：H列に記録があるため再送しません');
    return;
  }
  if (/^(送信処理中|要確認|送信済み)/.test(previous)) return;
  if (confirmationDeliveryNeedsReview_(values)) {
    result.setValue('要確認：通常回答のメール送信結果が不明です。送信済みメールを確認してください');
    return;
  }
  let attempted = false;
  try {
    if (!values.id || !values.name) throw new Error('ID・ゲスト名を確認してください');
    const matches = readRecords_(sheet).filter(record => normalizeGuestId_(record.values.id) === normalizeGuestId_(values.id));
    if (matches.length !== 1) throw new Error('ゲストIDが重複しています');
    if (!isValidEmail_(values.email)) throw new Error('メールアドレスを確認してください');
    if (!['出席', '欠席'].includes(values.ceremony) || !['出席', '欠席'].includes(values.reception)) throw new Error('挙式・披露宴の出欠を確認してください');
    if (!values.allergy) throw new Error('アレルギーを転記してください（ない場合は「なし」）');
    if (!(values.submittedAt instanceof Date) || isNaN(values.submittedAt.getTime())) throw new Error('G列の回答日時を日付として転記してください');
    assertConfirmationEmailReady_(values.email);
    result.setValue('送信処理中：結果が変わらない場合は送信済みメールを確認してください');
    SpreadsheetApp.flush();
    attempted = true;
    sendConfirmationEmail_({ to: values.email, name: values.name, ceremonyAttendance: values.ceremony, receptionAttendance: values.reception, allergy: values.allergy, message: values.message, invitationUrl: getInvitationUrl_() });
    const now = new Date();
    sheet.getRange(rowNumber, COL.confirmationSentAt).setValue(now);
    sheet.getRange(rowNumber, COL.updatedAt).setValue(now);
    SpreadsheetApp.flush();
    result.setValue('送信済み：通常回答と同じ確認メールを送りました');
  } catch (error) {
    result.setValue((attempted ? '要確認：送信結果を確認するまで再送しないでください。' : '未送信：') + String(error.message || error));
  }
}
