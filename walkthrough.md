# Security Summary

**Reviewed Files**: 9
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unbounded WebSocket Payloads & Packet Floods | `server.ts` | 565, 625 | WebSocket connections had no packet size ceiling or per-socket message rate cap, allowing memory exhaustion or tick flooding. | High | Fixed | Configured `maxPayload: 32 * 1024`, capped active sockets per IP (`MAX_WS_PER_IP = 16`), added an 80 msg/s flood guard, and terminated stale idle sockets. |
| Cross-Room Voice Signaling & Unchecked SDP/ICE Payloads | `server.ts` | 190, 953 | WebRTC peer signals (`offer`, `answer`, `candidate`) require strict peer confinement and schema/size validation before relaying. | High | Fixed | Confined `voice_signal` exclusively to active voice participants inside the sender's current room (`room.voicePeers.has(...)`) and validated SDP/ICE fields within a 16 KB ceiling via `sanitizeVoiceSignal`. |
| Unthrottled Room Creation & Room Exhaustion | `server.ts` | 29, 463, 646 | Repeated HTTP or WebSocket room creation could exhaust server memory and degrade multiplayer rooms. | Medium | Fixed | Added `MAX_TOTAL_ROOMS = 250`, per-IP sliding-window rate limits on `POST /api/rooms` and WS `create_room`, plus idle empty room cleanup. |
| Missing Leaderboard Submission Rate Limiting & Score Bounds | `server.ts` | 423, 520 | `/api/leaderboard` allowed rapid repeated posts, oversized JSON bodies, and inflated score submissions. | Medium | Fixed | Enforced `express.json({ limit: '16kb' })`, added a per-IP rate limit (12/min), and bounded accepted values (`0 < score <= 500_000`, `0 <= territoryPct <= 100`, `0 <= kills <= 500`). |
| Mid-Match Profile Mutation & Room Code Input Handling | `server.ts` | 141, 821 | Unvalidated room codes or mid-match `update_player` messages could tamper with active player metadata or bypass format checks. | Medium | Fixed | Enforced alphanumeric regex validation (`^[A-Z0-9]{4,8}$`) on `sanitizeRoomCode` and URL `?room=` parameters, and blocked `update_player` updates while a room's status is `'playing'`. |
| Unvalidated Local Storage Preferences & Profile | `src/game/settings.ts` | 30, 74 | Stored JSON from `localStorage` was trusted without clamping numeric values, validating allowlists, or stripping control characters. | Low | Fixed | Added `cleanDisplayText` control-character stripping, finite bounds clamping on `volume`, and strict allowlist checks against `COUNTRIES` and `SKINS`. |
| Missing HTTP Security Headers | `server.ts` | 421, 426 | Express default `X-Powered-By` header was exposed and browser hardening headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`) were absent. | Low | Fixed | Disabled `x-powered-by` and applied `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, and `Permissions-Policy` scoped so only `microphone=(self)` is permitted. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependency Vulnerability Audit | `bun.lock` | `bun audit` checked all 262 packages and reported zero known vulnerabilities. |
| Safe Text Rendering & Chat Sanitization | `server.ts`, `src/components/CommsWidget.tsx` | All player names and chat messages strip control/bidi-override characters, enforce a 160-character cap with burst throttling (5 messages per 4s), and render exclusively through React text nodes without HTML injection. |
| Host-Only Room Controls | `server.ts` | `update_room_settings`, `start_match`, and `return_to_lobby` verify `room.hostId === client.id` on the server before applying changes. |
| Private Room Player Isolation | `server.ts` | Private rooms default to `botCount: 0` (real players only) and omit private rooms from `GET /api/rooms` and `quick_match`. |
| Secrets & Environment Variables | `.env.example` | No API keys or private credentials exist in client source or configuration files. |

## PoC Verification

### Cross-Room WebRTC Signaling & Spoofed Chat Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Room Signaling Relay & Unchecked Text Control Sequences |
| Impact | High |
| Affected File | `server.ts:153`, `server.ts:190`, `server.ts:953` |
| Test Scenario | A connected WebSocket player in Room A sends a `voice_signal` targeting a `toId` belonging to Room B alongside a crafted payload > 16 KB or bidi/control characters (`\u202E<script>`). |

#### How It Was Fixed
Server-side handlers enforce room membership and voice-channel membership on both sender and recipient before forwarding WebRTC offers, answers, or ICE candidates, while strictly validating signal fields and stripping control/override characters from chat text.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious payload arrives at `ws.on('message')` (`server.ts:621`) | Passes `maxPayload` (32 KB) and 80 msg/s flood check |
| 2 | Reaches `case 'voice_signal'` (`server.ts:953`) | Looks up `const target = room.clients.get(msg.toId)` (`server.ts:958`) inside the sender's own room |
| 3 | Checks `if (!target \|\| target.id === client.id \|\| !room.voicePeers.has(target.id)) return;` (`server.ts:959`) | Recipient in Room B is absent from Room A's map -> **Dropped Immediately** |
| 4 | Even for a valid peer in the same room, `sanitizeVoiceSignal(msg.signal)` (`server.ts:190, 961`) validates type, length (`<= 16 KB`), and candidate properties | Oversized or malformed payloads return `null` -> **Handled Safely** |
| 5 | Chat text enters `case 'chat_message'` (`server.ts:882`) -> `sanitizeChatText` (`server.ts:153`) strips `\u0000-\u001F`, `\u007F-\u009F`, `\u202A-\u202E` and caps length at 160 | React renders plain text safely -> **No Script Execution** |

#### Conclusion
**Fix Verified** - Voice signaling cannot cross room boundaries or carry unvalidated blobs, and chat messages cannot inject control sequences or markup.

### Unbounded Room Creation & Leaderboard Score Tampering
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Rate Limiting & Unbounded Numeric Inputs |
| Impact | Medium |
| Affected File | `server.ts:463`, `server.ts:520` |
| Test Scenario | Automated client submits `{ score: 999999999, territoryPct: 250 }` to `POST /api/leaderboard` and bursts 20 rapid requests to `POST /api/rooms`. |

#### How It Was Fixed
Added sliding-window per-IP rate limiting (`12 requests / 60s`), `16kb` JSON request body limits, total room count capping (`250`), and finite range checks on numeric leaderboard fields.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `express.json({ limit: '16kb' })` (`server.ts:423`) | Requests over 16 KB are rejected before route execution |
| 2 | Score submission enters `app.post('/api/leaderboard')` (`server.ts:519`) | Checks `checkRateLimit(\`http_lb_${ip}\`, 12, 60_000)` (`server.ts:521`) |
| 3 | Reaches bounds validation (`server.ts:531-541`) | Rejects `score > 500_000` and `territoryPct > 100` with HTTP `400` -> **Rejected** |
| 4 | Room creation burst reaches `app.post('/api/rooms')` (`server.ts:463`) | After 12 rooms in 60s, `checkRateLimit` returns `false` -> HTTP `429` **Blocked** |

#### Conclusion
**Fix Verified** - Automated score inflation and rapid room-flood bursts are rejected at the HTTP validation boundary.
