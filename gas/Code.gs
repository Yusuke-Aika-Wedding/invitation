/**
 * Yusuke & Aika Wedding Invitation Backend
 *
 * GitHub PagesからJSONPで呼び出すGoogle Apps Scriptです。
 * スプレッドシート列：
 * A ID / B ゲスト名 / C メールアドレス / D 挙式出欠 / E 披露宴出欠 / F アレルギー
 * G 回答日時 / H 確認メール送信日時 / I 1週間前リマインド送信日時
 * J 前日リマインド送信日時 / K 更新日時 / L メッセージ
 * M 参加ありがとうメール送信日時 / N Dear Guestメッセージ / O ご祝儀Pay
 */

const APP_CONFIG = {
  spreadsheetId: '1micDJFsf6ktwZrq_tlIz9TiC4PjbBbv-7dlWgbhMjbs',
  sheetName: 'ゲスト一覧',
  predictionSheetName: 'WEDDING SONG VOTE',
  timeZone: 'Asia/Tokyo',
  weddingDateYmd: '2027-03-21',
  weddingDateIso: '2027-03-21T10:00:00+09:00',
  receptionEndIso: '2027-03-21T14:00:00+09:00',
  weddingDateLabel: '2027年3月21日（日）',
  checkInTimeLabel: '9:30〜9:45',
  songVoteClosesAtIso: '2027-02-01T00:00:00+09:00',
  ceremonyTimeLabel: '10:00〜10:30',
  receptionTimeLabel: '11:00〜14:00',
  groomFullName: '白戸祐輔',
  brideFullName: '大貫愛佳',
  senderName: 'Yusuke & Aika Wedding',
  senderEmail: 'yusuke.aika.wedding@gmail.com',
  bccEmail: 'yusuke.aika.wedding@gmail.com',
  giftNotificationEmail: 'yusuke.aika.wedding@gmail.com',
  previewRecipientEmail: 'yusuke.tigers.0522@gmail.com',
  venueName: 'キンプトン新宿東京',
  venueUrl: 'https://www.kimptonshinjukuwedding.com/',
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=%E3%82%AD%E3%83%B3%E3%83%97%E3%83%88%E3%83%B3%E6%96%B0%E5%AE%BF%E6%9D%B1%E4%BA%AC',
  baseInvitationUrl: 'https://yusuke-aika-wedding.com/',
  reminderHour: 9,
  thanksHour: 15,
  batchEmailIntervalMs: 1000
};

const HEADERS = [
  'ID',
  'ゲスト名',
  'メールアドレス',
  '挙式出欠',
  '披露宴出欠',
  'アレルギー',
  '回答日時',
  '確認メール送信日時',
  '1週間前リマインド送信日時',
  '前日リマインド送信日時',
  '更新日時',
  'メッセージ',
  '参加ありがとうメール送信日時',
  'Dear Guestメッセージ',
  'ご祝儀Pay'
];

const COL = {
  id: 1,
  name: 2,
  email: 3,
  ceremony: 4,
  reception: 5,
  allergy: 6,
  submittedAt: 7,
  confirmationSentAt: 8,
  reminder7SentAt: 9,
  reminder1SentAt: 10,
  updatedAt: 11,
  message: 12,
  thanksSentAt: 13,
  invitationMessage: 14,
  goshugiPay: 15
};

const PREDICTION_HEADERS = [
  'ID',
  'ゲスト名',
  '投票企画',
  '選択曲',
  '投票日時'
];

const PREDICTION_QUESTIONS = [
  {
    id: 'SONG',
    question: 'アイドルグループ「嵐」が大好きな新婦は、\n大好きすぎてお色直し入場のときに\n流す曲を決められません！\nみなさんのお力を貸してください！\n最も票を集めた曲が当日流れます！',
    options: ['愛を叫べ', '迷宮ラブソング', 'Love so sweet', 'One Love']
  }
];

const GIFT_STATUS = {
  unsent: '未送金',
  reported: '確認待ち',
  confirmed: '着金確認済み',
  issue: '要確認',
  cash: '現金'
};

const LEGACY_GIFT_STATUS = {
  '未入金': GIFT_STATUS.unsent,
  '入金済み': GIFT_STATUS.reported,
  '送金済み': GIFT_STATUS.reported,
  '再入金': GIFT_STATUS.issue,
  '再送金': GIFT_STATUS.issue
};

const GIFT_ACTION = {
  confirm: '着金確認メールを送る',
  issue: '送金状況確認メールを送る'
};

const GIFT_METHOD_LABELS = {
  yucho: 'ことら送金（ゆうちょ銀行）',
  rakuten: '銀行振込（楽天銀行）',
  paypay: 'PayPay',
  unknown: '未記録',
  cash: '当日に現金'
};

// 正式な送金先はGASのスクリプト プロパティ「GIFT_INFO_JSON」へ保存します。
// 未設定の間は、以下のプレースホルダーだけをゲスト画面へ返します。
const PLACEHOLDER_GIFT_INFORMATION = {
  yucho: {
    bankName: 'ゆうちょ銀行',
    bankCode: '9900',
    branchName: '〇〇八',
    branchCode: '0XX',
    accountType: '普通',
    accountNumber: 'XXXXXXX',
    holderKana: 'XXXXXXXX',
    symbol: 'XXXXX',
    number: 'XXXXXXXX'
  },
  rakuten: {
    bankName: '楽天銀行',
    bankCode: '0036',
    branchName: '〇〇支店',
    branchCode: 'XXX',
    accountType: '普通',
    accountNumber: 'XXXXXXX',
    holderKana: 'XXXXXXXX'
  },
  paypay: {
    paypayId: 'xxxxxxxx',
    displayName: 'XXXXXXXX'
  }
};

function setup() {
  assertDedicatedExecutionAccount_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMainSheet_();
    removeLegacyInvitationUrlColumn_(sheet);
    removeLegacyGiftColumns_(sheet);
    ensureHeaders_(sheet);
    setupGoshugiPayColumn_(sheet);
    formatSheet_(sheet);
    ensurePredictionSheet_();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  resetTriggers_();
  Logger.log('Setup complete. Webアプリとしてデプロイし URLをGitHub側の js/config.js に貼り付けてください');
}

function doGetInvitation_(e) {
  const params = (e && e.parameter) || {};
  try {
    const action = params.action || 'status';
    if (action === 'ping') return output_({ ok: true, message: 'pong' }, params.callback);
    if (action === 'status') return output_(getStatus_(params.guestId), params.callback);
    if (action === 'submit') return output_(submitResponse_(params), params.callback);
    if (action === 'submitPredictions') return output_(submitPredictions_(params), params.callback);
    if (action === 'submitPrediction') return output_(submitPrediction_(params), params.callback);
    return output_({ ok: false, error: 'Unknown action.' }, params.callback);
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return output_({ ok: false, error: error.message || String(error) }, params.callback);
  }
}

function doPost(e) {
  try {
    const params = parsePostParams_(e);
    return output_(submitResponse_(params));
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return output_({ ok: false, error: error.message || String(error) });
  }
}

function getStatus_(guestIdRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  if (!guestId) throw new Error('guestIdがありません');

  const sheet = getMainSheet_();
  ensureHeaders_(sheet);
  const record = findGuestRecord_(sheet, guestId);
  if (!record) throw new Error('ゲスト情報が見つかりません');

  const values = record.values;
  const completed = isCompleted_(values);
  return {
    ok: true,
    guestId: values.id,
    displayName: values.name || 'ゲスト',
    completed: completed,
    emailSent: completed && Boolean(values.confirmationSentAt),
    attending: isAttending_(values.ceremony, values.reception),
    receptionAttending: normalizeAttendance_(values.reception) === '出席',
    email: values.email || '',
    ceremonyAttendance: values.ceremony || '',
    receptionAttendance: values.reception || '',
    allergy: values.allergy || '',
    message: values.message || '',
    invitationMessage: values.invitationMessage || '',
    goshugiPayCompleted: values.goshugiPay === '振込完了', goshugiPayHidden: values.goshugiPay === '非表示',
    prediction: completed && normalizeAttendance_(values.reception) === '出席'
      ? buildPredictionState_(values.id)
      : null,
    submittedAt: values.submittedAt ? formatDateTime_(values.submittedAt) : ''
  };
}

