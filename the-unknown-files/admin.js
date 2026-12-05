(function () {
  'use strict';
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const bucket = 'unknown-files-media';
  const expectedRole = 'admin';
  let client;
  let state = { profiles: [], messages: [], photos: [], music: [], timeline: [], answers: [] };
  let editingMessageId = '';
  let editingPhotoId = '';
  let editingMusicId = '';
  let editingTimelineId = '';
  const labels = [
    'What has being part of this friendship added to your everyday life?',
    'Is there a moment when you felt genuinely understood without having to explain yourself?',
    'What is something about our interactions that makes you feel comfortable?',
    'Has knowing Imaad changed the way you look at any situation or experience?',
    'What is one little thing about this friendship that you think Imaad might not realise matters to you?',
    'Tell me about a moment with Imaad that you would like to experience one more time.',
    'What is an ordinary conversation that somehow became memorable for you?',
    "Have you ever smiled or laughed because of something Imaad did when he wasn't even around?",
    'Was there a moment when you needed support and this friendship made a difference?',
    'What is one unexpected experience you associate with this friendship?',
    'Is there something you have wanted to tell Imaad but never found the right moment?',
    'Is there anything you wish Imaad understood better about your perspective?',
    'What is one thing you would thank him for if you had no hesitation?',
    'Have you ever misunderstood something about him? How did your perspective change?',
    'What is something you usually keep to yourself but would feel comfortable sharing here?',
    'If this friendship were a place, what would that place feel like?',
    'What part of your personality do you feel you can express most freely around Imaad?',
    'What do you think makes this connection different from other connections in your life?',
    'If you could preserve one feeling from this friendship forever, what would it be?',
    'What do you think both of us have learned from knowing each other?',
    'Imagine Imaad reads your answers years from now. What would you want him to understand?',
    'What would you like this friendship to look like in the years ahead?',
    'Write a message to Imaad that you would want him to keep, even if life becomes busy and things change.',
    'If you could let Imaad understand one thing about your experience that words have never quite explained, what would it be?'
  ];

  function setStatus(id, message, isError) {
    const node = document.getElementById(id);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('error', Boolean(isError));
  }
  function messageOf(error) {
    return error && error.message ? error.message : 'Unexpected secure archive error.';
  }
  function escapeText(value) {
    return String(value == null ? '' : value);
  }
  function assertAdmin(user) {
    return user && user.app_metadata && user.app_metadata.role === expectedRole;
  }
  function setBusy(form, busy) {
    const button = $('button[type="submit"]', form);
    if (button) button.disabled = busy;
  }
  function filePath(file) {
    const extension = file.name.includes('.') ? file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return `${id}.${extension}`;
  }
  async function upload(file) {
    const path = filePath(file);
    const { error } = await client.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return path;
  }
  async function removeObject(path) {
    if (!path) return;
    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) throw error;
  }
  function recordCard(title, detail, actions) {
    const article = document.createElement('article');
    article.className = 'admin-record';
    const copy = document.createElement('div');
    const heading = document.createElement('h4');
    heading.textContent = title;
    const description = document.createElement('p');
    description.textContent = detail;
    copy.append(heading, description);
    const buttons = document.createElement('div');
    buttons.className = 'admin-record-actions';
    actions.forEach((action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      if (action.danger) button.classList.add('danger');
      button.addEventListener('click', action.onClick);
      buttons.append(button);
    });
    article.append(copy, buttons);
    return article;
  }
  function replaceRecords(container, records) {
    const node = document.getElementById(container);
    node.replaceChildren();
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = 'NO RECORDS YET.';
      node.append(empty);
      return;
    }
    records.forEach((record) => node.append(record));
  }
  async function query(table, selection, order) {
    let request = client.from(table).select(selection);
    if (order) request = request.order(order);
    const { data, error } = await request;
    if (error) throw error;
    return data || [];
  }

  async function loadAll() {
    const dashboard = $('#adminDashboard');
    const currentPanel = $('.admin-tab.is-active')?.dataset.tab || 'profiles';
    try {
      const [profiles, messages, photos, music, timeline, answers] = await Promise.all([
        query('unknown_profiles', 'id,subject,intro,detail,image_path,is_published', 'subject'),
        query('unknown_file_messages', 'id,title,body,sort_order,is_published', 'sort_order'),
        query('unknown_archive_photos', 'id,storage_path,collection,caption,taken_at,is_hidden,is_published,sort_order', 'sort_order'),
        query('unknown_audio_tracks', 'id,title,artist,storage_path,sort_order,is_default,is_published', 'sort_order'),
        query('unknown_private_timeline', 'id,event_date,title,notes,sort_order', 'sort_order'),
        client.from('unknown_interview_responses').select('id,answers,submitted_at,status').eq('status', 'submitted').order('submitted_at', { ascending: false })
      ]);
      if (answers.error) throw answers.error;
      state = { profiles, messages, photos, music, timeline, answers: answers.data || [] };
      renderProfiles();
      renderMessages();
      renderPhotos();
      renderMusic();
      renderTimeline();
      renderAnswers();
      setStatus('adminStatus', 'Secure archive connected.', false);
      dashboard.hidden = false;
      $('#adminLogin').hidden = true;
      showPanel(currentPanel);
    } catch (error) {
      console.error('Admin content could not be loaded:', error);
      setStatus('adminStatus', `Archive content could not be loaded: ${messageOf(error)}. Check the setup SQL and admin role.`, true);
    }
  }

  function renderProfiles() {
    const editor = $('#profileEditors');
    editor.replaceChildren();
    state.profiles.forEach((profile) => {
      const form = document.createElement('form');
      form.className = 'admin-form profile-edit-form';
      form.dataset.id = profile.id;
      const intro = document.createElement('label');
      intro.textContent = `${profile.subject} / Introduction`;
      const introInput = document.createElement('textarea');
      introInput.name = 'intro'; introInput.rows = 2; introInput.maxLength = 1000; introInput.required = true; introInput.value = profile.intro;
      intro.append(introInput);
      const detail = document.createElement('label');
      detail.textContent = `${profile.subject} / Personal detail`;
      const detailInput = document.createElement('textarea');
      detailInput.name = 'detail'; detailInput.rows = 2; detailInput.maxLength = 1000; detailInput.value = profile.detail || '';
      detail.append(detailInput);
      const photo = document.createElement('label');
      photo.className = 'wide'; photo.textContent = 'Replace portrait (optional)';
      const file = document.createElement('input');
      file.name = 'file'; file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp';
      photo.append(file);
      const published = document.createElement('label');
      published.className = 'wide';
      const check = document.createElement('input');
      check.name = 'is_published'; check.type = 'checkbox'; check.checked = profile.is_published;
      published.append(check, document.createTextNode(' Show profile publicly'));
      const save = document.createElement('button');
      save.className = 'admin-button wide'; save.type = 'submit'; save.textContent = `SAVE ${profile.subject.toUpperCase()} PROFILE`;
      form.append(intro, detail, photo, published, save);
      form.addEventListener('submit', saveProfile);
      editor.append(form);
    });
  }
  async function saveProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const profile = state.profiles.find((item) => item.id === form.dataset.id);
    if (!profile) return;
    const file = form.elements.file.files[0];
    setBusy(form, true);
    setStatus('profilesStatus', 'Saving profile…', false);
    let newPath = '';
    try {
      if (file) newPath = await upload(file);
      const changes = {
        intro: form.elements.intro.value.trim(),
        detail: form.elements.detail.value.trim(),
        is_published: form.elements.is_published.checked
      };
      if (newPath) changes.image_path = newPath;
      const { error } = await client.from('unknown_profiles').update(changes).eq('id', profile.id);
      if (error) throw error;
      const savedPath = newPath;
      newPath = '';
      if (savedPath && profile.image_path) {
        try {
          await removeObject(profile.image_path);
          setStatus('profilesStatus', 'Profile saved.', false);
        } catch (cleanupError) {
          console.error('Replaced profile image cleanup failed:', cleanupError);
          setStatus('profilesStatus', `Profile saved, but the previous portrait could not be removed: ${messageOf(cleanupError)}`, true);
        }
      } else {
        setStatus('profilesStatus', 'Profile saved.', false);
      }
      await loadAll();
    } catch (error) {
      if (newPath) await removeObject(newPath).catch((cleanupError) => console.error('Unused profile image cleanup failed:', cleanupError));
      setStatus('profilesStatus', `Profile was not fully saved: ${messageOf(error)}`, true);
    } finally { setBusy(form, false); }
  }

  function renderMessages() {
    const records = state.messages.map((row) => recordCard(row.title, `${row.is_published ? 'PUBLISHED' : 'HIDDEN'} / ORDER ${row.sort_order} / ${row.body.slice(0, 100)}`, [
      { label: 'EDIT', onClick: () => editMessage(row) },
      { label: row.is_published ? 'HIDE' : 'PUBLISH', onClick: () => togglePublished('unknown_file_messages', row, 'messagesStatus') },
      { label: 'DELETE', danger: true, onClick: () => deleteRecord('unknown_file_messages', row, 'messagesStatus') }
    ]));
    replaceRecords('messageRecords', records);
  }
  function editMessage(row) {
    editingMessageId = row.id;
    const form = $('#messageForm');
    form.elements.title.value = row.title;
    form.elements.body.value = row.body;
    form.elements.sort_order.value = row.sort_order;
    form.elements.is_published.checked = row.is_published;
    form.querySelector('button[type="submit"]').textContent = 'UPDATE MESSAGE';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#messageForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = { title: form.elements.title.value.trim(), body: form.elements.body.value.trim(), sort_order: Number(form.elements.sort_order.value), is_published: form.elements.is_published.checked };
    setBusy(form, true);
    try {
      const result = editingMessageId
        ? await client.from('unknown_file_messages').update(values).eq('id', editingMessageId)
        : await client.from('unknown_file_messages').insert(values);
      if (result.error) throw result.error;
      editingMessageId = '';
      form.reset();
      form.elements.sort_order.value = '10';
      form.querySelector('button[type="submit"]').textContent = 'SAVE MESSAGE';
      setStatus('messagesStatus', 'Message saved.', false);
      await loadAll();
    } catch (error) { setStatus('messagesStatus', `Message could not be saved: ${messageOf(error)}`, true); }
    finally { setBusy(form, false); }
  });

  function renderPhotos() {
    replaceRecords('photoRecords', state.photos.map((row) => recordCard(row.caption, `${row.collection.toUpperCase()} / ${row.taken_at || 'UNDATED'} / ${row.is_published ? 'PUBLISHED' : 'HIDDEN'}${row.is_hidden ? ' / SECRET FOLDER' : ''}`, [
      { label: 'EDIT / REPLACE', onClick: () => editPhoto(row) },
      { label: row.is_hidden ? 'SHOW IN ALL' : 'HIDE IN FOLDER', onClick: () => updateRecord('unknown_archive_photos', row, { is_hidden: !row.is_hidden }, 'photosStatus') },
      { label: row.is_published ? 'UNPUBLISH' : 'PUBLISH', onClick: () => togglePublished('unknown_archive_photos', row, 'photosStatus') },
      { label: 'DELETE', danger: true, onClick: () => deleteRecord('unknown_archive_photos', row, 'photosStatus', row.storage_path) }
    ])));
  }
  function editPhoto(row) {
    editingPhotoId = row.id;
    const form = $('#photoForm');
    form.elements.collection.value = row.collection;
    form.elements.taken_at.value = row.taken_at;
    form.elements.caption.value = row.caption;
    form.elements.sort_order.value = row.sort_order;
    form.elements.is_hidden.checked = row.is_hidden;
    form.elements.is_published.checked = row.is_published;
    form.elements.file.required = false;
    form.querySelector('button[type="submit"]').textContent = 'UPDATE / REPLACE PHOTOGRAPH';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#photoForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.file.files[0];
    if (!file && !editingPhotoId) return;
    const editingRow = state.photos.find((row) => row.id === editingPhotoId);
    setBusy(form, true);
    let path = '';
    setStatus('photosStatus', file ? 'Uploading photograph…' : 'Saving photograph details…', false);
    try {
      if (file) path = await upload(file);
      const values = {
        collection: form.elements.collection.value,
        caption: form.elements.caption.value.trim(),
        taken_at: form.elements.taken_at.value.trim(),
        is_hidden: form.elements.is_hidden.checked,
        is_published: form.elements.is_published.checked,
        sort_order: Number(form.elements.sort_order.value)
      };
      if (path) values.storage_path = path;
      const result = editingPhotoId
        ? await client.from('unknown_archive_photos').update(values).eq('id', editingPhotoId)
        : await client.from('unknown_archive_photos').insert({ ...values, storage_path: path });
      const { error } = result;
      if (error) throw error;
      const savedPath = path;
      path = '';
      editingPhotoId = '';
      form.elements.file.required = true;
      form.reset();
      form.elements.is_published.checked = true;
      if (savedPath && editingRow && editingRow.storage_path) {
        await removeObject(editingRow.storage_path).catch((cleanupError) => {
          console.error('Replaced photograph cleanup failed:', cleanupError);
          setStatus('photosStatus', `Photograph updated, but the previous file could not be removed: ${messageOf(cleanupError)}`, true);
        });
      } else {
        setStatus('photosStatus', editingRow ? 'Photograph details updated.' : 'Photograph uploaded and saved.', false);
      }
      await loadAll();
    } catch (error) {
      if (path) await removeObject(path).catch((cleanupError) => console.error('Unused photograph cleanup failed:', cleanupError));
      setStatus('photosStatus', `Photograph upload failed: ${messageOf(error)}`, true);
    } finally {
      form.elements.file.required = true;
      form.querySelector('button[type="submit"]').textContent = 'UPLOAD PHOTOGRAPH';
      setBusy(form, false);
    }
  });

  function renderMusic() {
    replaceRecords('musicRecords', state.music.map((row) => recordCard(row.title, `${row.artist} / ORDER ${row.sort_order} / ${row.is_published ? 'PUBLISHED' : 'HIDDEN'}${row.is_default ? ' / DEFAULT' : ''}`, [
      { label: 'EDIT / REPLACE', onClick: () => editMusic(row) },
      { label: row.is_default ? 'DEFAULT' : 'MAKE DEFAULT', onClick: () => setDefaultTrack(row) },
      { label: row.is_published ? 'UNPUBLISH' : 'PUBLISH', onClick: () => togglePublished('unknown_audio_tracks', row, 'musicStatus') },
      { label: 'DELETE', danger: true, onClick: () => deleteRecord('unknown_audio_tracks', row, 'musicStatus', row.storage_path) }
    ])));
  }
  function editMusic(row) {
    editingMusicId = row.id;
    const form = $('#musicForm');
    form.elements.title.value = row.title;
    form.elements.artist.value = row.artist;
    form.elements.sort_order.value = row.sort_order;
    form.elements.is_default.checked = row.is_default;
    form.elements.is_published.checked = row.is_published;
    form.elements.file.required = false;
    form.querySelector('button[type="submit"]').textContent = 'UPDATE / REPLACE TRACK';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#musicForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.file.files[0];
    if (!file && !editingMusicId) return;
    const editingRow = state.music.find((row) => row.id === editingMusicId);
    if (file && !['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/wave'].includes(file.type)) {
      setStatus('musicStatus', 'Choose an MP3 or WAV audio file.', true);
      return;
    }
    if (file && file.size > 52428800) {
      setStatus('musicStatus', 'Audio files must be 50 MB or smaller.', true);
      return;
    }
    setBusy(form, true);
    let path = '';
    setStatus('musicStatus', file ? 'Uploading audio…' : 'Saving track details…', false);
    try {
      if (file) path = await upload(file);
      const isDefault = form.elements.is_default.checked;
      if (isDefault) {
        const { error: clearError } = await client.from('unknown_audio_tracks').update({ is_default: false }).eq('is_default', true);
        if (clearError) throw clearError;
      }
      const values = {
        title: form.elements.title.value.trim(),
        artist: form.elements.artist.value.trim(),
        sort_order: Number(form.elements.sort_order.value),
        is_default: isDefault,
        is_published: form.elements.is_published.checked
      };
      if (path) {
        values.storage_path = path;
        values.mime_type = file.type;
        values.file_size_bytes = file.size;
      }
      const result = editingMusicId
        ? await client.from('unknown_audio_tracks').update(values).eq('id', editingMusicId)
        : await client.from('unknown_audio_tracks').insert({ ...values, storage_path: path, mime_type: file.type, file_size_bytes: file.size });
      const { error } = result;
      if (error) throw error;
      const savedPath = path;
      path = '';
      editingMusicId = '';
      form.elements.file.required = true;
      form.reset();
      form.elements.sort_order.value = '0';
      form.elements.is_published.checked = true;
      if (savedPath && editingRow && editingRow.storage_path) {
        await removeObject(editingRow.storage_path).catch((cleanupError) => {
          console.error('Replaced audio cleanup failed:', cleanupError);
          setStatus('musicStatus', `Track updated, but the previous file could not be removed: ${messageOf(cleanupError)}`, true);
        });
      } else {
        setStatus('musicStatus', editingRow ? 'Track details updated.' : 'Track uploaded and saved.', false);
      }
      await loadAll();
    } catch (error) {
      if (path) await removeObject(path).catch((cleanupError) => console.error('Unused audio cleanup failed:', cleanupError));
      setStatus('musicStatus', `Audio upload failed: ${messageOf(error)}`, true);
    } finally {
      form.elements.file.required = true;
      form.querySelector('button[type="submit"]').textContent = 'UPLOAD TRACK';
      setBusy(form, false);
    }
  });
  async function setDefaultTrack(row) {
    try {
      const { error: clearError } = await client.from('unknown_audio_tracks').update({ is_default: false }).eq('is_default', true);
      if (clearError) throw clearError;
      const { error } = await client.from('unknown_audio_tracks').update({ is_default: true }).eq('id', row.id);
      if (error) throw error;
      setStatus('musicStatus', 'Default track updated.', false);
      await loadAll();
    } catch (error) { setStatus('musicStatus', `Default track was not updated: ${messageOf(error)}`, true); }
  }

  function renderTimeline() {
    replaceRecords('timelineRecords', state.timeline.map((row) => recordCard(row.title, `${row.event_date || 'UNDATED'} / ${row.notes.slice(0, 120)}`, [
      { label: 'EDIT', onClick: () => editTimeline(row) },
      { label: 'DELETE', danger: true, onClick: () => deleteRecord('unknown_private_timeline', row, 'timelineStatus') }
    ])));
  }
  function editTimeline(row) {
    editingTimelineId = row.id;
    const form = $('#timelineForm');
    form.elements.event_date.value = row.event_date;
    form.elements.title.value = row.title;
    form.elements.notes.value = row.notes;
    form.elements.sort_order.value = row.sort_order;
    form.querySelector('button[type="submit"]').textContent = 'UPDATE PRIVATE ENTRY';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#timelineForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = { event_date: form.elements.event_date.value.trim(), title: form.elements.title.value.trim(), notes: form.elements.notes.value.trim(), sort_order: Number(form.elements.sort_order.value) };
    setBusy(form, true);
    try {
      const result = editingTimelineId
        ? await client.from('unknown_private_timeline').update(values).eq('id', editingTimelineId)
        : await client.from('unknown_private_timeline').insert(values);
      if (result.error) throw result.error;
      editingTimelineId = '';
      form.reset();
      form.elements.sort_order.value = '0';
      form.querySelector('button[type="submit"]').textContent = 'ADD PRIVATE ENTRY';
      setStatus('timelineStatus', 'Private timeline saved.', false);
      await loadAll();
    } catch (error) { setStatus('timelineStatus', `Private entry could not be saved: ${messageOf(error)}`, true); }
    finally { setBusy(form, false); }
  });

  function renderAnswers() {
    const container = $('#answerRecords');
    container.replaceChildren();
    if (!state.answers.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty'; empty.textContent = 'NO SEALED STORIES HAVE BEEN SUBMITTED.';
      container.append(empty); return;
    }
    state.answers.forEach((submission) => {
      const section = document.createElement('section');
      section.className = 'answer-record';
      const date = document.createElement('small');
      date.textContent = `SEALED / ${new Date(submission.submitted_at).toLocaleString()}`;
      section.append(date);
      const answers = Array.isArray(submission.answers) ? submission.answers : [];
      labels.forEach((label, index) => {
        const heading = document.createElement('h4'); heading.textContent = `FILE ${String(index + 1).padStart(2, '0')} / ${label}`;
        const answer = document.createElement('p'); answer.textContent = typeof answers[index] === 'string' && answers[index] ? answers[index] : 'Skipped.';
        section.append(heading, answer);
      });
      container.append(section);
    });
  }

  async function updateRecord(table, row, values, statusId) {
    try {
      const { error } = await client.from(table).update(values).eq('id', row.id);
      if (error) throw error;
      setStatus(statusId, 'Change saved.', false);
      await loadAll();
    } catch (error) { setStatus(statusId, `Change could not be saved: ${messageOf(error)}`, true); }
  }
  function togglePublished(table, row, statusId) {
    return updateRecord(table, row, { is_published: !row.is_published }, statusId);
  }
  async function deleteRecord(table, row, statusId, storagePath) {
    if (!window.confirm(`Permanently delete "${row.title || row.caption || 'this file'}"?`)) return;
    try {
      const { error } = await client.from(table).delete().eq('id', row.id);
      if (error) throw error;
      if (storagePath) {
        try { await removeObject(storagePath); }
        catch (storageError) { setStatus(statusId, `Record deleted, but its storage file could not be removed: ${messageOf(storageError)}`, true); await loadAll(); return; }
      }
      setStatus(statusId, 'Record deleted.', false);
      await loadAll();
    } catch (error) { setStatus(statusId, `Record was not deleted: ${messageOf(error)}`, true); }
  }

  function showPanel(name) {
    $$('.admin-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.tab === name));
    $$('.admin-panel').forEach((panel) => { panel.hidden = panel.dataset.panel !== name; });
  }
  async function start() {
    if (!window.unknownFilesSupabase || !window.unknownFilesSupabase.isConfigured()) {
      setStatus('adminStatus', "Supabase is not configured. Add THE UNKNOWN FILES project URL and publishable key to this folder's supabase-config.js.", true);
      return;
    }
    try {
      client = await window.unknownFilesSupabase.getClient();
      const { data: { session } } = await client.auth.getSession();
      if (!session) { setStatus('adminStatus', 'Sign in with Imaad’s admin account.', false); $('#adminLogin').hidden = false; return; }
      if (!assertAdmin(session.user)) {
        await client.auth.signOut();
        setStatus('adminStatus', 'Access denied. This account does not have the Imaad admin role.', true);
        $('#adminLogin').hidden = false;
        return;
      }
      await loadAll();
    } catch (error) {
      console.error('Admin authentication check failed:', error);
      setStatus('adminStatus', `Secure sign-in could not be checked: ${messageOf(error)}`, true);
    }
  }
  $('#adminLogin').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(form, true);
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: form.elements.email.value.trim(), password: form.elements.password.value });
      if (error) throw error;
      if (!assertAdmin(data.user)) {
        await client.auth.signOut();
        throw new Error('Access denied. This account does not have the Imaad admin role.');
      }
      await loadAll();
    } catch (error) {
      setStatus('adminStatus', `Sign-in failed: ${messageOf(error)}`, true);
      $('#adminLogin').hidden = false;
    } finally { setBusy(form, false); }
  });
  $('#logoutButton').addEventListener('click', async () => {
    const { error } = await client.auth.signOut();
    if (error) { setStatus('adminStatus', `Sign out failed: ${messageOf(error)}`, true); return; }
    $('#adminDashboard').hidden = true;
    $('#adminLogin').hidden = false;
    setStatus('adminStatus', 'Signed out securely.', false);
  });
  $('#refreshButton').addEventListener('click', loadAll);
  $$('.admin-tab').forEach((tab) => tab.addEventListener('click', () => showPanel(tab.dataset.tab)));
  document.addEventListener('DOMContentLoaded', start);
})();
