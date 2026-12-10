import ExpoModulesCore
import Foundation
import Network

private let serviceType = "_clockblind._tcp"
private let hostPeerId = "host"
/// A frame longer than this without a newline closes the connection.
private let maxFrameBytes = 64 * 1024
private let connectTimeoutSeconds = 10.0
/// The listener can sit in `.waiting` while iOS shows the local network prompt.
private let hostingStartTimeoutSeconds = 30.0

/// Monotonic ms on the same base as `UITouch.timestamp × 1000` (seconds since
/// boot on the mach clock) and `performance.now()`.
private func linkNow() -> Double {
  return ProcessInfo.processInfo.systemUptime * 1000
}

private final class Peer {
  let id: String
  let connection: NWConnection
  var buffer = Data()
  var ready = false
  /// Set on a player's connection to its host until it is ready or fails.
  var pendingConnect: Promise?

  init(id: String, connection: NWConnection) {
    self.id = id
    self.connection = connection
  }
}

private final class NewlineInFrameException: Exception, @unchecked Sendable {
  override var reason: String {
    "send() data must not contain a newline"
  }
}

public class ClockblindLinkModule: Module {
  /// Every field below is only touched on this queue, and every Network
  /// framework callback is delivered on it.
  private let queue = DispatchQueue(label: "clockblind.link")
  private var listener: NWListener?
  private var hostingPromise: Promise?
  private var browser: NWBrowser?
  private var browsingPromise: Promise?
  /// hostId -> service endpoint, kept after browsing stops so `connect` still works.
  private var hosts: [String: NWEndpoint] = [:]
  private var peers: [String: Peer] = [:]
  private var nextPeerNumber = 1

  public func definition() -> ModuleDefinition {
    Name("ClockblindLink")

    Events("hostFound", "hostLost", "peerConnected", "peerDisconnected", "message")

    Function("now") { () -> Double in
      linkNow()
    }

    AsyncFunction("startHosting") { (displayName: String, promise: Promise) in
      self.queue.async { self.startHosting(displayName, promise) }
    }

    AsyncFunction("stopHosting") { (promise: Promise) in
      self.queue.async {
        self.stopHosting()
        promise.resolve()
      }
    }

    AsyncFunction("startBrowsing") { (promise: Promise) in
      self.queue.async { self.startBrowsing(promise) }
    }

    AsyncFunction("stopBrowsing") { (promise: Promise) in
      self.queue.async {
        self.stopBrowsing()
        promise.resolve()
      }
    }

    AsyncFunction("connect") { (hostId: String, promise: Promise) in
      self.queue.async { self.connect(hostId, promise) }
    }

    AsyncFunction("disconnect") { (promise: Promise) in
      self.queue.async {
        if let peer = self.peers[hostPeerId] {
          self.close(peer, reason: "Disconnected")
        }
        promise.resolve()
      }
    }

    Function("send") { (peerId: String, data: String) in
      if data.contains("\n") {
        throw NewlineInFrameException()
      }
      var bytes = Data(data.utf8)
      bytes.append(0x0A)
      self.queue.async { self.send(peerId, bytes) }
    }

    OnDestroy {
      self.queue.sync {
        self.stopHosting()
        self.stopBrowsing()
        if let peer = self.peers[hostPeerId] {
          self.close(peer, reason: "Module destroyed")
        }
      }
    }
  }

  // MARK: - Hosting

  private func tcpParameters() -> NWParameters {
    let tcp = NWProtocolTCP.Options()
    tcp.noDelay = true
    return NWParameters(tls: nil, tcp: tcp)
  }

  private func startHosting(_ displayName: String, _ promise: Promise) {
    stopHosting()
    let listener: NWListener
    do {
      listener = try NWListener(using: tcpParameters())
    } catch {
      promise.reject("ERR_HOSTING", "Could not open a listener: \(error)")
      return
    }
    listener.service = NWListener.Service(name: displayName, type: serviceType)
    listener.stateUpdateHandler = { [weak self, weak listener] state in
      guard let self, let listener, self.listener === listener else { return }
      switch state {
      case .ready:
        self.hostingPromise?.resolve()
        self.hostingPromise = nil
      case .failed(let error):
        self.hostingPromise?.reject("ERR_HOSTING", "Hosting failed: \(error)")
        self.hostingPromise = nil
        self.stopHosting()
      default:
        break
      }
    }
    listener.newConnectionHandler = { [weak self] connection in
      self?.accept(connection)
    }
    self.listener = listener
    hostingPromise = promise
    listener.start(queue: queue)
    // Waiting is not failure (it may be the permission prompt), but don't wait forever.
    queue.asyncAfter(deadline: .now() + hostingStartTimeoutSeconds) { [weak self, weak listener] in
      guard let self, let listener, self.listener === listener, let promise = self.hostingPromise else { return }
      self.hostingPromise = nil
      promise.reject("ERR_HOSTING", "Hosting did not start. Check Wi-Fi and local network access.")
      self.stopHosting()
    }
  }

  private func stopHosting() {
    if let listener {
      listener.stateUpdateHandler = nil
      listener.newConnectionHandler = nil
      listener.cancel()
      self.listener = nil
    }
    hostingPromise?.resolve()
    hostingPromise = nil
    for peer in peers.values where peer.id != hostPeerId {
      close(peer, reason: "Stopped hosting")
    }
  }

  private func accept(_ connection: NWConnection) {
    let peer = Peer(id: "p\(nextPeerNumber)", connection: connection)
    nextPeerNumber += 1
    peers[peer.id] = peer
    watch(peer)
    connection.start(queue: queue)
  }

  // MARK: - Browsing

