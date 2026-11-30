/*!
 * VendID MRZ drop-in — https://vend-id.com/sdk/docs
 *
 *   <script src="https://vend-id.com/sdk/mrz.js"></script>
 *   <script>
 *     VendIdMrz.open({ key: 'vid_…', onResult: (r) => console.log(r.surname, r.document_number) })
 *   </script>
 *
 * open()       camera overlay: frames go to https://vend-id.com/v1/mrz until one reads with valid check digits.
 *              Resolves with the result (also onResult); rejects on a key / quota / camera error (also onError).
 *              Closing the overlay rejects with error 'closed'. A „Use the specimen" link reads the ICAO specimen.
 *              A request with no answer in 25 s shows an error with „Try again"; closing then rejects with it.
 * scanImage()  one image (File / Blob, e.g. from <input type="file">) → the same result, no camera.
 *              A request with no answer in 25 s rejects.
 * Timeout errors: name 'VendIdMrzTimeoutError', code 'timeout'. 25 s leaves room for the reader's cold start (~10 s).
 * close()      closes an open overlay.
 *
 * Only reads with valid check digits count towards the free 500 a month.
 */
(function () {
  'use strict';
  var API = 'https://vend-id.com';
  var LONG_EDGE = 1600;
  var TIMEOUT_MS = 25000;
  var overlay = null;

  function apiError(status, body) {
    var e = new Error((body && (body.message || body.error)) || ('HTTP ' + status));
    e.status = status;
    e.code = (body && body.error) || 'http_' + status;
    e.body = body;
    return e;
  }

  /** fetch + read the body via `read`; no answer within TIMEOUT_MS → rejects with VendIdMrzTimeoutError (and aborts). */
  function timedFetch(url, init, read) {
    var ctrl = new AbortController();
    var timer;
    var timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        var t = new Error('VendID: no answer from ' + url + ' within ' + TIMEOUT_MS / 1000 + ' s');
        t.name = 'VendIdMrzTimeoutError';
        t.code = 'timeout';
        reject(t);
        ctrl.abort();
      }, TIMEOUT_MS);
    });
    init.signal = ctrl.signal;
    var work = fetch(url, init).then(read);
    return Promise.race([work, timeout]).then(
      function (v) { clearTimeout(timer); return v; },
      function (e) { clearTimeout(timer); throw e; });
  }

  /** POST one image; resolves with {ok:true, result} or {ok:false, error} for a failed read (422). */
  function post(opts, blob) {
    var form = new FormData();
    form.append('image', blob, 'frame.jpg');
    return timedFetch((opts.apiBase || API) + '/v1/mrz', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + opts.key },
      body: form
    }, function (res) {
      return res.json().catch(function () { return null; }).then(function (body) {
        if (res.ok) return { ok: true, result: body };
        if (res.status === 422) return { ok: false, error: body };
        throw apiError(res.status, body);
      });
    });
  }

  function scanImage(opts) {
    if (!opts || !opts.key) return Promise.reject(new Error('VendIdMrz.scanImage: key is required'));
    if (!opts.image) return Promise.reject(new Error('VendIdMrz.scanImage: image (File or Blob) is required'));
    return post(opts, opts.image).then(function (r) {
      if (r.ok) return r.result;
      throw apiError(422, r.error);
    });
  }

  function el(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  }

  function frameBlob(video) {
    var w = video.videoWidth, h = video.videoHeight;
    var scale = Math.min(1, LONG_EDGE / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return new Promise(function (resolve) { c.toBlob(resolve, 'image/jpeg', 0.88); });
  }

  var HINT = {
    no_document: 'Hold the passport data page inside the frame.',
    no_mrz: 'Show the bottom of the page, the lines with <<<.',
    blurry: 'Too blurry. More light, hold steady.',
    check_digits: 'Almost. Hold it flat and steady.'
  };

  function open(opts) {
    opts = opts || {};
    if (!opts.key) return Promise.reject(new Error('VendIdMrz.open: key is required'));
    if (overlay) close();
    return new Promise(function (resolve, reject) {
      var done = false, stream = null, first = true, timeoutErr = null;
      var root = el('div', 'position:fixed;inset:0;z-index:2147483647;background:#000;color:#fff;font:16px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;display:flex;flex-direction:column');
      var video = el('video', 'flex:1;min-height:0;width:100%;object-fit:cover;background:#000');
      video.setAttribute('playsinline', '');
      video.muted = true;
      var guide = el('div', 'position:absolute;left:6%;right:6%;top:50%;transform:translateY(-55%);aspect-ratio:1.42;max-height:70%;margin:auto;border:3px solid rgba(255,255,255,.85);border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.35);pointer-events:none');
      var bar = el('div', 'padding:14px 16px calc(14px + env(safe-area-inset-bottom));background:#111;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap');
      var status = el('div', 'flex:1;min-width:200px', 'Starting the camera…');
      var specimen = el('button', 'background:none;border:1px solid #888;color:#fff;border-radius:8px;padding:8px 12px;font:inherit;font-size:14px;cursor:pointer', 'No passport? Use the specimen');
      var retryBtn = el('button', 'display:none;background:#fff;color:#000;border:0;border-radius:8px;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer', 'Try again');
      var closeBtn = el('button', 'background:#fff;color:#000;border:0;border-radius:8px;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer', 'Close');
      bar.appendChild(status); bar.appendChild(specimen); bar.appendChild(retryBtn); bar.appendChild(closeBtn);
      root.appendChild(video); root.appendChild(guide); root.appendChild(bar);
      document.body.appendChild(root);

      function stop() {
        if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
        if (root.parentNode) root.parentNode.removeChild(root);
        overlay = null;
      }
      function finish(result) {
        if (done) return;
        done = true; stop();
        resolve(result);
        // After settling, and on its own tick: a throwing callback must not leave the promise pending.
        if (opts.onResult) setTimeout(function () { opts.onResult(result); }, 0);
      }
      function fail(err) {
        if (done) return;
        done = true; stop();
        reject(err);
        if (opts.onError) setTimeout(function () { opts.onError(err); }, 0);
      }
      // Closing after a timeout rejects with the timeout, so the caller learns why, not just 'closed'.
      overlay = { cancel: function () { if (timeoutErr) return fail(timeoutErr); var e = new Error('closed'); e.code = 'closed'; fail(e); } };
      closeBtn.onclick = overlay.cancel;

      function say(text) { if (!done) status.textContent = text; }
      function slowStart() { if (first) say('Starting the reader (first scan after a quiet spell takes a few seconds)…'); }
      /** A request hung: say so, offer „Try again" (runs `again`); Close now rejects with `err`. */
      function timedOut(err, again) {
        timeoutErr = err;
        say('The reader did not answer within ' + TIMEOUT_MS / 1000 + ' s. Try again, or close.');
        retryBtn.style.display = '';
        retryBtn.onclick = function () { retryBtn.style.display = 'none'; timeoutErr = null; again(); };
      }

      function readSpecimen() {
        specimen.disabled = true;
        say('Reading the ICAO specimen…');
        var t = setTimeout(slowStart, 1500);
        timedFetch((opts.apiBase || API) + '/sdk/specimen.jpg', {},
          function (r) { if (!r.ok) throw new Error('specimen.jpg: HTTP ' + r.status); return r.blob(); })
          .then(function (blob) { return post(opts, blob); })
          .then(function (r) { clearTimeout(t); if (r.ok) finish(r.result); else { specimen.disabled = false; say(HINT[r.error && r.error.error] || 'Try again.'); } })
          .catch(function (e) { clearTimeout(t); if (e.code === 'timeout') timedOut(e, readSpecimen); else fail(e); });
      }
      specimen.onclick = readSpecimen;

      function loop() {
        if (done) return;
        if (!video.videoWidth) { setTimeout(loop, 200); return; }
        var t = setTimeout(slowStart, 1500);
        frameBlob(video)
          .then(function (blob) { return post(opts, blob); })
          .then(function (r) {
            clearTimeout(t);
            first = false;
            if (r.ok) return finish(r.result);
            say(HINT[r.error && r.error.error] || 'Hold the passport data page inside the frame.');
            setTimeout(loop, 250);
          })
          .catch(function (e) {
            clearTimeout(t);
            // A key or quota problem will not fix itself: stop. A hung reader: ask. A network hiccup: try again in a moment.
            if (e.status) return fail(e);
            if (e.code === 'timeout') return timedOut(e, loop);
            say('Connection problem, retrying…');
            setTimeout(loop, 1500);
          });
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        say('No camera access in this browser (HTTPS needed). Use the specimen or VendIdMrz.scanImage().');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
        .then(function (s) {
          if (done) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
          stream = s;
          video.srcObject = s;
          return video.play().then(function () {
            say('Hold the passport data page inside the frame.');
            loop();
          });
        })
        .catch(function (e) {
          say('Camera not available (' + (e && e.name || e) + '). You can still use the specimen.');
        });
    });
  }

  function close() { if (overlay) overlay.cancel(); }

  window.VendIdMrz = { open: open, scanImage: scanImage, close: close, version: '1.0.1' };
})();
