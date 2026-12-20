(() => {
  'use strict';

  const config = window.WEDDING_CONFIG || {};
  const GUEST_ID_STORAGE_KEY = 'yusuke-aika-wedding-guest-id-v1';
  const GIFT_STATUS = Object.freeze({
    unsent: '未送金',
    reported: '確認待ち',
    confirmed: '着金確認済み',
    issue: '要確認',
    cash: '現金'
  });
  let countdownStart = NaN;
  let countdownSyncTime = 0;
  let countdownServerTime = 0;
  let updateCountdown = () => {};
  const els = {};
  let guestId = '';
  let thanksEntry = null;
  let thanksEntryPending = false;
  let thanksEntryRequiresId = false;
  let latestStatus = { completed: false, attending: false, receptionAttending: false, invitationMessage: '', prediction: null };
  const predictionSelections = new Map();
  let predictionSubmitting = false;
  let currentSlide = 0;
  let authenticated = false;
  let anonymousMode = false;
  let authGeneration = 0;
  let unverifiedSubmission = null;
  let lastGiftTrigger = null;
  let giftRequestSequence = 0;
  let pendingGiftConfirmation = '';
  let currentGiftMethod = '';
  let lastCotraGuideTrigger = null;
  let fadeInObserver = null;
  let handwritingObserver = null;
  const handwritingFallbackNodes = new Set();
  let handwritingMaskId = 0;
  const QUIZ_QUESTION_COUNT = 5;
  const QUIZ_QUESTIONS = [
    { question: '新郎の血液型は？', options: ['A型', 'B型', 'C型', 'D型'], answer: 'A型', explanation: 'A型っぽいってよく言われてきました' },
    { question: '新郎の実家で昔飼っていたのは？', options: ['犬', '猫'], answer: '犬', explanation: '犬・猫どちらも好きですよ！' },
    { question: '新郎・新婦が好きなプロ野球球団は？', options: ['阪神タイガース', '読売ジャイアンツ', '横浜DeNAベイスターズ', 'ヤクルトスワローズ', '広島カープ', '中日ドラゴンズ'], answer: '阪神タイガース', explanation: '他球団ファンの方 すみません！' },
    { question: '新郎の誕生月は？', options: ['2月', '3月', '5月', '7月', '11月'], answer: '5月', explanation: '2,3,5,7,11. どんな数字の並びか分かりますよね！？' },
    { question: '新婦の誕生月は？', options: ['2月', '3月', '5月', '7月', '11月'], answer: '11月', explanation: '2,3,5,7,11. どんな数字の並びか分かりますよね！？' },
    { question: '新郎が1番好きな寿司ネタは？', options: ['マグロ', 'サーモン', 'たこ', 'いか', 'たまご'], answer: 'サーモン', explanation: 'サーモン1択！' },
    { question: '新郎が1番好きなおにぎりの具は？', options: ['鮭', 'ツナマヨ', 'こんぶ', 'おかか'], answer: 'ツナマヨ', explanation: '鮭も好きですね' },
    { question: '新郎が1番得意な教科は？', options: ['国語', '数学', '英語', '理科', '社会'], answer: '数学', explanation: 'もちろん！' },
    { question: '新郎が1番苦手な教科は？', options: ['音楽', '美術', '書道'], answer: '美術', explanation: '絵だけは勘弁...' },
    { question: '新郎・新婦の出身高校は？', options: ['越谷東高校', '越谷南高校', '越谷西高校', '越谷北高校'], answer: '越谷北高校', explanation: '同級生も出席してくれます！' },
    { question: '新郎が高校時代に所属していた部活動は？', options: ['野球部', 'サッカー部', 'テニス部', 'バスケ部'], answer: '野球部', explanation: '小中高ずっと野球してました...' },
    { question: '新郎が1番好きな食べ物は？', options: ['カレー', 'ハンバーグ', 'オムライス', '鶏の唐揚げ'], answer: '鶏の唐揚げ', explanation: '得意料理です！' }
  ];

  document.addEventListener('DOMContentLoaded', init);
  window.addEventListener('resize', setViewportHeight, { passive: true });

  function init() {
    cacheElements();
    setViewportHeight();
    setupHandwritingObserver();
    prepareHandwriting();
    setupAuth();
    setupOverlay();
    window.addEventListener('scroll', checkPuzzleViewed, { passive: true });
    window.addEventListener('resize', checkPuzzleViewed, { passive: true });
    setupFadeIn();
    setupCountdown();
    setupCarousel();
    setupAllergyFields();
    setupForm();
    setupPrediction();
    createPetals();
  }

  function cacheElements() {
    Object.assign(els, {
      authOverlay: document.getElementById('authOverlay'),
      authForm: document.getElementById('authForm'),
      guestIdEntry: document.getElementById('guestIdEntry'),
      authButton: document.getElementById('authButton'),
      authStatus: document.getElementById('authStatus'),
      overlay: document.getElementById('messageOverlay'),
      messageGuestName: document.getElementById('messageGuestName'),
      messageBody: document.getElementById('messageBody'),
      form: document.getElementById('rsvpForm'),
      rsvpInstruction: document.getElementById('rsvpInstruction'),
      thanks: document.getElementById('thanksMessage'),
      formStatus: document.getElementById('formStatus'),
      submitButton: document.getElementById('submitButton'),
      guestIdInput: document.getElementById('guestId'),
      nameInput: document.getElementById('name'),
      emailInput: document.getElementById('email'),
      allergyDetailsField: document.getElementById('allergyDetailsField'),
      allergyDetailsInput: document.getElementById('allergyDetails'),
      guestMessageInput: document.getElementById('guestMessage'),
      days: document.getElementById('days'),
      hours: document.getElementById('hours'),
      minutes: document.getElementById('minutes'),
      seconds: document.getElementById('seconds'),
      invitationPage: document.getElementById('invitationPage'),
      predictionSection: document.getElementById('prediction'),
      predictionList: document.getElementById('predictionList'),
      giftModal: document.getElementById('giftModal'),
      giftModalCard: document.querySelector('.gift-modal-card'),
      giftModalClose: document.getElementById('giftModalClose'),
      giftModalTitle: document.getElementById('giftModalTitle'),
      giftModalDescription: document.getElementById('giftModalDescription'),
      giftAccountFields: document.getElementById('giftAccountFields'),
      giftModalNote: document.getElementById('giftModalNote'),
      giftModalStatus: document.getElementById('giftModalStatus'),
      giftModalActions: document.getElementById('giftModalActions'),
      giftSentButton: document.getElementById('giftSentButton'),
      giftConfirmPanel: document.getElementById('giftConfirmPanel'),
      giftConfirmTitle: document.getElementById('giftConfirmTitle'),
      giftConfirmMessage: document.getElementById('giftConfirmMessage'),
      giftDeclarationFields: document.getElementById('giftDeclarationFields'),
      giftSenderName: document.getElementById('giftSenderName'),
      giftDeclarationNote: document.getElementById('giftDeclarationNote'),
      giftConfirmCancel: document.getElementById('giftConfirmCancel'),
      giftConfirmSubmit: document.getElementById('giftConfirmSubmit'),
      cotraGuideModal: document.getElementById('cotraGuideModal'),
      cotraGuideCard: document.querySelector('.cotra-guide-card'),
      cotraGuideClose: document.getElementById('cotraGuideClose'),
      cotraGuideMenu: document.getElementById('cotraGuideMenu'),
      cotraGuideAnswer: document.getElementById('cotraGuideAnswer'),
      cotraGuideNavigation: document.getElementById('cotraGuideNavigation'),
      cotraGuideBack: document.getElementById('cotraGuideBack')
    });
  }

  function setupAuth() {
    if (!els.authForm) return;

    document.getElementById('continueWithoutLogin')?.addEventListener('click', enterAnonymousSite);
    document.getElementById('changeGuestId')?.addEventListener('click', window.WeddingAccess.changeId);

    els.authForm.addEventListener('submit', event => {
      event.preventDefault();
      authenticateGuest(els.guestIdEntry ? els.guestIdEntry.value : '');
    });

    if (location.hash.startsWith('#thanks-entry/')) {
      thanksEntry = window.WeddingAccess.currentVisit();
      if (thanksEntry) {
        if (thanksEntry.waitingForInvitationId) {
          thanksEntryRequiresId = true;
          promptThanksGuest({ published: false });
        } else if (thanksEntry.guestId) enterThanks();
        else promptThanksGuest();
        return;
      }
    }
    const initialId = getInitialGuestId();
    if (initialId && els.guestIdEntry) {
      els.guestIdEntry.value = initialId;
      authenticateGuest(initialId, { returningGuest: true });
    }
  }

  function getInitialGuestId() {
    const params = new URLSearchParams(location.search);
    if (params.has('change-id')) return '';
    const fromUrl = params.get('id') || params.get('guest') || params.get('g');
    if (fromUrl) return normalizeGuestId(fromUrl);
    try {
      return normalizeGuestId(localStorage.getItem(GUEST_ID_STORAGE_KEY) || '');
    } catch (_) {
      return '';
    }
  }

  async function promptThanksGuest(availability) {
    const wasPending = thanksEntryPending;
    thanksEntryPending = true;
    setAuthLoading(true);
    els.guestIdEntry.value = '';
    let hint = document.getElementById('thanksEntryHint');
    if (!hint) {
      hint = document.createElement('p');
      hint.id = 'thanksEntryHint';
      hint.className = 'thanks-entry-hint';
      hint.setAttribute('role', 'status');
      els.guestIdEntry.after(hint);
    }
    setAuthStatus('', '');
    try {
      const result = availability || await window.WeddingAccess.checkThanks({ ...thanksEntry, guestId: '' });
      if (anonymousMode) return;
      hint.textContent = result.published === false ? 'そのIDは...少し待ってくださいね' : '';
    } catch (_) { hint.textContent = ''; }
    document.querySelector('.auth-copy').textContent = 'あなたのIDを入力してください';
    thanksEntryPending = wasPending;
    setAuthLoading(false);
    els.guestIdEntry.focus();
  }

  async function enterThanks() {
    if (thanksEntryPending || !thanksEntry) return;
    thanksEntryPending = true;
    setAuthLoading(true);
    setAuthStatus('', '');
    try {
      const result = await window.WeddingAccess.checkThanks(thanksEntry);
      if (anonymousMode) return;
      if (result && result.needsGuestId) {
        thanksEntry.guestId = '';
        window.WeddingAccess.saveVisit(thanksEntry);
        await promptThanksGuest(result);
        setAuthStatus('IDを半角英数字で正しく入力してください', 'error');
        return;
      }
      if (!result || !result.ok) throw new Error('IDを確認できませんでした');
      window.WeddingAccess.rememberGuest(thanksEntry.guestId);
      window.WeddingAccess.saveVisit(thanksEntry);
      if (result.published === true) {
        window.WeddingAccess.openThanks(thanksEntry);
      } else {
        // 合言葉から保存済みIDで自動入場しない。再読み込み後も手入力を待つ。
        thanksEntryRequiresId = true;
        thanksEntry.waitingForInvitationId = true;
        window.WeddingAccess.saveVisit(thanksEntry);
        try { localStorage.removeItem(GUEST_ID_STORAGE_KEY); } catch (_) {}
        history.replaceState(null, '', `${location.pathname}?change-id=1#thanks-entry/${thanksEntry.keyword}/${thanksEntry.eventId}`);
        await promptThanksGuest(result);

      }
    } catch (error) {
      if (!anonymousMode) setAuthStatus(window.WeddingLogin.errorText(error), 'error');
    } finally {
      thanksEntryPending = false;
      setAuthLoading(false);
    }
  }

  async function authenticateGuest(rawId, options = {}) {
    if (thanksEntryPending || els.authButton.disabled) return;
    const generation = ++authGeneration;
    const attempt = window.WeddingLogin.begin(rawId, options.returningGuest);
    const fail = error => {
      window.WeddingLogin.update(attempt, 'failure', error.message);
      if (generation === authGeneration) setAuthStatus(window.WeddingLogin.errorText(error), 'error');
    };
    const access = window.WeddingAccess;
    if (access.isKeyword(rawId)) {
      thanksEntry = thanksEntry || access.createVisit(rawId);
      if (thanksEntry.guestId) await enterThanks();
      else await promptThanksGuest();
      window.WeddingLogin.update(attempt, 'bypass', '合言葉の入場処理へ');
      return;
    }
    if (thanksEntry && !thanksEntryRequiresId) {
      const candidate = normalizeGuestId(rawId);
      if (!/^[A-Za-z0-9_-]{4,64}$/.test(candidate)) {
        fail(new Error('IDを半角英数字で正しく入力してください'));
        return;
      }
      thanksEntry.guestId = candidate;
      await enterThanks();
      window.WeddingLogin.update(attempt, 'bypass', '感謝サイトの入場処理へ');
      return;
    }
    const candidate = normalizeGuestId(rawId);
    if (!candidate || !/^[A-Za-z0-9_-]{4,64}$/.test(candidate)) {
      fail(new Error('IDを半角英数字で正しく入力してください'));
      if (els.guestIdEntry) els.guestIdEntry.focus();
      return;
    }
    if (!isGasConfigured()) {
      fail(new Error('GASのWebアプリURLが未設定です'));
      return;
    }

    setAuthLoading(true);
    setAuthStatus(options.returningGuest ? '招待状を準備しています' : 'IDを確認しています', '');
    try {
      const result = await jsonp('status', { guestId: candidate, attemptId: attempt.attemptId, occurredAt: attempt.occurredAt, inputId: attempt.inputId, mode: attempt.mode });
      if (generation !== authGeneration || anonymousMode) {
        window.WeddingLogin.update(attempt, 'bypass', '確認中に未ログイン閲覧へ切替');
        return;
      }
      if (!result || !result.ok) throw new Error((result && result.error) || 'IDを確認できませんでした');

      guestId = normalizeGuestId(result.guestId || candidate);
      latestStatus = {
        completed: Boolean(result.completed),
        attending: Boolean(result.attending),
        receptionAttending: Boolean(result.receptionAttending) || result.receptionAttendance === '出席',
        invitationMessage: String(result.invitationMessage || '').trim(),
        goshugiPayCompleted: Boolean(result.goshugiPayCompleted),
        goshugiPayHidden: Boolean(result.goshugiPayHidden),
        dearGuest: result.dearGuest || null,
        prediction: result.prediction || null
      };
      try {
        localStorage.setItem(GUEST_ID_STORAGE_KEY, guestId);
      } catch (_) {
        // ストレージを使用できない環境では、次回のみ再入力になります。
      }

      window.WeddingAccess.rememberGuest(guestId);
      if (thanksEntryRequiresId) {
        delete thanksEntry.waitingForInvitationId;
        window.WeddingAccess.saveVisit(thanksEntry);
        thanksEntry = null;
        thanksEntryRequiresId = false;
        document.getElementById('thanksEntryHint')?.remove();
        history.replaceState(null, '', location.pathname);
      }
      hydrateGuest(result);
      revealAuthenticatedSite();
      removeIdFromAddressBar();
      setupLastPuzzle();
      window.WeddingLogin.update(attempt, 'success');
    } catch (error) {
      if (generation !== authGeneration || anonymousMode) {
        window.WeddingLogin.update(attempt, 'failure', error.message);
        return;
      }
      try {
        localStorage.removeItem(GUEST_ID_STORAGE_KEY);
      } catch (_) {
        // 何もしません。
      }
      fail(error);
      if (els.guestIdEntry) {
        els.guestIdEntry.select();
        els.guestIdEntry.focus();
      }
    } finally {
      if (generation === authGeneration) setAuthLoading(false);
    }
  }

  const viewedPuzzles = new Set();
  function puzzleViewKey() {
    const state = latestStatus.dearGuest;
    return guestId && state?.phase === 'after' && state.releaseAt
      ? `wedding-puzzle-viewed:${guestId}:${state.releaseAt}` : '';
  }
  function hasViewedPuzzle() {
    const key = puzzleViewKey();
    if (!key) return false;
    if (viewedPuzzles.has(key)) return true;
    try { return localStorage.getItem(key) === '1'; } catch (_) { return false; }
  }
  function checkPuzzleViewed() {
    const key = puzzleViewKey();
    const section = document.getElementById('lastPuzzle');
    const content = document.getElementById('lastPuzzleContent');
    if (!key || hasViewedPuzzle() || document.hidden || !els.overlay?.hidden
      || !section || section.classList.contains('is-hidden') || !content?.children.length) return;
    const rect = content.getBoundingClientRect();
    if (rect.height <= 0 || rect.top >= window.innerHeight * .85 || rect.bottom <= 0) return;
    viewedPuzzles.add(key);
    try { localStorage.setItem(key, '1'); } catch (_) { /* Keep the in-memory state. */ }
    renderMessage(latestStatus, { messageOnly: true });
  }

  let puzzleTimer = null;
  let puzzleRequestPending = false;
  let puzzleReleaseTimer = null;
  function setupLastPuzzle() {
    if (puzzleTimer) return;
    refreshLastPuzzle();
    puzzleTimer = window.setInterval(refreshLastPuzzle, 30000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshLastPuzzle();
    });
  }

  async function refreshLastPuzzle() {
    if (!authenticated || document.hidden || puzzleRequestPending) return;
    puzzleRequestPending = true;
    try {
      const result = await jsonp('lastPuzzle', { guestId });
      if (anonymousMode || !authenticated) return;
      if (!result || !result.ok) throw new Error('公開設定を取得できませんでした');
      countdownStart = Date.parse(result.startAt);
      countdownServerTime = Date.parse(result.serverTime);
      countdownSyncTime = performance.now();
      if (Number.isFinite(countdownStart)) {
        document.getElementById('countdownDate').textContent = new Intl.DateTimeFormat('ja-JP', {
          timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
        }).format(new Date(countdownStart)) + ' まで';
      }
      updateCountdown();
      if (result.dearGuest) renderMessage({ ...latestStatus, dearGuest: result.dearGuest, invitationMessage: result.invitationMessage, goshugiPayCompleted: result.goshugiPayCompleted, goshugiPayHidden: result.goshugiPayHidden }, { messageOnly: true });
      if (result.prediction && !predictionSubmitting) {
        latestStatus.prediction = result.prediction;
        renderPrediction(latestStatus.completed && latestStatus.receptionAttending, result.prediction);
      }
      const section = document.getElementById('lastPuzzle');
      const content = document.getElementById('lastPuzzleContent');
      window.clearTimeout(puzzleReleaseTimer);
      const serverNow = Date.parse(result.serverTime);
      const untilRelease = Math.min(...[result.startAt, result.releaseAt, result.prediction?.closesAt, result.prediction?.releaseAt, result.prediction?.dayAt].map(value => Date.parse(value) - serverNow).filter(value => value > 0));
      if (untilRelease > 0 && untilRelease <= 30000) {
        puzzleReleaseTimer = window.setTimeout(refreshLastPuzzle, untilRelease + 100);
      }
      section.classList.toggle('is-hidden', !result.published);
      if (!result.published) {
        content.replaceChildren();
        return;
      }
      if (!content.querySelector('.puzzle-example')) {
        (result.examples || []).forEach(example => {
          const card = document.createElement('div');
          card.className = 'puzzle-example';
          const name = document.createElement('p');
          name.textContent = example.name;
          const code = document.createElement('p');
          code.className = 'puzzle-code number-font';
          code.textContent = example.code;
          card.append(name, code);
          content.append(card);
        });
        const question = document.createElement('p');
        question.className = 'puzzle-question';
        question.textContent = result.question;
        content.append(question);
        restartHandwriting(section);
      }
      renderPuzzleStamp(content, result);
      checkPuzzleViewed();
      window.WeddingHints.mount(section, guestId);

    } catch (_) {
      // 通信できない場合は未公開の問題を表示せず、次回の取得を待ちます。
    } finally {
      puzzleRequestPending = false;
    }
  }

  function renderPuzzleStamp(content, result) {
    let stamp = content.querySelector('.puzzle-solved-stamp');
    const solved = result.solved && Number.isInteger(result.rank) && result.rank > 0;
    content.classList.toggle('has-solved-stamp', Boolean(solved));
    const puzzleQuestion = content.querySelector('.puzzle-question');
    if (puzzleQuestion) puzzleQuestion.dataset.clearLabel = solved ? window.WeddingHints.clearLabel(result.hintCount) : '';
    if (!solved) {
      if (stamp) { stamp._observer?.disconnect(); stamp.remove(); }
      return;
    }
    if (stamp) {
      stamp.querySelector('.puzzle-stamp-rank').textContent = window.WeddingHints.ordinal(result.rank);
      stamp.querySelector('.puzzle-stamp-hints').textContent = window.WeddingHints.clearLabel(result.hintCount);
      stamp.setAttribute('aria-label', `The Last Puzzle Solved, ${window.WeddingHints.ordinal(result.rank)}, ${window.WeddingHints.clearLabel(result.hintCount)}`);
      return;
    }
    stamp = document.createElement('div');
    stamp.className = 'puzzle-solved-stamp';
    stamp.setAttribute('role', 'img');
    stamp.setAttribute('aria-label', `The Last Puzzle Solved, ${window.WeddingHints.ordinal(result.rank)}, ${window.WeddingHints.clearLabel(result.hintCount)}`);
    const image = document.createElement('img');
    image.src = 'assets/the-last-puzzle-stamp.png';
    image.alt = '';
    image.width = 1254;
    image.height = 1254;
    const rank = document.createElement('strong');
    rank.className = 'puzzle-stamp-rank';
    rank.textContent = window.WeddingHints.ordinal(result.rank);
    const hints = document.createElement('small');
    hints.className = 'puzzle-stamp-hints';
    hints.textContent = window.WeddingHints.clearLabel(result.hintCount);
    stamp.append(image, rank, hints);
    content.append(stamp);
    const pressStamp = () => {
      stamp.classList.add('is-stamped');
      stamp._observer?.disconnect();
    };
    // 画面内に謎が入ったときに押印し、定期更新ではアニメーションを繰り返しません。
    if ('IntersectionObserver' in window) {
      stamp._observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) pressStamp();
      }, { threshold: 0.35 });
      const ready = () => { if (stamp.isConnected) stamp._observer.observe(content); };
      if (image.complete) ready(); else image.addEventListener('load', ready, { once: true });
    } else pressStamp();
  }

  function normalizeGuestId(value) {
    return String(value || '')
      .trim()
      .replace(/^https?:\/\/[^/]+\//i, '')
      .replace(/^.*[?&](?:id|guest|g)=/i, '')
      .replace(/^\/+|\/+$/g, '');
  }

  function hydrateGuest(status) {
    const displayName = String(status.displayName || 'ゲスト').trim();
    document.body.dataset.defaultName = displayName;
    if (els.guestIdInput) els.guestIdInput.value = guestId;
    if (els.nameInput) els.nameInput.value = displayName;
    if (els.emailInput) els.emailInput.value = status.email || '';
    if (els.guestMessageInput) els.guestMessageInput.value = status.message || '';
    if (status.ceremonyAttendance) checkRadio('ceremonyAttendance', status.ceremonyAttendance);
    if (status.receptionAttendance) checkRadio('receptionAttendance', status.receptionAttendance);
    hydrateAllergy(status.allergy || '');
    renderMessage(status);
  }

  function hydrateAllergy(allergy) {
    const value = String(allergy || '').trim();
    if (!value) {
      updateAllergyFields();
      return;
    }
    if (value === 'なし') {
      checkRadio('allergyChoice', 'なし');
      if (els.allergyDetailsInput) els.allergyDetailsInput.value = '';
    } else {
      checkRadio('allergyChoice', 'あり');
      if (els.allergyDetailsInput) els.allergyDetailsInput.value = value;
    }
    updateAllergyFields();
  }

  function enterAnonymousSite() {
    ++authGeneration;
    anonymousMode = true;
    authenticated = false;
    const attempt = window.WeddingLogin.begin(els.guestIdEntry.value, false);
    window.WeddingLogin.update(attempt, 'bypass', 'ログインできない場合はこちら');
    window.WeddingLogin.clearGuest();
    guestId = '';
    thanksEntry = null;
    thanksEntryRequiresId = false;
    latestStatus = { completed: false, attending: false, receptionAttending: false, invitationMessage: '', goshugiPayCompleted: false, goshugiPayHidden: false, dearGuest: null, prediction: null };
    unverifiedSubmission = null;
    predictionSelections.clear();
    viewedPuzzles.clear();
    window.clearInterval(puzzleTimer);
    window.clearTimeout(puzzleReleaseTimer);
    puzzleTimer = null;
    delete document.body.dataset.defaultName;
    els.form.reset();
    els.form.setAttribute('autocomplete', 'off');
    els.form.querySelectorAll('input, textarea').forEach(input => {
      input.setAttribute('autocomplete', 'off');
      if (input.type === 'radio' || input.type === 'checkbox') { input.checked = false; input.defaultChecked = false; }
      else { input.value = ''; input.defaultValue = ''; }
    });
    els.guestIdEntry.value = '';
    updateAllergyFields();
    setStatus('', '');
    setAuthStatus('', '');
    setAuthLoading(false);
    els.messageGuestName.textContent = '';
    els.messageBody.replaceChildren();
    els.overlay.hidden = true;
    els.authOverlay.hidden = true;
    document.getElementById('thanksLoading').hidden = true;
    document.getElementById('thanksEntryHint')?.remove();
    els.predictionList.replaceChildren();
    els.predictionSection.classList.add('is-hidden');
    document.getElementById('lastPuzzle').classList.add('is-hidden');
    document.getElementById('lastPuzzleContent').replaceChildren();
    document.getElementById('puzzleHints').replaceChildren();
    document.getElementById('changeGuestId').textContent = 'IDを入力する';
    document.body.classList.remove('auth-locked', 'has-overlay');
    document.body.classList.add('invitation-open', 'anonymous-mode');
    els.invitationPage.classList.remove('is-hidden');
    setFormCompleted(false, false);
    renderOnlineGift();
    countdownStart = Date.parse(config.weddingDateIso);
    countdownServerTime = Date.now();
    countdownSyncTime = performance.now();
    updateCountdown();
    history.replaceState(null, '', location.pathname);
    window.scrollTo({ top: 0, behavior: 'instant' });
    restartHandwriting(els.invitationPage);
    void refreshPublicInfo();
  }

  function renderArrival(arrival, phase) {
    const text = window.WeddingDearGuest.selectArrival(phase);
    arrival.replaceChildren(document.createTextNode(text[0]));
    if (text[1]) {
      const phrase = document.createElement('span');
      phrase.textContent = text[1];
      arrival.append(document.createTextNode(' '), phrase);
    }
  }

  async function refreshPublicInfo() {
    try {
      const result = await jsonp('publicInfo');
      if (!anonymousMode || !result?.ok) return;
      countdownStart = Date.parse(result.startAt);
      countdownServerTime = Date.parse(result.serverTime);
      countdownSyncTime = performance.now();
      updateCountdown();
      const arrival = document.querySelector('.venue-arrival-note');
      if (arrival) renderArrival(arrival, result.phase);
    } catch (_) { /* GASに接続できなくても閲覧は継続する。 */ }
  }

  function revealAuthenticatedSite() {
    authenticated = true;
    document.body.classList.remove('auth-locked');
    document.body.classList.remove('invitation-open');
    document.body.classList.add('has-overlay');
    if (els.authOverlay) {
      els.authOverlay.classList.add('is-closing');
      window.setTimeout(() => { els.authOverlay.hidden = true; }, 620);
    }
    if (els.overlay) {
      els.overlay.hidden = false;
      els.overlay.classList.remove('is-closing');
      restartHandwriting(els.overlay);
    }
    if (els.invitationPage) els.invitationPage.classList.remove('is-hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function removeIdFromAddressBar() {
    if (!location.search || !window.history || !window.history.replaceState) return;
    window.history.replaceState(null, '', `${location.pathname}${location.hash || ''}`);
  }

  function setAuthLoading(loading) {
    if (!els.authButton) return;
    els.authButton.disabled = loading;
    els.authButton.textContent = loading ? 'Checking...' : 'Open Invitation';
  }

  function restartHandwriting(container) {
    if (!container) return;
    container.classList.remove('is-handwriting-active');
    void container.offsetWidth;
    container.classList.add('is-handwriting-active');
  }

  function prepareHandwriting(container = document) {
    const wordPaths = window.WEDDING_HANDWRITING_WORDS || {};
    const handwritingGuides = window.WEDDING_HANDWRITING_GUIDES || {};
    const elements = [];
    if (container instanceof Element && container.matches('.handwriting-text')) elements.push(container);
    elements.push(...container.querySelectorAll('.handwriting-text:not(.is-handwriting-ready)'));

    elements.forEach(element => {
      const text = element.textContent.trim();
      const tokens = text.split(/(\s+)/).filter(Boolean);
      const words = tokens.filter(token => !/^\s+$/.test(token));
      if (!text || !words.length || words.some(word => !hasHandwritingData(wordPaths[word], handwritingGuides[word]))) return;

      const duration = parseCssSeconds(getComputedStyle(element).getPropertyValue('--handwriting-duration'), 3.8);
      const render = document.createElement('span');
      const penPaths = [];
      const penPathScales = [];
      const glyphCompletions = [];

      if (!element.hasAttribute('aria-label')) element.setAttribute('aria-label', text);
      render.className = 'handwriting-render';
      render.setAttribute('aria-hidden', 'true');

      tokens.forEach(token => {
        if (/^\s+$/.test(token)) {
          render.appendChild(document.createTextNode(token));
          return;
        }

        const data = wordPaths[token];
        const guideData = handwritingGuides[token];
        const guideGroups = groupHandwritingGuides(guideData.strokes);
        const glyphCharacters = Array.from(token);
        const word = document.createElement('span');
        const source = document.createElement('span');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const [, , viewBoxWidth = 0, viewBoxHeight = 0] = data.viewBox.split(/\s+/).map(Number);
        source.className = 'handwriting-word-source';
        source.textContent = token;
        svg.classList.add('handwriting-word-svg');
        svg.setAttribute('viewBox', data.viewBox);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('focusable', 'false');

        data.glyphs.forEach((glyph, glyphIndex) => {
          const guideGroup = guideGroups[glyphIndex];
          const isCapital = /^[A-Z]$/.test(glyphCharacters[glyphIndex] || '');
          const mask = document.createElementNS('http://www.w3.org/2000/svg', 'mask');
          const fittedGuide = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          const positionedGuide = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          // Complete with a solid mask so thin glyph edges are not anti-aliased twice.
          const completion = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          const penPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          const maskId = `handwriting-mask-${handwritingMaskId += 1}`;
          const outlineBounds = measureHandwritingPaths([glyph.d]);
          const guideBounds = measureHandwritingPaths(
            guideGroup.strokes.map(stroke => stroke.d),
            (x, y) => ({ x: x + guideGroup.x, y: 820 - y })
          );
          const fit = fitHandwritingGuide(guideBounds, outlineBounds, isCapital);

          mask.classList.add('handwriting-mask');
          mask.setAttribute('id', maskId);
          mask.setAttribute('maskUnits', 'userSpaceOnUse');
          mask.setAttribute('maskContentUnits', 'userSpaceOnUse');
          mask.setAttribute('x', '-250');
          mask.setAttribute('y', '-250');
          mask.setAttribute('width', String(viewBoxWidth + 500));
          mask.setAttribute('height', String(viewBoxHeight + 500));
          fittedGuide.setAttribute('transform', `matrix(${fit.scaleX} 0 0 ${fit.scaleY} ${fit.translateX} ${fit.translateY})`);
          positionedGuide.setAttribute('transform', `translate(${guideGroup.x} 820) scale(1 -1)`);

          guideGroup.strokes.forEach(stroke => {
            const strokePath = penPath.cloneNode();
            strokePath.classList.add('handwriting-pen-path');
            strokePath.setAttribute('d', stroke.d);
            strokePath.setAttribute('pathLength', '1');
            strokePath.style.setProperty('--handwriting-pen-width', fit.penWidth.toFixed(2));
            positionedGuide.appendChild(strokePath);
            penPaths.push(strokePath);
            penPathScales.push(fit.lengthScale);
          });

          completion.classList.add('handwriting-glyph-completion');
          completion.setAttribute('x', '-250');
          completion.setAttribute('y', '-250');
          completion.setAttribute('width', String(viewBoxWidth + 500));
          completion.setAttribute('height', String(viewBoxHeight + 500));
          fittedGuide.appendChild(positionedGuide);
          mask.append(fittedGuide, completion);
          glyphCompletions.push({
            node: completion,
            finalStrokeIndex: penPaths.length - 1
          });
          defs.appendChild(mask);

          path.classList.add('handwriting-glyph');
          if (isCapital) path.classList.add('is-handwriting-capital');
          path.setAttribute('d', glyph.d);
          path.setAttribute('mask', `url(#${maskId})`);
          svg.appendChild(path);
        });

        svg.prepend(defs);
        word.className = 'handwriting-word';
        word.append(source, svg);
        render.appendChild(word);
      });

      element.replaceChildren(render);
      // 筆記体の一画ごとの中心線を、実際の長さに合わせた一定の筆速でたどる。
      const weights = penPaths.map((path, index) => Math.max(24, path.getTotalLength() * penPathScales[index]));
      const advanceRatio = .94;
      const timingWeight = weights.length
        ? weights[weights.length - 1] + weights.slice(0, -1).reduce((sum, weight) => sum + (weight * advanceRatio), 0)
        : 1;
      const timingScale = duration / timingWeight;
      const strokeTimings = [];
      let cursor = 0;

      penPaths.forEach((path, index) => {
        const glyphDuration = weights[index] * timingScale;
        path.style.setProperty('--glyph-delay', `${cursor.toFixed(3)}s`);
        path.style.setProperty('--glyph-duration', `${glyphDuration.toFixed(3)}s`);
        strokeTimings.push({ delay: cursor, duration: glyphDuration });
        cursor += glyphDuration * advanceRatio;
      });

      glyphCompletions.forEach(({ node, finalStrokeIndex }) => {
        const finalStroke = strokeTimings[finalStrokeIndex];
        const completionDuration = Math.min(.14, Math.max(.07, finalStroke.duration * .22));
        const completionDelay = finalStroke.delay + finalStroke.duration - completionDuration;
        node.style.setProperty('--completion-delay', `${completionDelay.toFixed(3)}s`);
        node.style.setProperty('--completion-duration', `${completionDuration.toFixed(3)}s`);
      });

      element.classList.add('is-handwriting-ready');
      observeHandwriting(element);
    });
  }

  function hasHandwritingData(outlineData, guideData) {
    if (!outlineData || !guideData || !Array.isArray(outlineData.glyphs) || !Array.isArray(guideData.strokes)) return false;
    return outlineData.glyphs.length === groupHandwritingGuides(guideData.strokes).length;
  }

  function groupHandwritingGuides(strokes) {
    const groups = [];
    strokes.forEach(stroke => {
      const previous = groups[groups.length - 1];
      if (!previous || previous.x !== stroke.x) groups.push({ x: stroke.x, strokes: [] });
      groups[groups.length - 1].strokes.push(stroke);
    });
    return groups;
  }

  function measureHandwritingPaths(paths, transform = (x, y) => ({ x, y })) {
    const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    paths.forEach(path => {
      const numbers = path.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) || [];
      for (let index = 0; index + 1 < numbers.length; index += 2) {
        const point = transform(numbers[index], numbers[index + 1]);
        bounds.minX = Math.min(bounds.minX, point.x);
        bounds.minY = Math.min(bounds.minY, point.y);
        bounds.maxX = Math.max(bounds.maxX, point.x);
        bounds.maxY = Math.max(bounds.maxY, point.y);
      }
    });
    return bounds;
  }

  function fitHandwritingGuide(source, target, isCapital = false) {
    const sourceWidth = Math.max(1, source.maxX - source.minX);
    const sourceHeight = Math.max(1, source.maxY - source.minY);
    const targetWidth = Math.max(1, target.maxX - target.minX);
    const targetHeight = Math.max(1, target.maxY - target.minY);
    const scaleX = (targetWidth * .9) / sourceWidth;
    const scaleY = (targetHeight * .9) / sourceHeight;
    const sourceCenterX = (source.minX + source.maxX) / 2;
    const sourceCenterY = (source.minY + source.maxY) / 2;
    const targetCenterX = (target.minX + target.maxX) / 2;
    const targetCenterY = (target.minY + target.maxY) / 2;
    const lengthScale = Math.sqrt((scaleX * scaleX + scaleY * scaleY) / 2);

    return {
      scaleX,
      scaleY,
      translateX: targetCenterX - (sourceCenterX * scaleX),
      translateY: targetCenterY - (sourceCenterY * scaleY),
      lengthScale,
      penWidth: (isCapital ? 250 : 210) / Math.max(.01, lengthScale)
    };
  }

  function setupHandwritingObserver() {
    if (!('IntersectionObserver' in window)) {
      window.addEventListener('scroll', checkHandwritingVisibility, { passive: true });
      window.addEventListener('resize', checkHandwritingVisibility, { passive: true });
      return;
    }

    handwritingObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-handwriting-visible');
        handwritingObserver.unobserve(entry.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  }

  function observeHandwriting(node) {
    if (!node || node.classList.contains('is-handwriting-visible')) return;
    if (handwritingObserver) {
      handwritingObserver.observe(node);
      return;
    }
    handwritingFallbackNodes.add(node);
    checkHandwritingVisibility();
  }

  function checkHandwritingVisibility() {
    handwritingFallbackNodes.forEach(node => {
      const rect = node.getBoundingClientRect();
      const visibleHeight = Math.min(rect.bottom, window.innerHeight * .92) - Math.max(rect.top, 0);
      if (visibleHeight < Math.min(rect.height * .15, 12)) return;
      node.classList.add('is-handwriting-visible');
      handwritingFallbackNodes.delete(node);
    });
  }

  function parseCssSeconds(value, fallback) {
    const parsed = Number.parseFloat(String(value || '').trim());
    if (!Number.isFinite(parsed)) return fallback;
    return String(value).includes('ms') ? parsed / 1000 : parsed;
  }

  function setAuthStatus(message, type) {
    if (!els.authStatus) return;
    els.authStatus.textContent = message || '';
    els.authStatus.classList.toggle('auth-status-single-line', ['IDを半角英数字で正しく入力してください', 'そのIDは...少し待ってくださいね'].includes(message));
    els.authStatus.classList.toggle('is-error', type === 'error');
    els.authStatus.classList.toggle('is-success', type === 'success');
  }

  function setViewportHeight() {
    document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`);
    syncResponsiveCopy();
  }

  function syncResponsiveCopy() {
    if (!els.guestMessageInput) return;
    els.guestMessageInput.placeholder = '新郎新婦へのメッセージが\nありましたら ご入力ください';
  }

  function isGasConfigured() {
    return typeof config.gasWebAppUrl === 'string'
      && config.gasWebAppUrl.startsWith('https://script.google.com/')
      && !config.gasWebAppUrl.includes('PASTE_YOUR_GAS_WEB_APP_URL_HERE');
  }

  function getDisplayName() {
    const fromInput = els.nameInput ? els.nameInput.value.trim() : '';
    const fromBody = document.body ? document.body.dataset.defaultName : '';
    return fromInput || fromBody || 'ゲスト';
  }

  function renderMessage(status, options = {}) {
    latestStatus = {
      completed: Boolean(status && status.completed),
      emailSent: status?.emailSent === undefined ? latestStatus.emailSent : Boolean(status.emailSent),
      attending: Boolean(status && status.attending),
      receptionAttending: Boolean(status && status.receptionAttending)
        || String((status && status.receptionAttendance) || '').trim() === '出席',
      invitationMessage: String(status && status.invitationMessage !== undefined ? status.invitationMessage : latestStatus.invitationMessage || '').trim(),
      goshugiPayCompleted: status?.goshugiPayCompleted === undefined ? Boolean(latestStatus.goshugiPayCompleted) : Boolean(status.goshugiPayCompleted),
      goshugiPayHidden: Boolean(status?.goshugiPayHidden ?? latestStatus.goshugiPayHidden),
      dearGuest: (status && status.dearGuest) || latestStatus.dearGuest || null,
      prediction: (status && status.prediction) || latestStatus.prediction || null
    };

    const displayName = getDisplayName();
    if (els.messageGuestName) els.messageGuestName.textContent = `${displayName} 様`;

    const phase = latestStatus.dearGuest ? latestStatus.dearGuest.phase : 'early';
    const arrival = document.querySelector('.venue-arrival-note');
    if (arrival) renderArrival(arrival, phase);
    const copy = window.WeddingDearGuest.selectMessage({ ...latestStatus, puzzleViewed: hasViewedPuzzle() }, phase);
    const sentences = copy.custom
      ? [[{ text: copy.text.replace(/\r\n?/g, '\n'), custom: true }]]
      : copy.paragraphs.map(parts => parts.map((text, index) => ({ text, breakAfter: index < parts.length - 1 ? 'always' : null })));

    if (els.messageBody) {
      els.messageBody.replaceChildren(...sentences.map(parts => {
        const line = document.createElement('span');
        line.className = 'message-sentence';
        if (parts.some(part => part.custom)) line.classList.add('is-custom');
        parts.forEach(part => {
          const greetingPhrases = {
            '年の瀬も押し迫り 寒さが一段と増してまいりましたが': ['年の瀬も押し迫り ', '寒さが一段と増してまいりましたが'],
            'このたび 私たちは結婚式を挙げる運びとなりました': ['このたび 私たちは', '結婚式を挙げる運びとなりました']
          };
          if (!part.custom && greetingPhrases[part.text]) {
            greetingPhrases[part.text].forEach(text => {
              const phrase = document.createElement('span');
              phrase.className = 'message-phrase';
              phrase.textContent = text;
              line.append(phrase);
            });
          } else {
            line.append(document.createTextNode(part.text));
          }
          if (part.breakAfter) {
            const lineBreak = document.createElement('br');
            if (part.breakAfter === 'mobile') lineBreak.className = 'mobile-only';
            line.append(lineBreak);
          }
        });
        return line;
      }));
    }
    setFormCompleted(latestStatus.completed, latestStatus.attending);
    renderOnlineGift();
    if (options.messageOnly) return;
    renderPrediction(latestStatus.completed && latestStatus.receptionAttending, latestStatus.prediction);
  }

  function renderOnlineGift() {
    const section = document.getElementById('onlineGift');
    if (!section) return;
    section.classList.toggle('is-hidden', !anonymousMode && (latestStatus.goshugiPayHidden || !latestStatus.completed || !latestStatus.attending || latestStatus.dearGuest?.phase === 'after'));
    const note = section.querySelector('.section-note');
    if (!note.dataset.originalHtml) note.dataset.originalHtml = note.innerHTML;
    if (!anonymousMode && latestStatus.goshugiPayCompleted) {
      note.replaceChildren(document.createTextNode('オンラインご祝儀のご利用'), document.createElement('br'), document.createTextNode('誠にありがとうございました'));
    } else {
      note.innerHTML = note.dataset.originalHtml;
    }
    section.querySelector('.button-link').hidden = !anonymousMode && latestStatus.goshugiPayCompleted;
  }

  function isPredictionClosed(prediction) {
    const now = countdownServerTime ? countdownServerTime + performance.now() - countdownSyncTime : Date.now();
    return Boolean(prediction?.closed || prediction?.published || now >= Date.parse(prediction?.closesAt || '2027-02-01T00:00:00+09:00'));
  }

  function renderGiftInformation(show, giftStatus = GIFT_STATUS.unsent) {
    const existingSection = document.getElementById('giftInformation');
    if (!show) {
      if (existingSection) existingSection.remove();
      return;
    }
    if (!els.invitationPage) return;
    if (existingSection) existingSection.remove();

    const section = document.createElement('section');
    section.id = 'giftInformation';
    section.className = 'section gift-information fade-in is-visible';
    section.setAttribute('aria-labelledby', 'gift-information-title');
    const normalizedGiftStatus = normalizeGiftStatus(giftStatus);
    const isCash = normalizedGiftStatus === GIFT_STATUS.cash;
    const isReported = normalizedGiftStatus === GIFT_STATUS.reported;
    const isConfirmed = normalizedGiftStatus === GIFT_STATUS.confirmed;
    const isIssue = normalizedGiftStatus === GIFT_STATUS.issue;

    if (isCash || isConfirmed) {
      section.innerHTML = `
      <p class="section-kicker handwriting-text">For Guests</p>
      <h2 id="gift-information-title" class="gift-information-title">ご祝儀について</h2>
      <div class="gift-complete-card" aria-live="polite">
        <span class="gift-complete-mark" aria-hidden="true">✓</span>
        <div>
          <strong>${isCash
            ? '<span class="gift-complete-title-line">当日の現金での</span><span class="gift-complete-title-line">お預かりを承りました</span>'
            : '<span class="gift-complete-title-line">ご送金を</span><span class="gift-complete-title-line">確認いたしました</span>'}</strong>
          <p>${isCash
            ? '<span>結婚式当日に</span><span>受付でお預かりいたします</span><span>送金先情報は今後</span><span>表示されません</span>'
            : '<span>確認メールをお送りしました</span><span>お心遣いをいただき </span><span>誠にありがとうございます</span>'}</p>
        </div>
      </div>
    `;
    } else if (isReported) {
      section.innerHTML = `
        <p class="section-kicker handwriting-text">For Guests</p>
        <h2 id="gift-information-title" class="gift-information-title">ご祝儀について</h2>
        <div class="gift-complete-card gift-pending-card" aria-live="polite">
          <span class="gift-complete-mark" aria-hidden="true">…</span>
          <div>
            <strong><span class="gift-complete-title-line">送金完了のご連絡を</span><span class="gift-complete-title-line">受け付けました</span></strong>
            <p><span>新郎新婦が着金を確認後 </span><span>確認メールをお送りします</span></p>
            <button class="gift-report-cancel-button" type="button" data-cancel-gift-report>送金できていなかった</button>
          </div>
        </div>
      `;
    } else {
      section.innerHTML = `
      <p class="section-kicker handwriting-text">For Guests</p>
      <h2 id="gift-information-title" class="gift-information-title">ご祝儀について</h2>
      ${isIssue ? `
        <div class="gift-issue-card" aria-live="polite">
          <strong><span>現在 該当するご送金を</span><span>確認できておりません</span></strong>
          <p><span>行き違いでしたら申し訳ございません</span><span>送金履歴をご確認のうえ </span><span>必要な場合は送金先を再度表示してください</span></p>
        </div>
      ` : ''}
      <details class="gift-details"${isIssue ? ' open' : ''}>
        <summary>
          <span class="gift-summary-copy">
            <strong>ご祝儀のお預かり方法</strong>
            <small>タップして詳細を見る</small>
          </span>
          <span class="gift-summary-icon" aria-hidden="true"></span>
        </summary>
        <div class="gift-details-body">
          <p class="gift-introduction">
            <span class="gift-copy-line"><span>当日は現金のほか </span><span>事前の送金もお選びいただけます</span></span>
            <span class="gift-copy-line">ご都合のよい方法をご利用ください</span>
            <strong class="gift-copy-note"><span>事前のご送金は</span><span>必須ではございません</span></strong>
          </p>
          <div class="gift-method-grid">
            <article class="gift-method-card">
              <span class="gift-method-number number-font">01</span>
              <h3>ことら送金</h3>
              <p><span>ことら送金を利用し </span><span>指定のゆうちょ銀行口座へ</span><span>お送りいただけます</span></p>
              <button class="gift-show-button" type="button" data-gift-method="yucho">送金先を表示する</button>
              <button class="gift-guide-button" type="button" data-cotra-guide>初めての方へ　ことら送金ガイド</button>
            </article>
            <article class="gift-method-card">
              <span class="gift-method-number number-font">02</span>
              <h3>銀行振込</h3>
              <p><span>指定の楽天銀行口座へ</span><span>お振り込みいただけます</span></p>
              <button class="gift-show-button" type="button" data-gift-method="rakuten">送金先を表示する</button>
            </article>
            <article class="gift-method-card">
              <span class="gift-method-number number-font">03</span>
              <h3>PayPay</h3>
              <p><span>PayPayから</span><span>お送りいただけます</span></p>
              <button class="gift-show-button" type="button" data-gift-method="paypay">送金先を表示する</button>
            </article>
            <article class="gift-method-card">
              <span class="gift-method-number number-font">04</span>
              <h3>当日に現金</h3>
              <p><span>結婚式当日 受付にて</span><span>現金でお預かりいたします</span></p>
              <button class="gift-show-button gift-cash-button" type="button" data-gift-cash>当日に現金で持参する</button>
            </article>
          </div>
        </div>
      </details>
    `;
    }

    const footer = els.invitationPage.querySelector('.footer');
    els.invitationPage.insertBefore(section, footer || null);
    prepareHandwriting(section);
  }

  function setupGiftInformation() {
    if (!els.giftModal || !els.invitationPage) return;

    els.invitationPage.addEventListener('click', event => {
      const guideButton = event.target.closest('[data-cotra-guide]');
      if (guideButton && els.invitationPage.contains(guideButton)) {
        openCotraGuide(guideButton);
        return;
      }
      const cancelReportButton = event.target.closest('[data-cancel-gift-report]');
      if (cancelReportButton && els.invitationPage.contains(cancelReportButton)) {
        cancelGiftReport(cancelReportButton);
        return;
      }
      const cashButton = event.target.closest('[data-gift-cash]');
      if (cashButton && els.invitationPage.contains(cashButton)) {
        openCashConfirmation(cashButton);
        return;
      }
      const button = event.target.closest('[data-gift-method]');
      if (!button || !els.invitationPage.contains(button)) return;
      openGiftModal(button.dataset.giftMethod || '', button);
    });
    if (els.giftModalClose) els.giftModalClose.addEventListener('click', () => closeGiftModal());
    els.giftModal.querySelectorAll('[data-gift-close]').forEach(element => {
      element.addEventListener('click', () => closeGiftModal());
    });
    if (els.giftSentButton) {
      els.giftSentButton.addEventListener('click', () => {
        showGiftConfirmation('sent');
      });
    }
    if (els.giftConfirmCancel) {
      els.giftConfirmCancel.addEventListener('click', () => {
        if (pendingGiftConfirmation === 'cash') {
          closeGiftModal();
          return;
        }
        if (els.giftConfirmPanel) els.giftConfirmPanel.classList.add('is-hidden');
        if (els.giftModalActions) els.giftModalActions.classList.remove('is-hidden');
        pendingGiftConfirmation = '';
        if (els.giftSentButton) els.giftSentButton.focus();
      });
    }
    if (els.giftConfirmSubmit) els.giftConfirmSubmit.addEventListener('click', confirmGiftChoice);
    if (els.giftAccountFields) {
      els.giftAccountFields.addEventListener('click', event => {
        const button = event.target.closest('[data-copy-value]');
        if (!button) return;
        copyGiftValue(button.dataset.copyValue || '', button);
      });
    }
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !els.giftModal.hidden) closeGiftModal();
    });
  }

  async function openGiftModal(method, trigger) {
    if (!guestId || !authenticated || !canShowGiftInformation(latestStatus.giftStatus)) return;
    const requestId = ++giftRequestSequence;
    lastGiftTrigger = trigger || null;
    resetGiftModalContent();
    currentGiftMethod = method;
    els.giftModal.hidden = false;
    document.body.classList.add('gift-modal-open');
    if (els.giftModalCard) els.giftModalCard.focus();

    try {
      const result = await jsonp('giftInfo', { guestId: guestId, method: method });
      if (requestId !== giftRequestSequence || els.giftModal.hidden) return;
      if (!result || !result.ok) throw new Error((result && result.error) || '送金先情報を取得できませんでした');
      if (!canShowGiftInformation(latestStatus.giftStatus)) throw new Error('現在 送金先情報は表示できません');
      renderGiftAccountInformation(result.information || {});
    } catch (error) {
      if (requestId !== giftRequestSequence || els.giftModal.hidden) return;
      clearGiftAccountInformation();
      if (els.giftModalDescription) els.giftModalDescription.textContent = '送金先情報を表示できませんでした';
      setGiftModalStatus(error.message || '時間をおいて もう一度お試しください', 'error');
    }
  }

  function openCashConfirmation(trigger) {
    if (!guestId || !authenticated || !canShowGiftInformation(latestStatus.giftStatus)) return;
    lastGiftTrigger = trigger || null;
    resetGiftModalContent();
    currentGiftMethod = 'cash';
    els.giftModal.hidden = false;
    document.body.classList.add('gift-modal-open');
    setGiftModalTitle('当日に現金で持参する');
    if (els.giftModalDescription) {
      els.giftModalDescription.textContent = 'この方法を選ぶと 今後この招待状では送金先情報を表示できません';
    }
    setGiftModalStatus('', '');
    if (els.giftModalCard) els.giftModalCard.focus();
    showGiftConfirmation('cash');
  }

  function showGiftConfirmation(type) {
    pendingGiftConfirmation = type;
    const isCash = type === 'cash';
    if (els.giftModalActions) els.giftModalActions.classList.add('is-hidden');
    if (els.giftConfirmTitle) {
      els.giftConfirmTitle.textContent = isCash ? '当日に現金をご持参いただきますか？' : '本当に送金しましたか？';
    }
    if (els.giftConfirmMessage) {
      els.giftConfirmMessage.textContent = isCash
        ? '「現金」として記録すると 今後この招待状では送金先情報を表示できません'
        : '銀行アプリなどの送金履歴が「完了」になっていることをご確認ください着金確認後に確認メールをお送りします';
    }
    if (els.giftDeclarationFields) els.giftDeclarationFields.classList.toggle('is-hidden', isCash);
    if (els.giftConfirmCancel) {
      els.giftConfirmCancel.textContent = isCash ? 'まだ決めていません' : 'まだ送金していません';
    }
    if (els.giftConfirmSubmit) {
      els.giftConfirmSubmit.textContent = isCash ? 'はい 当日持参します' : '送金完了を連絡する';
    }
    if (els.giftConfirmPanel) els.giftConfirmPanel.classList.remove('is-hidden');
    if (!isCash && els.giftSenderName) els.giftSenderName.focus();
    else if (els.giftConfirmSubmit) els.giftConfirmSubmit.focus();
  }

  function renderGiftAccountInformation(information) {
    const fields = Array.isArray(information.fields) ? information.fields : [];
    setGiftModalTitle(String(information.title || '送金先情報'));
    if (els.giftModalDescription) els.giftModalDescription.textContent = String(information.description || '以下の送金先をご確認ください');
    if (els.giftModalNote) els.giftModalNote.textContent = String(information.note || '送金前に受取人名をご確認ください');
    if (els.giftAccountFields) {
      els.giftAccountFields.replaceChildren(...fields.map(field => {
        const row = document.createElement('div');
        row.className = 'gift-account-row';

        const label = document.createElement('span');
        label.className = 'gift-account-label';
        label.textContent = String(field.label || '項目');

        const valueWrap = document.createElement('span');
        valueWrap.className = 'gift-account-value-wrap';
        const value = document.createElement('strong');
        value.className = 'gift-account-value number-font';
        value.textContent = String(field.value || '—');
        const copyButton = document.createElement('button');
        copyButton.className = 'gift-copy-button';
        copyButton.type = 'button';
        copyButton.textContent = 'コピー';
        copyButton.dataset.copyValue = String(field.value || '');
        copyButton.setAttribute('aria-label', `${label.textContent}をコピー`);
        valueWrap.append(value, copyButton);
        row.append(label, valueWrap);
        return row;
      }));
    }
    setGiftModalStatus('', '');
    if (els.giftModalActions) els.giftModalActions.classList.remove('is-hidden');
  }

  async function copyGiftValue(value, button) {
    if (!value) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = value;
        textArea.setAttribute('readonly', '');
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        textArea.remove();
      }
      const previous = button.textContent;
      button.textContent = 'コピーしました';
      window.setTimeout(() => { if (button.isConnected) button.textContent = previous; }, 1600);
    } catch (_) {
      setGiftModalStatus('コピーできませんでした長押ししてコピーしてください', 'error');
    }
  }

  async function confirmGiftChoice() {
    if (!guestId || !authenticated || !canShowGiftInformation(latestStatus.giftStatus)) return;
    const isCash = pendingGiftConfirmation === 'cash';
    const action = isCash ? 'confirmGiftCash' : 'reportGiftSent';
    const expectedStatus = isCash ? GIFT_STATUS.cash : GIFT_STATUS.reported;
    const senderName = els.giftSenderName ? els.giftSenderName.value.trim() : '';
    const declarationNote = els.giftDeclarationNote ? els.giftDeclarationNote.value.trim() : '';
    if (!isCash && senderName.length > 100) {
      setGiftModalStatus('送金元のお名前は100文字以内で入力してください', 'error');
      return;
    }
    if (!isCash && declarationNote.length > 200) {
      setGiftModalStatus('送金についてのメモは200文字以内で入力してください', 'error');
      return;
    }
    if (els.giftConfirmSubmit) {
      els.giftConfirmSubmit.disabled = true;
      els.giftConfirmSubmit.textContent = '記録しています…';
    }
    clearGiftAccountInformation();
    if (isCash) {
      setGiftModalTitle(['現金のご持参として', '記録しています'], { cashRecording: true });
    } else {
      setGiftModalTitle(['送金完了のご連絡を', '送信しています']);
    }
    if (els.giftModalDescription) els.giftModalDescription.textContent = '画面を閉じずにお待ちください';
    setGiftModalStatus('', '');

    try {
      const result = await jsonp(action, {
        guestId: guestId,
        method: isCash ? undefined : currentGiftMethod,
        senderName: isCash ? undefined : senderName,
        declarationNote: isCash ? undefined : declarationNote
      });
      if (!result || !result.ok) {
        throw new Error((result && result.error) || 'ご祝儀のお渡し方法を記録できませんでした');
      }
      latestStatus.giftStatus = normalizeGiftStatus(result.giftStatus || expectedStatus, true);
      latestStatus.giftSent = isGiftLocked(latestStatus.giftStatus);
      closeGiftModal({ restoreFocus: false });
      renderGiftInformation(true, latestStatus.giftStatus);
      const completeCard = document.querySelector('.gift-complete-card');
      if (completeCard) completeCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (error) {
      if (els.giftConfirmSubmit) {
        els.giftConfirmSubmit.disabled = false;
        els.giftConfirmSubmit.textContent = 'もう一度記録する';
      }
      setGiftModalTitle('ご祝儀のお渡し方法を記録できませんでした');
      if (els.giftModalDescription) els.giftModalDescription.textContent = '通信状況をご確認のうえ もう一度お試しください';
      if (els.giftConfirmPanel) els.giftConfirmPanel.classList.remove('is-hidden');
      setGiftModalStatus(error.message || '時間をおいて もう一度お試しください', 'error');
    }
  }

  async function cancelGiftReport(button) {
    if (!guestId || !authenticated || latestStatus.giftStatus !== GIFT_STATUS.reported) return;
    const confirmed = window.confirm('送金完了のご連絡を取り消し 送金先を再度表示しますか？');
    if (!confirmed) return;

    const previousText = button.textContent;
    button.disabled = true;
    button.textContent = '取り消しています…';
    try {
      const result = await jsonp('cancelGiftReport', { guestId: guestId });
      if (!result || !result.ok) throw new Error((result && result.error) || '送金完了のご連絡を取り消せませんでした');
      latestStatus.giftStatus = normalizeGiftStatus(result.giftStatus);
      latestStatus.giftSent = isGiftLocked(latestStatus.giftStatus);
      renderGiftInformation(true, latestStatus.giftStatus);
      const giftSection = document.getElementById('giftInformation');
      if (giftSection) giftSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      button.disabled = false;
      button.textContent = previousText;
      window.alert(error.message || '時間をおいて もう一度お試しください');
    }
  }

  function setupCotraGuide() {
    if (!els.cotraGuideModal || !els.cotraGuideMenu) return;
    els.cotraGuideMenu.addEventListener('click', event => {
      const button = event.target.closest('[data-cotra-topic]');
      if (!button) return;
      renderCotraGuideTopic(button.dataset.cotraTopic || '');
    });
    if (els.cotraGuideBack) els.cotraGuideBack.addEventListener('click', resetCotraGuide);
    if (els.cotraGuideClose) els.cotraGuideClose.addEventListener('click', closeCotraGuide);
    els.cotraGuideModal.querySelectorAll('[data-cotra-close]').forEach(element => {
      element.addEventListener('click', closeCotraGuide);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !els.cotraGuideModal.hidden) closeCotraGuide();
    });
  }

  function openCotraGuide(trigger) {
    if (!els.cotraGuideModal) return;
    lastCotraGuideTrigger = trigger || null;
    resetCotraGuide();
    els.cotraGuideModal.hidden = false;
    document.body.classList.add('cotra-guide-open');
    if (els.cotraGuideCard) els.cotraGuideCard.focus();
  }

  function closeCotraGuide() {
    if (!els.cotraGuideModal) return;
    els.cotraGuideModal.hidden = true;
    document.body.classList.remove('cotra-guide-open');
    resetCotraGuide();
    if (lastCotraGuideTrigger && lastCotraGuideTrigger.isConnected) lastCotraGuideTrigger.focus();
    lastCotraGuideTrigger = null;
  }

  function resetCotraGuide() {
    if (els.cotraGuideMenu) els.cotraGuideMenu.hidden = false;
    if (els.cotraGuideAnswer) {
      els.cotraGuideAnswer.hidden = true;
      els.cotraGuideAnswer.replaceChildren();
    }
    if (els.cotraGuideNavigation) els.cotraGuideNavigation.hidden = true;
    const firstButton = els.cotraGuideMenu && els.cotraGuideMenu.querySelector('button');
    if (firstButton && !els.cotraGuideModal.hidden) firstButton.focus({ preventScroll: true });
  }

  function renderCotraGuideTopic(topic) {
    if (!els.cotraGuideAnswer || !els.cotraGuideMenu) return;
    const topics = {
      about: `
        <p class="cotra-answer-label">ことら送金とは</p>
        <h3>専用アプリではありません</h3>
        <p class="cotra-answer-copy"><span>対応する銀行アプリや送金アプリの中にある </span><span>個人間送金のサービスです</span></p>
        <p class="cotra-answer-copy"><span>受取人の口座番号を指定して送る場合は </span><span>受け取る側で新しいアプリを準備する必要はありません</span></p>
        <a class="cotra-official-link" href="https://www.cotra.ne.jp/manual/" target="_blank" rel="noopener">ことら公式の使い方を見る</a>
      `,
      supported: `
        <p class="cotra-answer-label">対応状況の確認</p>
        <h3>利用中の銀行・アプリを検索できます</h3>
        <p class="cotra-answer-copy"><span>ことら送金を送れるアプリは金融機関ごとに異なります</span><span>最新の対応状況は ことら公式サイトでご確認ください</span></p>
        <a class="cotra-official-link" href="https://www.cotra.ne.jp/member/?tab=apuri" target="_blank" rel="noopener">対応する銀行・アプリを確認する</a>
      `,
      steps: `
        <p class="cotra-answer-label">一般的な送金手順</p>
        <h3>口座番号を使って送金します</h3>
        <ol class="cotra-step-list">
          <li><strong>対応アプリを開く</strong><span>メニューから「ことら送金」を選びます</span></li>
          <li><strong>口座番号で送る</strong><span>送金先に「ゆうちょ銀行」を選びます</span></li>
          <li><strong>振込用の情報を入力する</strong><span>この招待状に表示される店名・預金種目・口座番号を使います</span></li>
          <li><strong>受取人名義を確認する</strong><span>表示された名義が送金先情報と一致することを必ず確認します</span></li>
          <li><strong>送金完了後に連絡する</strong><span>招待状へ戻り「送金完了を連絡する」を押します</span></li>
        </ol>
        <p class="cotra-guide-caution"><strong>ゆうちょ銀行宛ての注意</strong><span>「記号・番号」ではなく 振込用の店名・預金種目・口座番号をご利用ください</span></p>
      `,
      missing: `
        <p class="cotra-answer-label">メニューが見つからないとき</p>
        <h3>アプリの対応状況をご確認ください</h3>
        <p class="cotra-answer-copy"><span>同じ金融機関でも 利用するアプリによって</span><span>ことら送金を利用できない場合があります</span></p>
        <p class="cotra-answer-copy"><span>見つからない場合は 公式一覧を確認するか </span><span>銀行振込・PayPay・当日現金をご利用ください</span></p>
        <a class="cotra-official-link" href="https://www.cotra.ne.jp/member/?tab=apuri" target="_blank" rel="noopener">対応アプリを確認する</a>
      `,
      error: `
        <p class="cotra-answer-label">エラー・未完了のとき</p>
        <h3>送金履歴が「完了」か確認します</h3>
        <ul class="cotra-check-list">
          <li>少し時間を空けてから もう一度お試しください</li>
          <li>送金先の名義や入力内容に誤りがないか確認してください</li>
          <li>解決しない場合は 利用中の金融機関へお問い合わせください</li>
          <li>銀行振込・PayPay・当日現金へ変更しても問題ありません</li>
        </ul>
        <p class="cotra-guide-caution"><span>送金が完了していない場合は </span><span>「送金完了を連絡する」を押さないでください</span></p>
      `,
      alternatives: `
        <p class="cotra-answer-label">別の送金方法</p>
        <h3>ご都合のよい方法をお選びください</h3>
        <ul class="cotra-check-list">
          <li><strong>銀行振込</strong>：楽天銀行の送金先を表示できます</li>
          <li><strong>PayPay</strong>：PayPay IDを表示できます</li>
          <li><strong>当日に現金</strong>：結婚式当日に受付でお預かりします</li>
        </ul>
        <p class="cotra-answer-copy"><span>事前のご送金は必須ではございません</span><span>無理のない方法をご利用ください</span></p>
      `,
      mistake: `
        <p class="cotra-answer-label">間違えて送金したとき</p>
        <h3>送金先の金融機関へご連絡ください</h3>
        <p class="cotra-answer-copy"><span>ことら送金は 送金完了後に取り消すことができません</span><span>誤った送金先へ送った場合は 利用した金融機関へ速やかにお問い合わせください</span></p>
        <p class="cotra-guide-caution"><strong>追加の送金は行わず </strong><span>金融機関からの案内をお待ちください</span></p>
        <a class="cotra-official-link" href="https://www.cotra.ne.jp/faq/" target="_blank" rel="noopener">ことら公式のよくある質問を見る</a>
      `
    };
    const content = topics[topic];
    if (!content) return;
    els.cotraGuideMenu.hidden = true;
    els.cotraGuideAnswer.innerHTML = content;
    els.cotraGuideAnswer.hidden = false;
    if (els.cotraGuideNavigation) els.cotraGuideNavigation.hidden = false;
    const heading = els.cotraGuideAnswer.querySelector('h3');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    if (els.cotraGuideCard) els.cotraGuideCard.scrollTop = 0;
  }

  function closeGiftModal(options = {}) {
    if (!els.giftModal) return;
    giftRequestSequence++;
    els.giftModal.hidden = true;
    document.body.classList.remove('gift-modal-open');
    resetGiftModalContent();
    if (options.restoreFocus !== false && lastGiftTrigger && lastGiftTrigger.isConnected) lastGiftTrigger.focus();
    lastGiftTrigger = null;
  }

  function resetGiftModalContent() {
    pendingGiftConfirmation = '';
    currentGiftMethod = '';
    clearGiftAccountInformation();
    setGiftModalTitle('送金先情報');
    if (els.giftModalDescription) els.giftModalDescription.textContent = '送金先情報を確認しています';
    if (els.giftModalNote) els.giftModalNote.textContent = '';
    if (els.giftModalActions) els.giftModalActions.classList.add('is-hidden');
    if (els.giftConfirmPanel) els.giftConfirmPanel.classList.add('is-hidden');
    if (els.giftConfirmTitle) els.giftConfirmTitle.textContent = '送金は完了していますか？';
    if (els.giftConfirmMessage) {
      els.giftConfirmMessage.textContent = '銀行アプリなどの送金履歴が「完了」になっていることをご確認ください';
    }
    if (els.giftDeclarationFields) els.giftDeclarationFields.classList.remove('is-hidden');
    if (els.giftSenderName) els.giftSenderName.value = '';
    if (els.giftDeclarationNote) els.giftDeclarationNote.value = '';
    if (els.giftConfirmCancel) els.giftConfirmCancel.textContent = 'まだ送金していません';
    if (els.giftConfirmSubmit) {
      els.giftConfirmSubmit.disabled = false;
      els.giftConfirmSubmit.textContent = '送金完了を連絡する';
    }
    setGiftModalStatus('読み込んでいます…', '');
  }

  function clearGiftAccountInformation() {
    if (els.giftAccountFields) els.giftAccountFields.replaceChildren();
    if (els.giftModalNote) els.giftModalNote.textContent = '';
    if (els.giftModalActions) els.giftModalActions.classList.add('is-hidden');
  }

  function setGiftModalStatus(message, type) {
    if (!els.giftModalStatus) return;
    els.giftModalStatus.textContent = message || '';
    els.giftModalStatus.classList.toggle('is-error', type === 'error');
  }

  function setGiftModalTitle(content, options = {}) {
    if (!els.giftModalTitle) return;
    const parts = Array.isArray(content) ? content : [content];
    els.giftModalTitle.classList.toggle('is-cash-recording', options.cashRecording === true);
    if (parts.length === 1) {
      els.giftModalTitle.textContent = String(parts[0] || '');
      return;
    }
    els.giftModalTitle.replaceChildren(...parts.map(part => {
      const line = document.createElement('span');
      line.className = 'gift-recording-line';
      line.textContent = String(part || '');
      return line;
    }));
  }

  function normalizeGiftStatus(value, lockedFallback = false) {
    const status = String(value || '').trim();
    const aliases = {
      '未入金': GIFT_STATUS.unsent,
      '入金済み': GIFT_STATUS.reported,
      '送金済み': GIFT_STATUS.reported,
      '再入金': GIFT_STATUS.issue,
      '再送金': GIFT_STATUS.issue
    };
    const normalized = aliases[status] || status;
    if (Object.values(GIFT_STATUS).includes(normalized)) return normalized;
    return lockedFallback ? GIFT_STATUS.reported : GIFT_STATUS.unsent;
  }

  function isGiftLocked(value) {
    const status = normalizeGiftStatus(value);
    return !canShowGiftInformation(status);
  }

  function canShowGiftInformation(value) {
    const status = normalizeGiftStatus(value);
    return status === GIFT_STATUS.unsent || status === GIFT_STATUS.issue;
  }

  function setFormCompleted(completed, attending) {
    const phase = latestStatus.dearGuest?.phase || 'early';
    const rsvp = window.WeddingDearGuest.selectRsvp({ completed, attending }, phase);
    document.getElementById('rsvp').classList.toggle('is-hidden', rsvp.hidden);
    if (els.form) els.form.classList.toggle('is-hidden', Boolean(completed));
    if (els.rsvpInstruction) els.rsvpInstruction.classList.toggle('is-hidden', Boolean(completed));
    if (els.thanks) {
      els.thanks.classList.toggle('is-hidden', !completed);
      const title = els.thanks.querySelector('strong');
      const text = els.thanks.querySelector('p');
      if (title) title.textContent = 'ご回答ありがとうございました！';
      if (text) {
        text.textContent = rsvp.text + (latestStatus.emailSent === false
          ? '\n\n回答は保存されていますが\n確認メールの送信を確認できませんでした\n再回答は不要です 新郎新婦にご連絡ください' : '');
      }
    }
  }

  function setupPrediction() {
    if (!els.predictionList) return;
    window.setInterval(() => {
      const prediction = latestStatus.prediction;
      if (prediction && !prediction.closed && isPredictionClosed(prediction) && !predictionSubmitting) {
        prediction.closed = true;
        renderPrediction(latestStatus.completed && latestStatus.receptionAttending, prediction);
      }
    }, 1000);
    els.predictionList.addEventListener('click', async event => {
      if (predictionSubmitting) return;
      if (isPredictionClosed(latestStatus.prediction)) {
        renderPrediction(latestStatus.completed && latestStatus.receptionAttending, latestStatus.prediction);
        return;
      }
      const optionButton = event.target.closest('[data-prediction-option]');
      if (optionButton) {
        const card = optionButton.closest('[data-prediction-question]');
        if (!card || card.dataset.voted === 'true') return;
        predictionSelections.set(card.dataset.predictionQuestion, optionButton.dataset.predictionOption);
        card.querySelectorAll('[data-prediction-option]').forEach(button => {
          button.classList.toggle('is-selected', button === optionButton);
          button.setAttribute('aria-pressed', String(button === optionButton));
        });
        const submit = els.predictionList.querySelector('[data-prediction-submit]');
        if (submit) submit.disabled = !latestStatus.prediction.questions.every(q => q.voted || predictionSelections.has(q.id));
        return;
      }
      const submit = event.target.closest('[data-prediction-submit]');
      if (!submit) return;
      const questions = latestStatus.prediction.questions;
      const answers = questions.map(q => ({ questionId: q.id, option: q.voted ? q.selectedOption : predictionSelections.get(q.id) }));
      if (answers.some(answer => !answer.option)) return;
      predictionSubmitting = true;
      const confirmed = await confirmAnswers(answers.map(answer => ['', answer.option]), 'この内容で投票する');
      if (!confirmed || isPredictionClosed(latestStatus.prediction)) {
        predictionSubmitting = false;
        renderPrediction(latestStatus.completed && latestStatus.receptionAttending, latestStatus.prediction);
        return;
      }
      els.predictionList.querySelectorAll('button').forEach(button => { button.disabled = true; });
      submit.textContent = '投票しています…';
      try {
        const result = await jsonp('submitPredictions', { guestId, answers: JSON.stringify(answers) });
        if (!result || !result.ok) throw new Error((result && result.error) || '投票を記録できませんでした');
        latestStatus.prediction = result.prediction;
        predictionSelections.clear();
        renderPrediction(latestStatus.completed && latestStatus.receptionAttending, latestStatus.prediction);
      } catch (error) {
        renderPrediction(latestStatus.completed && latestStatus.receptionAttending, latestStatus.prediction);
        setPredictionCardStatus(els.predictionList, error.message || '時間をおいて もう一度お試しください', 'error');
      } finally { predictionSubmitting = false; }
    });
  }

  function predictionQuestionText(question, confirmation = false) {
    return String(question.question || '').replace(/\\n/g, '\n');
  }

  function appendSongTitle(container, title) {
    const redPart = title === '愛を叫べ' ? '愛'
      : title === '迷宮ラブソング' ? 'ラブ'
        : title === 'Love so sweet' ? 'Love'
          : title === 'One Love' ? 'Love' : '';
    if (!redPart) {
      container.append(document.createTextNode(title));
      return;
    }
    const index = title.indexOf(redPart);
    container.append(document.createTextNode(title.slice(0, index)));
    const highlight = document.createElement('span');
    highlight.className = 'song-vote-highlight';
    highlight.textContent = redPart;
    container.append(highlight, document.createTextNode(title.slice(index + redPart.length)));
  }

  function renderPrediction(show, prediction) {
    if (!els.predictionSection || !els.predictionList) return;
    const wasHidden = els.predictionSection.classList.contains('is-hidden');
    els.predictionSection.classList.toggle('is-hidden', !show);
    if (!show) {
      els.predictionList.replaceChildren();
      return;
    }
    if (wasHidden) {
      els.predictionSection.classList.remove('is-visible');
      window.requestAnimationFrame(() => observeFadeIn(els.predictionSection));
    }

    const published = Boolean(prediction && prediction.published);
    const closed = isPredictionClosed(prediction);
    const instructions = document.getElementById('predictionInstructions');
    if (instructions) instructions.hidden = closed;
    const deadline = document.getElementById('predictionDeadline');
    if (deadline) deadline.textContent = closed ? '回答は締め切りました' : '投票締め切り：2027年1月31日(日)';
    els.predictionSection.querySelector('.prediction-introduction').hidden = published;
    const questions = prediction && Array.isArray(prediction.questions)
      ? prediction.questions
      : [];
    if (!questions.length) {
      const message = document.createElement('p');
      message.className = 'prediction-loading';
      message.textContent = 'アンケートを準備していますページを再読み込みしてください';
      els.predictionList.replaceChildren(message);
      return;
    }

    const cards = questions.map(question => {
      const card = document.createElement('article');
      card.className = 'prediction-card';
      card.dataset.predictionQuestion = String(question.id || '');
      card.dataset.voted = String(Boolean(question.voted));

      const options = document.createElement('div');
      options.className = published ? 'prediction-results' : 'prediction-options';
      options.setAttribute('role', published ? 'list' : 'group');
      options.setAttribute('aria-label', '投票の選択肢');

      (Array.isArray(question.options) ? question.options : []).forEach(item => {
        const label = String((item && item.label) || item || '');
        if (published) {
          const result = document.createElement('div');
          const selected = label === String(question.selectedOption || '');
          const percent = Math.max(0, Math.min(100, Number(item.percent) || 0));
          result.className = `prediction-result${selected ? ' is-selected' : ''}`;
          result.setAttribute('role', 'listitem');
          result.setAttribute('aria-label', `${label} ${percent}%`);
          const bar = document.createElement('span');
          bar.className = 'prediction-result-bar';
          bar.style.width = `${percent}%`;
          const copy = document.createElement('span');
          copy.className = 'prediction-result-copy';
          const optionLabel = document.createElement('span');
          optionLabel.className = 'prediction-result-label';
          if (selected) {
            const selectedMark = document.createElement('span');
            selectedMark.className = 'prediction-result-check';
            selectedMark.setAttribute('aria-hidden', 'true');
            optionLabel.append(selectedMark);
          }
          appendSongTitle(optionLabel, label);
          const percentage = document.createElement('strong');
          percentage.className = 'prediction-percentage number-font';
          percentage.textContent = `${percent}%`;
          copy.append(optionLabel, percentage);
          result.append(bar, copy);
          options.append(result);
        } else {
          const button = document.createElement('button');
          button.className = 'prediction-option';
          button.type = 'button';
          button.dataset.predictionOption = label;
          const selected = question.voted
            ? question.selectedOption === label
            : predictionSelections.get(question.id) === label;
          button.setAttribute('aria-pressed', String(selected));
          button.classList.toggle('is-selected', selected);
          button.disabled = closed || Boolean(question.voted);
          const mark = document.createElement('span');
          mark.className = 'prediction-option-mark';
          mark.setAttribute('aria-hidden', 'true');
          const copy = document.createElement('span');
          appendSongTitle(copy, label);
          button.append(mark, copy);
          options.append(button);
        }
      });
      card.append(options);

      if (question.voted && !published) {
        const summary = document.createElement('p');
        summary.className = 'prediction-voted-note';
        summary.textContent = '投票済み';
        card.append(summary);
      }

      const status = document.createElement('p');
      status.className = 'prediction-card-status';
      status.setAttribute('aria-live', 'polite');
      card.append(status);
      return card;
    });

    const allQuestionsVoted = questions.every(question => Boolean(question.voted));
    els.predictionSection.querySelector('.prediction-rule').hidden = !closed && allQuestionsVoted;
    if (allQuestionsVoted || published) {
      const thanks = document.createElement('p');
      thanks.className = 'prediction-complete-message';
      thanks.setAttribute('role', 'status');
      const firstLine = document.createElement('span');
      firstLine.className = 'prediction-complete-line';
      firstLine.textContent = published ? '' : '投票ありがとうございました！';
      const mobileBreak = document.createElement('br');
      mobileBreak.className = 'mobile-only';
      const secondLine = document.createElement('span');
      secondLine.className = 'prediction-complete-line';
      if (published) {
        const winner = questions[0] && questions[0].winner;
        appendSongTitle(firstLine, winner || '投票結果');
        firstLine.append(document.createTextNode('が選ばれました！！'));
        thanks.append(firstLine);
      } else {
        secondLine.textContent = '当日お楽しみに！';
        thanks.append(firstLine, mobileBreak, secondLine);
      }
      cards.push(thanks);
    }
    if (!allQuestionsVoted && !closed) {
      const submit = document.createElement('button');
      submit.className = 'prediction-submit';
      submit.type = 'button';
      submit.dataset.predictionSubmit = 'true';
      submit.disabled = !questions.every(q => q.voted || predictionSelections.has(q.id));
      submit.textContent = '回答内容を確認する';
      cards.push(submit);
    }
    els.predictionList.replaceChildren(...cards);
  }

  function setPredictionCardStatus(card, message, type) {
    const status = card && card.querySelector('.prediction-card-status');
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('is-error', type === 'error');
  }

  function setupOverlay() {
    if (!els.overlay) return;
    const openInvitation = () => {
      els.overlay.classList.add('is-closing');
      document.body.classList.remove('has-overlay');
      window.setTimeout(() => {
        els.overlay.hidden = true;
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        document.body.classList.add('invitation-open');
      }, 780);
    };
    els.overlay.addEventListener('click', openInvitation);
    els.overlay.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openInvitation();
      }
    });
  }

  function setupFadeIn() {
    const nodes = document.querySelectorAll('.fade-in');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach(node => node.classList.add('is-visible'));
      return;
    }
    fadeInObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          fadeInObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -96px 0px' });
    nodes.forEach(observeFadeIn);
  }

  function observeFadeIn(node) {
    if (!node) return;
    if (!fadeInObserver) {
      node.classList.add('is-visible');
      return;
    }
    fadeInObserver.observe(node);
  }

  function setupCountdown() {
    const tick = () => {
      const now = countdownServerTime + performance.now() - countdownSyncTime;
      const visible = Number.isFinite(countdownStart) && now < countdownStart;
      document.getElementById('countdownSection').classList.toggle('is-hidden', !visible);
      if (!visible) return;
      const diff = Math.max(0, countdownStart - now);
      const totalSeconds = Math.floor(diff / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      setText(els.days, days);
      setText(els.hours, pad2(hours));
      setText(els.minutes, pad2(minutes));
      setText(els.seconds, pad2(seconds));
    };
    updateCountdown = tick;
    tick();
    window.setInterval(tick, 1000);
  }

  function setupCarousel() {
    const slider = document.querySelector('.hero-slider');
    if (!slider) return;
    const photos = {
      2: { file: 30, alt: '森の中で斜め上を見上げる新郎新婦', position: '30% 55%' },
      3: { file: 100, alt: '橋の近くを歩く新郎新婦', position: '78% 65%' },
      4: { file: 109, src: 'assets/wedding-109-replacement.png', alt: '阪神のグッズを持つ新郎新婦（遠め）', position: '52% 50%' },
      6: { file: 126, alt: '座る新婦と横で腕を組む新郎', portrait: true, position: 'center 65%' },
      7: { file: 145, alt: '竹林の中で斜め上を見上げる新郎新婦', portrait: true },
      8: { file: 147, alt: '竹林の中で正面を向く新郎新婦', position: '53% 55%' },
      9: { file: 210, alt: '白い傘を持ち話しながら歩く新郎新婦', position: '67% 60%' },
      10: { file: 212, alt: '白い傘を持ち正面を向く新郎新婦', position: '36% 55%' },
      11: { file: 172, alt: '手を繋いでこちらを振り返る新郎新婦', position: '57% 60%' }
    };
    // Choose once per page load, then repeat that pattern in the requested order.
    const patterns = {
      A: [2, 3, 4, 6, 7, 10],
      B: [2, 3, 4, 6, 8, 9],
      C: [2, 3, 4, 6, 11]
    };
    const patternNames = Object.keys(patterns);
    const pattern = patternNames[Math.floor(Math.random() * patternNames.length)];
    const order = patterns[pattern];
    slider.dataset.pattern = pattern;
    const dotContainer = slider.querySelector('.slider-dots');
    slider.querySelectorAll('.hero-slide').forEach(slide => slide.remove());
    dotContainer.replaceChildren();
    order.forEach((number, index) => {
      const photo = photos[number];
      const slide = document.createElement('div');
      slide.className = 'hero-slide' + (photo.portrait ? ' hero-slide-portrait' : '');
      slide.style.setProperty('--photo-position', photo.position || 'center');
      const img = document.createElement('img');
      img.src = photo.src || `assets/wedding-${photo.file}.webp`;
      img.alt = photo.alt;
      img.loading = 'eager';
      img.draggable = false;
      slide.appendChild(img);
      slider.insertBefore(slide, dotContainer);
      const dot = document.createElement('button');
      dot.className = 'slide-dot';
      dot.type = 'button';
      dot.setAttribute('aria-label', `写真${index + 1}`);
      dotContainer.appendChild(dot);
    });
    const slides = Array.from(slider.querySelectorAll('.hero-slide'));
    const dots = Array.from(dotContainer.querySelectorAll('.slide-dot'));
    let autoplayTimer = null;
    let swipeStart = null;
    const show = index => {
      currentSlide = ((index % slides.length) + slides.length) % slides.length;
      slides.forEach((slide, i) => slide.classList.toggle('is-active', i === currentSlide));
      dots.forEach((dot, i) => {
        const active = i === currentSlide;
        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-current', active ? 'true' : 'false');
      });
    };
    const restartAutoplay = () => {
      window.clearInterval(autoplayTimer);
      autoplayTimer = window.setInterval(() => {
        if (document.body.classList.contains('invitation-open') && !document.hidden) {
          show(currentSlide + 1);
        }
      }, 5000);
    };
    dots.forEach((dot, i) => dot.addEventListener('click', () => {
      show(i);
      restartAutoplay();
    }));
    if (slider) {
      slider.addEventListener('pointerdown', event => {
        if (!event.isPrimary) return;
        swipeStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        if (slider.setPointerCapture) slider.setPointerCapture(event.pointerId);
      });
      slider.addEventListener('pointerup', event => {
        if (!swipeStart || swipeStart.pointerId !== event.pointerId) return;
        const distanceX = event.clientX - swipeStart.x;
        const distanceY = event.clientY - swipeStart.y;
        swipeStart = null;
        if (slider.releasePointerCapture && slider.hasPointerCapture(event.pointerId)) {
          slider.releasePointerCapture(event.pointerId);
        }
        if (Math.abs(distanceX) < 45 || Math.abs(distanceX) <= Math.abs(distanceY) * 1.2) return;
        show(currentSlide + (distanceX < 0 ? 1 : -1));
        restartAutoplay();
      });
      slider.addEventListener('pointercancel', () => { swipeStart = null; });
    }
    show(0);
    restartAutoplay();
  }

  function setupProfileSurprise() {
    const photos = Array.from(document.querySelectorAll('[data-profile-photo]'));
    if (!photos.length || !els.profileSpeechBubble) return;
    let lastTap = null;
    let speechTimer = null;

    const showSpeechBubble = photo => {
      const targetWrap = photo.closest('.profile-photo-wrap');
      if (targetWrap) targetWrap.appendChild(els.profileSpeechBubble);
      window.clearTimeout(speechTimer);
      els.profileSpeechBubble.classList.add('is-visible');
      els.profileSpeechBubble.setAttribute('aria-hidden', 'false');
      speechTimer = window.setTimeout(() => {
        els.profileSpeechBubble.classList.remove('is-visible');
        els.profileSpeechBubble.setAttribute('aria-hidden', 'true');
      }, 3000);
    };

    photos.forEach(photo => {
      photo.addEventListener('dblclick', event => {
        event.preventDefault();
        showSpeechBubble(photo);
      });
      photo.addEventListener('pointerup', event => {
        if (event.pointerType === 'mouse') return;
        const now = window.performance.now();
        const isDoubleTap = lastTap
          && lastTap.target === photo
          && now - lastTap.time <= 360
          && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= 36;
        lastTap = { target: photo, time: now, x: event.clientX, y: event.clientY };
        if (!isDoubleTap) return;
        event.preventDefault();
        lastTap = null;
        showSpeechBubble(photo);
      });
    });
  }

  function setupQuiz() {
    if (!els.quizStartButton || !els.quizPanel || !els.quizOptions) return;

    const state = { questions: [], index: 0, score: 0, answered: false };

    const renderQuizQuestion = () => {
      const item = state.questions[state.index];
      state.answered = false;
      setText(els.quizCurrent, state.index + 1);
      els.quizProgressBar.style.width = `${((state.index + 1) / QUIZ_QUESTION_COUNT) * 100}%`;
      setText(els.quizQuestion, item.question);
      els.quizOptions.innerHTML = '';
      els.quizFeedback.classList.add('is-hidden');
      els.quizFeedback.classList.remove('is-correct', 'is-wrong');

      item.shuffledOptions.forEach((option, optionIndex) => {
        const button = document.createElement('button');
        const letter = document.createElement('span');
        const label = document.createElement('span');
        const mark = document.createElement('span');
        button.className = 'quiz-option';
        button.type = 'button';
        letter.className = 'quiz-option-letter';
        label.className = 'quiz-option-text';
        mark.className = 'quiz-option-mark';
        letter.textContent = String.fromCharCode(65 + optionIndex);
        label.textContent = option;
        mark.setAttribute('aria-hidden', 'true');
        button.append(letter, label, mark);
        button.addEventListener('click', () => answerQuizQuestion(option, button));
        els.quizOptions.appendChild(button);
      });
    };

    const startQuiz = () => {
      state.questions = shuffle(QUIZ_QUESTIONS)
        .slice(0, QUIZ_QUESTION_COUNT)
        .map(item => ({ ...item, shuffledOptions: shuffle(item.options) }));
      state.index = 0;
      state.score = 0;
      state.answered = false;
      els.quizPanel.classList.remove('is-hidden');
      els.quizPlayView.classList.remove('is-hidden');
      els.quizResultView.classList.add('is-hidden');
      renderQuizQuestion();
      window.requestAnimationFrame(() => {
        els.quizPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        els.quizPanel.focus({ preventScroll: true });
      });
    };

    const answerQuizQuestion = (selectedOption, selectedButton) => {
      if (state.answered) return;
      state.answered = true;
      const item = state.questions[state.index];
      const isCorrect = selectedOption === item.answer;
      if (isCorrect) state.score += 1;

      Array.from(els.quizOptions.querySelectorAll('.quiz-option')).forEach(button => {
        button.disabled = true;
        const optionText = button.querySelector('.quiz-option-text').textContent;
        const mark = button.querySelector('.quiz-option-mark');
        if (optionText === item.answer) {
          button.classList.add('is-correct');
          mark.textContent = '✓';
        } else if (button === selectedButton) {
          button.classList.add('is-wrong');
          mark.textContent = '×';
        }
      });

      els.quizFeedback.classList.remove('is-hidden');
      els.quizFeedback.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      setText(els.quizFeedbackTitle, isCorrect ? '正解！' : `残念！ 正解は「${item.answer}」`);
      setText(els.quizExplanation, item.explanation);
      setText(els.quizNextButton, state.index === QUIZ_QUESTION_COUNT - 1 ? '結果を見る' : '次の問題へ');
      els.quizNextButton.focus({ preventScroll: true });
    };

    const showQuizResult = () => {
      els.quizPlayView.classList.add('is-hidden');
      els.quizResultView.classList.remove('is-hidden');
      setText(els.quizScore, state.score);

      let title = 'ナイスチャレンジ！';
      let message = 'もう一度挑戦すると 違う問題が出るかもしれませんぜひ再挑戦してみてください';
      if (state.score === QUIZ_QUESTION_COUNT) {
        title = '全問正解！ ふたりマスターです';
        message = 'さすがの満点です当日もふたりとの思い出話で盛り上がりましょう！';
      } else if (state.score >= 3) {
        title = 'お見事！ ふたり通です';
        message = 'ふたりのことをよく知っていますね満点を目指してもう一度どうぞ！';
      }
      setText(els.quizResultTitle, title);
      setText(els.quizResultMessage, message);
      els.quizPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    els.quizStartButton.addEventListener('click', startQuiz);
    els.quizRetryButton.addEventListener('click', startQuiz);
    els.quizNextButton.addEventListener('click', () => {
      if (!state.answered) return;
      if (state.index >= QUIZ_QUESTION_COUNT - 1) {
        showQuizResult();
        return;
      }
      state.index += 1;
      renderQuizQuestion();
      els.quizPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function setupAllergyFields() {
    document.querySelectorAll('input[name="allergyChoice"]').forEach(radio => {
      radio.addEventListener('change', updateAllergyFields);
    });
    updateAllergyFields();
  }

  function updateAllergyFields() {
    const selected = document.querySelector('input[name="allergyChoice"]:checked');
    const hasAllergy = selected && selected.value === 'あり';
    if (els.allergyDetailsField) els.allergyDetailsField.classList.toggle('is-hidden', !hasAllergy);
    if (els.allergyDetailsInput) {
      els.allergyDetailsInput.required = Boolean(hasAllergy);
      if (!hasAllergy) els.allergyDetailsInput.value = '';
    }
  }

  function confirmAnswers(entries, submitLabel) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'answer-confirmation';
      dialog.setAttribute('aria-labelledby', 'answerConfirmationTitle');
      const title = document.createElement('h2');
      title.id = 'answerConfirmationTitle';
      title.textContent = 'この内容でよろしいですか？';
      title.tabIndex = -1;
      title.autofocus = true;
      const list = document.createElement('dl');
      entries.forEach(([label, value]) => {
        if (label) {
          const term = document.createElement('dt');
          term.textContent = label;
          list.append(term);
        }
        const detail = document.createElement('dd');
        detail.textContent = String(value || 'なし');
        list.append(detail);
      });
      const actions = document.createElement('div');
      actions.className = 'answer-confirmation-actions';
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'secondary-button';
      back.textContent = '修正する';
      const send = document.createElement('button');
      send.type = 'button';
      send.className = 'primary-button';
      send.textContent = submitLabel;
      const previousFocus = document.activeElement;
      const finish = confirmed => {
        dialog.close();
        dialog.remove();
        previousFocus?.focus();
        resolve(confirmed);
      };
      back.addEventListener('click', () => finish(false), { once: true });
      send.addEventListener('click', () => finish(true), { once: true });
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); }, { once: true });
      actions.append(back, send);
      dialog.append(title, list, actions);
      document.body.append(dialog);
      dialog.showModal();
      title.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    });
  }

  function setupForm() {
    if (!els.form) return;
    let submitting = false;
    els.form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submitting) return;
      if (!anonymousMode && (!guestId || !authenticated)) {
        setStatus('IDの認証情報がありませんIDを再入力してください', 'error');
        return;
      }
      if (!isGasConfigured()) {
        setStatus(anonymousMode ? '回答を送信できませんでした\n時間をおいて もう一度お試しください\n解消しない場合は 新郎新婦にご連絡ください' : 'GASのWebアプリURLが未設定です', 'error');
        return;
      }
      if (!els.form.checkValidity()) {
        els.form.reportValidity();
        setStatus('必須項目を入力・選択してください', 'error');
        return;
      }

      const formData = new FormData(els.form);
      const payload = Object.fromEntries(formData.entries());
      payload.guestId = guestId;
      payload.name = String(payload.name || '').trim();
      payload.email = String(payload.email || '').trim();
      payload.allergyDetails = String(payload.allergyDetails || '').trim();
      payload.message = String(payload.message || '').trim();
      payload.allergy = payload.allergyChoice === 'なし' ? 'なし' : payload.allergyDetails;

      if (payload.allergyChoice === 'あり' && !payload.allergyDetails) {
        setStatus('アレルギーの詳細を入力してください', 'error');
        if (els.allergyDetailsInput) els.allergyDetailsInput.focus();
        return;
      }

      if (anonymousMode) {
        const snapshot = JSON.stringify(payload);
        if (!unverifiedSubmission || unverifiedSubmission.snapshot !== snapshot) {
          unverifiedSubmission = { snapshot, id: window.WeddingLogin.id() };
        }
        payload.submissionId = unverifiedSubmission.id;
      }
      submitting = true;
      const confirmed = await confirmAnswers([
        ['氏名', payload.name], ['メールアドレス', payload.email],
        ['挙式', payload.ceremonyAttendance], ['披露宴', payload.receptionAttendance],
        ['アレルギー', payload.allergy], ['メッセージ', payload.message || 'なし']
      ], 'この内容で送信する');
      if (!confirmed) { submitting = false; return; }
      setLoading(true);
      setStatus(['送信しています', '画面を閉じずにお待ちください'], '');
      try {
        const result = await jsonp(anonymousMode ? 'submitUnverified' : 'submit', payload);
        if (!result || !result.ok) throw new Error((result && result.error) || '送信に失敗しました');
        if (anonymousMode) {
          els.form.classList.add('is-hidden');
          els.rsvpInstruction.classList.add('is-hidden');
          els.thanks.classList.remove('is-hidden');
          els.thanks.querySelector('strong').textContent = 'ご回答を受け付けました';
          els.thanks.querySelector('p').textContent = '新郎新婦が内容を確認いたします' + (result.emailSent ? '\n確認メールをご確認ください' : '\n回答は保存されていますが 確認メールを送信できませんでした\n新郎新婦にご連絡ください');
          renderOnlineGift();
          return;
        }
        const displayName = String(result.displayName || payload.name || 'ゲスト').trim();
        if (els.nameInput) els.nameInput.value = displayName;
        document.body.dataset.defaultName = displayName;
        renderMessage({
          completed: true,
          emailSent: result.emailSent,
          attending: Boolean(result.attending),
          receptionAttending: Boolean(result.receptionAttending) || payload.receptionAttendance === '出席',
          invitationMessage: String(result.invitationMessage || latestStatus.invitationMessage || '').trim(),
          goshugiPayCompleted: Boolean(result.goshugiPayCompleted),
          goshugiPayHidden: Boolean(result.goshugiPayHidden),
          prediction: result.prediction || null
        });
        refreshLastPuzzle();
        setStatus(result.emailSent === false ? '回答は保存されています 確認メールについては新郎新婦にご連絡ください' : 'ご回答ありがとうございました確認メールをご確認ください', 'success');
        const target = document.getElementById('rsvp');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        setStatus(anonymousMode ? '回答を送信できませんでした\n時間をおいて もう一度お試しください\n解消しない場合は 新郎新婦にご連絡ください' : `送信できませんでした${error.message || 'GASの設定を確認してください'}`, 'error');
      } finally {
        setLoading(false);
        submitting = false;
      }
    });
  }

  function checkRadio(name, value) {
    const radio = Array.from(document.querySelectorAll(`input[name="${name}"]`))
      .find(input => input.value === value);
    if (radio) radio.checked = true;
  }

  function jsonp(action, params = {}) {
    return window.WeddingAccess.request(action, params);
  }

  function createPetals() {
    const layer = document.querySelector('.petal-layer');
    if (!layer) return;
    layer.innerHTML = '';
    const isSmallScreen = window.matchMedia('(max-width: 640px)').matches;
    const count = isSmallScreen ? 44 : 78;

    for (let i = 0; i < count; i++) {
      const petal = document.createElement('span');
      const duration = 8 + Math.random() * 12;
      petal.className = 'petal';
      petal.style.setProperty('--left', `${Math.random() * 100}%`);
      petal.style.setProperty('--static-top', `${Math.random() * 100}%`);
      petal.style.setProperty('--size', `${7 + Math.random() * 19}px`);
      petal.style.setProperty('--rotate', `${Math.random() * 360}deg`);
      petal.style.setProperty('--alpha', `${0.28 + Math.random() * 0.42}`);
      petal.style.setProperty('--drift', `${(Math.random() * 58 - 29).toFixed(1)}vw`);
      petal.style.setProperty('--duration', `${duration.toFixed(1)}s`);
      petal.style.setProperty('--delay', `${(-Math.random() * duration).toFixed(1)}s`);
      layer.appendChild(petal);
    }
  }

  function setLoading(loading) {
    if (!els.submitButton) return;
    els.submitButton.disabled = loading;
    els.submitButton.textContent = loading ? 'Sending...' : 'Send Reply';
  }

  function setStatus(message, type) {
    if (!els.formStatus) return;
    if (Array.isArray(message)) {
      const content = [];
      message.forEach((part, index) => {
        if (index > 0) {
          const lineBreak = document.createElement('br');
          lineBreak.className = 'mobile-only';
          content.push(lineBreak);
        }
        content.push(document.createTextNode(part));
      });
      els.formStatus.replaceChildren(...content);
    } else {
      els.formStatus.textContent = message || '';
    }
    els.formStatus.classList.toggle('is-error', type === 'error');
    els.formStatus.classList.toggle('is-success', type === 'success');
  }

  function pad2(value) { return String(value).padStart(2, '0'); }
  function setText(element, value) { if (element) element.textContent = String(value); }
  function shuffle(items) {
    const shuffled = Array.from(items);
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
})();