  private func startBrowsing(_ promise: Promise) {
    stopBrowsing()
    for hostId in hosts.keys {
      sendEvent("hostLost", ["hostId": hostId])
    }
    hosts = [:]
    let browser = NWBrowser(for: .bonjour(type: serviceType, domain: nil), using: NWParameters())
    browser.browseResultsChangedHandler = { [weak self, weak browser] results, _ in
      guard let self, let browser, self.browser === browser else { return }
      self.updateHosts(results)
    }
    browser.stateUpdateHandler = { [weak self, weak browser] state in
      guard let self, let browser, self.browser === browser else { return }
      switch state {
      // Waiting is where it sits while iOS asks for local network access.
      case .ready, .waiting:
        self.browsingPromise?.resolve()
        self.browsingPromise = nil
      case .failed(let error):
        self.browsingPromise?.reject("ERR_BROWSING", "Browsing failed: \(error)")
        self.browsingPromise = nil
        self.stopBrowsing()
      default:
        break
      }
    }
    self.browser = browser
    browsingPromise = promise
    browser.start(queue: queue)
  }

  private func stopBrowsing() {
    if let browser {
      browser.stateUpdateHandler = nil
      browser.browseResultsChangedHandler = nil
      browser.cancel()
      self.browser = nil
    }
    browsingPromise?.resolve()
    browsingPromise = nil
  }

  private func updateHosts(_ results: Set<NWBrowser.Result>) {
    var current: [String: (endpoint: NWEndpoint, name: String)] = [:]
    for result in results {
      if case let .service(name, type, domain, _) = result.endpoint {
        current["\(name)|\(type)|\(domain)"] = (result.endpoint, name)
      }
    }
    for hostId in hosts.keys where current[hostId] == nil {
      hosts[hostId] = nil
      sendEvent("hostLost", ["hostId": hostId])
    }
    for (hostId, found) in current where hosts[hostId] == nil {
      hosts[hostId] = found.endpoint
      sendEvent("hostFound", ["hostId": hostId, "name": found.name])
    }
  }

  // MARK: - Player connection

  private func connect(_ hostId: String, _ promise: Promise) {
    guard let endpoint = hosts[hostId] else {
      promise.reject("ERR_UNKNOWN_HOST", "No host with id \(hostId)")
      return
    }
    if let existing = peers[hostPeerId] {
      close(existing, reason: "Connecting to another host")
    }
    let peer = Peer(id: hostPeerId, connection: NWConnection(to: endpoint, using: tcpParameters()))
    peer.pendingConnect = promise
    peers[hostPeerId] = peer
    watch(peer)
    peer.connection.start(queue: queue)
    queue.asyncAfter(deadline: .now() + connectTimeoutSeconds) { [weak self, weak peer] in
      guard let self, let peer, peer.pendingConnect != nil else { return }
      self.close(peer, reason: "Timed out connecting to the host")
    }
  }

  // MARK: - Connections

  private func watch(_ peer: Peer) {
    peer.connection.stateUpdateHandler = { [weak self, weak peer] state in
      guard let self, let peer else { return }
      switch state {
      case .ready:
        guard !peer.ready else { return }
        peer.ready = true
        self.sendEvent("peerConnected", ["peerId": peer.id])
        peer.pendingConnect?.resolve()
        peer.pendingConnect = nil
        self.receive(peer)
      case .waiting(let error), .failed(let error):
        // Waiting means refused or unreachable; a game join should fail fast.
        self.close(peer, reason: "\(error)")
      case .cancelled:
        self.close(peer, reason: "Cancelled")
      default:
        break
      }
    }
  }

  private func receive(_ peer: Peer) {
    peer.connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) {
      [weak self, weak peer] content, _, isComplete, error in
      // Stamp first: this is the moment the bytes came off the socket.
      let receivedAt = linkNow()
      guard let self, let peer, self.peers[peer.id] === peer else { return }
      if let content, !content.isEmpty {
        peer.buffer.append(content)
        self.emitFrames(peer, receivedAt: receivedAt)
        if peer.buffer.count > maxFrameBytes {
          self.close(peer, reason: "Frame too long")
          return
        }
      }
      if isComplete || error != nil {
        self.close(peer, reason: error.map { "\($0)" } ?? "Closed by peer")
        return
      }
      self.receive(peer)
    }
  }

  private func emitFrames(_ peer: Peer, receivedAt: Double) {
    while let newline = peer.buffer.firstIndex(of: 0x0A) {
      let frame = Data(peer.buffer[peer.buffer.startIndex..<newline])
      peer.buffer.removeSubrange(peer.buffer.startIndex...newline)
      if !frame.isEmpty, let text = String(data: frame, encoding: .utf8) {
        sendEvent("message", ["peerId": peer.id, "data": text, "receivedAt": receivedAt])
      }
    }
  }

  private func send(_ peerId: String, _ bytes: Data) {
    guard let peer = peers[peerId], peer.ready else { return }
    peer.connection.send(content: bytes, completion: .contentProcessed { [weak self, weak peer] error in
      guard let self, let peer, let error else { return }
      self.close(peer, reason: "\(error)")
    })
  }

  /// Closes a connection once. A connected peer gets `peerDisconnected`; a
  /// pending connect is rejected instead.
  private func close(_ peer: Peer, reason: String) {
    guard peers[peer.id] === peer else { return }
    peers[peer.id] = nil
    peer.connection.stateUpdateHandler = nil
    peer.connection.cancel()
    if let promise = peer.pendingConnect {
      peer.pendingConnect = nil
      promise.reject("ERR_CONNECT", "Could not connect to the host: \(reason)")
    } else if peer.ready {
      sendEvent("peerDisconnected", ["peerId": peer.id])
    }
  }
}
