// ====== Einstellungen ======
// STUN-Server hilft beim Verbindungsaufbau übers Internet.
// Für zuverlässige Verbindungen hinter strengen Routern/Firewalls
// solltest du hier zusätzlich einen TURN-Server eintragen (siehe README).
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
];

let socket;
let localStream;
let screenStream = null;
let myName = '';
let currentRoom = '';
const peers = new Map(); // id -> { pc, name }

const joinScreen = document.getElementById('join-screen');
const appScreen = document.getElementById('app-screen');
const videoGrid = document.getElementById('video-grid');
const chatMessages = document.getElementById('chat-messages');
const roomLabel = document.getElementById('room-label');

document.getElementById('join-btn').addEventListener('click', joinRoom);
document.getElementById('chat-form').addEventListener('submit', sendChatMessage);
document.getElementById('toggle-mic').addEventListener('click', toggleMic);
document.getElementById('toggle-cam').addEventListener('click', toggleCam);
document.getElementById('toggle-screen').addEventListener('click', toggleScreenShare);
document.getElementById('leave-btn').addEventListener('click', () => location.reload());

// Versucht erst Kamera+Mikrofon, dann nur Mikrofon, dann gar nichts (nur Chat).
// So stürzt der Beitritt nicht ab, wenn z. B. keine Kamera vorhanden ist.
async function getBestAvailableStream() {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  } catch (err) {
    console.warn('Kein Zugriff auf Kamera+Mikrofon:', err.message);
  }
  try {
    const audioOnly = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
    addSystemNoticeOnce('Keine Kamera gefunden – du bist nur mit Audio dabei.');
    return audioOnly;
  } catch (err) {
    console.warn('Kein Zugriff auf Mikrofon:', err.message);
  }
  addSystemNoticeOnce('Keine Kamera/Mikrofon gefunden – du bist nur im Chat dabei, kannst aber andere sehen/hören.');
  return new MediaStream(); // leerer Stream: kein Video, kein Audio, aber gültiges Objekt
}

// Zeigt einen Hinweis im Chat, sobald das Chat-Fenster existiert (auch wenn noch nicht sichtbar)
function addSystemNoticeOnce(text) {
  setTimeout(() => addSystemMessage(text), 300);
}

async function joinRoom() {
  const nameInput = document.getElementById('name-input').value.trim();
  const roomInput = document.getElementById('room-input').value.trim();
  if (!nameInput || !roomInput) {
    alert('Bitte Namen und Raumnamen eingeben.');
    return;
  }
  myName = nameInput;
  currentRoom = roomInput;

  localStream = await getBestAvailableStream();

  addVideoTile('local', 'Du', localStream, true);

  joinScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  roomLabel.textContent = 'Raum: ' + currentRoom;

  socket = io();
  registerSocketEvents();
  socket.emit('join-room', { room: currentRoom, name: myName });
}

function registerSocketEvents() {
  // Wir sind neu im Raum -> wir rufen alle existierenden Nutzer an
  socket.on('existing-users', async (users) => {
    for (const user of users) {
      await callUser(user.id, user.name);
    }
  });

  // Jemand Neues ist beigetreten -> wir warten auf dessen Anruf (Angebot)
  socket.on('user-joined', ({ id, name }) => {
    peers.set(id, { pc: null, name });
    addSystemMessage(name + ' ist dem Raum beigetreten.');
  });

  socket.on('signal', async ({ from, data }) => {
    let peer = peers.get(from);
    if (data.type === 'offer') {
      const pc = createPeerConnection(from, peer ? peer.name : 'Unbekannt');
      peer = peers.get(from);
      await pc.setRemoteDescription(new RTCSessionDescription(data));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('signal', { targetId: from, data: pc.localDescription });
    } else if (data.type === 'answer') {
      if (peer && peer.pc) await peer.pc.setRemoteDescription(new RTCSessionDescription(data));
    } else if (data.candidate) {
      if (peer && peer.pc) {
        try { await peer.pc.addIceCandidate(new RTCIceCandidate(data)); } catch (e) { /* ignorieren */ }
      }
    }
  });

  socket.on('user-left', ({ id }) => {
    const peer = peers.get(id);
    if (peer) {
      if (peer.pc) peer.pc.close();
      addSystemMessage((peer.name || 'Jemand') + ' hat den Raum verlassen.');
      peers.delete(id);
    }
    removeVideoTile(id);
  });

  socket.on('chat-message', ({ from, message }) => {
    addChatMessage(from, message);
  });
}

