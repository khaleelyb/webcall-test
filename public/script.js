const socket = io();

const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const roomIdInput = document.getElementById('roomIdInput');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const toggleAudioBtn = document.getElementById('toggleAudioBtn');
const toggleVideoBtn = document.getElementById('toggleVideoBtn');
const callContainer = document.getElementById('callContainer');
const roomContainer = document.querySelector('.room-container');

let localStream;
let peerConnection;
let roomId;
let otherUser;

const servers = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
    ],
};

const mediaConstraints = {
    video: true,
    audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
    },
};

joinRoomBtn.onclick = async () => {
    roomId = roomIdInput.value.trim();
    if (!roomId) {
        alert('Please enter a Room ID');
        return;
    }

    try {
        localStream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
        localVideo.srcObject = localStream;
        roomContainer.style.display = 'none';
        callContainer.style.display = 'flex';
        socket.emit('join-room', roomId);
    } catch (error) {
        console.error('Error accessing media devices.', error);
        alert('Could not access camera/microphone. Please check permissions.');
    }
};

const createPeerConnection = () => {
    peerConnection = new RTCPeerConnection(servers);

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', { target: otherUser, candidate: event.candidate });
        }
    };

    peerConnection.ontrack = (event) => {
        remoteVideo.srcObject = event.streams[0];
    };

    localStream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, localStream);
    });
};

socket.on('other-user', (userId) => {
    otherUser = userId;
    createPeerConnection();
    peerConnection.createOffer()
        .then(offer => peerConnection.setLocalDescription(offer))
        .then(() => {
            socket.emit('offer', { target: otherUser, caller: socket.id, sdp: peerConnection.localDescription });
        });
});

socket.on('user-joined', (userId) => {
    otherUser = userId;
    createPeerConnection();
});

socket.on('offer', (payload) => {
    peerConnection.setRemoteDescription(new RTCSessionDescription(payload.sdp))
        .then(() => peerConnection.createAnswer())
        .then(answer => peerConnection.setLocalDescription(answer))
        .then(() => {
            socket.emit('answer', { target: payload.caller, callee: socket.id, sdp: peerConnection.localDescription });
        });
});

socket.on('answer', (payload) => {
    peerConnection.setRemoteDescription(new RTCSessionDescription(payload.sdp));
});

socket.on('ice-candidate', (payload) => {
    peerConnection.addIceCandidate(new RTCIceCandidate(payload.candidate));
});

socket.on('room-full', () => {
    alert('Room is full. Please try a different Room ID.');
    if (localStream) localStream.getTracks().forEach(track => track.stop());
    roomContainer.style.display = 'flex';
    callContainer.style.display = 'none';
});

socket.on('user-left', () => {
    remoteVideo.srcObject = null;
    otherUser = null;
    if (peerConnection) {
        peerConnection.close();
    }
    // Optional: Re-create peer connection if you want to allow a new user to join
    // createPeerConnection();
});

toggleAudioBtn.onclick = () => {
    const audioTrack = localStream.getAudioTracks()[0];
    audioTrack.enabled = !audioTrack.enabled;
    toggleAudioBtn.textContent = audioTrack.enabled ? 'Mute' : 'Unmute';
};

toggleVideoBtn.onclick = () => {
    const videoTrack = localStream.getVideoTracks()[0];
    videoTrack.enabled = !videoTrack.enabled;
    toggleVideoBtn.textContent = videoTrack.enabled ? 'Stop Video' : 'Start Video';
};

window.onbeforeunload = () => {
    socket.disconnect();
};