function submitResponse_(params) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const guestId = normalizeGuestId_(params.guestId);
    const name = String(params.name || '').trim();
    const email = String(params.email || '').trim();
    const ceremonyAttendance = normalizeAttendance_(params.ceremonyAttendance);
    const receptionAttendance = normalizeAttendance_(params.receptionAttendance);
    const allergyChoice = String(params.allergyChoice || '').trim();
    const allergyDetails = String(params.allergyDetails || '').trim();
    const message = String(params.message || '').trim();

    if (!guestId) throw new Error('guestIdがありません');
    if (!name) throw new Error('氏名を入力してください');
    if (name.length > 100) throw new Error('氏名は100文字以内で入力してください');
    if (!isValidEmail_(email)) throw new Error('メールアドレスを確認してください');
    if (!ceremonyAttendance) throw new Error('挙式の出欠を選択してください');
    if (!receptionAttendance) throw new Error('披露宴の出欠を選択してください');

    let allergy = '';
    if (allergyChoice === 'なし') {
      allergy = 'なし';
    } else if (allergyChoice === 'あり') {
      if (!allergyDetails) throw new Error('アレルギーの詳細を入力してください');
      allergy = allergyDetails;
    } else {
      throw new Error('アレルギーの「あり」「なし」を選択してください');
    }

    const sheet = getMainSheet_();
    ensureHeaders_(sheet);
    const record = findGuestRecord_(sheet, guestId);
    if (!record) throw new Error('ゲスト情報が見つかりません');
    const storedGuestId = record.values.id || guestId;

    assertDedicatedExecutionAccount_();
    if (allergyDetails.length > 2000 || message.length > 4000) throw new Error('入力内容が長すぎます内容を短くしてお試しください');
    const previous = record.values;
    // A completed, identical answer is a retry, even when the first response was lost.
    const duplicate = Boolean(previous.submittedAt) &&
      [previous.name, previous.email, previous.ceremony, previous.reception, previous.allergy, previous.message || '']
        .every((value, i) => String(value || '') === [name, email, ceremonyAttendance, receptionAttendance, allergy, message][i]);
    let emailSent = duplicate && Boolean(previous.confirmationSentAt);
    if (!duplicate) {
      const now = new Date();
      // A:N only; preserve independently managed payment and manual-operation columns.
      sheet.getRange(record.rowNumber, 1, 1, COL.invitationMessage).setValues([[
        storedGuestId, sheetLiteral_(name), sheetLiteral_(email), ceremonyAttendance,
        receptionAttendance, sheetLiteral_(allergy), now, '',
        previous.reminder7SentAt || '', previous.reminder1SentAt || '', now,
        sheetLiteral_(message), previous.thanksSentAt || '', sheetLiteral_(previous.invitationMessage || '')
      ]]);
      SpreadsheetApp.flush();
      let attempted = false;
      try {
        assertConfirmationEmailReady_(email);
        setConfirmationDelivery_(storedGuestId, now, 'sending');
        attempted = true;
        sendConfirmationEmail_({to: email, name, ceremonyAttendance, receptionAttendance,
          allergy, message, invitationUrl: getInvitationUrl_()});
        const afterMail = new Date();
        sheet.getRange(record.rowNumber, COL.confirmationSentAt).setValue(afterMail);
        sheet.getRange(record.rowNumber, COL.updatedAt).setValue(afterMail);
        SpreadsheetApp.flush();
        emailSent = true;
        setConfirmationDelivery_(storedGuestId, now, 'sent');
      } catch (error) {
        console.error('回答は保存済み。確認メール: ' + String(error.message || error));
        try { setConfirmationDelivery_(storedGuestId, now, attempted ? 'unknown' : 'unsent'); }
        catch (stateError) { console.error(String(stateError)); }
      }
    }
    // Vote-state retrieval must not turn a saved RSVP into a failed submission.
    let prediction = null;
    if (receptionAttendance === '出席') {
      try { prediction = buildPredictionState_(storedGuestId); }
      catch (error) { console.error('投票情報の取得失敗: ' + String(error)); }
    }
    return {
      ok: true, completed: true, emailSent: Boolean(emailSent), duplicate,
      attending: isAttending_(ceremonyAttendance, receptionAttendance),
      receptionAttending: receptionAttendance === '出席', displayName: name,
      invitationMessage: previous.invitationMessage || '',
      goshugiPayCompleted: previous.goshugiPay === '振込完了', goshugiPayHidden: previous.goshugiPay === '非表示', prediction
    };
  } finally {
    lock.releaseLock();
  }
}

function submitPrediction_(params) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const guestId = normalizeGuestId_(params && params.guestId);
    const questionId = String((params && params.questionId) || '').trim();
    const option = String((params && params.option) || '').trim();
    if (!guestId) throw new Error('guestIdがありません');

    const question = getPredictionQuestion_(questionId);
    if (!question) throw new Error('アンケートの質問が見つかりません');
    if (!question.options.includes(option)) throw new Error('選択肢を確認してください');

    const guestSheet = getMainSheet_();
    ensureHeaders_(guestSheet);
    const guestRecord = findGuestRecord_(guestSheet, guestId);
    if (!guestRecord) throw new Error('ゲスト情報が見つかりません');
    if (!isCompleted_(guestRecord.values)) {
      throw new Error('Wedding Song Voteは RSVPの回答後に投票できます');
    }
    if (normalizeAttendance_(guestRecord.values.reception) !== '出席') {
      throw new Error('Wedding Song Voteは 披露宴にご出席の方だけ投票できます');
    }

    const storedGuestId = guestRecord.values.id || guestId;
    const predictionSheet = getPredictionSheet_();
    const existingVote = readPredictionVotes_(predictionSheet).find(vote =>
      normalizeGuestId_(vote.guestId) === storedGuestId && vote.questionId === question.id
    );
    if (existingVote) {
      return {
        ok: true,
        alreadyVoted: true,
        prediction: buildPredictionState_(storedGuestId, predictionSheet)
      };
    }

    if (getPredictionTiming_().closed) throw new Error('回答は締め切りました');
    const rowNumber = Math.max(predictionSheet.getLastRow() + 1, 2);
    predictionSheet.getRange(rowNumber, 1, 1, PREDICTION_HEADERS.length).setValues([[
      storedGuestId,
      sheetLiteral_(guestRecord.values.name || 'ゲスト'),
      question.id,
      option,
      new Date()
    ]]);
    predictionSheet.getRange(rowNumber, 5).setNumberFormat('yyyy/mm/dd hh:mm:ss');
    SpreadsheetApp.flush();

    return {
      ok: true,
      alreadyVoted: false,
      prediction: buildPredictionState_(storedGuestId, predictionSheet)
    };
  } finally {
    lock.releaseLock();
  }
}

// 全回答を検証してから、未回答分を一括で記録します。再送でも既存票は変更しません。
function submitPredictions_(params) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const guestId = normalizeGuestId_(params && params.guestId);
    const guestSheet = getMainSheet_();
    const guest = guestId ? findGuestRecord_(guestSheet, guestId) : null;
    if (!guest) throw new Error('ゲスト情報が見つかりません');
    if (!isCompleted_(guest.values) || normalizeAttendance_(guest.values.reception) !== '出席') {
      throw new Error('Wedding Song Voteは RSVPで披露宴への出席をご回答後に投票できます');
    }
    let answers;
    try { answers = JSON.parse(String(params.answers || '')); } catch (_) { throw new Error('曲を1つ選んでください'); }
    if (!Array.isArray(answers) || answers.length !== PREDICTION_QUESTIONS.length) throw new Error('曲を1つ選んでください');
    const sheet = getPredictionSheet_();
    const votes = readPredictionVotes_(sheet).filter(vote => normalizeGuestId_(vote.guestId) === guest.values.id);
    const now = new Date();
    const rows = [];
    PREDICTION_QUESTIONS.forEach(question => {
      const matches = answers.filter(answer => answer && answer.questionId === question.id);
      if (matches.length !== 1 || !question.options.includes(matches[0].option)) throw new Error('選択肢を確認してください');
      if (!votes.some(vote => vote.questionId === question.id)) rows.push([
        guest.values.id, sheetLiteral_(guest.values.name || 'ゲスト'), question.id, matches[0].option, now
      ]);
    });
    if (rows.length) {
      if (getPredictionTiming_(now).closed) throw new Error('回答は締め切りました');
      const firstRow = Math.max(sheet.getLastRow() + 1, 2);
      sheet.getRange(firstRow, 1, rows.length, PREDICTION_HEADERS.length).setValues(rows);
      sheet.getRange(firstRow, 5, rows.length, 1).setNumberFormat('yyyy/mm/dd hh:mm:ss');
      SpreadsheetApp.flush();
    }
    return { ok: true, alreadyVoted: !rows.length, prediction: buildPredictionState_(guest.values.id, sheet) };
  } finally { lock.releaseLock(); }
}

function getPredictionTiming_(now) {
  const current = now || new Date();
  const sheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId).getSheetByName('公開設定');
  // 投票結果の公開は「公開設定」B3（結婚式終了時刻）を参照します。
  const release = puzzleReleaseDate_(sheet && sheet.getRange('B3').getValue());
  const { start } = getWeddingSchedule_();
  const weddingStart = start || new Date(APP_CONFIG.weddingDateIso);
  const day = date => Math.floor((date.getTime() + 9 * 60 * 60 * 1000) / 86400000);
  const published = Boolean(release && current.getTime() >= release.getTime());
  return {
    published: published,
    closed: published || current.getTime() >= new Date(APP_CONFIG.songVoteClosesAtIso).getTime(),
    closesAt: new Date(APP_CONFIG.songVoteClosesAtIso).toISOString(),
    phase: published ? 'after' : day(current) >= day(weddingStart) ? 'today' : 'before',
    releaseAt: release ? release.toISOString() : '',
    dayAt: new Date(day(weddingStart) * 86400000 - 9 * 60 * 60 * 1000).toISOString()
  };
}

function buildPredictionState_(guestIdRaw, predictionSheet) {
  const guestId = normalizeGuestId_(guestIdRaw);
  const votes = readPredictionVotes_(predictionSheet || getPredictionSheet_());
  const timing = getPredictionTiming_();
  const uniqueVotes = new Map();

  votes.forEach(vote => {
    const question = getPredictionQuestion_(vote.questionId);
    if (!question || !question.options.includes(vote.option)) return;
    const normalizedVoteGuestId = normalizeGuestId_(vote.guestId);
    if (!normalizedVoteGuestId) return;
    const key = `${normalizedVoteGuestId}\u0000${question.id}`;
    if (!uniqueVotes.has(key)) uniqueVotes.set(key, vote);
  });

  return {
    ...timing,
    questions: PREDICTION_QUESTIONS.map(question => {
      const counts = question.options.map(() => 0);
      uniqueVotes.forEach(vote => {
        if (vote.questionId !== question.id) return;
        const optionIndex = question.options.indexOf(vote.option);
        if (optionIndex >= 0) counts[optionIndex] += 1;
      });
      const totalVotes = counts.reduce((sum, count) => sum + count, 0);
      const percentages = calculatePercentages_(counts);
      const ownVote = uniqueVotes.get(`${guestId}\u0000${question.id}`) || null;
      const winnerIndex = counts.reduce((best, count, index) => count > counts[best] ? index : best, 0);
      return {
        id: question.id,
        question: question.question,
        voted: Boolean(ownVote),
        selectedOption: ownVote ? ownVote.option : '',
        ...(timing.published ? { winner: totalVotes ? question.options[winnerIndex] : '' } : {}),
        options: question.options.map((label, index) => ({
          label: label,
          percent: timing.published ? percentages[index] : 0
        }))
      };
    })
  };
}

