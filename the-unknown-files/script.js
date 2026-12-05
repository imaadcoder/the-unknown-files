(function () {
  'use strict';

  const questions = [
    { part: 'PART A / HER EXPERIENCE', text: 'What has being part of this friendship added to your everyday life?' },
    { part: 'PART A / HER EXPERIENCE', text: 'Is there a moment when you felt genuinely understood without having to explain yourself?' },
    { part: 'PART A / HER EXPERIENCE', text: 'What is something about our interactions that makes you feel comfortable?' },
    { part: 'PART A / HER EXPERIENCE', text: 'Has knowing Imaad changed the way you look at any situation or experience?' },
    { part: 'PART A / HER EXPERIENCE', text: 'What is one little thing about this friendship that you think Imaad might not realise matters to you?' },
    { part: 'PART B / MOMENTS BEHIND THE STORY', text: 'Tell me about a moment with Imaad that you would like to experience one more time.' },
    { part: 'PART B / MOMENTS BEHIND THE STORY', text: 'What is an ordinary conversation that somehow became memorable for you?' },
    { part: 'PART B / MOMENTS BEHIND THE STORY', text: "Have you ever smiled or laughed because of something Imaad did when he wasn't even around?" },
    { part: 'PART B / MOMENTS BEHIND THE STORY', text: 'Was there a moment when you needed support and this friendship made a difference?' },
    { part: 'PART B / MOMENTS BEHIND THE STORY', text: 'What is one unexpected experience you associate with this friendship?' },
    { part: 'PART C / WHAT YOU NEVER GET TO SAY', text: 'Is there something you have wanted to tell Imaad but never found the right moment?' },
    { part: 'PART C / WHAT YOU NEVER GET TO SAY', text: 'Is there anything you wish Imaad understood better about your perspective?' },
    { part: 'PART C / WHAT YOU NEVER GET TO SAY', text: 'What is one thing you would thank him for if you had no hesitation?' },
    { part: 'PART C / WHAT YOU NEVER GET TO SAY', text: 'Have you ever misunderstood something about him? How did your perspective change?' },
    { part: 'PART C / WHAT YOU NEVER GET TO SAY', text: 'What is something you usually keep to yourself but would feel comfortable sharing here?' },
    { part: 'PART D / HER PERSONAL PERSPECTIVE', text: 'If this friendship were a place, what would that place feel like?' },
    { part: 'PART D / HER PERSONAL PERSPECTIVE', text: 'What part of your personality do you feel you can express most freely around Imaad?' },
    { part: 'PART D / HER PERSONAL PERSPECTIVE', text: 'What do you think makes this connection different from other connections in your life?' },
    { part: 'PART D / HER PERSONAL PERSPECTIVE', text: 'If you could preserve one feeling from this friendship forever, what would it be?' },
    { part: 'PART D / HER PERSONAL PERSPECTIVE', text: 'What do you think both of us have learned from knowing each other?' },
    { part: 'PART E / THE FINAL MESSAGE', text: 'Imagine Imaad reads your answers years from now. What would you want him to understand?' },
    { part: 'PART E / THE FINAL MESSAGE', text: 'What would you like this friendship to look like in the years ahead?' },
    { part: 'PART E / THE FINAL MESSAGE', text: 'Write a message to Imaad that you would want him to keep, even if life becomes busy and things change.' },
    { part: 'THE FINAL HIGHLIGHT / JUST BETWEEN YOU', text: 'If you could let Imaad understand one thing about your experience that words have never quite explained, what would it be?', highlight: true }
  ];
  const storageKeys = { completed: 'unknown-files-interview-complete-v1' };
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  let supabaseClient;
  let authUser;
  let currentQuestion = 0;
  let answers = new Array(questions.length).fill('');
  let responseId = '';
  let saveTimer;
  let savePromise = Promise.resolve();
  let songs = [];
  let currentSong = 0;

  function setInterviewStatus(message, isError) {
    const status = $('#interviewStatus');
    status.textContent = message;
    status.classList.toggle('is-error', Boolean(isError));
  }

  async function getAuthClient(createAnonymousUser) {
    if (!window.unknownFilesSupabase || !window.unknownFilesSupabase.isConfigured()) {
      throw new Error('Secure archive connection is not configured.');
    }
    if (!supabaseClient) {
      supabaseClient = await window.unknownFilesSupabase.getClient();
    }
    if (!authUser) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session && session.user) {
        authUser = session.user;
      } else if (createAnonymousUser !== false) {
        const { data, error } = await supabaseClient.auth.signInAnonymously();
        if (error) throw error;
        authUser = data.user;
      }
    }
    return supabaseClient;
  }

  function persistDraftSoon() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      savePromise = saveDraftOnline().catch((error) => {
        console.error('Interview draft could not be saved:', error);
        setInterviewStatus('Secure save failed. Your answers have not been synced; keep this page open and try again.', true);
      });
    }, 650);
  }

  async function saveDraftOnline() {
    const client = await getAuthClient();
    const payload = { owner_id: authUser.id, answers, current_question: currentQuestion, status: 'draft', updated_at: new Date().toISOString() };
    let result;
    if (responseId) {
      result = await client.from('unknown_interview_responses').update(payload).eq('id', responseId).eq('status', 'draft').select('id').maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) responseId = '';
    }
    if (!responseId) {
      result = await client.from('unknown_interview_responses').insert(payload).select('id').single();
      if (result.error) throw result.error;
      responseId = result.data.id;
    }
    setInterviewStatus('Progress saved securely. You can continue on this device later.', false);
  }

  async function restoreSecureDraft() {
    if (!localStorage.getItem('unknown-files-auth-token')) return;
    const controls = ['#answerInput', '#backQuestion', '#skipQuestion', '#nextQuestion'];
    controls.forEach((selector) => { $(selector).disabled = true; });
    setInterviewStatus('Checking for a saved private draft…', false);
    try {
      const client = await getAuthClient(false);
      if (!authUser) return;
      const { data, error } = await client.from('unknown_interview_responses')
        .select('id,answers,current_question')
        .eq('owner_id', authUser.id)
        .eq('status', 'draft')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data || !Array.isArray(data.answers) || data.answers.length !== questions.length) return;
      answers = data.answers.map((answer) => typeof answer === 'string' ? answer.slice(0, 4000) : '');
      currentQuestion = Math.max(0, Math.min(Number(data.current_question) || 0, questions.length - 1));
      responseId = data.id;
      paintQuestion();
      setInterviewStatus('Your private draft has been restored.', false);
    } catch (error) {
      console.error('Interview draft could not be restored:', error);
      setInterviewStatus('A secure draft could not be loaded. Check the connection before continuing.', true);
    } finally {
      controls.forEach((selector) => { $(selector).disabled = false; });
      $('#backQuestion').disabled = currentQuestion === 0;
    }
  }

  function paintQuestion() {
    const question = questions[currentQuestion];
    $('#questionCounter').textContent = `FILE ${String(currentQuestion + 1).padStart(2, '0')} OF ${questions.length}`;
    $('#partLabel').textContent = question.part;
    $('#questionKicker').textContent = question.highlight ? 'THE MOST PERSONAL FILE / TAKE ALL THE TIME YOU NEED' : 'A MOMENT OF REFLECTION';
    $('#questionText').textContent = question.text;
    $('#questionText').classList.toggle('special-question', Boolean(question.highlight));
    $('#answerInput').value = answers[currentQuestion];
    $('#progressBar').style.width = `${((currentQuestion + 1) / questions.length) * 100}%`;
    $('#backQuestion').disabled = currentQuestion === 0;
    $('#nextQuestion').textContent = currentQuestion === questions.length - 1 ? 'REVIEW STORY  →' : 'NEXT FILE  →';
    $('#questionView').hidden = false;
    $('#reviewView').hidden = true;
    $('#completeView').hidden = true;
    replayTransition($('#questionView'));
  }

  function replayTransition(view) {
    view.classList.remove('question-enter');
    void view.offsetWidth;
    view.classList.add('question-enter');
  }

  function showReview() {
    $('#questionView').hidden = true;
    $('#reviewView').hidden = false;
    $('#completeView').hidden = true;
    $('#questionCounter').textContent = 'FILE 24 OF 24 / REVIEW';
    $('#partLabel').textContent = 'ONLY YOU CAN EDIT BEFORE SEALING';
    $('#progressBar').style.width = '100%';
    const review = $('#reviewAnswers');
    review.replaceChildren();
    questions.forEach((question, index) => {
      const entry = document.createElement('div');
      entry.className = 'review-entry';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = `FILE ${String(index + 1).padStart(2, '0')} · EDIT`;
      edit.addEventListener('click', () => { currentQuestion = index; paintQuestion(); $('#answerInput').focus(); });
      const answer = document.createElement('p');
      answer.textContent = answers[index] || 'Skipped — left blank by choice.';
      answer.classList.toggle('is-skipped', !answers[index]);
      entry.append(edit, answer);
      review.append(entry);
    });
    replayTransition($('#reviewView'));
  }

  async function submitInterview() {
    const button = $('#sealStory');
    window.clearTimeout(saveTimer);
    button.disabled = true;
    setInterviewStatus('Sealing your story securely…', false);
    try {
      await savePromise;
      const client = await getAuthClient();
      const submittedAt = new Date().toISOString();
      const payload = { owner_id: authUser.id, answers, status: 'submitted', submitted_at: submittedAt, updated_at: submittedAt };
      if (responseId) {
        const { data: submitted, error } = await client.rpc('submit_unknown_interview_response', {
          response_id: responseId,
          response_answers: answers
        });
        if (error) throw error;
        if (submitted !== true) throw new Error('The saved draft is no longer available to submit.');
      } else {
        const { error } = await client.from('unknown_interview_responses').insert(payload);
        if (error) throw error;
      }
      localStorage.setItem(storageKeys.completed, 'true');
      $('#reviewView').hidden = true;
      $('#completeView').hidden = false;
      replayTransition($('#completeView'));
      $('#interviewStatus').textContent = '';
    } catch (error) {
      console.error('Interview submission failed:', error);
      setInterviewStatus('Your story was not submitted. Please check the secure connection and try again.', true);
      button.disabled = false;
    }
  }

  function setupInterview() {
    if (localStorage.getItem(storageKeys.completed) === 'true') {
      $('#questionView').hidden = true;
      $('#reviewView').hidden = true;
      $('#completeView').hidden = false;
      $('#questionCounter').textContent = 'FILE 24 OF 24 / SEALED';
      $('#partLabel').textContent = 'SUBMISSION ALREADY ARCHIVED';
      $('#progressBar').style.width = '100%';
      return;
    }
    paintQuestion();
    $('#answerInput').addEventListener('input', (event) => {
      answers[currentQuestion] = event.target.value;
      persistDraftSoon();
    });
    $('#backQuestion').addEventListener('click', () => {
      if (currentQuestion > 0) { answers[currentQuestion] = $('#answerInput').value; currentQuestion--; persistDraftSoon(); paintQuestion(); }
    });
    $('#nextQuestion').addEventListener('click', () => {
      answers[currentQuestion] = $('#answerInput').value;
      if (currentQuestion === questions.length - 1) {
        persistDraftSoon();
        showReview();
        return;
      }
      currentQuestion++;
      persistDraftSoon();
      paintQuestion();
    });
    $('#skipQuestion').addEventListener('click', () => {
      answers[currentQuestion] = '';
      if (currentQuestion < questions.length - 1) currentQuestion++;
      else { persistDraftSoon(); showReview(); return; }
      persistDraftSoon();
      paintQuestion();
    });
    $('#editAnswers').addEventListener('click', () => { paintQuestion(); $('#answerInput').focus(); });
    $('#sealStory').addEventListener('click', submitInterview);
    if (questions[currentQuestion].highlight) $('#questionText').classList.add('special-question');
  }

  async function loadPublicContent() {
    try {
      if (!window.unknownFilesSupabase || !window.unknownFilesSupabase.isConfigured()) throw new Error('Secure archive connection is not configured.');
      const client = await window.unknownFilesSupabase.getPublicClient();
      const [profiles, messages, photos, tracks] = await Promise.all([
        client.from('unknown_profiles').select('subject,intro,detail,image_path').eq('is_published', true),
        client.from('unknown_file_messages').select('id,title,body,sort_order').eq('is_published', true).order('sort_order'),
        client.from('unknown_archive_photos').select('id,storage_path,collection,caption,taken_at,is_hidden').eq('is_published', true).order('sort_order'),
        client.from('unknown_audio_tracks').select('id,title,artist,storage_path,sort_order,is_default').eq('is_published', true).order('sort_order')
      ]);
      [profiles, messages, photos, tracks].forEach((result) => { if (result.error) throw result.error; });
      await renderProfiles(profiles.data || [], client);
      renderMessages(messages.data || []);
      await renderPhotos(photos.data || [], client);
      setupMusic(tracks.data || [], client);
    } catch (error) {
      console.error('Public archive content could not be loaded:', error);
      renderMessages([]);
      $('#photoGrid').innerHTML = '<div class="empty-archive"><span class="empty-mark">!</span><p>THE ARCHIVE CONNECTION IS NOT READY.</p><small>IMAAD CAN SET UP THE PRIVATE ARCHIVE FROM OWNER ACCESS.</small></div>';
      $('#trackTitle').textContent = 'Archive connection unavailable';
      $('#musicEmpty').textContent = 'THE SOUNDTRACK CONNECTION IS NOT READY.';
    }
  }

  async function renderProfiles(rows, client) {
    await Promise.all(rows.map(async (row) => {
      const profile = $(`[data-profile="${row.subject.toLowerCase()}"]`);
      if (!profile) return;
      const copy = $('.profile-copy', profile);
      if (row.intro) copy.textContent = row.intro;
      const detail = $('.profile-detail', profile);
      if (row.detail) {
        detail.textContent = row.detail;
        detail.hidden = false;
      }
      if (row.image_path) {
        const { data, error } = await client.storage.from('unknown-files-media').createSignedUrl(row.image_path, 3600);
        if (error) throw error;
        const photo = $('.profile-photo', profile);
        const image = document.createElement('img');
        image.src = data.signedUrl;
        image.alt = `${row.subject} portrait`;
        image.loading = 'lazy';
        const caption = document.createElement('span');
        caption.className = 'photo-caption';
        caption.textContent = `SUBJECT / ${row.subject}`;
        photo.replaceChildren(image, caption);
        photo.classList.remove('placeholder-photo');
      }
    }));
  }

  function renderMessages(rows) {
    const folderList = $('#messageFolders');
    folderList.replaceChildren();
    const defaultTitles = [
      'The First Impression',
      'Things You Never Noticed',
      'Why You Became Family',
      'Words I Kept to Myself',
      'A Message From Your Brother'
    ];
    const rowsByTitle = new Map(rows.map((row) => [row.title, row]));
    const displayRows = defaultTitles.map((title, index) => rowsByTitle.get(title) || {
      title,
      body: '',
      sort_order: index
    });
    rows.filter((row) => !defaultTitles.includes(row.title)).forEach((row) => displayRows.push(row));
    displayRows.forEach((row, index) => {
      const folder = document.createElement('button');
      folder.className = 'message-folder';
      folder.type = 'button';
      const number = document.createElement('span');
      number.className = 'folder-number';
      number.textContent = String(index + 1).padStart(2, '0');
      const tab = document.createElement('span');
      tab.className = 'folder-tab';
      tab.setAttribute('aria-hidden', 'true');
      const title = document.createElement('span');
      title.className = 'folder-title';
      title.textContent = row.title;
      const open = document.createElement('span');
      open.className = 'folder-open';
      open.append(document.createTextNode('OPEN FILE '));
      const arrow = document.createElement('b');
      arrow.textContent = '↗';
      arrow.setAttribute('aria-hidden', 'true');
      open.append(arrow);
      folder.append(number, tab, title, open);
      folder.addEventListener('click', () => {
        $('#dialogTitle').textContent = row.title;
        $('#dialogMessage').textContent = row.body || 'This file has not been added by Imaad yet.';
        $('#messageDialog').showModal();
      });
      folderList.append(folder);
    });
  }

  async function renderPhotos(rows, client) {
    const grid = $('#photoGrid');
    const allRows = rows;
    let displayVersion = 0;
    const display = (collection) => {
      const filtered = collection === 'all' ? allRows : collection === 'hidden' ? allRows.filter((row) => row.is_hidden) : allRows.filter((row) => row.collection === collection && !row.is_hidden);
      const version = ++displayVersion;
      $('#photoCount').textContent = `${filtered.length} PHOTOGRAPH${filtered.length === 1 ? '' : 'S'}`;
      if (!filtered.length) {
        grid.innerHTML = `<div class="empty-archive"><span class="empty-mark">—</span><p>${collection === 'hidden' ? 'NO HIDDEN PHOTOGRAPHS HAVE BEEN PUBLISHED.' : 'THE ARCHIVE IS WAITING FOR ITS FIRST PHOTOGRAPH.'}</p><small>REAL PHOTOGRAPHS WILL APPEAR HERE WHEN IMAAD ADDS THEM.</small></div>`;
        return;
      }
      Promise.all(filtered.map(async (row) => {
        const { data, error } = await client.storage.from('unknown-files-media').createSignedUrl(row.storage_path, 3600);
        if (error) throw error;
        const figure = document.createElement('figure');
        figure.className = 'photo-tile';
        const image = document.createElement('img');
        image.src = data.signedUrl;
        image.alt = row.caption || 'Photograph from the private archive';
        image.loading = 'lazy';
        const caption = document.createElement('figcaption');
        const date = document.createElement('span');
        date.textContent = [row.collection.toUpperCase(), row.taken_at].filter(Boolean).join(' / ');
        const text = document.createElement('p');
        text.textContent = row.caption;
        caption.append(date, text);
        figure.append(image, caption);
        figure.addEventListener('click', () => {
          $('#dialogPhoto').src = data.signedUrl;
          $('#dialogPhoto').alt = row.caption || 'Photograph from the private archive';
          $('#dialogPhotoDate').textContent = [row.collection.toUpperCase(), row.taken_at].filter(Boolean).join(' / ');
          $('#dialogPhotoCaption').textContent = row.caption;
          $('#photoDialog').showModal();
        });
        return figure;
      })).then((figures) => {
        if (version === displayVersion) grid.replaceChildren(...figures);
      }).catch((error) => {
        console.error('Published photographs could not be loaded:', error);
        if (version === displayVersion) grid.innerHTML = '<div class="empty-archive"><span class="empty-mark">!</span><p>PHOTOGRAPHS COULD NOT BE OPENED.</p><small>CHECK THE SECURE STORAGE CONNECTION.</small></div>';
      });
    };
    $$('.collection-tab').forEach((button) => button.addEventListener('click', () => {
      $$('.collection-tab').forEach((tab) => tab.classList.toggle('is-active', tab === button));
      display(button.dataset.collection);
    }));
    display('all');
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return '0:00';
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  }

  function setupMusic(rows, client) {
    songs = rows;
    const audio = $('#audioElement');
    const player = $('#musicPlayer');
    const toggle = $('#toggleTrack');
    if (!songs.length) {
      $('#musicEmpty').hidden = false;
      return;
    }
    player.hidden = false;
    $('#musicEmpty').hidden = true;
    currentSong = Math.max(0, songs.findIndex((song) => song.is_default));
    let loadVersion = 0;
    async function loadSong(index, autoplay) {
      currentSong = (index + songs.length) % songs.length;
      const song = songs[currentSong];
      const version = ++loadVersion;
      $('#trackTitle').textContent = song.title;
      $('#trackArtist').textContent = song.artist;
      toggle.disabled = true;
      const { data, error } = await client.storage.from('unknown-files-media').createSignedUrl(song.storage_path, 3600);
      if (error) throw error;
      if (version !== loadVersion) return;
      audio.src = data.signedUrl;
      toggle.disabled = false;
      if (autoplay) audio.play().catch((error) => console.error('Track playback failed:', error));
    }
    loadSong(currentSong, false).catch((error) => {
      console.error('Track could not be prepared:', error);
      $('#trackTitle').textContent = 'This track could not be loaded';
    });
    toggle.addEventListener('click', () => {
      if (audio.paused) audio.play().catch((error) => console.error('Track playback failed:', error));
      else audio.pause();
    });
    $('#previousTrack').addEventListener('click', () => loadSong(currentSong - 1, true).catch((error) => {
      console.error('Previous track could not be loaded:', error);
      $('#trackTitle').textContent = 'This track could not be loaded';
    }));
    $('#nextTrack').addEventListener('click', () => loadSong(currentSong + 1, true).catch((error) => {
      console.error('Next track could not be loaded:', error);
      $('#trackTitle').textContent = 'This track could not be loaded';
    }));
    audio.addEventListener('play', () => { toggle.textContent = 'Ⅱ'; toggle.setAttribute('aria-label', 'Pause'); player.classList.add('is-playing'); });
    audio.addEventListener('pause', () => { toggle.textContent = '▶'; toggle.setAttribute('aria-label', 'Play'); player.classList.remove('is-playing'); });
    audio.addEventListener('timeupdate', () => {
      $('#trackCurrent').textContent = formatTime(audio.currentTime);
      $('#trackProgress').value = audio.duration ? String((audio.currentTime / audio.duration) * 100) : '0';
    });
    audio.addEventListener('loadedmetadata', () => { $('#trackDuration').textContent = formatTime(audio.duration); });
    audio.addEventListener('ended', () => {
      if (songs.length > 1) loadSong(currentSong + 1, true).catch((error) => {
        console.error('Next track could not be loaded:', error);
        $('#trackTitle').textContent = 'This track could not be loaded';
      });
    });
    audio.addEventListener('error', () => { $('#trackTitle').textContent = 'This track could not be loaded'; });
    $('#trackProgress').addEventListener('input', (event) => { if (audio.duration) audio.currentTime = (Number(event.target.value) / 100) * audio.duration; });
    $('#trackVolume').addEventListener('input', (event) => { audio.volume = Number(event.target.value); });
    audio.volume = Number($('#trackVolume').value);
  }

  function playUnlockSound() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(460, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(180, context.currentTime + .28);
      gain.gain.setValueAtTime(.035, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + .32);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + .33);
      oscillator.addEventListener('ended', () => context.close());
    } catch (error) {
      console.warn('Unlock sound is unavailable:', error);
    }
  }

  function setupOpening() {
    const line = $('#consoleLine');
    const cursor = $('.cursor', line);
    const phrase = 'INITIALIZING CLASSIFIED ARCHIVE...';
    let index = 0;
    const type = () => {
      if (index < phrase.length) {
        line.insertBefore(document.createTextNode(phrase[index]), cursor);
        index++;
        window.setTimeout(type, 48);
        return;
      }
      window.setTimeout(() => {
        $('#confidentialStamp').classList.add('is-visible');
        window.setTimeout(() => {
          $('#sealedFile').classList.add('is-visible');
          window.setTimeout(() => {
            $('#unlockButton').disabled = false;
            $('#unlockButton').classList.add('is-visible');
          }, 450);
        }, 650);
      }, 350);
    };
    window.setTimeout(type, 650);
    $('#unlockButton').addEventListener('click', () => {
      playUnlockSound();
      $('#opening').classList.add('is-opening');
      window.setTimeout(() => {
        $('#opening').classList.add('is-leaving');
        $('#siteShell').inert = false;
        document.body.classList.remove('opening-active');
        window.setTimeout(() => $('#opening').remove(), 900);
      }, 600);
    }, { once: true });
  }

  function setupNavigation() {
    const toggle = $('#menuToggle');
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');
      $('.main-nav').classList.toggle('is-open', !expanded);
    });
    $$('.main-nav a').forEach((link) => link.addEventListener('click', () => {
      $('.main-nav').classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation');
    }));
    $('#closeMessage').addEventListener('click', () => $('#messageDialog').close());
    $('#closePhoto').addEventListener('click', () => $('#photoDialog').close());
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupOpening();
    setupNavigation();
    setupInterview();
    if (localStorage.getItem(storageKeys.completed) !== 'true') restoreSecureDraft();
    loadPublicContent();
  });
})();
