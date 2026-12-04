/*
 * Local-only vault: browser files and localStorage can be inspected or changed
 * in DevTools. This is a private UI gate, not authentication for a public site.
 * Data and uploaded media stay in this browser and are not shared with visitors.
 */
(function () {
  'use strict';

  var currentScript = document.currentScript;
  var content = null;
  var adminState = null;
  var overlay;
  var loginForm;
  var loginPin;
  var loginStatus;
  var panel;
  var status;
  var galleryImageViewer;
  var clickCount = 0;
  var lastClickAt = 0;

  var localAdapterReady = new Promise(function (resolve, reject) {
    if (!currentScript || !currentScript.src) {
      reject(new Error('The admin-vault script location could not be determined.'));
      return;
    }
    var adapterScript = document.createElement('script');
    adapterScript.src = new URL('local-admin-api.js', currentScript.src).href;
    adapterScript.onload = resolve;
    adapterScript.onerror = function () { reject(new Error('Could not load the local admin vault.')); };
    document.head.appendChild(adapterScript);
  });

  function request(path, options) {
    return localAdapterReady.then(function () {
      return window.__OUSS_ADMIN_LOCAL_REQUEST__(path, options || {});
    });
  }

  window.__OUSS_ADMIN_CONTENT_READY__ = request('/content').then(function (result) {
    content = result;
    applyInfo();
    applyGallery();
    applyContact();
    bindContact();
    return content;
  }).catch(function (error) {
    console.error('Admin content could not be loaded; the original page content remains active.', error);
    return null;
  });

  function applyInfo() {
    if (!content || !content.info) return;
    var image = document.querySelector('#heroPortrait img');
    if (image && content.info.image) image.src = content.info.image;
    var blocks = document.querySelectorAll('#panel-info .story-block');
    (content.info.stories || []).forEach(function (story, index) {
      if (!blocks[index]) return;
      var heading = blocks[index].querySelector('h3');
      var paragraph = blocks[index].querySelector('p');
      if (heading) heading.textContent = story.heading;
      if (paragraph) paragraph.textContent = story.body;
    });
  }

  function phoneNumber() {
    return content && content.contact && content.contact.whatsapp
      ? content.contact.whatsapp
      : '';
  }

  function applyContact() {
    var instagram = document.getElementById('instagramMagnet');
    if (instagram && content && content.contact && content.contact.instagram) {
      instagram.href = content.contact.instagram;
    }
  }

  function applyGallery() {
    if (content && Array.isArray(content.gallery) &&
        typeof window.__OUSS_ADMIN_APPLY_GALLERY__ === 'function') {
      window.__OUSS_ADMIN_APPLY_GALLERY__(content.gallery);
    }
  }

  function captureEarlyMessages() {
    var form = document.getElementById('contactForm');
    if (!form || form.dataset.oussEarlyMessagesBound) return;
    form.dataset.oussEarlyMessagesBound = 'true';
    form.addEventListener('submit', function () {
      if (content) return;
      var payload = {
        name: document.getElementById('senderName').value.trim(),
        email: document.getElementById('senderEmail').value.trim(),
        message: document.getElementById('senderMessage').value.trim(),
        createdAt: new Date().toISOString()
      };
      window.__OUSS_ADMIN_CONTENT_READY__.then(function (loadedContent) {
        if (!loadedContent) return;
        return request('/messages', { method: 'POST', body: payload }).catch(function (error) {
          console.error('The WhatsApp message was opened, but the message could not be saved in the admin inbox.', error);
          window.alert('تم فتح واتساب، لكن تعذر حفظ الرسالة في صندوق الإدارة.');
        });
      });
    }, true);
  }

  function setupGalleryViewer() {
    var modal = document.getElementById('galerieVideoModal');
    var dialog = modal && modal.querySelector('.galerie-video-dialog');
    var video = document.getElementById('galerieVideoPlayer');
    if (!dialog || !video) return;

    galleryImageViewer = document.createElement('img');
    galleryImageViewer.id = 'ouss-admin-gallery-image';
    galleryImageViewer.hidden = true;
    dialog.appendChild(galleryImageViewer);

    var style = document.createElement('style');
    style.textContent =
      '#ouss-admin-gallery-image[hidden]{display:none!important}' +
      '#ouss-admin-gallery-image{position:relative;z-index:0;width:100%;max-height:84vh;object-fit:contain;background:#000}';
    document.head.appendChild(style);

    window.__OUSS_ADMIN_OPEN_GALLERY_IMAGE__ = function (src, alt) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.style.display = 'none';
      galleryImageViewer.src = src;
      galleryImageViewer.alt = alt || 'Gallery image';
      galleryImageViewer.hidden = false;
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
    };
    window.__OUSS_ADMIN_HIDE_GALLERY_IMAGE__ = function () {
      galleryImageViewer.hidden = true;
      galleryImageViewer.removeAttribute('src');
      video.style.display = '';
    };
  }

  function bindContact() {
    var form = document.getElementById('contactForm');
    var whatsapp = document.getElementById('whatsappMagnet');
    if (!form || !whatsapp || !phoneNumber()) return;

    function makeWhatsAppUrl(message) {
      return 'https://wa.me/' + encodeURIComponent(phoneNumber()) + '?text=' + encodeURIComponent(message);
    }

    function openWhatsApp(message) {
      var url = makeWhatsAppUrl(message);
      var child = window.open(url, '_blank');
      return { opened: Boolean(child), url: url };
    }

    whatsapp.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopImmediatePropagation();
      var name = document.getElementById('senderName').value.trim() || 'Visitor';
      var message = document.getElementById('senderMessage').value.trim() || 'I would like to discuss a project';
      var result = openWhatsApp('Hello vedov, my name is ' + name + '. ' + message);
      if (!result.opened) window.location.href = result.url;
    }, true);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      event.stopImmediatePropagation();
      var name = document.getElementById('senderName').value.trim();
      var email = document.getElementById('senderEmail').value.trim();
      var message = document.getElementById('senderMessage').value.trim();
      var payload = { name: name, email: email, message: message, createdAt: new Date().toISOString() };
      var whatsappMessage = 'New message from the website\nName: ' + name + '\nEmail: ' + email + '\nMessage: ' + message;
      var whatsapp = openWhatsApp(whatsappMessage);
      var saved = request('/messages', { method: 'POST', body: payload }).catch(function (error) {
        console.error('The WhatsApp message was opened, but the message could not be saved in the admin inbox.', error);
        window.alert('تم فتح واتساب، لكن تعذر حفظ الرسالة في صندوق الإدارة. حاول مرة أخرى أو تواصل مباشرةً عبر واتساب.');
      });

      if (!whatsapp.opened) {
        saved.then(function () { window.location.href = whatsapp.url; });
      } else {
        var formView = document.getElementById('contactFormView');
        var sentScreen = document.getElementById('sentScreen');
        if (formView) formView.classList.add('hidden');
        if (sentScreen) sentScreen.classList.add('active');
      }
    }, true);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function addStyles() {
    var style = document.createElement('style');
    style.id = 'ouss-admin-styles';
    style.textContent =
      '#ouss-admin-gate[hidden],#ouss-admin-panel[hidden]{display:none!important}' +
      '#ouss-admin-gate,#ouss-admin-panel{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:18px;background:rgba(0,0,0,.84);color:#f5f5f5;font:14px/1.5 system-ui,sans-serif}' +
      '#ouss-admin-gate * ,#ouss-admin-panel *{box-sizing:border-box}' +
      '.oa-card{width:min(920px,100%);max-height:min(90dvh,900px);overflow:auto;border:1px solid #444;border-radius:12px;background:#111;padding:22px;box-shadow:0 20px 70px #000}' +
      '.oa-login{width:min(340px,100%)}.oa-title{margin:0 0 16px;font-size:20px;font-weight:600}' +
      '.oa-field{display:grid;gap:6px;margin:12px 0}.oa-field label{font-size:12px;color:#bbb}' +
      '.oa-field input,.oa-field textarea,.oa-field select{width:100%;border:1px solid #444;border-radius:6px;padding:10px;background:#080808;color:#fff;font:inherit}' +
      '.oa-pin-entry{display:flex;gap:8px}.oa-pin-entry input{flex:1;min-width:0}.oa-login-status{min-height:1.5em;color:#bbb}' +
      '.oa-field textarea{min-height:84px;resize:vertical}.oa-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}' +
      '.oa-actions,.oa-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}' +
      '.oa-button{border:1px solid #555;border-radius:6px;padding:9px 13px;background:#1a1a1a;color:#fff;font:inherit;cursor:pointer}' +
      '.oa-button:hover,.oa-button:focus-visible{background:#292929;border-color:#aaa}.oa-button.danger{border-color:#744}' +
      '.oa-tabs [aria-selected="true"]{background:#333;border-color:#aaa}.oa-section{border-top:1px solid #333;padding-top:12px}' +
      '.oa-item{border:1px solid #333;border-radius:8px;padding:12px;margin:10px 0}.oa-message{white-space:pre-wrap;overflow-wrap:anywhere;border-bottom:1px solid #333;padding:12px 0}' +
      '.oa-status{min-height:1.5em;color:#bbb}.oa-close{float:right}.oa-pin{font-size:22px;letter-spacing:.35em;text-align:center}' +
      '@media(max-width:600px){.oa-row{grid-template-columns:1fr}.oa-card{padding:16px}}';
    document.head.appendChild(style);
  }

  function createUI() {
    addStyles();
    overlay = document.createElement('div');
    overlay.id = 'ouss-admin-gate';
    overlay.hidden = true;
    overlay.innerHTML =
      '<form class="oa-card oa-login" id="ouss-admin-login">' +
      '<h2 class="oa-title">الإدارة</h2>' +
      '<div class="oa-field"><label for="ouss-admin-pin">رمز الدخول</label>' +
      '<div class="oa-pin-entry"><input class="oa-pin" id="ouss-admin-pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password" required>' +
      '<button class="oa-button" type="button" data-toggle-pin aria-label="إظهار الرمز">إظهار</button></div></div>' +
      '<p class="oa-login-status" id="ouss-admin-login-status" role="status" aria-live="polite"></p>' +
      '<div class="oa-actions"><button class="oa-button" type="submit">دخول</button>' +
      '<button class="oa-button" type="button" data-close-gate>إلغاء</button></div></form>';
    panel = document.createElement('div');
    panel.id = 'ouss-admin-panel';
    panel.hidden = true;
    document.body.appendChild(overlay);
    document.body.appendChild(panel);
    bindAdminControls();
    loginForm = document.getElementById('ouss-admin-login');
    loginPin = document.getElementById('ouss-admin-pin');
    loginStatus = document.getElementById('ouss-admin-login-status');

    overlay.addEventListener('click', function (event) {
      var togglePin = event.target.closest('[data-toggle-pin]');
      if (togglePin) {
        var showing = loginPin.type === 'password';
        loginPin.type = showing ? 'text' : 'password';
        togglePin.textContent = showing ? 'إخفاء' : 'إظهار';
        togglePin.setAttribute('aria-label', showing ? 'إخفاء الرمز' : 'إظهار الرمز');
        return;
      }
      if (event.target === overlay || event.target.closest('[data-close-gate]')) overlay.hidden = true;
    });
    loginForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var pin = loginPin.value;
      loginPin.value = '';
      loginStatus.textContent = '';
      request('/admin/login', { method: 'POST', body: { pin: pin } }).then(loadAdmin)
        .then(showAdmin).catch(function (error) {
          loginPin.value = '';
          loginPin.focus();
          if (loginPin.type === 'text') loginPin.type = 'password';
          var toggle = overlay.querySelector('[data-toggle-pin]');
          if (toggle) {
            toggle.textContent = 'إظهار';
            toggle.setAttribute('aria-label', 'إظهار الرمز');
          }
          if (error.status !== 401 && error.status !== 429) {
            loginStatus.textContent = 'تعذر تهيئة التخزين المحلي. افتح الموقع من نطاق ثابت يدعم التخزين المحلي وWeb Crypto.';
          }
        });
    });
  }

  function openGate() {
    if (!overlay || !overlay.hidden || (panel && !panel.hidden)) return;
    overlay.hidden = false;
    loginPin.value = '';
    loginPin.focus();
  }

  function bindHiddenEntry() {
    var brand = document.getElementById('brandHome');
    if (!brand) return;
    brand.addEventListener('click', function () {
      var now = Date.now();
      clickCount = now - lastClickAt < 1200 ? clickCount + 1 : 1;
      lastClickAt = now;
      if (clickCount >= 3) {
        clickCount = 0;
        openGate();
      }
    }, true);
  }

  function loadAdmin() {
    return request('/admin/state').then(function (state) {
      adminState = state;
      return state;
    });
  }

  function renderAdmin() {
    var c = adminState.content;
    var works = c.works.map(function (item, index) {
      return '<div class="oa-item" data-work="' + index + '">' +
        '<div class="oa-row"><div class="oa-field"><label>عنوان الفيديو</label><input data-key="title" value="' + escapeHtml(item.title) + '"></div>' +
        '<div class="oa-field"><label>رابط الفيديو</label><input data-key="src" value="' + escapeHtml(item.src) + '"></div></div>' +
        '<div class="oa-row"><div class="oa-field"><label>رابط صورة الغلاف</label><input data-key="poster" value="' + escapeHtml(item.poster) + '"></div>' +
        '<div class="oa-field"><label>رابط الموسيقى (اختياري)</label><input data-key="music" value="' + escapeHtml(item.music || '') + '"></div></div>' +
        '<div class="oa-field"><label>رفع غلاف أو فيديو أو موسيقى</label><input type="file" data-upload accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg"></div>' +
        '<button class="oa-button danger" type="button" data-remove-work="' + index + '">حذف</button></div>';
    }).join('');
    var gallery = c.gallery.map(function (item, index) {
      return '<div class="oa-item" data-gallery="' + index + '">' +
        '<div class="oa-row"><div class="oa-field"><label>عنوان الصورة/الفيديو</label><input data-key="title" value="' + escapeHtml(item.title) + '"></div>' +
        '<div class="oa-field"><label>لون التوهج</label><input data-key="glow" value="' + escapeHtml(item.glow) + '"></div></div>' +
        '<div class="oa-row"><div class="oa-field"><label>رابط الصورة</label><input data-key="image" value="' + escapeHtml(item.image) + '"></div>' +
        '<div class="oa-field"><label>رابط الفيديو (اختياري)</label><input data-key="video" value="' + escapeHtml(item.video) + '"></div></div>' +
        '<div class="oa-field"><label>رفع صورة أو فيديو</label><input type="file" data-upload accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"></div>' +
        '<button class="oa-button danger" type="button" data-remove-gallery="' + index + '">حذف</button></div>';
    }).join('');
    var stories = c.info.stories.map(function (story, index) {
      return '<div class="oa-item"><h3>معلومة ' + (index + 1) + '</h3>' +
        '<div class="oa-field"><label>العنوان</label><input data-story="' + index + '" data-key="heading" value="' + escapeHtml(story.heading) + '"></div>' +
        '<div class="oa-field"><label>النص</label><textarea data-story="' + index + '" data-key="body">' + escapeHtml(story.body) + '</textarea></div></div>';
    }).join('');
    var messages = adminState.messages.slice().reverse().map(function (message) {
      return '<article class="oa-message"><strong>' + escapeHtml(message.name) + '</strong> — ' +
        escapeHtml(message.email) + '<br><small>' + escapeHtml(message.createdAt) + '</small><p>' +
        escapeHtml(message.message) + '</p></article>';
    }).join('') || '<p>لا توجد رسائل محفوظة.</p>';

    panel.innerHTML =
      '<div class="oa-card"><button class="oa-button oa-close" type="button" data-admin-close>إغلاق</button>' +
      '<h2 class="oa-title">لوحة الإدارة</h2>' +
      '<p class="oa-login-status">تُحفظ البيانات والرسائل والوسائط في هذا المتصفح فقط، ولا تُرسل إلى الزوار أو الأجهزة الأخرى.</p>' +
      '<div class="oa-actions"><button class="oa-button" type="button" data-export-backup>تصدير نسخة JSON</button>' +
      '<button class="oa-button" type="button" data-import-backup>استيراد نسخة JSON</button>' +
      '<input id="oa-import-backup-file" type="file" accept="application/json,.json" hidden></div>' +
      '<nav class="oa-tabs">' +
      '<button class="oa-button" data-tab="works" aria-selected="true">WORK</button>' +
      '<button class="oa-button" data-tab="gallery" aria-selected="false">GALERIE</button>' +
      '<button class="oa-button" data-tab="info" aria-selected="false">Info</button>' +
      '<button class="oa-button" data-tab="contact" aria-selected="false">Contact</button>' +
      '<button class="oa-button" data-tab="messages" aria-selected="false">الرسائل (' + adminState.messages.length + ')</button>' +
      '<button class="oa-button" data-tab="security" aria-selected="false">الإعدادات</button></nav>' +
      '<p class="oa-status" id="ouss-admin-status" role="status"></p>' +
      '<section class="oa-section" data-panel="works"><h3>فيديوهات WORK</h3>' + works +
      '<div class="oa-actions"><button class="oa-button" type="button" data-add-work>إضافة فيديو</button>' +
      '<button class="oa-button" type="button" data-save-content>حفظ التغييرات</button></div></section>' +
      '<section class="oa-section" data-panel="gallery" hidden><h3>صور وفيديوهات GALERIE</h3>' + gallery +
      '<div class="oa-actions"><button class="oa-button" type="button" data-add-gallery>إضافة عنصر</button>' +
      '<button class="oa-button" type="button" data-save-content>حفظ التغييرات</button></div></section>' +
      '<section class="oa-section" data-panel="info" hidden><h3>قسم Info</h3>' +
      '<div class="oa-field"><label>رابط الصورة</label><input id="oa-info-image" value="' + escapeHtml(c.info.image) + '"></div>' +
      '<div class="oa-field"><label>رفع صورة</label><input type="file" data-upload accept="image/png,image/jpeg,image/webp"></div>' +
      stories + '<button class="oa-button" type="button" data-save-content>حفظ التغييرات</button></section>' +
      '<section class="oa-section" data-panel="contact" hidden><h3>بيانات Contact</h3>' +
      '<div class="oa-field"><label>رقم واتساب (رمز الدولة ثم الرقم، أرقام فقط)</label>' +
      '<input id="oa-contact-phone" inputmode="numeric" value="' + escapeHtml(c.contact.whatsapp) + '"></div>' +
      '<div class="oa-field"><label>رابط Instagram</label>' +
      '<input id="oa-contact-instagram" type="url" value="' + escapeHtml(c.contact.instagram || '') + '"></div>' +
      '<button class="oa-button" type="button" data-save-content>حفظ التغييرات</button></section>' +
      '<section class="oa-section" data-panel="messages" hidden><h3>الرسائل الواردة</h3>' + messages + '</section>' +
      '<section class="oa-section" data-panel="security" hidden><h3>تغيير رمز الإدارة</h3>' +
      '<p class="oa-login-status">بعد تغيير الرمز يُنزّل ملف pin-config.js يحتوي على التجزئة. استبدله داخل admin-vault إذا أردت نقل الرمز إلى متصفح آخر.</p>' +
      '<div class="oa-field"><label>الرمز الحالي</label><input id="oa-old-pin" type="password" inputmode="numeric" maxlength="4"></div>' +
      '<div class="oa-field"><label>الرمز الجديد (4 أرقام)</label><input id="oa-new-pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4"></div>' +
      '<button class="oa-button" type="button" data-change-pin>تغيير الرمز</button></section></div>';
    status = document.getElementById('ouss-admin-status');
  }

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function readContentForm() {
    var next = JSON.parse(JSON.stringify(adminState.content));
    next.works = Array.prototype.map.call(panel.querySelectorAll('[data-work]'), function (row) {
      return {
        title: row.querySelector('[data-key="title"]').value.trim(),
        src: row.querySelector('[data-key="src"]').value.trim(),
        poster: row.querySelector('[data-key="poster"]').value.trim(),
        music: row.querySelector('[data-key="music"]').value.trim()
      };
    });
    next.gallery = Array.prototype.map.call(panel.querySelectorAll('[data-gallery]'), function (row) {
      return {
        title: row.querySelector('[data-key="title"]').value.trim(),
        image: row.querySelector('[data-key="image"]').value.trim(),
        video: row.querySelector('[data-key="video"]').value.trim(),
        glow: row.querySelector('[data-key="glow"]').value.trim()
      };
    });
    next.info.image = document.getElementById('oa-info-image').value.trim();
    next.info.stories = next.info.stories.map(function (story, index) {
      return {
        heading: panel.querySelector('[data-story="' + index + '"][data-key="heading"]').value.trim(),
        body: panel.querySelector('[data-story="' + index + '"][data-key="body"]').value.trim()
      };
    });
    next.contact.whatsapp = document.getElementById('oa-contact-phone').value.replace(/\D/g, '');
    next.contact.instagram = document.getElementById('oa-contact-instagram').value.trim();
    return next;
  }

  function saveContent() {
    var next = readContentForm();
    request('/admin/content', { method: 'POST', body: next }).then(function (result) {
      adminState.content = result.content;
      return request('/content');
    }).then(function (loadedContent) {
      content = loadedContent;
      applyInfo();
      applyGallery();
      applyContact();
      setStatus('تم الحفظ في هذا المتصفح. أعد تحميل الصفحة إذا كان قسم WORK مفتوحًا.');
    }).catch(function (error) {
      console.error('Admin content could not be saved.', error);
      setStatus('تعذر الحفظ محليًا. تحقق من صحة الحقول ومساحة التخزين.');
    });
  }

  function uploadFile(file, target) {
    if (!file) return;
    request('/admin/upload', {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file
    }).then(function (result) {
      target.value = result.url;
      setStatus('تم رفع الملف. احفظ التغييرات لتطبيقه.');
    }).catch(function (error) {
      console.error('Admin media upload failed.', error);
      setStatus('تعذر رفع الملف.');
    });
  }

  function exportBackup() {
    var backup = {
      format: 'admin-vault-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      content: adminState.content,
      messages: adminState.messages
    };
    var filename = 'admin-vault-backup-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    var fileHandlePromise = null;

    if (typeof window.showSaveFilePicker === 'function') {
      fileHandlePromise = window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'JSON backup', accept: { 'application/json': ['.json'] } }]
      });
    }

    var mediaPromise = window.__OUSS_ADMIN_EXPORT_MEDIA__
      ? window.__OUSS_ADMIN_EXPORT_MEDIA__(adminState.content)
      : Promise.resolve({});
    mediaPromise.then(function (media) {
      backup.media = media;
      backup.mediaNote = 'Uploaded media is embedded in this JSON backup; backups above 150 MB are not supported.';
      var json = JSON.stringify(backup, null, 2);
      if (fileHandlePromise) {
        return fileHandlePromise.then(function (handle) {
          return handle.createWritable().then(function (file) {
            return file.write(json).then(function () { return file.close(); });
          });
        });
      }
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }).then(function () {
      setStatus('تم تصدير نسخة JSON مع الوسائط المرفوعة.');
    }).catch(function (error) {
      if (error.name === 'AbortError') return;
      console.error('Admin backup export failed.', error);
      setStatus(error.message || 'تعذر تصدير النسخة الاحتياطية.');
    });
  }

  function importBackup(file) {
    readTextFile(file).then(function (text) {
      var backup = JSON.parse(text);
      return request('/admin/import', { method: 'POST', body: backup });
    }).then(function (state) {
      adminState = state;
      return request('/content');
    }).then(function (loadedContent) {
      content = loadedContent;
      applyInfo();
      applyGallery();
      applyContact();
      return loadAdmin();
    }).then(function () {
      renderAdmin();
      setStatus('تم استيراد البيانات والرسائل والوسائط المضمنة. لم يتغير رمز الدخول.');
    }).catch(function (error) {
      console.error('Admin backup import failed.', error);
      setStatus('تعذر الاستيراد. تأكد من أن الملف نسخة JSON صالحة لهذا النظام.');
    });
  }

  function readTextFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(reader.error || new Error('Could not read the backup file.')); };
      reader.readAsText(file);
    });
  }

  function downloadPinConfig(source) {
    var blob = new Blob([source], { type: 'text/javascript' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'pin-config.js';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function bindAdminControls() {
    panel.addEventListener('click', function (event) {
      var tab = event.target.closest('[data-tab]');
      if (tab) {
        panel.querySelectorAll('[data-tab]').forEach(function (button) {
          button.setAttribute('aria-selected', String(button === tab));
        });
        panel.querySelectorAll('[data-panel]').forEach(function (section) {
          section.hidden = section.getAttribute('data-panel') !== tab.getAttribute('data-tab');
        });
        return;
      }
      if (event.target.closest('[data-admin-close]')) {
        request('/admin/logout', { method: 'POST' }).catch(function (error) {
          console.error('Admin logout failed.', error);
        });
        panel.hidden = true;
        return;
      }
      if (event.target.closest('[data-export-backup]')) {
        exportBackup();
        return;
      }
      if (event.target.closest('[data-import-backup]')) {
        document.getElementById('oa-import-backup-file').click();
        return;
      }
      if (event.target.closest('[data-add-work]')) {
        var row = document.createElement('div');
        row.className = 'oa-item';
        row.setAttribute('data-work', String(panel.querySelectorAll('[data-work]').length));
        row.innerHTML = '<div class="oa-row"><div class="oa-field"><label>عنوان الفيديو</label><input data-key="title"></div>' +
          '<div class="oa-field"><label>رابط الفيديو</label><input data-key="src"></div></div>' +
          '<div class="oa-row"><div class="oa-field"><label>رابط صورة الغلاف</label><input data-key="poster"></div>' +
          '<div class="oa-field"><label>رابط الموسيقى (اختياري)</label><input data-key="music"></div></div>' +
          '<div class="oa-field"><label>رفع غلاف أو فيديو أو موسيقى</label><input type="file" data-upload accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg"></div>' +
          '<button class="oa-button danger" type="button" data-remove-work>حذف</button>';
        panel.querySelector('[data-panel="works"]').insertBefore(row, panel.querySelector('[data-add-work]').parentNode);
        return;
      }
      if (event.target.closest('[data-add-gallery]')) {
        var galleryRow = document.createElement('div');
        galleryRow.className = 'oa-item';
        galleryRow.setAttribute('data-gallery', String(panel.querySelectorAll('[data-gallery]').length));
        galleryRow.innerHTML = '<div class="oa-row"><div class="oa-field"><label>عنوان الصورة/الفيديو</label><input data-key="title"></div>' +
          '<div class="oa-field"><label>لون التوهج</label><input data-key="glow" value="rgba(255, 198, 125, 0.45)"></div></div>' +
          '<div class="oa-row"><div class="oa-field"><label>رابط الصورة</label><input data-key="image"></div>' +
          '<div class="oa-field"><label>رابط الفيديو (اختياري)</label><input data-key="video"></div></div>' +
          '<div class="oa-field"><label>رفع صورة أو فيديو</label><input type="file" data-upload accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"></div>' +
          '<button class="oa-button danger" type="button" data-remove-gallery>حذف</button>';
        panel.querySelector('[data-panel="gallery"]').insertBefore(galleryRow, panel.querySelector('[data-add-gallery]').parentNode);
        return;
      }
      var remove = event.target.closest('[data-remove-work]');
      if (remove) {
        remove.closest('[data-work]').remove();
        return;
      }
      var removeGallery = event.target.closest('[data-remove-gallery]');
      if (removeGallery) {
        removeGallery.closest('[data-gallery]').remove();
        return;
      }
      if (event.target.closest('[data-save-content]')) {
        saveContent();
        return;
      }
      if (event.target.closest('[data-change-pin]')) {
        var oldPin = document.getElementById('oa-old-pin').value;
        var newPin = document.getElementById('oa-new-pin').value;
        request('/admin/pin', { method: 'POST', body: { oldPin: oldPin, newPin: newPin } }).then(function (result) {
          downloadPinConfig(result.pinConfig);
          window.alert('تم حفظ الرمز في هذا المتصفح وتنزيل ملف pin-config.js. استبدل الملف داخل admin-vault به لنقل الرمز إلى متصفح آخر.');
          document.getElementById('oa-old-pin').value = '';
          document.getElementById('oa-new-pin').value = '';
          panel.hidden = true;
          overlay.hidden = false;
          loginPin.value = '';
          loginPin.focus();
        }).catch(function (error) {
          console.error('Admin PIN change failed.', error);
          setStatus('تعذر تغيير الرمز. أدخل الرمز الحالي واختر أربعة أرقام غير شائعة (ليس 0000 أو 1234).');
        });
      }
    });

    panel.addEventListener('change', function (event) {
      if (event.target.id === 'oa-import-backup-file' && event.target.files && event.target.files[0]) {
        importBackup(event.target.files[0]);
        event.target.value = '';
        return;
      }
      var input = event.target.closest('[data-upload]');
      if (!input || !input.files || !input.files[0]) return;
      var file = input.files[0];
      var galleryRow = input.closest('[data-gallery]');
      var workRow = input.closest('[data-work]');
      var target;
      if (galleryRow) {
        target = galleryRow.querySelector('[data-key="' + (file.type.indexOf('image/') === 0 ? 'image' : 'video') + '"]');
      } else if (workRow) {
        var key = file.type.indexOf('image/') === 0 ? 'poster' : (file.type.indexOf('audio/') === 0 ? 'music' : 'src');
        target = workRow.querySelector('[data-key="' + key + '"]');
      } else {
        target = document.getElementById('oa-info-image');
      }
      if (target) uploadFile(file, target);
    });
  }

  function showAdmin() {
    renderAdmin();
    overlay.hidden = true;
    panel.hidden = false;
  }

  function init() {
    createUI();
    setupGalleryViewer();
    bindHiddenEntry();
    captureEarlyMessages();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