function calculatePercentages_(counts) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map(count => count * 100 / total);
  const percentages = raw.map(value => Math.floor(value));
  let remainder = 100 - percentages.reduce((sum, value) => sum + value, 0);
  raw
    .map((value, index) => ({ index: index, fraction: value - percentages[index] }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index)
    .forEach(item => {
      if (remainder <= 0) return;
      percentages[item.index] += 1;
      remainder -= 1;
    });
  return percentages;
}

function getPredictionQuestion_(questionIdRaw) {
  const questionId = String(questionIdRaw || '').trim();
  return PREDICTION_QUESTIONS.find(question => question.id === questionId) || null;
}

function readPredictionVotes_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, PREDICTION_HEADERS.length).getValues()
    .map((row, index) => ({
      rowNumber: index + 2,
      guestId: String(row[0] || '').trim(),
      guestName: String(row[1] || '').trim(),
      questionId: String(row[2] || '').trim(),
      option: String(row[3] || '').trim(),
      votedAt: row[4]
    }))
    .filter(vote => vote.guestId && vote.questionId);
}

function getGiftInformation_(guestIdRaw, methodRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  const method = String(methodRaw || '').trim().toLowerCase();
  if (!guestId) throw new Error('guestIdがありません');
  if (!['yucho', 'rakuten', 'paypay', 'unknown'].includes(method)) throw new Error('送金方法を確認してください');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMainSheet_();
    ensureHeaders_(sheet);
    const record = findGuestRecord_(sheet, guestId);
    if (!record) throw new Error('ゲスト情報が見つかりません');
    assertGiftInformationAvailable_(record.values);

    return {
      ok: true,
      method: method,
      information: buildGiftInformationResponse_(method)
    };
  } finally {
    lock.releaseLock();
  }
}

function confirmGiftCash_(guestIdRaw) {
  return recordGiftCash_(guestIdRaw);
}

function reportGiftSent_(params) {
  const guestId = normalizeGuestId_(params && params.guestId);
  const method = String((params && params.method) || '').trim().toLowerCase();
  const senderName = String((params && params.senderName) || '').trim();
  const declarationNote = String((params && params.declarationNote) || '').trim();
  if (!guestId) throw new Error('guestIdがありません');
  // `unknown` is accepted only for the legacy confirmGiftSent endpoint so that
  // guests with an older cached version of the invitation can still report safely.
  if (!['yucho', 'rakuten', 'paypay', 'unknown'].includes(method)) throw new Error('送金方法を確認してください');
  if (senderName.length > 100) throw new Error('送金元のお名前は100文字以内で入力してください');
  if (declarationNote.length > 200) throw new Error('送金についてのメモは200文字以内で入力してください');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMainSheet_();
    ensureHeaders_(sheet);
    const record = findGuestRecord_(sheet, guestId);
    if (!record) throw new Error('ゲスト情報が見つかりません');
    if (!isCompleted_(record.values) || !isAttending_(record.values.ceremony, record.values.reception)) {
      throw new Error('送金情報の確認対象ではありません');
    }

    const giftStatus = normalizeGiftStatus_(record.values.giftStatus);
    if (giftStatus === GIFT_STATUS.reported) {
      return buildGiftStatusResponse_(giftStatus);
    }
    if (!canShowGiftInformation_(giftStatus)) throw new Error('ご祝儀のお渡し方法はすでに確定しています');

    const now = new Date();
    sheet.getRange(record.rowNumber, COL.giftStatus).setValue(GIFT_STATUS.reported);
    sheet.getRange(record.rowNumber, COL.giftMethod).setValue(method);
    sheet.getRange(record.rowNumber, COL.giftSenderName).setValue(senderName);
    sheet.getRange(record.rowNumber, COL.giftDeclarationNote).setValue(declarationNote);
    sheet.getRange(record.rowNumber, COL.giftReportedAt).setValue(now);
    sheet.getRange(record.rowNumber, COL.giftHostNotifiedAt).clearContent();
    sheet.getRange(record.rowNumber, COL.giftConfirmedAt).clearContent();
    sheet.getRange(record.rowNumber, COL.giftConfirmationSentAt).clearContent();
    sheet.getRange(record.rowNumber, COL.giftIssueSentAt).clearContent();
    sheet.getRange(record.rowNumber, COL.giftAction).clearContent();
    sheet.getRange(record.rowNumber, COL.updatedAt).setValue(now);
    setGiftStatusCellStyle_(sheet, record.rowNumber, GIFT_STATUS.reported);
    SpreadsheetApp.flush();

    let hostNotified = false;
    try {
      sendGiftReportNotificationEmail_({
        to: APP_CONFIG.giftNotificationEmail,
        name: record.values.name || 'ゲスト',
        guestEmail: record.values.email || '',
        method: method,
        senderName: senderName,
        declarationNote: declarationNote,
        reportedAt: now,
        spreadsheetUrl: getSpreadsheetUrl_(sheet)
      });
      const notifiedAt = new Date();
      sheet.getRange(record.rowNumber, COL.giftHostNotifiedAt).setValue(notifiedAt);
      sheet.getRange(record.rowNumber, COL.giftAdminNote).setValue('送金申告通知メールを送信しました');
      hostNotified = true;
    } catch (error) {
      sheet.getRange(record.rowNumber, COL.giftAdminNote)
        .setValue(`送金申告通知メールの送信に失敗しました自動再送します: ${error.message || error}`);
      console.error(error && error.stack ? error.stack : error);
    }

    return Object.assign(buildGiftStatusResponse_(GIFT_STATUS.reported), { hostNotified: hostNotified });
  } finally {
    lock.releaseLock();
  }
}

function cancelGiftReport_(guestIdRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  if (!guestId) throw new Error('guestIdがありません');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMainSheet_();
    ensureHeaders_(sheet);
    const record = findGuestRecord_(sheet, guestId);
    if (!record) throw new Error('ゲスト情報が見つかりません');
    const giftStatus = normalizeGiftStatus_(record.values.giftStatus);
    if (giftStatus !== GIFT_STATUS.reported) throw new Error('送金完了の連絡は取り消せません');

    const cancelledAt = new Date();
    const previousSummary = [
      record.values.giftMethod ? `方法: ${getGiftMethodLabel_(record.values.giftMethod)}` : '',
      record.values.giftSenderName ? `名義: ${record.values.giftSenderName}` : '',
      record.values.giftDeclarationNote ? `メモ: ${record.values.giftDeclarationNote}` : ''
    ].filter(Boolean).join(' / ');
    sheet.getRange(record.rowNumber, COL.giftStatus).setValue(GIFT_STATUS.unsent);
    sheet.getRange(record.rowNumber, COL.giftMethod, 1, 5).clearContent();
    sheet.getRange(record.rowNumber, COL.giftAction).clearContent();
    sheet.getRange(record.rowNumber, COL.updatedAt).setValue(cancelledAt);
    sheet.getRange(record.rowNumber, COL.giftAdminNote)
      .setValue(`ゲストが送金申告を取り消しました（${formatDateTime_(cancelledAt)}）${previousSummary ? ` / ${previousSummary}` : ''}`);
    setGiftStatusCellStyle_(sheet, record.rowNumber, GIFT_STATUS.unsent);
    SpreadsheetApp.flush();

    try {
      sendGiftReportCancellationNotificationEmail_({
        to: APP_CONFIG.giftNotificationEmail,
        name: record.values.name || 'ゲスト',
        guestEmail: record.values.email || '',
        previousSummary: previousSummary,
        cancelledAt: cancelledAt,
        spreadsheetUrl: getSpreadsheetUrl_(sheet)
      });
    } catch (error) {
      console.error(error && error.stack ? error.stack : error);
    }

    return buildGiftStatusResponse_(GIFT_STATUS.unsent);
  } finally {
    lock.releaseLock();
  }
}

function recordGiftCash_(guestIdRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  if (!guestId) throw new Error('guestIdがありません');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMainSheet_();
    ensureHeaders_(sheet);
    const record = findGuestRecord_(sheet, guestId);
    if (!record) throw new Error('ゲスト情報が見つかりません');
    if (!isCompleted_(record.values) || !isAttending_(record.values.ceremony, record.values.reception)) {
      throw new Error('送金情報の確認対象ではありません');
    }
    const giftStatus = normalizeGiftStatus_(record.values.giftStatus);
    if (!canShowGiftInformation_(giftStatus)) throw new Error('ご祝儀のお渡し方法はすでに確定しています');

    const now = new Date();
    sheet.getRange(record.rowNumber, COL.giftStatus).setValue(GIFT_STATUS.cash);
    sheet.getRange(record.rowNumber, COL.giftMethod).setValue('cash');
    sheet.getRange(record.rowNumber, COL.giftAction).clearContent();
    sheet.getRange(record.rowNumber, COL.updatedAt).setValue(now);
    setGiftStatusCellStyle_(sheet, record.rowNumber, GIFT_STATUS.cash);
    SpreadsheetApp.flush();
    return buildGiftStatusResponse_(GIFT_STATUS.cash);
  } finally {
    lock.releaseLock();
  }
}

