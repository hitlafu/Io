import { VoicePeerState } from '../shared/types';

export interface VoiceSignalPayload {
  type: 'offer' | 'answer' | 'candidate';
  sdp?: string;
  candidate?: RTCIceCandidateInit;
}

interface PeerEntry {
  peerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement | null;
  pendingCandidates: RTCIceCandidateInit[];
  makingOffer: boolean;
  ignoreOffer: boolean;
  polite: boolean;
  iceRestarted: boolean;
  analyser?: AnalyserNode;
  analyserData?: Uint8Array<ArrayBuffer>;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export class RoomVoiceClient {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerEntry>();
  private latestPeers: VoicePeerState[] = [];
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localData: Uint8Array<ArrayBuffer> | null = null;
  private speakTimer: number | null = null;
  private localId = '';
  private muted = false;
  private deafened = false;
  private listenOnly = false;
  private active = false;
  private playbackBlocked = false;

  private onSendSignal: (toId: string, signal: VoiceSignalPayload) => void;
  private onSpeakingChange: (speakingIds: Set<string>) => void;
  private onPlaybackBlockedChange?: (blocked: boolean) => void;

  constructor(
    onSendSignal: (toId: string, signal: VoiceSignalPayload) => void,
    onSpeakingChange: (speakingIds: Set<string>) => void,
    onPlaybackBlockedChange?: (blocked: boolean) => void
  ) {
    this.onSendSignal = onSendSignal;
    this.onSpeakingChange = onSpeakingChange;
    this.onPlaybackBlockedChange = onPlaybackBlockedChange;
  }

  public isActive(): boolean {
    return this.active;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isDeafened(): boolean {
    return this.deafened;
  }

  public isListenOnly(): boolean {
    return this.listenOnly;
  }

  public isPlaybackBlocked(): boolean {
    return this.playbackBlocked;
  }

  public async retryPlayback(): Promise<void> {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // ignore resume errors
      }
    }
    let anyBlocked = false;
    for (const entry of this.peers.values()) {
      if (entry.audioEl && !this.deafened) {
        try {
          await entry.audioEl.play();
        } catch {
          anyBlocked = true;
        }
      }
    }
    this.setPlaybackBlocked(anyBlocked);
  }

  private setPlaybackBlocked(blocked: boolean) {
    if (this.playbackBlocked !== blocked) {
      this.playbackBlocked = blocked;
      this.onPlaybackBlockedChange?.(blocked);
    }
  }

  public async start(localPlayerId: string): Promise<{ listenOnly: boolean }> {
    if (this.active) {
      return { listenOnly: this.listenOnly };
    }
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('Live voice chat is not supported in this browser.');
    }

    this.localId = localPlayerId;
    this.listenOnly = false;
    this.setPlaybackBlocked(false);