async function callUser(id, name) {
  const pc = createPeerConnection(id, name);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  socket.emit('signal', { targetId: id, data: pc.localDescription });
}

function createPeerConnection(id, name) {
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  peers.set(id, { pc, name });

  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('signal', { targetId: id, data: event.candidate });
    }
  };

  pc.ontrack = (event) => {
    addVideoTile(id, name, event.streams[0], false);
  };

  pc.onconnectionstatechange = () => {
    if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
      removeVideoTile(id);
    }
  };

  return pc;
}

// ====== Video-Kacheln ======
function addVideoTile(id, label, stream, isLocal) {
  let tile = document.getElementById('tile-' + id);
  if (!tile) {
    tile = document.createElement('div');
    tile.className = 'video-tile';
    tile.id = 'tile-' + id;

    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    if (isLocal) video.muted = true;

    const labelEl = document.createElement('div');
    labelEl.className = 'label';
    labelEl.textContent = label;

    tile.appendChild(video);
    tile.appendChild(labelEl);
    videoGrid.appendChild(tile);
  }
  const video = tile.querySelector('video');
  video.srcObject = stream;
}

function removeVideoTile(id) {
  const tile = document.getElementById('tile-' + id);
  if (tile) tile.remove();
}

// ====== Chat ======
function sendChatMessage(e) {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const message = input.value.trim();
  if (!message) return;
  socket.emit('chat-message', { room: currentRoom, message });
  input.value = '';
}

function addChatMessage(from, message) {
  const el = document.createElement('div');
  el.className = 'chat-msg';
  el.innerHTML = `<span class="who">${escapeHtml(from)}:</span><span class="txt">${escapeHtml(message)}</span>`;
  chatMessages.appendChild(el);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addSystemMessage(text) {
  const el = document.createElement('div');
  el.className = 'chat-msg sys';
  el.textContent = text;
  chatMessages.appendChild(el);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ====== Mikrofon / Kamera ======
function toggleMic() {
  const track = localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  document.getElementById('toggle-mic').classList.toggle('active', !track.enabled);
}

function toggleCam() {
  const track = localStream.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  document.getElementById('toggle-cam').classList.toggle('active', !track.enabled);
}

// ====== Bildschirmfreigabe ======
async function toggleScreenShare() {
  const btn = document.getElementById('toggle-screen');

  if (!screenStream) {
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    } catch (err) {
      return; // Nutzer hat abgebrochen
    }
    const screenTrack = screenStream.getVideoTracks()[0];

    // Bei allen Verbindungen die Kamera-Spur durch den Bildschirm ersetzen
    for (const { pc } of peers.values()) {
      if (!pc) continue;
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender) sender.replaceTrack(screenTrack);
    }
    // Eigene Vorschau aktualisieren
    document.querySelector('#tile-local video').srcObject = screenStream;
    btn.classList.add('active');

    screenTrack.onended = stopScreenShare;
  } else {
    stopScreenShare();
  }
}

function stopScreenShare() {
  if (!screenStream) return;
  screenStream.getTracks().forEach((t) => t.stop());
  screenStream = null;

  const camTrack = localStream.getVideoTracks()[0];
  for (const { pc } of peers.values()) {
    if (!pc) continue;
    const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (sender && camTrack) sender.replaceTrack(camTrack);
  }
  document.querySelector('#tile-local video').srcObject = localStream;
  document.getElementById('toggle-screen').classList.remove('active');
}