function buildGiftStatusResponse_(giftStatusRaw) {
  const giftStatus = normalizeGiftStatus_(giftStatusRaw);
  return {
    ok: true,
    giftSent: isGiftLocked_(giftStatus),
    giftStatus: giftStatus,
    canShowGiftInformation: canShowGiftInformation_(giftStatus),
    canCancelGiftReport: giftStatus === GIFT_STATUS.reported
  };
}

function assertGiftInformationAvailable_(values) {
  if (!isCompleted_(values) || !isAttending_(values.ceremony, values.reception)) {
    throw new Error('送金情報の確認対象ではありません');
  }
  if (!canShowGiftInformation_(values.giftStatus)) {
    throw new Error('ご祝儀のお渡し方法が確定済みのため 送金先情報は表示できません');
  }
}

function buildGiftInformationResponse_(method) {
  const config = getGiftInformationConfig_();
  if (method === 'yucho') {
    return {
      title: 'ことら送金（ゆうちょ銀行）',
      description: 'ことら送金では 振込用の店名・預金種目・口座番号をご指定ください',
      fields: [
        giftField_('金融機関名', config.yucho.bankName),
        giftField_('金融機関コード', config.yucho.bankCode),
        giftField_('店名', config.yucho.branchName),
        giftField_('店番', config.yucho.branchCode),
        giftField_('預金種目', config.yucho.accountType),
        giftField_('口座番号', config.yucho.accountNumber),
        giftField_('口座名義', config.yucho.holderKana),
        giftField_('記号（ゆうちょ間）', config.yucho.symbol),
        giftField_('番号（ゆうちょ間）', config.yucho.number)
      ],
      note: 'ことら送金は1件10万円以下です送金前に表示された受取人名を必ずご確認ください'
    };
  }
  if (method === 'rakuten') {
    return {
      title: '銀行振込（楽天銀行）',
      description: '銀行アプリやATMで 以下の振込先をご指定ください',
      fields: [
        giftField_('金融機関名', config.rakuten.bankName),
        giftField_('銀行コード', config.rakuten.bankCode),
        giftField_('支店名', config.rakuten.branchName),
        giftField_('支店番号', config.rakuten.branchCode),
        giftField_('預金科目', config.rakuten.accountType),
        giftField_('口座番号', config.rakuten.accountNumber),
        giftField_('口座名義', config.rakuten.holderKana)
      ],
      note: '送金前に表示された受取人名を必ずご確認ください振込手数料はご利用の金融機関により異なります'
    };
  }
  return {
    title: 'PayPay',
    description: 'PayPayアプリの「送る」から 以下のPayPay IDを検索してください',
    fields: [
      giftField_('PayPay ID', config.paypay.paypayId),
      giftField_('表示名', config.paypay.displayName)
    ],
    note: '送金前に PayPayアプリに表示された名前を必ずご確認ください'
  };
}

function getGiftInformationConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty('GIFT_INFO_JSON');
  if (!raw) return PLACEHOLDER_GIFT_INFORMATION;
  try {
    const stored = JSON.parse(raw);
    return {
      yucho: mergeGiftMethodConfig_(PLACEHOLDER_GIFT_INFORMATION.yucho, stored.yucho),
      rakuten: mergeGiftMethodConfig_(PLACEHOLDER_GIFT_INFORMATION.rakuten, stored.rakuten),
      paypay: mergeGiftMethodConfig_(PLACEHOLDER_GIFT_INFORMATION.paypay, stored.paypay)
    };
  } catch (error) {
    throw new Error('送金先情報の設定形式に誤りがあります新郎新婦へお問い合わせください');
  }
}

function mergeGiftMethodConfig_(fallback, stored) {
  const source = stored && typeof stored === 'object' ? stored : {};
  return Object.keys(fallback).reduce((result, key) => {
    const value = String(source[key] || '').trim();
    result[key] = value || fallback[key];
    return result;
  }, {});
}

function giftField_(label, value) {
  return { label: label, value: String(value || '') };
}

function sendReminderEmails() {
  const daysBefore = daysBeforeWedding_(new Date());
  if (![7, 1].includes(daysBefore)) {
    Logger.log(`Reminder skipped. daysBefore=${daysBefore}`);
    return;
  }
  sendReminderEmailsByDays_(daysBefore, false);
}

function testReminder7Days() {
  sendReminderEmailsByDays_(7, true);
}

function testReminder1Day() {
  sendReminderEmailsByDays_(1, true);
}

function sendReminderEmailsByDays_(daysBefore, isTest) {
  if (![7, 1].includes(daysBefore)) throw new Error('リマインド日数を確認してください');
  return runScheduledMailBatch_(daysBefore === 7 ? 'reminder7' : 'reminder1', Boolean(isTest));
}

function sendAfterReceptionThanksEmails() {
  return sendAfterReceptionThanksEmails_(false);
}

function testAfterReceptionThanksEmails() {
  return sendAfterReceptionThanksEmails_(true);
}

/**
 * 指定ゲストの内容で、回答確認・1週間前・前日・参加御礼の確認用メールを送信します。
 * 実行しても各メールの送信日時は更新しません。
 */
function sendRequestedEmailPreviews() {
  return sendEmailPreviewsForGuest_('sfm549Eys', APP_CONFIG.previewRecipientEmail);
}

function sendEmailPreviewsForGuest_(guestIdRaw, recipientRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  const recipient = String(recipientRaw || '').trim();
  if (!guestId) throw new Error('guestIdがありません');
  if (!isValidEmail_(recipient)) throw new Error('確認用メールアドレスを確認してください');

  const sheet = getMainSheet_();
  ensureHeaders_(sheet);
  const record = findGuestRecord_(sheet, guestId);
  if (!record) throw new Error('ゲスト情報が見つかりません');
  const v = record.values;
  if (!isCompleted_(v)) throw new Error('指定ゲストの出欠回答が完了していません');

  const reminderData = {
    to: recipient,
    name: v.name || 'ゲスト',
    ceremonyAttendance: v.ceremony,
    receptionAttendance: v.reception,
    allergy: v.allergy || '',
    invitationUrl: getInvitationUrl_()
  };
  sendConfirmationEmail_({
    to: recipient,
    name: v.name || 'ゲスト',
    ceremonyAttendance: v.ceremony,
    receptionAttendance: v.reception,
    allergy: v.allergy || '',
    message: v.message || '',
    invitationUrl: getInvitationUrl_()
  });
  waitBatchEmailInterval_();
  sendReminderEmail_(Object.assign({}, reminderData, { daysBefore: 7 }));
  waitBatchEmailInterval_();
  sendReminderEmail_(Object.assign({}, reminderData, { daysBefore: 1 }));
  waitBatchEmailInterval_();
  sendAfterReceptionThanksEmail_({
    to: recipient,
    name: v.name || 'ゲスト',
    invitationUrl: getInvitationUrl_()
  });

  Logger.log(`確認用メール送信数: 4 / guestId=${guestId} / to=${recipient}`);
  return 4;
}

/**
 * 指定ゲストの内容で、送金申告通知・着金確認・送金状況確認の
 * 3種類を確認用アドレスへ送信します。送信日時やステータスは更新しません。
 */
function sendGiftEmailPreviews() {
  return sendGiftEmailPreviewsForGuest_('sfm549Eys', APP_CONFIG.previewRecipientEmail);
}

function sendGiftEmailPreviewsForGuest_(guestIdRaw, recipientRaw) {
  const guestId = normalizeGuestId_(guestIdRaw);
  const recipient = String(recipientRaw || '').trim();
  if (!guestId) throw new Error('guestIdがありません');
  if (!isValidEmail_(recipient)) throw new Error('確認用メールアドレスを確認してください');

  const sheet = getMainSheet_();
  ensureHeaders_(sheet);
  const record = findGuestRecord_(sheet, guestId);
  if (!record) throw new Error('ゲスト情報が見つかりません');
  const v = record.values;
  const previewData = {
    to: recipient,
    name: v.name || 'ゲスト',
    guestEmail: v.email || '',
    method: v.giftMethod || 'yucho',
    senderName: v.giftSenderName || v.name || '',
    declarationNote: v.giftDeclarationNote || '出席する家族3人分送金しました',
    reportedAt: v.giftReportedAt || new Date(),
    invitationUrl: getInvitationUrl_(),
    spreadsheetUrl: getSpreadsheetUrl_(sheet)
  };
  sendGiftReportNotificationEmail_(previewData);
  waitBatchEmailInterval_();
  sendGiftConfirmationEmail_(previewData);
  waitBatchEmailInterval_();
  sendGiftIssueEmail_(previewData);

  Logger.log(`送金関連の確認用メール送信数: 3 / guestId=${guestId} / to=${recipient}`);
  return 3;
}

