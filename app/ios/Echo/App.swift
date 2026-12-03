// Écho pour iPhone : la version en ligne d'Écho dans une vraie app,
// avec bloqueur de pubs, lecture en arrière-plan et commandes sur l'écran verrouillé.
import UIKit
import WebKit
import AVFoundation
import MediaPlayer
import Network

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = EchoViewController()
        window?.makeKeyAndVisible()
        if let item = launchOptions?[.shortcutItem] as? UIApplicationShortcutItem { vc?.receiveAction(item.type) ; return false }
        return true
    }

    private var vc: EchoViewController? { window?.rootViewController as? EchoViewController }

    // Appui long sur l'icône : Reprendre, Mix du jour, Favoris, Rechercher
    func application(_ application: UIApplication, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        vc?.receiveAction(shortcutItem.type); completionHandler(true)
    }

    // echo://sync#… : code de synchronisation scanné avec l'appareil photo
    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        guard url.scheme == "echo" else { return false }
        (window?.rootViewController as? EchoViewController)?.receiveSync(url.fragment ?? "")
        return true
    }
}

final class EchoViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private let site = URL(string: "https://evanpao.github.io/")!
    private var web: WKWebView!
    private var playerFrame: WKFrameInfo?
    private var playing = false
    private var wantPlaying = false
    private var nowTitle = "", nowArtist = "", nowId = ""
    private var artwork: MPMediaItemArtwork?
    private var artworkId = ""
    private let keepAlive = KeepAlive()
    private var pageReady = false
    private var pendingSync: String?
    private var inCar = false

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.allowsAirPlayForMediaPlayback = true
        cfg.allowsPictureInPictureMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.websiteDataStore = .default()
        let uc = cfg.userContentController
        uc.add(WeakHandler(self), name: "echo")
        uc.addScriptMessageHandler(SearchHandler(host: site.host ?? ""), contentWorld: .page, name: "echoFetch")
        uc.addUserScript(WKUserScript(source: Scripts.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        uc.addUserScript(WKUserScript(source: Scripts.frame, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        uc.addUserScript(WKUserScript(source: Scripts.frame, injectionTime: .atDocumentEnd, forMainFrameOnly: false))

        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .systemBackground
        web.scrollView.backgroundColor = .systemBackground
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { web.isInspectable = true }
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        setupRemote()
        watchNetwork()
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(wentBackground), name: UIApplication.didEnterBackgroundNotification, object: nil)
        nc.addObserver(self, selector: #selector(audioInterrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(routeChanged(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "echo-ads", encodedContentRuleList: Scripts.rules) { [weak self] list, _ in
            guard let self = self else { return }
            if let list = list { self.web.configuration.userContentController.add(list) }
            self.web.load(URLRequest(url: self.site))
        }
    }

    // MARK: messages de la page
    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        if type == "frame" { playerFrame = message.frameInfo; return }
        if type == "haptic" { haptic(body["kind"] as? String ?? "light"); return }
        if type == "icon" {
            let n = body["name"] as? String ?? ""
            if UIApplication.shared.supportsAlternateIcons { UIApplication.shared.setAlternateIconName(n.isEmpty ? nil : n) { _ in } }
            return
        }
        if type == "shareText", let text = body["text"] as? String { present(activity([text]), animated: true); return }
        if type == "shareImage", let name = body["name"] as? String, let data = body["data"] as? String,
           let b64 = data.components(separatedBy: ",").last, let bytes = Data(base64Encoded: b64) {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(name.replacingOccurrences(of: "/", with: "-"))
            if (try? bytes.write(to: url)) != nil { present(activity([url]), animated: true) }
            return
        }
        if type == "save", let name = body["name"] as? String, let text = body["text"] as? String { share(name: name, text: text); return }
        if type == "media", let action = body["action"] as? String {
            if action == "next" || action == "prev" { change("window.__echoMedia('\(action)')") }
            else if action == "pause" { wantPlaying = false; keepAlive.stop() }
            else if action == "play" { wantPlaying = true }
            return
        }
        if type == "state" {
            playing = body["playing"] as? Bool ?? false
            // en premier plan, l'état voulu suit celui de la page ; en arrière-plan, une pause imposée par iOS ne compte pas
            if UIApplication.shared.applicationState == .active { wantPlaying = playing }
            nowTitle = body["title"] as? String ?? ""
            nowArtist = body["artist"] as? String ?? ""
            nowId = body["id"] as? String ?? ""
            updateNowPlaying()
            if playing { DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in if self?.playing == true { self?.keepAlive.stop() } } }
            if !playing && wantPlaying && UIApplication.shared.applicationState != .active { resume(after: [0.2, 0.8, 2.0]) }
        }
    }

    // MARK: arrière-plan
    // Passage en arrière-plan : on ne touche pas à la session audio (la réactiver coupe le son un instant) ;
    // on vérifie seulement que le lecteur joue encore, et on le relance s'il a été mis en pause.
    @objc private func wentBackground() {
        guard wantPlaying else { return }
        resume(after: [0.15, 0.5, 1.0, 2.0, 4.0])
    }

    @objc private func audioInterrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        if type == .began { wantPlaying = false; return }
        if let o = n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt, AVAudioSession.InterruptionOptions(rawValue: o).contains(.shouldResume) {
            wantPlaying = true; try? AVAudioSession.sharedInstance().setActive(true); resume(after: [0.3, 1.0])
        }
    }

    private func resume(after delays: [Double]) {
        for d in delays {
            DispatchQueue.main.asyncAfter(deadline: .now() + d) { [weak self] in
                guard let self = self, self.wantPlaying, !self.playing || UIApplication.shared.applicationState != .active else { return }
                self.inPlayer("window.__echoPlay && window.__echoPlay()")
            }
        }
    }

    // Changement de morceau (volant, CarPlay, écran verrouillé) : en arrière-plan, iOS peut endormir l'app
    // pendant le court silence entre deux morceaux. Un son muet la garde éveillée le temps que le suivant démarre,
    // et on relance le lecteur jusqu'à ce qu'il joue.
    private func change(_ js: String) {
        wantPlaying = true
        if UIApplication.shared.applicationState != .active {
            keepAlive.start()
            DispatchQueue.main.asyncAfter(deadline: .now() + 25) { [weak self] in self?.keepAlive.stop() }
        }
        page(js)
        if UIApplication.shared.applicationState != .active { resume(after: [0.6, 1.2, 2.0, 3.0, 4.5, 6.0, 8.0, 11.0, 15.0]) }
    }

    // Petites vibrations (lecture, favori, changement de morceau)
    private func haptic(_ kind: String) {
        switch kind {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "select": UISelectionFeedbackGenerator().selectionChanged()
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    private func inPlayer(_ js: String) {
        if let f = playerFrame { web.evaluateJavaScript(js, in: f, in: .page) { _ in } }
    }

    private func page(_ js: String) { web.evaluateJavaScript(js) { _, _ in } }

    // MARK: CarPlay : mode voiture automatique
    // Écouteurs retirés, Bluetooth ou CarPlay déconnecté : on met en pause (comme toute app musique) et on ne relance pas.
    @objc private func routeChanged(_ n: Notification) {
        let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        let gone = raw.flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) } == .oldDeviceUnavailable
        DispatchQueue.main.async {
            if gone { self.wantPlaying = false; self.keepAlive.stop(); self.inPlayer("window.__echoPause && window.__echoPause()") }
            self.reportCar()
        }
    }

    private func reportCar() {
        let car = AVAudioSession.sharedInstance().currentRoute.outputs.contains { $0.portType == .carAudio }
        UIApplication.shared.isIdleTimerDisabled = car
        let changed = car != inCar
        inCar = car
        if pageReady && (changed || car) {
            page("window.__echoCarState = \(car); window.dispatchEvent(new CustomEvent('echo-car', { detail: \(car) }))")
        }
    }

    // MARK: synchronisation et sauvegarde
    func receiveSync(_ hash: String) {
        guard !hash.isEmpty else { return }
        pendingSync = hash
        if pageReady { deliverSync() }
    }

    private func deliverSync() {
        guard let h = pendingSync, let data = try? JSONSerialization.data(withJSONObject: [h]), let arr = String(data: data, encoding: .utf8) else { return }
        pendingSync = nil
        page("(function (h) { if (window.__echoImport) window.__echoImport(h); else window.__echoPendingImport = h; })(\(arr)[0])")
    }

    private func activity(_ items: [Any]) -> UIActivityViewController {
        let vc = UIActivityViewController(activityItems: items, applicationActivities: nil)
        vc.popoverPresentationController?.sourceView = view
        vc.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        return vc
    }

    // Raccourcis de l'icône
    private var pendingAction: String?
    func receiveAction(_ type: String) {
        let a = type.replacingOccurrences(of: "io.github.evanpao.echo.", with: "")
        if pageReady { page("window.__echoAction ? window.__echoAction('\(a)') : (window.__echoPendingAction = '\(a)')") } else { pendingAction = a }
    }

    // Connexion mobile (4G/5G) : pour l'économie de données
    private let net = NWPathMonitor()
    private var cellular = false
    private func watchNetwork() {
        net.pathUpdateHandler = { [weak self] path in
            let cell = path.isExpensive || path.usesInterfaceType(.cellular)
            DispatchQueue.main.async { guard let self = self, cell != self.cellular else { return }; self.cellular = cell; self.reportNet() }
        }
        net.start(queue: DispatchQueue(label: "echo.net"))
    }
    private func reportNet() {
        guard pageReady else { return }
        page("window.__echoCellular = \(cellular); window.dispatchEvent(new CustomEvent('echo-net', { detail: \(cellular) }))")
    }

    private func share(name: String, text: String) {
        let safe = name.replacingOccurrences(of: "/", with: "-")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe)
        do { try text.write(to: url, atomically: true, encoding: .utf8) } catch { return }
        let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        vc.popoverPresentationController?.sourceView = view
        vc.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(vc, animated: true)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView.url?.host == site.host else { return }
        pageReady = true
        reportCar(); reportNet()
        if let a = pendingAction { pendingAction = nil; DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in self?.page("window.__echoAction ? window.__echoAction('\(a)') : (window.__echoPendingAction = '\(a)')") } }
        if pendingSync != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in self?.deliverSync() } }
    }

    // MARK: écran verrouillé / centre de contrôle
    private func setupRemote() {
        UIApplication.shared.beginReceivingRemoteControlEvents()
        let c = MPRemoteCommandCenter.shared()
        c.playCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.wantPlaying = true
            if UIApplication.shared.applicationState == .active { if !self.playing { self.page("window.__echoMedia('toggle')") } }
            else { self.inPlayer("window.__echoPlay && window.__echoPlay()") }
            return .success
        }
        c.pauseCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.wantPlaying = false
            self.keepAlive.stop()
            if UIApplication.shared.applicationState == .active { if self.playing { self.page("window.__echoMedia('toggle')") } }
            else { self.inPlayer("window.__echoPause && window.__echoPause()") }
            return .success
        }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.wantPlaying = !self.playing
            self.page("window.__echoMedia('toggle')")
            return .success
        }
        c.nextTrackCommand.addTarget { [weak self] _ in self?.change("window.__echoMedia('next')"); return .success }
        c.previousTrackCommand.addTarget { [weak self] _ in self?.change("window.__echoMedia('prev')"); return .success }
        c.skipForwardCommand.isEnabled = false
        c.skipBackwardCommand.isEnabled = false
        c.nextTrackCommand.isEnabled = true
        c.previousTrackCommand.isEnabled = true
    }

    private func updateNowPlaying() {
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: nowTitle.isEmpty ? "Écho" : nowTitle,
            MPMediaItemPropertyArtist: nowArtist.isEmpty ? "Écho" : nowArtist,
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0,
        ]
        if let a = artwork, artworkId == nowId { info[MPMediaItemPropertyArtwork] = a }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        if !nowId.isEmpty && artworkId != nowId { loadArtwork(nowId) }
    }

    private func loadArtwork(_ id: String) {
        artworkId = id; artwork = nil
        fetchArtwork(id, ["maxresdefault", "sddefault", "hqdefault"])
    }

    // Pochette HD sur l'écran verrouillé et CarPlay (repli si la vidéo n'a pas de version HD), recadrée en carré.
    private func fetchArtwork(_ id: String, _ qs: [String]) {
        guard let q = qs.first, let url = URL(string: "https://i.ytimg.com/vi/\(id)/\(q).jpg") else { return }
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data = data, let raw = UIImage(data: data), raw.size.width > 130 else {
                DispatchQueue.main.async { self?.fetchArtwork(id, Array(qs.dropFirst())) }; return
            }
            let img = EchoViewController.square(raw, letterbox: q != "maxresdefault")
            DispatchQueue.main.async {
                guard let self = self, self.artworkId == id else { return }
                self.artwork = MPMediaItemArtwork(boundsSize: img.size) { _ in img }
                self.updateNowPlaying()
            }
        }.resume()
    }

    static func square(_ img: UIImage, letterbox: Bool) -> UIImage {
        guard let cg = img.cgImage else { return img }
        let w = CGFloat(cg.width), h = CGFloat(cg.height)
        let content = letterbox ? w * 9 / 16 : h   // les images 4:3 ont des bandes noires autour d'un 16:9
        let side = min(content, w)
        let rect = CGRect(x: (w - side) / 2, y: (h - side) / 2, width: side, height: side).integral
        guard let c = cg.cropping(to: rect) else { return img }
        return UIImage(cgImage: c, scale: 1, orientation: img.imageOrientation)
    }

    // MARK: navigation
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.allow) }
        let main = action.targetFrame?.isMainFrame ?? true
        if main, let host = url.host, host != site.host, ["http", "https"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url); return decisionHandler(.cancel)
        }
        if let s = url.scheme, !["http", "https", "about", "blob", "data"].contains(s) {
            UIApplication.shared.open(url); return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { UIApplication.shared.open(url) }
        return nil
    }

    // fenêtres « OK / Annuler » demandées par la page (ex. supprimer une playlist)
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Annuler", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { pageReady = false; webView.reload() }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { retryLater(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { retryLater(error) }

    private func retryLater(_ error: Error) {
        let e = error as NSError
        pageReady = false
        // navigations annulées ou remplacées : pas une panne réseau
        if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" { return }
        let html = """
        <html><head><meta name='viewport' content='width=device-width,initial-scale=1'><style>
        body{font:17px -apple-system;display:grid;place-items:center;height:100vh;margin:0;text-align:center;color:#555;background:#f8f6f3}
        @media(prefers-color-scheme:dark){body{background:#0b0a0e;color:#aaa}}</style></head>
        <body><div><h2>Pas de connexion</h2><p>Écho a besoin d'Internet.<br>Nouvel essai automatique…</p></div></body></html>
        """
        web.loadHTMLString(html, baseURL: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            guard let self = self else { return }
            self.web.load(URLRequest(url: self.site))
        }
    }
}

