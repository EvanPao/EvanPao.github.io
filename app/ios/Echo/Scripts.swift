// Scripts injectés dans la page Écho et dans le lecteur YouTube.
enum Scripts {
    // Page Écho : pont avec l'app (télécommande de l'écran verrouillé, infos « À l'écoute »).
    static let bridge = """
    (function () {
      window.__echoMediaCb = null;
      window.echo = {
        desktop: true, ios: true,
        onMedia: function (cb) { window.__echoMediaCb = cb; },
        icons: true,
        shareText: function (t) { try { webkit.messageHandlers.echo.postMessage({ type: 'shareText', text: String(t) }); } catch (e) {} },
        shareImage: function (n, d) { try { webkit.messageHandlers.echo.postMessage({ type: 'shareImage', name: String(n), data: String(d) }); } catch (e) {} },
        haptic: function (k) { try { webkit.messageHandlers.echo.postMessage({ type: 'haptic', kind: String(k || 'light') }); } catch (e) {} },
        setIcon: function (n) { try { webkit.messageHandlers.echo.postMessage({ type: 'icon', name: String(n || '') }); } catch (e) {} },
        saveFile: function (n, t) { try { webkit.messageHandlers.echo.postMessage({ type: 'save', name: String(n), text: String(t) }); } catch (e) {} },
        ytFetch: function (p, b) { return webkit.messageHandlers.echoFetch.postMessage({ path: String(p), body: String(b) }); },
        setState: function (p, t, a, id) {
          try { webkit.messageHandlers.echo.postMessage({ type: 'state', playing: !!p, title: String(t || ''), artist: String(a || ''), id: String(id || '') }); } catch (e) {}
        }
      };
      window.__echoMedia = function (a) { if (window.__echoMediaCb) window.__echoMediaCb(a); };
    })();
    """

    // Lecteur YouTube (iframe) : passe les pubs, ferme les bannières, et ne se met pas en pause quand l'app passe en arrière-plan.
    static let frame = """
    (function () {
      if (!/(^|\\.)youtube(-nocookie)?\\.com$/.test(location.hostname)) return;
      if (window.__echoFrame) return; window.__echoFrame = true;
      try {
        Object.defineProperty(document, 'hidden', { get: function () { return false; } });
        Object.defineProperty(document, 'visibilityState', { get: function () { return 'visible'; } });
        Object.defineProperty(document, 'webkitVisibilityState', { get: function () { return 'visible'; } });
        document.addEventListener('visibilitychange', function (e) { e.stopImmediatePropagation(); }, true);
        document.addEventListener('webkitvisibilitychange', function (e) { e.stopImmediatePropagation(); }, true);
      } catch (e) {}
      try { webkit.messageHandlers.echo.postMessage({ type: 'frame' }); } catch (e) {}
      // Écran verrouillé : boutons « précédent / suivant » à la place de « -10 s / +10 s »
      try {
        var ms = navigator.mediaSession;
        if (ms && ms.setActionHandler) {
          var orig = ms.setActionHandler.bind(ms);
          var send = function (a) { return function () { try { webkit.messageHandlers.echo.postMessage({ type: 'media', action: a }); } catch (e) {} }; };
          var vid = function () { return document.querySelector('video'); };
          // Pause / lecture depuis l'écran verrouillé, le centre de contrôle, les écouteurs ou CarPlay :
          // on prévient l'app que c'est TOI qui as choisi, pour qu'elle ne relance pas toute seule.
          var mine = {
            nexttrack: send('next'), previoustrack: send('prev'),
            pause: function () { send('pause')(); var v = vid(); if (v && !v.paused) v.pause(); },
            play: function () { send('play')(); var v = vid(); if (v && v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }
          };
          ms.setActionHandler = function (name, fn) {
            if (name === 'seekbackward' || name === 'seekforward') return orig(name, null);
            if (mine[name]) return orig(name, mine[name]);
            return orig(name, fn);
          };
          var apply = function () { try { orig('seekbackward', null); orig('seekforward', null); for (var k in mine) orig(k, mine[k]); } catch (e) {} };
          apply(); setInterval(apply, 2000);
        }
      } catch (e) {}
      var muted = false;
      window.__echoPlay = function () { var v = document.querySelector('video'); if (v && v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } };
      window.__echoPause = function () { var v = document.querySelector('video'); if (v && !v.paused) v.pause(); };
      setInterval(function () {
        var p = document.querySelector('.html5-video-player'); var v = document.querySelector('video');
        var ad = p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'));
        if (ad && v) {
          if (!v.muted) { v.muted = true; muted = true; }
          if (isFinite(v.duration) && v.duration > 0) v.currentTime = v.duration;
          v.playbackRate = 16;
        } else if (v && muted) { v.muted = false; v.playbackRate = 1; muted = false; }
        var sel = '.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-overlay-close-button';
        Array.prototype.forEach.call(document.querySelectorAll(sel), function (b) { b.click(); });
        Array.prototype.forEach.call(document.querySelectorAll('.ytp-ad-overlay-container, .ytp-ad-image-overlay'), function (e) { e.style.display = 'none'; });
      }, 250);
    })();
    """

    // Requêtes publicitaires bloquées (format des bloqueurs de contenu WebKit).
    static let rules: String = {
        let filters = [
            "doubleclick\\\\.net", "googlesyndication\\\\.com", "googleadservices\\\\.com", "adservice\\\\.google\\\\.",
            "youtube\\\\.com/pagead/", "youtube\\\\.com/api/stats/ads", "youtube\\\\.com/get_midroll_", "youtube\\\\.com/ptracking",
            "youtube-nocookie\\\\.com/pagead/", "youtube-nocookie\\\\.com/api/stats/ads",
        ]
        return "[" + filters.map { "{\"trigger\":{\"url-filter\":\"\($0)\"},\"action\":{\"type\":\"block\"}}" }.joined(separator: ",") + "]"
    }()
}