function handleGiftMailAction(e) {
  if (!e || !e.range || e.range.getRow() < 2 || e.range.getColumn() !== COL.giftAction) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== APP_CONFIG.sheetName) return;
  const action = String(e.value || '').trim();
  if (!Object.values(GIFT_ACTION).includes(action)) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    assertDedicatedExecutionAccount_();
    ensureHeaders_(sheet);
    const rowNumber = e.range.getRow();
    const row = sheet.getRange(rowNumber, 1, 1, HEADERS.length).getValues()[0];
    const values = rowToObject_(row);
    if (!values.id) throw new Error('ゲストIDがない行ではメールを送信できません');
    if (!isValidEmail_(values.email)) throw new Error('ゲストのメールアドレスを確認してください');

    const commonData = {
      to: values.email,
      name: values.name || 'ゲスト',
      method: values.giftMethod,
      senderName: values.giftSenderName,
      declarationNote: values.giftDeclarationNote,
      invitationUrl: getInvitationUrl_()
    };
    const now = new Date();

    if (action === GIFT_ACTION.confirm) {
      if (values.giftConfirmationSentAt) throw new Error('着金確認メールはすでに送信済みです');
      if (![GIFT_STATUS.reported, GIFT_STATUS.issue].includes(values.giftStatus)) {
        throw new Error('ステータスが「確認待ち」または「要確認」のゲストを選択してください');
      }
      sendGiftConfirmationEmail_(commonData);
      sheet.getRange(rowNumber, COL.giftStatus).setValue(GIFT_STATUS.confirmed);
      sheet.getRange(rowNumber, COL.giftConfirmedAt).setValue(now);
      sheet.getRange(rowNumber, COL.giftConfirmationSentAt).setValue(now);
      sheet.getRange(rowNumber, COL.giftAdminNote).setValue('着金確認メールを送信しました');
      setGiftStatusCellStyle_(sheet, rowNumber, GIFT_STATUS.confirmed);
    } else {
      if (values.giftIssueSentAt) throw new Error('送金状況確認メールはすでに送信済みです');
      if (values.giftStatus !== GIFT_STATUS.reported) {
        throw new Error('ステータスが「確認待ち」のゲストを選択してください');
      }
      sendGiftIssueEmail_(commonData);
      sheet.getRange(rowNumber, COL.giftStatus).setValue(GIFT_STATUS.issue);
      sheet.getRange(rowNumber, COL.giftIssueSentAt).setValue(now);
      sheet.getRange(rowNumber, COL.giftAdminNote).setValue('送金状況確認メールを送信しました送金先を再表示できます');
      setGiftStatusCellStyle_(sheet, rowNumber, GIFT_STATUS.issue);
    }
    sheet.getRange(rowNumber, COL.updatedAt).setValue(now);
  } catch (error) {
    const rowNumber = e.range.getRow();
    sheet.getRange(rowNumber, COL.giftAdminNote).setValue(`メール操作エラー: ${error.message || error}`);
    console.error(error && error.stack ? error.stack : error);
  } finally {
    e.range.clearContent();
    lock.releaseLock();
  }
}

function sendPendingGiftReportNotifications() {
  const sheet = getMainSheet_();
  ensureHeaders_(sheet);
  const records = readRecords_(sheet);
  let sentCount = 0;
  records.forEach(record => {
    const v = record.values;
    if (v.giftStatus !== GIFT_STATUS.reported || !v.giftReportedAt || v.giftHostNotifiedAt) return;
    if (sentCount > 0) waitBatchEmailInterval_();
    try {
      sendGiftReportNotificationEmail_({
        to: APP_CONFIG.giftNotificationEmail,
        name: v.name || 'ゲスト',
        guestEmail: v.email || '',
        method: v.giftMethod,
        senderName: v.giftSenderName,
        declarationNote: v.giftDeclarationNote,
        reportedAt: v.giftReportedAt,
        spreadsheetUrl: getSpreadsheetUrl_(sheet)
      });
      const now = new Date();
      sheet.getRange(record.rowNumber, COL.giftHostNotifiedAt).setValue(now);
      sheet.getRange(record.rowNumber, COL.giftAdminNote).setValue('未送信だった送金申告通知メールを自動送信しました');
      sentCount++;
    } catch (error) {
      sheet.getRange(record.rowNumber, COL.giftAdminNote)
        .setValue(`送金申告通知メールの自動再送に失敗しました: ${error.message || error}`);
      console.error(error && error.stack ? error.stack : error);
    }
  });
  Logger.log(`送金申告通知メールの自動再送数: ${sentCount}`);
  return sentCount;
}

function sendAfterReceptionThanksEmails_(isTest) {
  if (!isTest && new Date().getTime() < new Date(APP_CONFIG.receptionEndIso).getTime()) {
    Logger.log('Thanks mail skipped. Reception has not ended yet.');
    return 0;
  }
  return runScheduledMailBatch_('thanks', Boolean(isTest));
}

// User input must remain literal text, including when copied into another sheet.
function sheetLiteral_(value) {
  const text = String(value == null ? '' : value);
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

function setConfirmationDelivery_(id, submittedAt, state) {
  PropertiesService.getScriptProperties().setProperty('confirmation:' + id,
    JSON.stringify({ submittedAt: new Date(submittedAt).getTime(), state }));
}

function confirmationDeliveryNeedsReview_(values) {
  const raw = PropertiesService.getScriptProperties().getProperty('confirmation:' + values.id);
  if (!raw) return false;
  const saved = JSON.parse(raw);
  return saved.submittedAt === new Date(values.submittedAt).getTime() &&
    ['sending', 'unknown', 'sent'].includes(saved.state);
}

function scheduledMailSpec_(kind) {
  const specs = {
    reminder7: {column: COL.reminder7SentAt, field: 'reminder7SentAt', days: 7},
    reminder1: {column: COL.reminder1SentAt, field: 'reminder1SentAt', days: 1},
    thanks: {column: COL.thanksSentAt, field: 'thanksSentAt'}
  };
  if (!specs[kind]) throw new Error('メール種別が不正です');
  return specs[kind];
}

function mailRecipientCost_(to) {
  return 1 + (APP_CONFIG.bccEmail && APP_CONFIG.bccEmail.toLowerCase() !== String(to).toLowerCase() ? 1 : 0);
}

function scheduledMailEligible_(v) {
  return isCompleted_(v) && isValidEmail_(v.email) && isAttending_(v.ceremony, v.reception);
}

// Shared lock and a durable per-guest ledger prevent overlapping triggers and ambiguous retries.
// Editor-only test mode redirects every recipient to the dedicated mailbox and never stamps sheets.
function runScheduledMailBatch_(kind, preview, fixtureRecords) {
  assertDedicatedExecutionAccount_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) { Logger.log('他の送信処理中のためスキップ'); return 0; }
  try {
    const spec = scheduledMailSpec_(kind);
    const sheet = fixtureRecords ? null : getMainSheet_();
    const records = fixtureRecords || readRecords_(sheet);
    const properties = PropertiesService.getScriptProperties();
    const seen = new Set();
    const duplicates = new Set();
    records.forEach(r => { if (seen.has(r.values.id)) duplicates.add(r.values.id); seen.add(r.values.id); });
    let sent = 0, budget = MailApp.getRemainingDailyQuota();
    const started = Date.now();
    for (const record of records) {
      const v = record.values;
      if (!v.id || duplicates.has(v.id) || !scheduledMailEligible_(v) || (!preview && v[spec.field])) continue;
      if (Date.now() - started > 240000) { Logger.log('実行時間上限に備えて中断。残りは未送信'); break; }
      const key = 'batch:' + (preview ? 'preview-20261206:' : '') + kind + ':' + APP_CONFIG.weddingDateYmd + ':' + v.id;
      if (properties.getProperty(key)) { Logger.log('記録済みまたは要確認のためスキップ: ' + key); continue; }
      const to = preview ? APP_CONFIG.senderEmail : v.email;
      const cost = mailRecipientCost_(to);
      if (budget < cost || MailApp.getRemainingDailyQuota() < cost) { Logger.log('送信枠不足。残りは未送信'); break; }
      if (sent) waitBatchEmailInterval_();
      properties.setProperty(key, 'sending');
      try {
        const data = {to, name: preview ? '一斉送信確認用 ' + (sent + 1) : v.name || 'ゲスト',
          ceremonyAttendance: v.ceremony, receptionAttendance: v.reception,
          allergy: preview ? 'なし' : v.allergy || '', invitationUrl: getInvitationUrl_(), daysBefore: spec.days};
        budget -= cost;
        if (kind === 'thanks') sendAfterReceptionThanksEmail_(data);
        else sendReminderEmail_(data);
        properties.setProperty(key, 'sent');
        sent++;
        if (!preview) {
          const now = new Date();
          sheet.getRange(record.rowNumber, spec.column).setValue(now);
          sheet.getRange(record.rowNumber, COL.updatedAt).setValue(now);
          SpreadsheetApp.flush();
        }
      } catch (error) {
        // Never automatically retry an uncertain send; continue with other eligible guests.
        if (properties.getProperty(key) !== 'sent') properties.setProperty(key, 'unknown');
        console.error('一斉送信の要確認: ' + key + ' / ' + String(error));
      }
    }
    Logger.log(JSON.stringify({kind, preview, sent, duplicateIds: duplicates.size, remainingQuota: MailApp.getRemainingDailyQuota()}));
    return sent;
  } finally { lock.releaseLock(); }
}

function verifyBulkEmailReadiness() {
  assertDedicatedExecutionAccount_();
  const records = readRecords_(getMainSheet_());
  const eligible = records.filter(r => scheduledMailEligible_(r.values));
  const result = {remainingQuota: MailApp.getRemainingDailyQuota(),
    eligibleGuests: eligible.length, recipientsIncludingBcc: eligible.reduce((n,r) => n + mailRecipientCost_(r.values.email),0),
    triggers: ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()),
    pending: {}, ledger: {sent:0, sending:0, unknown:0}};
  for (const kind of ['reminder7','reminder1','thanks']) {
    const spec = scheduledMailSpec_(kind);
    result.pending[kind] = eligible.filter(r => !r.values[spec.field]).length;
  }
  const ledger = PropertiesService.getScriptProperties().getProperties();
  Object.keys(ledger).filter(k => k.startsWith('batch:') && !k.startsWith('batch:preview-')).forEach(k => {
    if (Object.prototype.hasOwnProperty.call(result.ledger,ledger[k])) result.ledger[ledger[k]]++;
  });
  Logger.log(JSON.stringify(result));
  return result;
}

