/*
 * Browser-only storage adapter for the isolated admin add-on.
 * localStorage and this JavaScript are inspectable in DevTools; the PIN is a
 * deterrent for casual access, not secure authentication. No server is used.
 */
(function () {
  'use strict';

  var DATA_KEY = 'ouss-admin-vault-data-v1';
  var PIN_KEY = 'ouss-admin-vault-pin-v1';
  var MEDIA_DB_NAME = 'OussAdminVaultMedia';
  var MEDIA_STORE_NAME = 'files';
  var currentScript = document.currentScript;
  var state = null;
  var authenticated = false;
  var sourceFingerprint = '';
  var dbPromise = null;
  var objectUrls = new Map();

  function fail(status, message) {
    var error = new Error(message);
    error.status = status;
    return error;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function sha256(value) {
    if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) {
      return Promise.reject(new Error('Web Crypto is unavailable in this browser context.'));
    }
    return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)).then(function (digest) {
      return Array.prototype.map.call(new Uint8Array(digest), function (byte) {
        return byte.toString(16).padStart(2, '0');
      }).join('');
    });
  }

  function pinConfigSource(record) {
    var portableRecord = { salt: record.salt, hash: record.hash };
    return '/* Local PIN verifier. Browser-side storage is not secure authentication. */\n' +
      'window.OUSS_ADMIN_PIN_HASH = ' + JSON.stringify(portableRecord, null, 2) + ';\n';
  }

  function defaultContent() {
    return {
      works: [
        { title: 'V2', src: './work.mp4', poster: './foto1.png', music: '' },
        { title: ' V3', src: './work (2).mp4', poster: './foto2.png', music: '' },
        { title: 'V1', src: './OUSSAMABG.mp4', poster: './foto3.png', music: '' }
      ],
      gallery: [
        { title: 'Video Scene 1', image: './foto1.png', video: './work.mp4', glow: 'rgba(255, 198, 125, 0.45)' },
        { title: 'Video Scene 2', image: './foto2.png', video: './work (2).mp4', glow: 'rgba(164, 206, 235, 0.42)' },
        { title: 'Video Scene 3', image: './foto3.png', video: './OUSSAMABG.mp4', glow: 'rgba(232, 152, 92, 0.44)' }
      ],
      info: {
        image: './info.png',
        stories: [
          { heading: 'About Me', body: 'At vedov, I craft visual scenes and edit with a calm touch and attention to detail.' },
          { heading: 'What I Do', body: 'I turn raw ideas and footage into a cohesive, smooth visual experience without unnecessary elements.' },
          { heading: 'What I Offer', body: 'Visual direction, VFX, and interactive design that give every project its own identity.' }
        ]
      },
      contact: {
        whatsapp: '212626984232',
        instagram: 'https://www.instagram.com/v.e.d.o.k?hvrq=aTQ2YXd6NWRiMTdi'
      }
    };
  }

  function persistState(nextState) {
    localStorage.setItem(DATA_KEY, JSON.stringify({
      content: nextState.content,
      messages: nextState.messages
    }));
    state = nextState;
  }

  function initialize() {
    if (!currentScript || !currentScript.src) {
      return Promise.reject(new Error('The local admin adapter location could not be determined.'));
    }
    return new Promise(function (resolve, reject) {
      var config = document.createElement('script');
      config.src = new URL('pin-config.js', currentScript.src).href;
      config.onload = resolve;
      config.onerror = function () { reject(new Error('Could not load admin-vault/pin-config.js.')); };
      document.head.appendChild(config);
    }).then(function () {
      var configuredRecord = window.OUSS_ADMIN_PIN_HASH;
      var defaultPin = window.OUSS_ADMIN_DEFAULT_PIN;
      if (configuredRecord) {
        if (!/^[a-f0-9]{32}$/i.test(configuredRecord.salt || '') ||
            !/^[a-f0-9]{64}$/i.test(configuredRecord.hash || '')) {
          throw new Error('Configured local PIN verifier is invalid.');
        }
        sourceFingerprint = 'hash:' + configuredRecord.salt + ':' + configuredRecord.hash;
      } else if (typeof defaultPin === 'string' && /^\d{4}$/.test(defaultPin)) {
        sourceFingerprint = 'seed:' + defaultPin;
      } else {
        throw new Error('The local PIN configuration must contain exactly four digits or a valid hash.');
      }

      var storedRecord = localStorage.getItem(PIN_KEY);
      if (storedRecord) {
        storedRecord = JSON.parse(storedRecord);
        if (!/^[a-f0-9]{32}$/i.test(storedRecord.salt || '') ||
            !/^[a-f0-9]{64}$/i.test(storedRecord.hash || '')) {
          throw new Error('Stored local PIN data is invalid.');
        }
      }
      if (storedRecord && storedRecord.configFingerprint === sourceFingerprint) {
        window.__OUSS_ADMIN_PIN_RECORD__ = storedRecord;
      } else if (configuredRecord) {
        window.__OUSS_ADMIN_PIN_RECORD__ = {
          salt: configuredRecord.salt,
          hash: configuredRecord.hash,
          configFingerprint: sourceFingerprint
        };
        localStorage.setItem(PIN_KEY, JSON.stringify(window.__OUSS_ADMIN_PIN_RECORD__));
      } else {
        var saltBytes = window.crypto.getRandomValues(new Uint8Array(16));
        var salt = Array.prototype.map.call(saltBytes, function (byte) {
          return byte.toString(16).padStart(2, '0');
        }).join('');
        return sha256(salt + defaultPin).then(function (hash) {
          window.__OUSS_ADMIN_PIN_RECORD__ = {
            salt: salt,
            hash: hash,
            configFingerprint: sourceFingerprint
          };
          localStorage.setItem(PIN_KEY, JSON.stringify(window.__OUSS_ADMIN_PIN_RECORD__));
        });
      }
    }).then(function () {
      var savedState = localStorage.getItem(DATA_KEY);
      if (savedState) {
        state = JSON.parse(savedState);
        if (!state.content || !Array.isArray(state.messages)) throw new Error('Stored local admin data is invalid.');
      } else {
        state = { content: defaultContent(), messages: [] };
        persistState(state);
      }
      return state;
    });
  }

  var ready = initialize();

  function requireAdmin() {
    if (!authenticated) throw fail(401, 'Local admin sign-in required.');
  }

  function openMediaDb() {
    if (dbPromise) return dbPromise;
    if (!window.indexedDB) return Promise.reject(new Error('IndexedDB is unavailable for local media storage.'));
    dbPromise = new Promise(function (resolve, reject) {
      var opening = window.indexedDB.open(MEDIA_DB_NAME, 1);
      opening.onupgradeneeded = function () {
        if (!opening.result.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          opening.result.createObjectStore(MEDIA_STORE_NAME);
        }
      };
      opening.onsuccess = function () { resolve(opening.result); };
      opening.onerror = function () { reject(opening.error || new Error('Could not open local media storage.')); };
    });
    return dbPromise;
  }

  function newMediaId() {
    var bytes = window.crypto.getRandomValues(new Uint8Array(16));
    return Array.prototype.map.call(bytes, function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
  }

  function storeMedia(file) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var id = newMediaId();
        var transaction = db.transaction(MEDIA_STORE_NAME, 'readwrite');
        transaction.objectStore(MEDIA_STORE_NAME).put(file, id);
        transaction.oncomplete = function () { resolve('vault-media:' + id); };
        transaction.onerror = function () { reject(transaction.error || new Error('Could not store the media file.')); };
        transaction.onabort = function () { reject(transaction.error || new Error('Media storage was aborted.')); };
      });
    });
  }

  function readMedia(id) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(MEDIA_STORE_NAME, 'readonly');
        var reading = transaction.objectStore(MEDIA_STORE_NAME).get(id);
        reading.onsuccess = function () {
          if (!reading.result) reject(new Error('A locally stored media file is missing.'));
          else resolve(reading.result);
        };
        reading.onerror = function () { reject(reading.error || new Error('Could not read the media file.')); };
      });
    });
  }

  function resolveMedia(value) {
    if (typeof value !== 'string' || value.indexOf('vault-media:') !== 0) return Promise.resolve(value);
    var id = value.slice('vault-media:'.length);
    if (objectUrls.has(id)) return Promise.resolve(objectUrls.get(id));
    return readMedia(id).then(function (blob) {
      var url = URL.createObjectURL(blob);
      objectUrls.set(id, url);
      return url;
    });
  }

  function hydrateContent(raw) {
    var hydrated = clone(raw);
    var refs = [];
    hydrated.works.forEach(function (item) {
      refs.push([item, 'src'], [item, 'poster'], [item, 'music']);
    });
    hydrated.gallery.forEach(function (item) {
      refs.push([item, 'image'], [item, 'video']);
    });
    refs.push([hydrated.info, 'image']);
    return Promise.all(refs.map(function (entry) {
      return resolveMedia(entry[0][entry[1]]).then(function (url) { entry[0][entry[1]] = url; });
    })).then(function () { return hydrated; });
  }

  function validMedia(value, optional) {
    return (optional && !value) || (typeof value === 'string' &&
      !/^(javascript|data|vbscript):/i.test(value) &&
      (value.indexOf('./') === 0 || value.indexOf('https://') === 0 ||
       value.indexOf('vault-media:') === 0));
  }

  function validateContent(value) {
    if (!value || !Array.isArray(value.works) || !value.works.length ||
        !Array.isArray(value.gallery) || !value.gallery.length ||
        !value.info || !Array.isArray(value.info.stories) || value.info.stories.length !== 3 ||
        !value.contact) throw fail(400, 'Local content is incomplete.');

    value.works.forEach(function (item) {
      if (!item || !item.title || item.title.length > 120 || !validMedia(item.src) ||
          !validMedia(item.poster) || !validMedia(item.music, true)) throw fail(400, 'A WORK item is invalid.');
    });
    value.gallery.forEach(function (item) {
      if (!item || !item.title || item.title.length > 120 || !validMedia(item.image) ||
          !validMedia(item.video, true) ||
          !/^rgba?\([\d.,%\s]+\)$|^#[0-9a-f]{3,8}$/i.test(item.glow)) throw fail(400, 'A GALERIE item is invalid.');
    });
    value.info.stories.forEach(function (story) {
      if (!story || typeof story.heading !== 'string' || typeof story.body !== 'string' ||
          story.heading.length > 120 || story.body.length > 2000) throw fail(400, 'An Info block is invalid.');
    });
    if (!validMedia(value.info.image) || !/^\d{7,15}$/.test(value.contact.whatsapp || '') ||
        !/^https:\/\//.test(value.contact.instagram || '')) throw fail(400, 'Info or Contact data is invalid.');
    return value;
  }

  function validateMessages(messages) {
    if (!Array.isArray(messages) || messages.length > 1000) throw fail(400, 'Invalid message list.');
    return messages.map(function (item) {
      if (!item || typeof item.name !== 'string' || !item.name.trim() ||
          typeof item.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.email) ||
          typeof item.message !== 'string' || !item.message.trim()) throw fail(400, 'An imported message is invalid.');
      return {
        name: item.name.trim(),
        email: item.email.trim(),
        message: item.message.trim(),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString()
      };
    });
  }

  function parseBody(options) {
    if (typeof options.body !== 'string') return options.body;
    try { return JSON.parse(options.body); }
    catch (_) { throw fail(400, 'Invalid local data payload.'); }
  }

  function mediaReferences(content) {
    var values = [];
    content.works.forEach(function (item) { values.push(item.src, item.poster, item.music); });
    content.gallery.forEach(function (item) { values.push(item.image, item.video); });
    values.push(content.info.image);
    return Array.from(new Set(values.filter(function (value) {
      return typeof value === 'string' && value.indexOf('vault-media:') === 0;
    }).map(function (value) { return value.slice('vault-media:'.length); })));
  }

  function blobAsDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(reader.error || new Error('Could not package a local media file.')); };
      reader.readAsDataURL(blob);
    });
  }

  function exportMedia(content) {
    var ids = mediaReferences(content);
    var totalBytes = 0;
    return Promise.all(ids.map(function (id) {
      return readMedia(id).then(function (blob) {
        totalBytes += blob.size;
        if (totalBytes > 150 * 1024 * 1024) {
          throw new Error('Uploaded media exceeds the 150 MB JSON backup limit.');
        }
        return blobAsDataUrl(blob).then(function (dataUrl) {
          return [id, dataUrl];
        });
      });
    })).then(function (entries) {
      var media = {};
      entries.forEach(function (entry) { media[entry[0]] = entry[1]; });
      return media;
    });
  }

  function decodeMediaDataUrl(dataUrl) {
    if (typeof dataUrl !== 'string') return Promise.reject(fail(400, 'Invalid media in backup.'));
    var match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) return Promise.reject(fail(400, 'Invalid media in backup.'));
    var binary;
    try { binary = window.atob(match[2]); }
    catch (_) { return Promise.reject(fail(400, 'Invalid media encoding in backup.')); }
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return Promise.resolve(new Blob([bytes], { type: match[1] }));
  }

  function importMedia(content, media) {
    if (!media || typeof media !== 'object' || Array.isArray(media)) {
      return Promise.reject(fail(400, 'Invalid media section in backup.'));
    }
    var remapped = clone(content);
    var oldIds = Object.keys(media);
    return Promise.all(oldIds.map(function (oldId) {
      return decodeMediaDataUrl(media[oldId]).then(function (blob) {
        return storeMedia(blob).then(function (url) { return [oldId, url]; });
      });
    })).then(function (entries) {
      var mapping = {};
      entries.forEach(function (entry) { mapping[entry[0]] = entry[1]; });
      function replace(value) {
        if (typeof value !== 'string' || value.indexOf('vault-media:') !== 0) return value;
        var oldId = value.slice('vault-media:'.length);
        return mapping[oldId] || value;
      }
      remapped.works.forEach(function (item) {
        item.src = replace(item.src);
        item.poster = replace(item.poster);
        item.music = replace(item.music);
      });
      remapped.gallery.forEach(function (item) {
        item.image = replace(item.image);
        item.video = replace(item.video);
      });
      remapped.info.image = replace(remapped.info.image);
      return Promise.all(mediaReferences(remapped).map(function (id) {
        return readMedia(id).catch(function () {
          throw fail(400, 'Backup references media that is not included or stored in this browser.');
        });
      })).then(function () { return remapped; });
    });
  }

  function handleRequest(path, options) {
    options = options || {};
    var method = options.method || 'GET';
    var body = parseBody(options);
    return ready.then(function () {
      if (path === '/content' && method === 'GET') return hydrateContent(state.content);
      if (path === '/messages' && method === 'POST') {
        var message = validateMessages([body])[0];
        var nextState = clone(state);
        nextState.messages.push(message);
        if (nextState.messages.length > 1000) nextState.messages.shift();
        persistState(nextState);
        return { ok: true };
      }
      if (path === '/admin/login' && method === 'POST') {
        var pin = body && typeof body.pin === 'string' ? body.pin : '';
        return sha256(window.__OUSS_ADMIN_PIN_RECORD__.salt + pin).then(function (hash) {
          if (hash !== window.__OUSS_ADMIN_PIN_RECORD__.hash) throw fail(401, 'Incorrect PIN.');
          authenticated = true;
          return { ok: true };
        });
      }
      if (path === '/admin/state' && method === 'GET') {
        requireAdmin();
        return { content: clone(state.content), messages: clone(state.messages) };
      }
      if (path === '/admin/content' && method === 'POST') {
        requireAdmin();
        var updatedState = clone(state);
        updatedState.content = clone(validateContent(body));
        persistState(updatedState);
        return { content: clone(updatedState.content) };
      }
      if (path === '/admin/import' && method === 'POST') {
        requireAdmin();
        if (!body || body.format !== 'admin-vault-backup' || body.version !== 1) {
          throw fail(400, 'Unsupported admin-vault backup file.');
        }
        var sourceContent = validateContent(body.content);
        return importMedia(sourceContent, body.media || {}).then(function (importedContent) {
          var importedState = {
            content: clone(validateContent(importedContent)),
            messages: validateMessages(body.messages)
          };
          persistState(importedState);
          return { content: clone(importedState.content), messages: clone(importedState.messages) };
        });
      }
      if (path === '/admin/pin' && method === 'POST') {
        requireAdmin();
        var oldPin = body && typeof body.oldPin === 'string' ? body.oldPin : '';
        var newPin = body && typeof body.newPin === 'string' ? body.newPin : '';
        return sha256(window.__OUSS_ADMIN_PIN_RECORD__.salt + oldPin).then(function (hash) {
          if (hash !== window.__OUSS_ADMIN_PIN_RECORD__.hash ||
              !/^\d{4}$/.test(newPin) || ['0000', '1111', '1234', '4321', '9999'].indexOf(newPin) >= 0) {
            throw fail(400, 'Current or new PIN is invalid.');
          }
          var bytes = window.crypto.getRandomValues(new Uint8Array(16));
          var salt = Array.prototype.map.call(bytes, function (byte) {
            return byte.toString(16).padStart(2, '0');
          }).join('');
          return sha256(salt + newPin).then(function (newHash) {
            var newRecord = { salt: salt, hash: newHash, configFingerprint: sourceFingerprint };
            localStorage.setItem(PIN_KEY, JSON.stringify(newRecord));
            window.__OUSS_ADMIN_PIN_RECORD__ = newRecord;
            authenticated = false;
            return { ok: true, pinConfig: pinConfigSource(window.__OUSS_ADMIN_PIN_RECORD__) };
          });
        });
      }
      if (path === '/admin/logout' && method === 'POST') {
        requireAdmin();
        authenticated = false;
        return { ok: true };
      }
      if (path === '/admin/upload' && method === 'POST') {
        requireAdmin();
        if (!(options.body instanceof Blob)) throw fail(400, 'Choose a media file first.');
        return storeMedia(options.body).then(function (url) { return { url: url }; });
      }
      throw fail(404, 'Local admin action not found.');
    });
  }

  window.__OUSS_ADMIN_LOCAL_REQUEST__ = handleRequest;
  window.__OUSS_ADMIN_EXPORT_MEDIA__ = exportMedia;
})();
