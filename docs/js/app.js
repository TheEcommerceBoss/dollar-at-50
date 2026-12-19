/* Dollar @ 50: page behaviour. Plain JavaScript, no build step. */
(function () {
  'use strict';
  var cfg = window.D50_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var params = new URLSearchParams(location.search);

  /* ---------- 0. the envelope ---------- */
  var gate = $('gate');
  function openGate(instant) {
    document.body.classList.remove('locked');
    document.body.classList.add('opened');
    gate.classList.add('open');
    setTimeout(function () { gate.classList.add('gone'); }, instant ? 0 : 1300);
    try { sessionStorage.setItem('d50-opened', '1'); } catch (e) {}
    playFilmWhenVisible();
  }
  $('openGate').addEventListener('click', function () { openGate(false); });
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  /* ---------- nav ---------- */
  var nav = $('nav');
  function onScroll() { nav.classList.toggle('show', window.scrollY > window.innerHeight * 0.7); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- countdown ---------- */
  var start = new Date(cfg.eventStart || '2026-12-22T13:00:00+01:00');
  var end = new Date(cfg.eventEnd || '2026-12-22T21:00:00+01:00');
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tick() {
    var ms = start - new Date();
    if (ms <= 0) {
      $('countdown').innerHTML = '<div><b>' + (new Date() < end ? 'Today' : 'Thank you') + '</b><span>' +
        (new Date() < end ? 'The celebration is on' : 'for celebrating with us') + '</span></div>';
      return;
    }
    var s = Math.floor(ms / 1000);
    $('cd-d').textContent = pad(Math.floor(s / 86400));
    $('cd-h').textContent = pad(Math.floor(s % 86400 / 3600));
    $('cd-m').textContent = pad(Math.floor(s % 3600 / 60));
    $('cd-s').textContent = pad(s % 60);
    setTimeout(tick, 1000);
  }
  tick();

  /* ---------- reveal on scroll ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (el, i) { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- line-up marquee ---------- */
  var acts = [].map.call(document.querySelectorAll('#acts li'), function (li) { return li.textContent; });
  var run = acts.map(function (a) { return '<span>' + a + '</span>'; }).join('');
  $('marquee').innerHTML = run + run;

  /* ---------- film ---------- */
  var video = $('filmVideo'), filmBtn = $('filmToggle'), userPaused = false;
  function playFilmWhenVisible() {
    if (!('IntersectionObserver' in window) || reduced) return;
    new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (en.isIntersecting && !userPaused) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
        else video.pause();
      });
    }, { threshold: 0.35 }).observe(video);
  }
  function syncFilmBtn() { filmBtn.textContent = video.paused ? 'Play film' : 'Pause film'; filmBtn.setAttribute('aria-pressed', String(!video.paused)); }
  filmBtn.addEventListener('click', function () {
    if (video.paused) { userPaused = false; var p = video.play(); if (p && p.catch) p.catch(function () {}); }
    else { userPaused = true; video.pause(); }
  });
  video.addEventListener('play', syncFilmBtn); video.addEventListener('pause', syncFilmBtn); syncFilmBtn();

  /* ---------- calendar ---------- */
  function stamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  var evTitle = "Dollar @ 50: Idowu Lamidi's Birthday Celebration";
  var evWhere = 'Durbar Stadium, Oyo State, Nigeria';
  var evDesc = 'Music by K1 De Ultimate, King Saheed Osupa, Teni Makanaki, Skales, Beriola, Vickeyz, Rasheed Apala and Ajobiewe. Hosted by MC Ajele and Masoyinbo.';
  $('gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(evTitle) +
    '&dates=' + stamp(start) + '/' + stamp(end) + '&location=' + encodeURIComponent(evWhere) + '&details=' + encodeURIComponent(evDesc);
  $('ics').addEventListener('click', function () {
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dollar at 50//EN', 'BEGIN:VEVENT', 'UID:dollar-at-50@invite',
      'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(end), 'SUMMARY:' + evTitle,
      'LOCATION:' + evWhere.replace(/,/g, '\\,'), 'DESCRIPTION:' + evDesc.replace(/,/g, '\\,'), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'Dollar-at-50.ics';
    document.body.appendChild(a); a.click(); a.remove();
  });

  /* ---------- gallery ---------- */
  var shots = ['07', '17', '24', '10', '28', '39', '47', '57', '63', '59', '67', '68', '70', '73', '80'];
  var strip = $('strip');
  shots.forEach(function (n, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'Open portrait ' + (i + 1) + ' of ' + shots.length);
    b.innerHTML = '<img src="assets/img/p' + n + '.jpg" alt="Birthday portrait ' + (i + 1) + '" loading="lazy">';
    b.addEventListener('click', function () { openLightbox('assets/img/p' + n + '.jpg'); });
    strip.appendChild(b);
  });
  function slide(dir) { strip.scrollBy({ left: dir * Math.min(strip.clientWidth * 0.8, 720), behavior: reduced ? 'auto' : 'smooth' }); }
  $('gPrev').addEventListener('click', function () { slide(-1); });
  $('gNext').addEventListener('click', function () { slide(1); });
  strip.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { slide(1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { slide(-1); e.preventDefault(); }
  });
  var lb = $('lightbox');
  function openLightbox(src) { $('lbImg').src = src; lb.hidden = false; $('lbClose').focus(); }
  function closeLightbox() { lb.hidden = true; }
  lb.addEventListener('click', function (e) { if (e.target !== $('lbImg')) closeLightbox(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !lb.hidden) closeLightbox(); });

  /* ---------- gold dust in the hero ---------- */
  (function dust() {
    var c = $('dust'); if (!c || reduced) return;
    var ctx = c.getContext('2d'), w, h, dots = [], dpr = Math.min(window.devicePixelRatio || 1, 2), visible = true;
    function size() { w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function make() { return { x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.6 + 0.3, v: Math.random() * 0.28 + 0.06, d: Math.random() * 0.3 - 0.15, a: Math.random() * 0.6 + 0.15, t: Math.random() * 6.28 }; }
    size(); for (var i = 0; i < 70; i++) dots.push(make());
    window.addEventListener('resize', size);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) loop(); }).observe(c);
    var running = false;
    function loop() {
      if (running) return; running = true;
      (function frame() {
        if (!visible) { running = false; return; }
        ctx.clearRect(0, 0, w, h);
        dots.forEach(function (p) {
          p.y -= p.v; p.x += p.d; p.t += 0.02;
          if (p.y < -5) { p.y = h + 5; p.x = Math.random() * w; }
          ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(p.t));
          ctx.fillStyle = '#f1dca0';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        });
        requestAnimationFrame(frame);
      })();
    }
    loop();
  })();

  /* ---------- the personal e-invite ---------- */
  function loadImage(src) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = src; });
  }
  function renderPass(name, guests, code) {
    var fontsReady = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('600 64px "Cormorant Garamond"'), document.fonts.load('400 22px "Jost"')]) : Promise.resolve();
    return Promise.all([loadImage('assets/img/card-base.jpg'), fontsReady]).then(function (r) {
      var cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
      var ctx = cv.getContext('2d');
      ctx.drawImage(r[0], 0, 0, 1080, 1920);
      ctx.textAlign = 'center'; ctx.fillStyle = '#f3ead6';
      var size = 66;
      do { ctx.font = '600 ' + size + 'px "Cormorant Garamond", Georgia, serif'; size -= 2; } while (ctx.measureText(name).width > 820 && size > 30);
      ctx.fillText(name, 540, 1702);
      ctx.font = '400 21px "Jost", sans-serif'; ctx.fillStyle = '#d9b86a';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
      ctx.fillText((guests > 1 ? 'ADMITS ' + guests : 'ADMITS ONE') + '   \u00b7   ' + code, 540, 1764);
      return cv.toDataURL('image/jpeg', 0.9);
    }).catch(function () { return 'assets/img/invite-card.jpg'; });
  }
  function showPass(d) {
    var words = d.name.split(/\s+/);
    while (words.length > 1 && /^(chief|mr|mrs|miss|ms|dr|prof|engr|hon|alhaji|alhaja|pastor|rev|sir|lady|otunba|prince|princess|barr|arc|oba|olori|elder|deacon|deaconess|evang|apostle|bishop|pst|hrh|hrm)\.?$/i.test(words[0])) words.shift();
    var first = words[0];
    $('rsvp').hidden = true; $('done').hidden = false;
    $('doneTitle').textContent = 'See you there, ' + first + '.';
    var seats = d.guests > 1 ? d.guests + ' seats are' : 'Your seat is';
    if (d.mode === 'preview') {
      $('doneEyebrow').textContent = 'Preview only';
      $('doneMsg').innerHTML = 'This is how a confirmed guest sees their e-invite. <b>Nothing was saved and no email was sent</b> because the reservation service is not connected yet.';
      $('doneFine').textContent = '';
    } else if (d.mode === 'link') {
      $('doneEyebrow').textContent = 'Your e-invite';
      $('doneMsg').innerHTML = seats + ' reserved under code <b>' + esc(d.code) + '</b>.';
      $('doneFine').textContent = 'Save the invite to your phone and bring it with you on the day.';
    } else {
      $('doneEyebrow').textContent = d.duplicate ? 'You are already on the list' : 'Reservation confirmed';
      $('doneMsg').innerHTML = seats + ' reserved under code <b>' + esc(d.code) + '</b>. ' + (d.emailStatus === 'sent'
        ? 'Your e-invite is on its way to <b>' + esc(d.email) + '</b>.'
        : 'Your e-invite will reach <b>' + esc(d.email) + '</b> shortly.');
      $('doneFine').textContent = 'Nothing in your inbox after a few minutes? Check spam or promotions, or save the invite below.';
    }
    renderPass(d.name, d.guests, d.code).then(function (url) { $('passImg').src = url; $('passDl').href = url; });
    var site = location.origin + location.pathname;
    $('passWa').href = 'https://wa.me/?text=' + encodeURIComponent("I'm going to Dollar @ 50, Idowu Lamidi's birthday celebration. Tuesday 22 December, 1:00 PM, Durbar Stadium, Oyo State. Reserve your seat: " + site);
    document.querySelector('.reserve-panel').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- reservation form ---------- */
  var form = $('rsvp'), err = $('formError'), btn = $('submitBtn');
  function fail(msg, field) {
    err.textContent = msg; err.hidden = false;
    if (field) { field.closest('.field').classList.add('bad'); field.focus(); }
  }
  form.addEventListener('input', function (e) { var f = e.target.closest('.field'); if (f) f.classList.remove('bad'); err.hidden = true; });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    err.hidden = true;
    var name = $('f-name').value.replace(/\s+/g, ' ').trim();
    var email = $('f-email').value.trim().toLowerCase();
    var phone = $('f-phone').value.trim();
    var guests = Number((form.querySelector('input[name=guests]:checked') || {}).value || 1);
    if (name.length < 2) return fail('Please tell us your full name.', $('f-name'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('That email address does not look right. Your e-invite is sent there, so please check it.', $('f-email'));
    if (phone.replace(/\D/g, '').length < 7) return fail('Please add a phone or WhatsApp number we can reach you on.', $('f-phone'));
    if ($('f-web').value) return; // bots only
    var payload = { name: name, email: email, phone: phone, guests: guests, note: $('f-note').value.trim() };

    if (!cfg.endpoint) {
      var code = 'D50-' + Math.random().toString(36).slice(2, 7).toUpperCase();
      return showPass({ name: name, email: email, guests: guests, code: code, mode: 'preview' });
    }
    btn.disabled = true; btn.textContent = 'Reserving your seat\u2026';
    fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (out) {
        if (!out || !out.ok) throw new Error(out && out.error || 'The reservation could not be saved.');
        form.reset();
        showPass({ name: out.name || name, email: email, guests: out.guests || guests, code: out.code, emailStatus: out.emailStatus, duplicate: out.duplicate, mode: 'live' });
      })
      .catch(function (ex) {
        var known = ex && ex.message && !/fetch|network|json|token/i.test(ex.message);
        fail(known ? ex.message : 'We could not reach the reservation desk. Please try again, or RSVP by phone on 0803 800 1267.');
      })
      .then(function () { btn.disabled = false; btn.textContent = 'Confirm my reservation'; });
  });

  /* ---------- returning visitors and deep links skip the envelope ---------- */
  var seen = false;
  try { seen = sessionStorage.getItem('d50-opened') === '1'; } catch (e) {}
  if (seen || params.get('c') || (location.hash && location.hash.length > 1)) openGate(true);

  /* ---------- personal link from the confirmation email ---------- */
  if (params.get('c') && params.get('n')) {
    showPass({ name: params.get('n').slice(0, 60), guests: Math.max(1, Math.min(4, Number(params.get('g')) || 1)), code: params.get('c').slice(0, 12), mode: 'link' });
  }
})();