    let stream: MediaStream | null = null;
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch {
        // Fall back to Listen-Only WebRTC receiver when mic permission is denied or unavailable
        stream = null;
        this.listenOnly = true;
      }
    } else {
      this.listenOnly = true;
    }

    this.localStream = stream;
    this.muted = this.listenOnly;
    this.active = true;

    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        if (stream) {
          const src = this.audioCtx.createMediaStreamSource(stream);
          const analyser = this.audioCtx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          this.localAnalyser = analyser;
          this.localData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        }
      }
    } catch {
      // ignore AudioContext analyser setup errors
    }

    if (this.speakTimer === null) {
      this.speakTimer = window.setInterval(() => this.pollSpeakingLevels(), 180);
    }

    // Immediately connect to anyone already in the room's voice channel
    if (this.latestPeers.length > 0 && this.localId) {
      this.syncPeers(this.latestPeers, this.localId);
    }

    return { listenOnly: this.listenOnly };
  }

  public stop() {
    this.active = false;
    this.muted = false;
    this.listenOnly = false;
    this.setPlaybackBlocked(false);

    if (this.speakTimer !== null) {
      window.clearInterval(this.speakTimer);
      this.speakTimer = null;
    }

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.localAnalyser = null;
    this.localData = null;
    this.onSpeakingChange(new Set());
  }

  public setMuted(nextMuted: boolean) {
    if (this.listenOnly) {
      this.muted = true;
      return;
    }
    this.muted = nextMuted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
  }

  public setDeafened(nextDeafened: boolean) {
    this.deafened = nextDeafened;
    for (const entry of this.peers.values()) {
      if (entry.audioEl) {
        entry.audioEl.muted = nextDeafened;
        if (!nextDeafened) {
          entry.audioEl.play().catch(() => this.setPlaybackBlocked(true));
        }
      }
    }
  }

  public syncPeers(peerStates: VoicePeerState[], localPlayerId: string) {
    this.latestPeers = peerStates;
    if (localPlayerId) {
      this.localId = localPlayerId;
    }
    if (!this.active || !this.localId) return;

    const activeIds = new Set(
      peerStates.map((p) => p.playerId).filter((id) => id && id !== this.localId)
    );

    for (const existingId of Array.from(this.peers.keys())) {
      if (!activeIds.has(existingId)) {
        this.closePeer(existingId);
      }
    }

    for (const peerId of activeIds) {
      if (!this.peers.has(peerId)) {
        const shouldInitiate = this.localId < peerId;
        this.createPeer(peerId, shouldInitiate);
      }
    }
  }

  public async handleSignal(fromId: string, signal: VoiceSignalPayload) {
    if (!this.active || !fromId || fromId === this.localId) return;

    let entry = this.peers.get(fromId);
    if (!entry) {
      entry = this.createPeer(fromId, false);
    }

    const pc = entry.pc;
    try {
      if (signal.type === 'offer' && typeof signal.sdp === 'string') {
        const offerCollision = entry.makingOffer || pc.signalingState !== 'stable';
        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) {
          return;
        }
        await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        await this.flushCandidates(entry);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription?.sdp) {
          this.onSendSignal(fromId, { type: 'answer', sdp: pc.localDescription.sdp });
        }
      } else if (signal.type === 'answer' && typeof signal.sdp === 'string') {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
          await this.flushCandidates(entry);
        }
      } else if (signal.type === 'candidate' && signal.candidate) {
        if (entry.ignoreOffer) return;
        if (pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } else {
          entry.pendingCandidates.push(signal.candidate);
        }
      }
    } catch {
      // ignore transient WebRTC negotiation mismatch
    }
  }

  private async flushCandidates(entry: PeerEntry) {
    while (entry.pendingCandidates.length > 0) {
      const cand = entry.pendingCandidates.shift();
      if (!cand) continue;
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore invalid ICE candidate
      }
    }
  }

  private createPeer(peerId: string, initiateOffer: boolean): PeerEntry {
    const pc = new RTCPeerConnection({
      iceServers: ICE_SERVERS,
      iceCandidatePoolSize: 2,
    });
    const entry: PeerEntry = {
      peerId,
      pc,
      audioEl: null,
      pendingCandidates: [],
      makingOffer: false,
      ignoreOffer: false,
      polite: this.localId < peerId,
      iceRestarted: false,
    };
    this.peers.set(peerId, entry);

    if (this.localStream && this.localStream.getAudioTracks().length > 0) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      // Listen-Only receiver transceiver
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      } catch {
        // fallback for older engines
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.onSendSignal(peerId, {
          type: 'candidate',
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] ?? new MediaStream([ev.track]);

      if (!entry.audioEl && typeof document !== 'undefined') {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.volume = 1;
        audio.muted = this.deafened;
        audio.srcObject = stream;
        audio.style.display = 'none';
        document.body.appendChild(audio);
        audio
          .play()
          .then(() => {
            this.setPlaybackBlocked(false);
          })
          .catch(() => {
            this.setPlaybackBlocked(true);
          });
        entry.audioEl = audio;
      } else if (entry.audioEl) {
        entry.audioEl.srcObject = stream;
        if (!this.deafened) {
          entry.audioEl.play().catch(() => this.setPlaybackBlocked(true));
        }
      }

      if (this.audioCtx && !entry.analyser) {
        try {
          if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
          }
          const src = this.audioCtx.createMediaStreamSource(stream);
          const analyser = this.audioCtx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          entry.analyser = analyser;
          entry.analyserData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        } catch {
          // ignore analyser failure
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        if (!entry.iceRestarted && entry.polite) {
          entry.iceRestarted = true;
          this.sendOffer(entry, true);
        }
      } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        entry.iceRestarted = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    if (initiateOffer) {
      this.sendOffer(entry, false);
    }

    return entry;
  }

  private async sendOffer(entry: PeerEntry, iceRestart: boolean) {
    const pc = entry.pc;
    try {
      entry.makingOffer = true;
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        iceRestart,
      });
      if (pc.signalingState !== 'stable' && !iceRestart) return;
      await pc.setLocalDescription(offer);
      if (pc.localDescription?.sdp) {
        this.onSendSignal(entry.peerId, { type: 'offer', sdp: pc.localDescription.sdp });
      }
    } catch {
      // ignore transient offer error
    } finally {
      entry.makingOffer = false;
    }
  }

  private closePeer(peerId: string) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.peers.delete(peerId);
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    if (entry.audioEl) {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    }
  }

  private pollSpeakingLevels() {
    const speaking = new Set<string>();

    if (!this.muted && this.localAnalyser && this.localData && this.localId) {
      this.localAnalyser.getByteFrequencyData(this.localData);
      let sum = 0;
      for (let i = 0; i < this.localData.length; i++) sum += this.localData[i];
      if (sum / this.localData.length > 15) {
        speaking.add(this.localId);
      }
    }

    for (const [peerId, entry] of this.peers.entries()) {
      if (entry.analyser && entry.analyserData) {
        entry.analyser.getByteFrequencyData(entry.analyserData);
        let sum = 0;
        for (let i = 0; i < entry.analyserData.length; i++) sum += entry.analyserData[i];
        if (sum / entry.analyserData.length > 15) {
          speaking.add(peerId);
        }
      }
    }

    this.onSpeakingChange(speaking);
  }
}