function sendBulkEmailSmokeTest() {
  const records = [1,2,3].map(i => ({rowNumber:0,values:{id:'smoke-' + i,
    name:'確認用',email:APP_CONFIG.senderEmail,ceremony:'出席',reception:'出席',allergy:'なし'}}));
  return runScheduledMailBatch_('thanks', true, records);
}

function sendConfirmationEmail_(data) {
  const subject = '【ご回答確認】Yusuke & Aika Wedding Invitation';
  const textBody = buildConfirmationText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.invitationUrl);
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody
  });
}

function sendReminderEmail_(data) {
  const subject = data.daysBefore === 7
    ? '【1週間前リマインド】Yusuke & Aika Wedding'
    : '【前日リマインド】Yusuke & Aika Wedding';
  const textBody = buildReminderText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.invitationUrl);
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody
  });
}

function sendAfterReceptionThanksEmail_(data) {
  const subject = '【御礼】本日はありがとうございました';
  const textBody = buildAfterReceptionThanksText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.invitationUrl);
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody
  });
}

function sendGiftReportNotificationEmail_(data) {
  const subject = `【送金申告】${data.name} 様から送金完了の連絡がありました`;
  const textBody = buildGiftReportNotificationText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.spreadsheetUrl, 'ゲスト一覧を開く');
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody,
    skipBcc: true
  });
}

function sendGiftReportCancellationNotificationEmail_(data) {
  const subject = `【送金申告取消】${data.name} 様が送金完了の連絡を取り消しました`;
  const textBody = buildGiftReportCancellationNotificationText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.spreadsheetUrl, 'ゲスト一覧を開く');
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody,
    skipBcc: true
  });
}

function sendGiftConfirmationEmail_(data) {
  const subject = '【ご送金確認】Yusuke & Aika Wedding';
  const textBody = buildGiftConfirmationText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.invitationUrl);
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody
  });
}

function sendGiftIssueEmail_(data) {
  const subject = '【ご送金状況のご確認】Yusuke & Aika Wedding';
  const textBody = buildGiftIssueText_(data);
  const htmlBody = buildHtmlMail_(subject, textBody, data.invitationUrl);
  sendWeddingEmail_({
    to: data.to,
    subject: subject,
    body: textBody,
    htmlBody: htmlBody
  });
}

function sendWeddingEmail_(data) {
  assertDedicatedExecutionAccount_();
  const message = {
    to: data.to,
    subject: data.subject,
    name: APP_CONFIG.senderName,
    body: data.body,
    htmlBody: data.htmlBody
  };
  const bcc = String(APP_CONFIG.bccEmail || '').trim();
  if (!data.skipBcc && bcc && bcc.toLowerCase() !== String(data.to || '').trim().toLowerCase()) {
    message.bcc = bcc;
  }
  MailApp.sendEmail(message);
}

function waitBatchEmailInterval_() {
  Utilities.sleep(APP_CONFIG.batchEmailIntervalMs);
}

// デプロイ前に専用アカウントで実行する。メールや回答データは変更しない。
function verifyEmailConfiguration() {
  assertConfirmationEmailReady_(APP_CONFIG.senderEmail);
  Logger.log('確認メール設定: OK / 実行アカウント: ' + APP_CONFIG.senderEmail);
}

// 専用アドレスへ確認メールを1通送る。ゲストの回答・送信記録は変更しない。
function testConfirmationEmailToSender() {
  assertConfirmationEmailReady_(APP_CONFIG.senderEmail);
  sendConfirmationEmail_({
    to: APP_CONFIG.senderEmail,
    name: '送信確認テスト',
    ceremonyAttendance: '出席',
    receptionAttendance: '出席',
    allergy: 'なし',
    message: '確認メールの動作確認ですゲストの回答内容は変更していません',
    invitationUrl: getInvitationUrl_()
  });
  Logger.log('確認メール1通の送信完了: ' + APP_CONFIG.senderEmail);
}

function assertConfirmationEmailReady_(recipient) {
  assertDedicatedExecutionAccount_();
  const bcc = String(APP_CONFIG.bccEmail || '').trim().toLowerCase();
  const required = bcc && bcc !== String(recipient || '').trim().toLowerCase() ? 2 : 1;
  if (MailApp.getRemainingDailyQuota() < required) {
    throw new Error('確認メールの送信上限に達しています時間をおいて もう一度お試しください');
  }
}

function assertDedicatedExecutionAccount_() {
  const expectedEmail = String(APP_CONFIG.senderEmail || '').trim().toLowerCase();
  const effectiveEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  if (effectiveEmail !== expectedEmail) {
    const actual = effectiveEmail || '取得できませんでした';
    throw new Error(`GASの実行アカウントが正しくありません期待値: ${expectedEmail} / 実行中: ${actual}`);
  }
}

function buildConfirmationText_(data) {
  const closing = isAttending_(data.ceremonyAttendance, data.receptionAttendance)
    ? '当日お会いできますことを \n心より楽しみにしております！'
    : 'またお会いできる日を\n楽しみにしております';
  const messageParagraph = data.message ? `\n\n【メッセージ】\n${data.message}` : '';
  return `${data.name} 様\n\n結婚式へのご出欠について \nご回答いただき \n誠にありがとうございます\n以下の内容で承りました\n\n【挙式】${data.ceremonyAttendance}\n【披露宴】${data.receptionAttendance}\n【アレルギー】${data.allergy || 'なし'}${messageParagraph}\n\n【日時】${APP_CONFIG.weddingDateLabel}\n受付 ${APP_CONFIG.checkInTimeLabel}\n挙式 ${APP_CONFIG.ceremonyTimeLabel}\n披露宴 ${APP_CONFIG.receptionTimeLabel}\n\n\n【会場】${APP_CONFIG.venueName}\n${APP_CONFIG.venueUrl}\n\nGoogle Map：${APP_CONFIG.mapUrl}\n\n招待状URL：\n${data.invitationUrl}\n\n${closing}\n\nYusuke & Aika`;
}

function buildReminderText_(data) {
  const timing = data.daysBefore === 7 ? '1週間前' : '前日';
  const meetingDay = data.daysBefore === 1 ? '明日' : '当日';
  return `${data.name} 様\n\n結婚式${timing}のリマインドです\n${meetingDay}はお気をつけて\nお越しください！\n\n【日時】${APP_CONFIG.weddingDateLabel}\n受付 ${APP_CONFIG.checkInTimeLabel}\n挙式 ${APP_CONFIG.ceremonyTimeLabel}\n披露宴 ${APP_CONFIG.receptionTimeLabel}\n\n【会場】${APP_CONFIG.venueName}\n${APP_CONFIG.venueUrl}\n\nGoogle Map：${APP_CONFIG.mapUrl}\n\n【ご回答内容】\n挙式：${data.ceremonyAttendance}\n披露宴：${data.receptionAttendance}\nアレルギー：${data.allergy || 'なし'}\n\n招待状URL：\n${data.invitationUrl}\n\n皆様と${meetingDay}お会いできますことを \n心より楽しみにしております！\n\nYusuke & Aika`;
}

function buildAfterReceptionThanksText_(data) {
  return `${data.name} 様\n\n本日は私たちの結婚式に\nご参加いただき \n誠にありがとうございました！\n皆様と大切な時間を過ごすことができ \n心より感謝しております！\n\n今後ともどうぞ\nよろしくお願いいたします！\n\n\n\n\n\n\n\nあれ どうやら結婚式はまだ\n\n終わっていないようですよ...？\n\nもう一度招待状を開いて \n\n最後の謎に挑戦しましょう！\n\n招待状URL：\n${data.invitationUrl}\n\nYusuke & Aika`;
}

function buildGiftReportNotificationText_(data) {
  const senderLine = data.senderName || 'ゲスト名と同じ または未入力';
  const noteLine = data.declarationNote || 'なし';
  return `送金完了のご連絡がありました\n口座・PayPayの着金をご確認ください\n\n【ゲスト名】${data.name}\n【ゲストのメールアドレス】${data.guestEmail || '未登録'}\n【送金方法】${getGiftMethodLabel_(data.method)}\n【送金元名義】${senderLine}\n【送金についてのメモ】${noteLine}\n【申告日時】${formatDateTime_(data.reportedAt)}\n\n現在のステータスは「確認待ち」です\n着金を確認できた場合は ゲスト一覧の「メール操作」で\n「${GIFT_ACTION.confirm}」を選択してください\n確認できない場合は「${GIFT_ACTION.issue}」を選択してください\n\nYusuke & Aika Wedding Invitation`;
}

function buildGiftReportCancellationNotificationText_(data) {
  return `${data.name} 様が 送金完了のご連絡を取り消しました\n\n【ゲスト名】${data.name}\n【ゲストのメールアドレス】${data.guestEmail || '未登録'}\n【取消日時】${formatDateTime_(data.cancelledAt)}\n${data.previousSummary ? `【取消前の内容】${data.previousSummary}\n` : ''}\nステータスは「未送金」に戻り ゲストは送金先を再度表示できます\n\nYusuke & Aika Wedding Invitation`;
}

function buildGiftConfirmationText_(data) {
  const details = buildGiftDeclarationDetailsText_(data);
  return `${data.name} 様\n\nご送金を確認いたしました\nお心遣いをいただき 誠にありがとうございます${details}\n\n万一 お心当たりの内容と異なる場合は \nこのメールへご返信ください\n\n招待状URL：\n${data.invitationUrl}\n\n当日お会いできますことを \n心より楽しみにしております\n\nYusuke & Aika`;
}

