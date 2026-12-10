package expo.modules.clockblindlink

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

private const val SERVICE_TYPE = "_clockblind._tcp"
private const val HOST_PEER_ID = "host"
/** A frame longer than this without a newline closes the connection. */
private const val MAX_FRAME_BYTES = 64 * 1024
private const val CONNECT_TIMEOUT_MS = 10_000
/** Registration only completes once a Wi-Fi interface can advertise. */
private const val REGISTER_TIMEOUT_MS = 10_000L
private const val NEWLINE = '\n'.code.toByte()

/**
 * Monotonic ms on CLOCK_MONOTONIC: the same base as MotionEvent.getEventTime()
 * (SystemClock.uptimeMillis) and performance.now(), with sub-ms precision.
 */
private fun linkNow(): Double = System.nanoTime() / 1e6

/** A player's connect in progress: resolve, then socket connect. Settles once. */
private class PendingConnect(private val promise: Promise) {
  private val settled = AtomicBoolean(false)
  @Volatile var resolveListener: NsdManager.ResolveListener? = null
  @Volatile var socket: Socket? = null

  fun resolve() {
    if (settled.compareAndSet(false, true)) promise.resolve()
  }

  fun reject(message: String, cause: Throwable? = null) {
    if (settled.compareAndSet(false, true)) promise.reject("ERR_CONNECT", message, cause)
  }
}

private class Peer(val id: String, val socket: Socket) {
  val closed = AtomicBoolean(false)
  val writer: ExecutorService = Executors.newSingleThreadExecutor()
  private val output = socket.getOutputStream()

  fun write(bytes: ByteArray) {
    output.write(bytes)
    output.flush()
  }
}

class ClockblindLinkModule : Module() {
  /** Guards the hosting and browsing fields below. */
  private val lock = Any()
  private var serverSocket: ServerSocket? = null
  private var registration: NsdManager.RegistrationListener? = null
  private var hostingPromise: Promise? = null
  private var discovery: NsdManager.DiscoveryListener? = null
  private var browsingPromise: Promise? = null
  private var multicastLock: WifiManager.MulticastLock? = null

  /** hostId -> service, kept after browsing stops so connect() still works. */
  private val hosts = ConcurrentHashMap<String, NsdServiceInfo>()
  private val peers = ConcurrentHashMap<String, Peer>()
  private val nextPeerNumber = AtomicInteger(1)
  /** The player's connect in progress, guarded by [lock]. */
  private var pendingConnect: PendingConnect? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private val nsd: NsdManager
    get() = context.getSystemService(Context.NSD_SERVICE) as NsdManager

  override fun definition() = ModuleDefinition {
    Name("ClockblindLink")

    Events("hostFound", "hostLost", "peerConnected", "peerDisconnected", "message")

    Function("now") {
      linkNow()
    }

    AsyncFunction("startHosting") { displayName: String, promise: Promise ->
      startHosting(displayName, promise)
    }

    AsyncFunction("stopHosting") { promise: Promise ->
      stopHosting()
      promise.resolve()
    }

    AsyncFunction("startBrowsing") { promise: Promise ->
      startBrowsing(promise)
    }

    AsyncFunction("stopBrowsing") { promise: Promise ->
      stopBrowsing()
      promise.resolve()
    }

    AsyncFunction("connect") { hostId: String, promise: Promise ->
      connect(hostId, promise)
    }

    AsyncFunction("disconnect") { promise: Promise ->
      disconnect()
      promise.resolve()
    }

    Function("send") { peerId: String, data: String ->
      if (data.indexOf('\n') >= 0) {
        throw CodedException("ERR_NEWLINE", "send() data must not contain a newline", null)
      }
      val peer = peers[peerId] ?: return@Function
      val bytes = (data + "\n").toByteArray(Charsets.UTF_8)
      try {
        peer.writer.execute {
          try {
            peer.write(bytes)
          } catch (_: IOException) {
            close(peer)
          }
        }
      } catch (_: RejectedExecutionException) {
        // The peer closed between the lookup and the write.
      }
    }

    OnDestroy {
      stopHosting()
      stopBrowsing()
      disconnect()
    }
  }

  // region Hosting

