import { VoicePeerState } from '../shared/types';

export interface VoiceSignalPayload {
  type: 'offer' | 'answer' | 'candidate';
  sdp?: string;
  candidate?: RTCIceCandidateInit;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement | null;
  pendingCandidates: RTCIceCandidateInit[];
  analyser?: AnalyserNode;
  analyserData?: Uint8Array<ArrayBuffer>;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class RoomVoiceClient {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerEntry>();
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localData: Uint8Array<ArrayBuffer> | null = null;
  private speakTimer: number | null = null;
  private localId = '';
  private muted = false;
  private deafened = false;
  private active = false;

  private onSendSignal: (toId: string, signal: VoiceSignalPayload) => void;
  private onSpeakingChange: (speakingIds: Set<string>) => void;

  constructor(
    onSendSignal: (toId: string, signal: VoiceSignalPayload) => void,
    onSpeakingChange: (speakingIds: Set<string>) => void
  ) {
    this.onSendSignal = onSendSignal;
    this.onSpeakingChange = onSpeakingChange;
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

  public async start(localPlayerId: string): Promise<void> {
    if (this.active) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof RTCPeerConnection === 'undefined'
    ) {
      throw new Error('Voice chat is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    this.localId = localPlayerId;
    this.localStream = stream;
    this.muted = false;
    this.active = true;

    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
        const src = this.audioCtx.createMediaStreamSource(stream);
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        this.localAnalyser = analyser;
        this.localData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
    } catch {
      // ignore AudioContext analyser setup errors
    }

    if (this.speakTimer === null) {
      this.speakTimer = window.setInterval(() => this.pollSpeakingLevels(), 180);
    }
  }

  public stop() {
    this.active = false;
    this.muted = false;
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
      }
    }
  }

  public syncPeers(peerStates: VoicePeerState[], localPlayerId: string) {
    this.localId = localPlayerId;
    if (!this.active) return;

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
        if (pc.remoteDescription) {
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
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const entry: PeerEntry = {
      pc,
      audioEl: null,
      pendingCandidates: [],
    };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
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
      const stream = ev.streams[0];
      if (!stream) return;

      if (!entry.audioEl && typeof document !== 'undefined') {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.muted = this.deafened;
        audio.srcObject = stream;
        audio.style.display = 'none';
        document.body.appendChild(audio);
        audio.play().catch(() => {});
        entry.audioEl = audio;
      } else if (entry.audioEl) {
        entry.audioEl.srcObject = stream;
      }

      if (this.audioCtx && !entry.analyser) {
        try {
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

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    if (initiateOffer) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          if (pc.localDescription?.sdp) {
            this.onSendSignal(peerId, { type: 'offer', sdp: pc.localDescription.sdp });
          }
        })
        .catch(() => {});
    }

    return entry;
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
      if (sum / this.localData.length > 18) {
        speaking.add(this.localId);
      }
    }

    for (const [peerId, entry] of this.peers.entries()) {
      if (entry.analyser && entry.analyserData) {
        entry.analyser.getByteFrequencyData(entry.analyserData);
        let sum = 0;
        for (let i = 0; i < entry.analyserData.length; i++) sum += entry.analyserData[i];
        if (sum / entry.analyserData.length > 18) {
          speaking.add(peerId);
        }
      }
    }

    this.onSpeakingChange(speaking);
  }
}