function buildGiftIssueText_(data) {
  const details = buildGiftDeclarationDetailsText_(data);
  return `${data.name} 様\n\n招待状から送金完了のご連絡をいただきましたが \n現時点では該当する入金を確認できておりません\n行き違いでしたら申し訳ございません${details}\n\nお手数ですが 送金アプリの履歴が「完了」に\nなっているか 送金先名義に誤りがないかを\nご確認いただけますでしょうか\n\n送金が完了していなかった場合は \n招待状から送金先を再度表示していただけます\n銀行振込・PayPay・当日現金もお選びいただけます\n\n招待状URL：\n${data.invitationUrl}\n\nご不明な点がございましたら \nこのメールへご返信ください\n\nYusuke & Aika`;
}

function buildGiftDeclarationDetailsText_(data) {
  const lines = [];
  if (data.method) lines.push(`【送金方法】${getGiftMethodLabel_(data.method)}`);
  if (data.senderName) lines.push(`【送金元名義】${data.senderName}`);
  if (data.declarationNote) lines.push(`【送金についてのメモ】${data.declarationNote}`);
  return lines.length ? `\n\n${lines.join('\n')}` : '';
}

function buildHtmlMail_(title, textBody, invitationUrl, linkLabel) {
  const titleHtml = buildHtmlMailTitle_(title);
  const bodyHtml = buildHtmlMailParagraphs_(textBody);
  const safeLinkLabel = escapeHtml_(linkLabel || '招待状を開く');
  return `
    <div style="margin:0;padding:12px 8px;background:#fff8f3;color:#392724;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue','Hiragino Kaku Gothic ProN','Yu Gothic',sans-serif;font-size:16px;line-height:1.75;-webkit-text-size-adjust:100%;">
      <div style="max-width:600px;margin:0 auto;padding:24px 18px;border:1px solid #e3c7af;border-radius:20px;background:#fffdfb;">
        <h1 style="margin:0 0 20px;color:#7a1d33;font-size:20px;line-height:1.5;font-weight:700;word-break:keep-all;">${titleHtml}</h1>
        <div style="margin:0;overflow-wrap:anywhere;word-break:break-word;">${bodyHtml}</div>
        <p style="margin:24px 0 0;"><a href="${escapeHtml_(invitationUrl)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#7a1d33;color:#fff;font-size:16px;font-weight:700;line-height:1.5;text-decoration:none;">${safeLinkLabel}</a></p>
      </div>
    </div>`;
}

function buildHtmlMailTitle_(title) {
  const match = String(title || '').match(/^(【[^】]+】)\s*(.*)$/);
  if (!match || !match[2]) return escapeHtml_(title);
  return `${escapeHtml_(match[1])}<span style="display:block;">${escapeHtml_(match[2])}</span>`;
}

function buildHtmlMailParagraphs_(textBody) {
  let gap = 0;
  return String(textBody || '')
    .replace(/\r\n?/g, '\n')
    .split(/(\n{2,})/)
    .map(part => {
      if (/^\n+$/.test(part)) {
        // Preserve the deliberate pause before the final puzzle invitation.
        gap = 18 + Math.max(0, part.length - 2) * 16;
        return '';
      }
      if (!part) return '';
      // Two blank lines before the venue use the email's 28px line height.
      if (gap === 34 && part.startsWith('【会場】')) gap = 56;
      const margin = gap ? `${gap}px 0 0` : '0';
      const scheduleLines = part.split('\n');
      if (scheduleLines.length === 4 && scheduleLines[0].startsWith('【日時】') &&
          scheduleLines[1].startsWith('受付 ') && scheduleLines[2].startsWith('挙式 ') &&
          scheduleLines[3].startsWith('披露宴 ')) {
        // Separate table rows avoid a quoted-text boundary plus <br> becoming an empty line in mail apps.
        const rows = scheduleLines.map(line =>
          `<tr><td style="padding:0;margin:0;font-size:16px;line-height:28px;mso-line-height-rule:exactly;vertical-align:top;">${escapeHtml_(line)}</td></tr>`
        ).join('');
        return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:${margin};border-collapse:collapse;border-spacing:0;font-family:inherit;color:inherit;"><tbody>${rows}</tbody></table>`;
      }
      const lines = part.split('\n').map(buildHtmlMailLine_).join('<br>');
      return `<p style="margin:${margin};">${lines}</p>`;
    })
    .join('');
}

function buildHtmlMailLine_(line) {
  // Keep natural Japanese phrases together on narrow email screens.
  const phrases = {
    '皆様と大切な時間を過ごすことができ ': ['皆様と大切な時間を', '過ごすことができ '],
    '結婚式1週間前のリマインドです': ['結婚式1週間前の', 'リマインドです'],
    '結婚式前日のリマインドです': ['結婚式前日の', 'リマインドです']
  };
  if (!phrases[line]) return escapeHtml_(line);
  return phrases[line].map(phrase =>
    `<span style="display:inline-block;white-space:nowrap;">${escapeHtml_(phrase)}</span>`
  ).join('');
}

function resetTriggers_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    const handler = trigger.getHandlerFunction();
    if ([
      'sendReminderEmails',
      'sendAfterReceptionThanksEmails',
      'sendPendingGiftReportNotifications',
      'handleGiftMailAction'
    ].includes(handler)) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('sendReminderEmails')
    .timeBased()
    .everyDays(1)
    .atHour(APP_CONFIG.reminderHour)
    .create();
  ScriptApp.newTrigger('sendAfterReceptionThanksEmails')
    .timeBased()
    .everyDays(1)
    .atHour(APP_CONFIG.thanksHour)
    .create();
}

function getMainSheet_() {
  const ss = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId);
  return APP_CONFIG.sheetName ? ss.getSheetByName(APP_CONFIG.sheetName) : ss.getSheets()[0];
}

function getPredictionSheet_() {
  const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId);
  let sheet = spreadsheet.getSheetByName(APP_CONFIG.predictionSheetName);
  if (!sheet) {
    sheet = spreadsheet.getSheetByName('WEDDING PREDICTION');
    if (sheet) {
      sheet.setName(APP_CONFIG.predictionSheetName);
      if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, PREDICTION_HEADERS.length).clearContent();
      sheet.getRange(1, 1, 1, PREDICTION_HEADERS.length).setValues([PREDICTION_HEADERS]);
      const validation = SpreadsheetApp.newDataValidation()
        .requireValueInList(PREDICTION_QUESTIONS.map(question => question.id), true)
        .setAllowInvalid(false)
        .build();
      sheet.getRange(2, 3, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(validation);
    }
  }
  if (!sheet) {
    throw new Error('Wedding Song VoteシートがありませんGASエディタからsetupを実行してください');
  }
  return sheet;
}

function ensurePredictionSheet_() {
  const spreadsheet = SpreadsheetApp.openById(APP_CONFIG.spreadsheetId);
  let sheet = spreadsheet.getSheetByName(APP_CONFIG.predictionSheetName);
  if (!sheet) {
    sheet = spreadsheet.getSheetByName('WEDDING PREDICTION');
    if (sheet) {
      sheet.setName(APP_CONFIG.predictionSheetName);
      if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.min(sheet.getMaxColumns(), PREDICTION_HEADERS.length)).clearContent();
    } else {
      sheet = spreadsheet.insertSheet(APP_CONFIG.predictionSheetName);
    }
  }

  const oldHeaderWidth = Math.min(sheet.getMaxColumns(), 7);
  const oldHeaders = sheet.getRange(1, 1, 1, oldHeaderWidth).getValues()[0];
  const isLegacySchema = oldHeaders[3] === '質問' || oldHeaders[5] === '正解';
  if (isLegacySchema && sheet.getLastRow() >= 2) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, oldHeaderWidth).clearContent();
  }
  if (sheet.getMaxColumns() < PREDICTION_HEADERS.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), PREDICTION_HEADERS.length - sheet.getMaxColumns());
  }
  if (sheet.getMaxColumns() > PREDICTION_HEADERS.length) {
    sheet.deleteColumns(PREDICTION_HEADERS.length + 1, sheet.getMaxColumns() - PREDICTION_HEADERS.length);
  }

  const current = sheet.getRange(1, 1, 1, PREDICTION_HEADERS.length).getValues()[0];
  const needsUpdate = PREDICTION_HEADERS.some((header, index) => String(current[index] || '') !== header);
  if (needsUpdate) sheet.getRange(1, 1, 1, PREDICTION_HEADERS.length).setValues([PREDICTION_HEADERS]);

  const availableRows = Math.max(sheet.getMaxRows() - 1, 1);
  const questionValidation = SpreadsheetApp.newDataValidation()
    .requireValueInList(PREDICTION_QUESTIONS.map(question => question.id), true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, 3, availableRows, 1).setDataValidation(questionValidation);
  sheet.getRange(2, 5, availableRows, 1).setNumberFormat('yyyy/mm/dd hh:mm:ss');
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, PREDICTION_HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#f8e9df');
  sheet.setColumnWidth(1, 130);
  sheet.setColumnWidth(2, 160);
  sheet.setColumnWidth(3, 90);
  sheet.setColumnWidth(4, 190);
  sheet.setColumnWidth(5, 170);
  sheet.getRange(2, 4, availableRows, 1).setWrap(true);
  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), PREDICTION_HEADERS.length)
    .setVerticalAlignment('middle');
  return sheet;
}

