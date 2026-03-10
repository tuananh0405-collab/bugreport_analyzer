# 🔍 Findings

> Research, discoveries, and constraints are recorded here.

---

## 2026-03-09 — Log Parsing Research

### Logcat Line Format
Standard Android logcat format (threadtime):
```
MM-DD HH:MM:SS.mmm  PID  TID PRIORITY TAG: MESSAGE
```
Regex pattern:
```
^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEFS])\s+(.+?):\s+(.*)$
```

### Key Detection Patterns

| Pattern | Regex / Keyword | Category |
|---|---|---|
| Fatal crash | `FATAL EXCEPTION` | crash |
| Java exception | `java.lang.\w+Exception` | crash |
| ANR | `am_anr`, `ANR in`, `Input dispatching timed out` | anr |
| Permission denial | `Permission Denial`, `SecurityException` | permission |
| Binder failure | `DeadObjectException`, `TransactionTooLargeException` | binder |
| Audio focus | `AUDIOFOCUS_LOSS`, `requestAudioFocus` | audio_focus |
| Service failure | `Unable to start service`, `bindService failed` | service |
| System watchdog | `Watchdog`, `lowmemorykiller` | system |

### AAOS-Specific Patterns
- VHAL errors: `VHAL`, `VehicleHal`, `car service`
- CarWatchdog: `CarWatchdog`, `car watchdog`
- Car audio: `CarAudioService`, `AudioFocus`
- Car service: `CarService`, `ICarImpl`

### Technology Decision
- **Frontend:** Vanilla HTML/CSS/JS (no framework needed for MVP)
- **Parsing:** Pure JavaScript regex-based in-browser parsing
- **Backend:** None for MVP — all processing happens client-side
- **Export:** DOM-to-Markdown, JSON.stringify, native Blob download
- **Large files:** Web Workers for background parsing, chunked processing

### Libraries Considered
- `adbkit-logcat` — Node.js logcat parser; useful patterns but adds Node dependency. Decision: extract regex patterns, implement ourselves in vanilla JS.
- No external dependencies needed for MVP.