// Recherche dans tout YouTube : la page Écho demande, l'app interroge la recherche de YouTube
// (seule cette adresse est autorisée) et renvoie la réponse.
final class SearchHandler: NSObject, WKScriptMessageHandlerWithReply {
    private let host: String
    init(host: String) { self.host = host }

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == host,
              let b = message.body as? [String: Any], let path = b["path"] as? String, let body = b["body"] as? String,
              path.hasPrefix("/youtubei/v1/search") || path.hasPrefix("/youtubei/v1/next"), body.utf8.count < 20000,
              let url = URL(string: "https://www.youtube.com" + path) else { replyHandler(nil, "refusé"); return }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = body.data(using: .utf8)
        URLSession.shared.dataTask(with: req) { data, resp, err in
            let ok = (resp as? HTTPURLResponse)?.statusCode == 200
            let text = data.flatMap { String(data: $0, encoding: .utf8) }
            DispatchQueue.main.async {
                if ok, let t = text { replyHandler(t, nil) } else { replyHandler(nil, err?.localizedDescription ?? "erreur") }
            }
        }.resume()
    }
}

// Son muet (1 s en boucle) joué seulement pendant un changement de morceau en arrière-plan.
final class KeepAlive {
    private var player: AVAudioPlayer?

    func start() {
        if player == nil {
            player = try? AVAudioPlayer(data: KeepAlive.silence())
            player?.numberOfLoops = -1
            player?.volume = 0
        }
        if player?.isPlaying != true { player?.play() }
    }

    func stop() { if player?.isPlaying == true { player?.stop() } }

    private static func silence() -> Data {
        let rate: UInt32 = 8000, bytes: UInt32 = 8000 * 2
        var d = Data()
        let u32 = { (v: UInt32) -> [UInt8] in withUnsafeBytes(of: v.littleEndian) { Array($0) } }
        let u16 = { (v: UInt16) -> [UInt8] in withUnsafeBytes(of: v.littleEndian) { Array($0) } }
        d.append(contentsOf: Array("RIFF".utf8)); d.append(contentsOf: u32(36 + bytes)); d.append(contentsOf: Array("WAVE".utf8))
        d.append(contentsOf: Array("fmt ".utf8)); d.append(contentsOf: u32(16)); d.append(contentsOf: u16(1)); d.append(contentsOf: u16(1))
        d.append(contentsOf: u32(rate)); d.append(contentsOf: u32(rate * 2)); d.append(contentsOf: u16(2)); d.append(contentsOf: u16(16))
        d.append(contentsOf: Array("data".utf8)); d.append(contentsOf: u32(bytes)); d.append(Data(count: Int(bytes)))
        return d
    }
}

// Évite que la page garde le contrôleur en mémoire.
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(uc, didReceive: message)
    }
}