function ensureHeaders_(sheet) {
  if (sheet.getMaxColumns() < HEADERS.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), HEADERS.length - sheet.getMaxColumns());
  }
  const legacyInvitationUrlColumn = 12;
  const legacyHeader = String(sheet.getRange(1, legacyInvitationUrlColumn).getValue() || '').trim();
  if (legacyHeader === '招待状URL') {
    throw new Error('スプレッドシートが旧形式ですGASエディタからsetupを実行してください');
  }
  const current = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  const needsUpdate = HEADERS.some((header, index) => String(current[index] || '') !== header);
  if (needsUpdate) sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
}

function setupGoshugiPayColumn_(sheet) {
  const validation = SpreadsheetApp.newDataValidation()
    .requireValueInList(['振込完了', '非表示'], true).setAllowInvalid(false).build();
  sheet.getRange(2, COL.goshugiPay, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(validation);
}

function removeLegacyInvitationUrlColumn_(sheet) {
  const legacyInvitationUrlColumn = 12;
  const header = String(sheet.getRange(1, legacyInvitationUrlColumn).getValue() || '').trim();
  if (header === '招待状URL') sheet.deleteColumn(legacyInvitationUrlColumn);
}

function removeLegacyGiftColumns_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    .map(value => String(value || '').trim());
  const giftStart = headers.indexOf('ご祝儀ステータス') + 1;
  const invitationMessageColumn = headers.indexOf('Dear Guestメッセージ') + 1;
  if (giftStart > 0 && invitationMessageColumn > giftStart) {
    sheet.deleteColumns(giftStart, invitationMessageColumn - giftStart);
  }
  if (sheet.getMaxColumns() > HEADERS.length) {
    sheet.deleteColumns(HEADERS.length + 1, sheet.getMaxColumns() - HEADERS.length);
  }
}

function ensureGiftStatusColumn_(sheet) {
  const validation = SpreadsheetApp.newDataValidation()
    .requireValueInList([
      GIFT_STATUS.unsent,
      GIFT_STATUS.reported,
      GIFT_STATUS.confirmed,
      GIFT_STATUS.issue,
      GIFT_STATUS.cash
    ], true)
    .setAllowInvalid(false)
    .build();
  const availableRows = Math.max(sheet.getMaxRows() - 1, 1);
  sheet.getRange(2, COL.giftStatus, availableRows, 1).setDataValidation(validation);

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const rowCount = lastRow - 1;
    const ids = sheet.getRange(2, COL.id, rowCount, 1).getValues();
    const statuses = sheet.getRange(2, COL.giftStatus, rowCount, 1).getValues();
    let changed = false;
    statuses.forEach((row, index) => {
      if (!String(ids[index][0] || '').trim()) return;
      const normalized = normalizeGiftStatus_(row[0]);
      if (String(row[0] || '').trim() !== normalized) {
        row[0] = normalized;
        changed = true;
      }
    });
    if (changed) sheet.getRange(2, COL.giftStatus, rowCount, 1).setValues(statuses);
    applyGiftStatusStyles_(sheet, statuses);
  }
}

function ensureGiftActionColumn_(sheet) {
  const validation = SpreadsheetApp.newDataValidation()
    .requireValueInList([GIFT_ACTION.confirm, GIFT_ACTION.issue], true)
    .setAllowInvalid(false)
    .setHelpText('メールを送信する場合だけ操作を選択してください送信後は自動で空欄に戻ります')
    .build();
  const availableRows = Math.max(sheet.getMaxRows() - 1, 1);
  sheet.getRange(2, COL.giftAction, availableRows, 1).setDataValidation(validation);
}

function formatSheet_(sheet) {
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#f8e9df');
  sheet.autoResizeColumns(1, HEADERS.length);
  sheet.setColumnWidth(COL.invitationMessage, 360);
  sheet.getRange(2, COL.invitationMessage, Math.max(sheet.getMaxRows() - 1, 1), 1).setWrap(true);
  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), HEADERS.length).setVerticalAlignment('middle');
}

function readRecords_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  return rows.map((row, index) => ({ rowNumber: index + 2, values: rowToObject_(row) })).filter(record => record.values.id);
}

function findGuestRecord_(sheet, guestId) {
  const target = normalizeGuestId_(guestId);
  return readRecords_(sheet).find(record => normalizeGuestId_(record.values.id) === target) || null;
}

function rowToObject_(row) {
  return {
    id: String(row[COL.id - 1] || '').trim(),
    name: String(row[COL.name - 1] || '').trim(),
    email: String(row[COL.email - 1] || '').trim(),
    ceremony: String(row[COL.ceremony - 1] || '').trim(),
    reception: String(row[COL.reception - 1] || '').trim(),
    allergy: String(row[COL.allergy - 1] || '').trim(),
    submittedAt: row[COL.submittedAt - 1],
    confirmationSentAt: row[COL.confirmationSentAt - 1],
    reminder7SentAt: row[COL.reminder7SentAt - 1],
    reminder1SentAt: row[COL.reminder1SentAt - 1],
    updatedAt: row[COL.updatedAt - 1],
    message: String(row[COL.message - 1] || '').trim(),
    thanksSentAt: row[COL.thanksSentAt - 1],
    invitationMessage: String(row[COL.invitationMessage - 1] || '').trim(),
    goshugiPay: String(row[COL.goshugiPay - 1] || '').trim()
  };
}

function isCompleted_(values) {
  return Boolean(normalizeAttendance_(values.ceremony) && normalizeAttendance_(values.reception));
}

function isAttending_(ceremony, reception) {
  return normalizeAttendance_(ceremony) === '出席' || normalizeAttendance_(reception) === '出席';
}

function normalizeGiftStatus_(value) {
  const status = String(value || '').trim();
  const normalized = LEGACY_GIFT_STATUS[status] || status;
  if ([
    GIFT_STATUS.unsent,
    GIFT_STATUS.reported,
    GIFT_STATUS.confirmed,
    GIFT_STATUS.issue,
    GIFT_STATUS.cash
  ].includes(normalized)) {
    return normalized;
  }
  return GIFT_STATUS.unsent;
}

function isGiftLocked_(value) {
  const status = normalizeGiftStatus_(value);
  return !canShowGiftInformation_(status);
}

function canShowGiftInformation_(value) {
  const status = normalizeGiftStatus_(value);
  return status === GIFT_STATUS.unsent || status === GIFT_STATUS.issue;
}

function applyGiftStatusStyles_(sheet, statuses) {
  if (!statuses.length) return;
  const backgrounds = statuses.map(row => [getGiftStatusStyle_(row[0]).background]);
  const colors = statuses.map(row => [getGiftStatusStyle_(row[0]).color]);
  const range = sheet.getRange(2, COL.giftStatus, statuses.length, 1);
  range.setBackgrounds(backgrounds).setFontColors(colors).setFontWeight('bold');
}

function setGiftStatusCellStyle_(sheet, rowNumber, status) {
  const style = getGiftStatusStyle_(status);
  sheet.getRange(rowNumber, COL.giftStatus)
    .setBackground(style.background)
    .setFontColor(style.color)
    .setFontWeight('bold');
}

function getGiftStatusStyle_(statusRaw) {
  const status = normalizeGiftStatus_(statusRaw);
  if (status === GIFT_STATUS.reported) return { background: '#fff1c7', color: '#7a5410' };
  if (status === GIFT_STATUS.confirmed) return { background: '#e3f2df', color: '#37613c' };
  if (status === GIFT_STATUS.issue) return { background: '#fbe2df', color: '#913838' };
  if (status === GIFT_STATUS.cash) return { background: '#eee8e4', color: '#5f514d' };
  return { background: '#ffffff', color: '#665956' };
}

function normalizeAttendance_(value) {
  const v = String(value || '').trim();
  if (['出席', '参加', 'attend', 'yes', '参加する'].includes(v)) return '出席';
  if (['欠席', '不参加', 'decline', 'no', '参加しない'].includes(v)) return '欠席';
  return '';
}

function normalizeGuestId_(value) {
  return String(value || '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
}

function getInvitationUrl_() {
  return APP_CONFIG.baseInvitationUrl.replace(/\/?$/, '/');
}

function getSpreadsheetUrl_(sheet) {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(APP_CONFIG.spreadsheetId)}/edit#gid=${sheet.getSheetId()}`;
}

function getGiftMethodLabel_(methodRaw) {
  const method = String(methodRaw || '').trim().toLowerCase();
  return GIFT_METHOD_LABELS[method] || method || '未記録';
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function formatDateTime_(date) {
  return Utilities.formatDate(new Date(date), APP_CONFIG.timeZone, 'yyyy/MM/dd HH:mm:ss');
}

function daysBeforeWedding_(date) {
  const today = dateOnly_(date);
  const wedding = dateOnly_(new Date(APP_CONFIG.weddingDateIso));
  return Math.round((wedding.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

function dateOnly_(date) {
  const y = Utilities.formatDate(new Date(date), APP_CONFIG.timeZone, 'yyyy');
  const m = Utilities.formatDate(new Date(date), APP_CONFIG.timeZone, 'MM');
  const d = Utilities.formatDate(new Date(date), APP_CONFIG.timeZone, 'dd');
  return new Date(`${y}-${m}-${d}T00:00:00+09:00`);
}

function parsePostParams_(e) {
  if (!e) return {};
  if (e.postData && e.postData.contents) {
    const type = e.postData.type || '';
    if (type.includes('application/json')) return JSON.parse(e.postData.contents);
  }
  return (e.parameter || {});
}

function output_(payload, callback) {
  const json = JSON.stringify(payload);
  if (callback) {
    const safeCallback = String(callback).replace(/[^\w.$]/g, '');
    return ContentService.createTextOutput(`${safeCallback}(${json});`).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function escapeHtml_(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
