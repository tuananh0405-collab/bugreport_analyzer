# 📜 Project Constitution — `gemini.md`

> This file is **law**. It defines schemas, behavioral rules, and architectural invariants.
> Only update this file when a schema changes, a rule is added, or architecture is modified.

---

## Data Schema

> **Status:** ✅ Defined — MVP shapes confirmed.

### Input Schema

The system receives a single uploaded log file from the user.

```json
{
  "uploadedFile": {
    "fileName": "logcat.txt",
    "fileSize": 524288,
    "fileType": "text/plain",
    "rawContent": "03-09 10:15:32.456  1234  5678 E AndroidRuntime: FATAL EXCEPTION: main\n..."
  }
}
```

### Parsed Log Entry Schema

Each line of the log file is parsed into a structured entry.

```json
{
  "lineNumber": 42,
  "timestamp": "03-09 10:15:32.456",
  "pid": 1234,
  "tid": 5678,
  "priority": "E",
  "tag": "AndroidRuntime",
  "message": "FATAL EXCEPTION: main",
  "raw": "03-09 10:15:32.456  1234  5678 E AndroidRuntime: FATAL EXCEPTION: main"
}
```

### Detected Issue Schema

Issues are detected by matching parsed entries against known patterns.

```json
{
  "id": "issue-001",
  "category": "crash",
  "severity": "critical",
  "title": "FATAL EXCEPTION in main thread",
  "description": "java.lang.NullPointerException at com.example.app.MainActivity.onCreate",
  "confidence": "high",
  "possibleCause": "Null reference accessed in onCreate — likely an uninitialized view or missing Intent extra.",
  "relatedLines": [42, 43, 44, 45, 46],
  "firstTimestamp": "03-09 10:15:32.456",
  "lastTimestamp": "03-09 10:15:32.460",
  "occurrences": 1
}
```

### Output Schema (Triage Report)

The complete output delivered to the dashboard and used for export.

```json
{
  "report": {
    "fileName": "logcat.txt",
    "uploadedAt": "2026-03-09T16:50:00+07:00",
    "totalLines": 12450,
    "parsedLines": 12100,
    "unparsedLines": 350,
    "parseRate": 0.972,
    "issues": [
      {
        "id": "issue-001",
        "category": "crash",
        "severity": "critical",
        "title": "...",
        "description": "...",
        "confidence": "high",
        "possibleCause": "...",
        "relatedLines": [],
        "firstTimestamp": "...",
        "lastTimestamp": "...",
        "occurrences": 1
      }
    ],
    "summary": {
      "totalIssues": 5,
      "bySeverity": { "critical": 1, "high": 2, "medium": 1, "low": 1 },
      "byCategory": { "crash": 1, "anr": 1, "permission": 1, "binder": 1, "service": 1 },
      "narrative": "1 critical crash detected (NullPointerException in MainActivity). 1 ANR observed in SystemUI. 3 lower-severity issues including a missing permission and binder transaction failures."
    }
  }
}
```

---

## Issue Categories

| Category | Detection Pattern | Typical Severity |
|---|---|---|
| `crash` | `FATAL EXCEPTION`, `java.lang.*Exception`, `Process: ... PID:` | Critical / High |
| `anr` | `am_anr`, `ANR in`, `Input dispatching timed out` | Critical / High |
| `permission` | `Permission Denial`, `SecurityException`, `requires .* permission` | Medium / High |
| `binder` | `Binder transaction failed`, `DeadObjectException`, `TransactionTooLargeException` | Medium / High |
| `audio_focus` | `AudioFocus`, `AUDIOFOCUS_LOSS`, `requestAudioFocus failed` | Medium |
| `service` | `Unable to start service`, `Service not registered`, `bindService failed` | Medium / High |
| `system` | `Watchdog`, `System server crash`, `lowmemorykiller` | Critical |
| `uncategorized` | Any error-level log not matching above patterns | Low |

## Severity Classification Rules

| Severity | Criteria |
|---|---|
| **Critical** | System crash, process death, ANR, watchdog kill |
| **High** | Uncaught exception, security denial, dead binder |
| **Medium** | Service failure, audio focus conflict, repeated warnings |
| **Low** | Isolated warnings, non-fatal deprecation, info-level anomalies |

---

## Behavioral Rules

1. **Reliability over speed** — deterministic logic only; no probabilistic guesses for business rules.
2. **Data-First** — no coding until the payload shape is confirmed.
3. **Self-Annealing** — on error: Analyze → Patch → Test → Update Architecture.
4. **Intermediates are local** (`.tmp/`), **Payloads are global** (cloud destination).
5. **Never invent root causes** — separate observed issue, possible cause, and confidence level.
6. **Preserve timestamps** — always retain original log timestamps in output.
7. **Group related errors** — but never merge unrelated issues.
8. **No silent failures** — always surface parsing errors or unsupported format warnings.
9. **No file mutation** — never overwrite or modify the uploaded log file.
10. **Deterministic only** — no AI/LLM calls unless explicitly enabled by user.

---

## Architectural Invariants

| Layer | Location | Purpose |
|-------|----------|---------|
| 1 — Architecture | `architecture/` | SOPs in Markdown |
| 2 — Navigation | (Agent reasoning) | Routes data between SOPs & Tools |
| 3 — Tools | `tools/` | Deterministic Python scripts |

---

## Maintenance Log

| Date | Entry |
|------|-------|
| 2026-03-09 | Initial schema defined. Categories and severity rules established. |
| 2026-03-09 | MVP complete. Vite + vanilla JS dashboard. 14-rule detector, 8 categories, 4 severity levels. |
| 2026-03-10 | Bugreport parser enhancement: section splitter (10 groups), section picker UI, debug flow assistant (9 flows), 26 detector patterns. |