  private fun startHosting(displayName: String, promise: Promise) {
    stopHosting()
    val server = try {
      ServerSocket(0)
    } catch (e: IOException) {
      promise.reject("ERR_HOSTING", "Could not open a server socket: ${e.message}", e)
      return
    }
    val listener = object : NsdManager.RegistrationListener {
      override fun onServiceRegistered(info: NsdServiceInfo) {
        takeHostingPromise(this)?.resolve()
      }

      override fun onRegistrationFailed(info: NsdServiceInfo, errorCode: Int) {
        takeHostingPromise(this)?.reject("ERR_HOSTING", "Service registration failed ($errorCode)", null)
        if (synchronized(lock) { registration === this }) {
          stopHosting()
        }
      }

      override fun onServiceUnregistered(info: NsdServiceInfo) {}

      override fun onUnregistrationFailed(info: NsdServiceInfo, errorCode: Int) {}
    }
    synchronized(lock) {
      serverSocket = server
      registration = listener
      hostingPromise = promise
    }
    thread(name = "clockblind-link-accept", isDaemon = true) { acceptLoop(server) }
    val info = NsdServiceInfo().apply {
      serviceName = displayName
      serviceType = SERVICE_TYPE
      port = server.localPort
    }
    try {
      nsd.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener)
    } catch (e: IllegalArgumentException) {
      // For example a display name longer than DNS-SD allows.
      takeHostingPromise(listener)?.reject("ERR_HOSTING", "Could not advertise: ${e.message}", e)
      stopHosting()
      return
    }
    Handler(Looper.getMainLooper()).postDelayed({
      takeHostingPromise(listener)?.let {
        it.reject("ERR_HOSTING", "Could not advertise on the local network. Is Wi-Fi on?", null)
        stopHosting()
      }
    }, REGISTER_TIMEOUT_MS)
  }

  private fun takeHostingPromise(listener: NsdManager.RegistrationListener): Promise? =
    synchronized(lock) {
      if (registration !== listener) return null
      hostingPromise.also { hostingPromise = null }
    }

  private fun stopHosting() {
    val server: ServerSocket?
    val listener: NsdManager.RegistrationListener?
    val pending: Promise?
    synchronized(lock) {
      server = serverSocket
      listener = registration
      pending = hostingPromise
      serverSocket = null
      registration = null
      hostingPromise = null
    }
    listener?.let {
      try {
        nsd.unregisterService(it)
      } catch (_: IllegalArgumentException) {
      }
    }
    try {
      server?.close()
    } catch (_: IOException) {
    }
    pending?.resolve()
    peers.values.filter { it.id != HOST_PEER_ID }.forEach { close(it) }
  }

  private fun acceptLoop(server: ServerSocket) {
    while (true) {
      val socket = try {
        server.accept()
      } catch (_: IOException) {
        return // closed by stopHosting
      }
      synchronized(lock) {
        if (serverSocket === server) {
          startPeer("p${nextPeerNumber.getAndIncrement()}", socket)
        } else {
          socket.close()
        }
      }
    }
  }

  // endregion

  // region Browsing

  private fun startBrowsing(promise: Promise) {
    stopBrowsing()
    for (hostId in hosts.keys) {
      sendEvent("hostLost", mapOf("hostId" to hostId))
    }
    hosts.clear()
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    val multicast = wifi.createMulticastLock("clockblind-link").apply {
      setReferenceCounted(false)
      acquire()
    }
    val listener = object : NsdManager.DiscoveryListener {
      override fun onDiscoveryStarted(serviceType: String) {
        takeBrowsingPromise(this)?.resolve()
      }

      override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
        takeBrowsingPromise(this)?.reject("ERR_BROWSING", "Discovery failed to start ($errorCode)", null)
        if (synchronized(lock) { discovery === this }) {
          stopBrowsing()
        }
      }

      override fun onDiscoveryStopped(serviceType: String) {}

      override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}

      override fun onServiceFound(info: NsdServiceInfo) {
        if (!isCurrentDiscovery(this)) return
        val hostId = info.serviceName
        if (hosts.putIfAbsent(hostId, info) == null) {
          sendEvent("hostFound", mapOf("hostId" to hostId, "name" to unescapeServiceName(hostId)))
        }
      }

      override fun onServiceLost(info: NsdServiceInfo) {
        if (!isCurrentDiscovery(this)) return
        if (hosts.remove(info.serviceName) != null) {
          sendEvent("hostLost", mapOf("hostId" to info.serviceName))
        }
      }
    }
    synchronized(lock) {
      discovery = listener
      browsingPromise = promise
      multicastLock = multicast
    }
    nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
  }

  private fun isCurrentDiscovery(listener: NsdManager.DiscoveryListener) =
    synchronized(lock) { discovery === listener }

  private fun takeBrowsingPromise(listener: NsdManager.DiscoveryListener): Promise? =
    synchronized(lock) {
      if (discovery !== listener) return null
      browsingPromise.also { browsingPromise = null }
    }

  private fun stopBrowsing() {
    val listener: NsdManager.DiscoveryListener?
    val pending: Promise?
    val multicast: WifiManager.MulticastLock?
    synchronized(lock) {
      listener = discovery
      pending = browsingPromise
      multicast = multicastLock
      discovery = null
      browsingPromise = null
      multicastLock = null
    }
    listener?.let {
      try {
        nsd.stopServiceDiscovery(it)
      } catch (_: IllegalArgumentException) {
      }
    }
    if (multicast?.isHeld == true) {
      multicast.release()
    }
    pending?.resolve()
  }

  // endregion

  // region Player connection

  private fun connect(hostId: String, promise: Promise) {
    val info = hosts[hostId]
    if (info == null) {
      promise.reject("ERR_UNKNOWN_HOST", "No host with id $hostId", null)
      return
    }
    disconnect()
    val pending = PendingConnect(promise)
    synchronized(lock) { pendingConnect = pending }
    // One deadline for resolve and socket connect together: NSD can stop
    // calling back, for example when the host vanishes mid-resolve.
    Handler(Looper.getMainLooper()).postDelayed({
      cancelConnect("Timed out connecting to the host", only = pending)
    }, CONNECT_TIMEOUT_MS.toLong())
    val listener = object : NsdManager.ResolveListener {
      override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
        if (takeConnect(pending)) {
          pending.reject("Could not resolve the host ($errorCode)")
        }
      }

      override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
        val address = addressOf(serviceInfo)
        if (address == null) {
          if (takeConnect(pending)) pending.reject("The host has no address")
          return
        }
        thread(name = "clockblind-link-connect", isDaemon = true) {
          openHostConnection(pending, address, serviceInfo.port)
        }
      }
    }
    pending.resolveListener = listener
    try {
      @Suppress("DEPRECATION")
      nsd.resolveService(info, listener)
    } catch (e: IllegalArgumentException) {
      if (takeConnect(pending)) pending.reject("Could not resolve the host: ${e.message}", e)
    }
  }

  private fun openHostConnection(pending: PendingConnect, address: InetAddress, port: Int) {
    val socket = Socket()
    pending.socket = socket
    // Set the socket before this check, so a cancel either sees it or we see the cancel.
    if (synchronized(lock) { pendingConnect !== pending }) {
      closeQuietly(socket)
      return
    }
    try {
      socket.tcpNoDelay = true
      socket.connect(InetSocketAddress(address, port), CONNECT_TIMEOUT_MS)
    } catch (e: IOException) {
      closeQuietly(socket)
      if (takeConnect(pending)) pending.reject("Could not connect to the host: ${e.message}", e)
      return
    }
    synchronized(lock) {
      if (pendingConnect !== pending) {
        closeQuietly(socket)
        return
      }
      pendingConnect = null
      startPeer(HOST_PEER_ID, socket)
    }
    pending.resolve()
  }

  /** Ends [pending] if it is still the current connect. */
  private fun takeConnect(pending: PendingConnect): Boolean =
    synchronized(lock) {
      if (pendingConnect !== pending) return false
      pendingConnect = null
      true
    }

  /**
   * Rejects the connect in progress (only if it is [only], when given), stops
   * its resolve where the platform allows, and closes its half-open socket.
   */
  private fun cancelConnect(reason: String, only: PendingConnect? = null) {
    val pending = synchronized(lock) {
      val current = pendingConnect
      if (current == null || (only != null && current !== only)) return
      pendingConnect = null
      current
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      pending.resolveListener?.let {
        try {
          nsd.stopServiceResolution(it)
        } catch (_: IllegalArgumentException) {
          // Resolve already finished.
        } catch (_: IllegalStateException) {
        }
      }
    }
    pending.socket?.let { closeQuietly(it) }
    pending.reject(reason)
  }

  private fun disconnect() {
    // A connect that is about to finish either sees the cancel under the lock
    // or has already added its peer for us to close.
    cancelConnect("Connect was cancelled")
    peers[HOST_PEER_ID]?.let { close(it) }
  }

  private fun closeQuietly(socket: Socket) {
    try {
      socket.close()
    } catch (_: IOException) {
    }
  }

  @Suppress("DEPRECATION")
  private fun addressOf(info: NsdServiceInfo): InetAddress? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val addresses = info.hostAddresses
      return addresses.firstOrNull { it is Inet4Address } ?: addresses.firstOrNull()
    }
    return info.host
  }

  // endregion

  // region Connections

  private fun startPeer(id: String, socket: Socket) {
    val peer = try {
      socket.tcpNoDelay = true
      Peer(id, socket)
    } catch (_: IOException) {
      try {
        socket.close()
      } catch (_: IOException) {
      }
      return
    }
    peers.put(id, peer)?.let { close(it) }
    sendEvent("peerConnected", mapOf("peerId" to id))
    thread(name = "clockblind-link-$id", isDaemon = true) { readLoop(peer) }
  }

  private fun readLoop(peer: Peer) {
    val chunk = ByteArray(65536)
    val frame = ByteArrayOutputStream()
    try {
      val input = peer.socket.getInputStream()
      while (true) {
        val count = input.read(chunk)
        // Stamp first: this is the moment the bytes came off the socket.
        val receivedAt = linkNow()
        if (count < 0) break
        var start = 0
        for (i in 0 until count) {
          if (chunk[i] == NEWLINE) {
            frame.write(chunk, start, i - start)
            emitFrame(peer, frame.toByteArray(), receivedAt)
            frame.reset()
            start = i + 1
          }
        }
        frame.write(chunk, start, count - start)
        if (frame.size() > MAX_FRAME_BYTES) break
      }
    } catch (_: IOException) {
      // Closed locally or reset by the peer.
    }
    close(peer)
  }

  private fun emitFrame(peer: Peer, bytes: ByteArray, receivedAt: Double) {
    if (bytes.isEmpty() || peer.closed.get()) return
    sendEvent(
      "message",
      mapOf("peerId" to peer.id, "data" to String(bytes, Charsets.UTF_8), "receivedAt" to receivedAt)
    )
  }

  /** Closes a connection once and emits peerDisconnected. */
  private fun close(peer: Peer) {
    if (!peer.closed.compareAndSet(false, true)) return
    peers.remove(peer.id, peer)
    try {
      peer.socket.close()
    } catch (_: IOException) {
    }
    peer.writer.shutdown()
    sendEvent("peerDisconnected", mapOf("peerId" to peer.id))
  }

  // endregion
}

/**
 * NSD can hand back names with DNS-SD escapes, such as `\032` for a space or
 * `\226\128\153` for the apostrophe in "Sam’s iPad". Decode them for display.
 */
private fun unescapeServiceName(name: String): String {
  if (name.indexOf('\\') < 0) return name
  val bytes = ByteArrayOutputStream()
  var i = 0
  while (i < name.length) {
    val digits = name.substring(i + 1, minOf(i + 4, name.length))
    if (name[i] == '\\' && digits.length == 3 && digits.all(Char::isDigit) && digits.toInt() < 256) {
      bytes.write(digits.toInt())
      i += 4
    } else {
      val end = if (Character.isHighSurrogate(name[i]) && i + 1 < name.length) i + 2 else i + 1
      bytes.write(name.substring(i, end).toByteArray(Charsets.UTF_8))
      i = end
    }
  }
  return String(bytes.toByteArray(), Charsets.UTF_8)
}
