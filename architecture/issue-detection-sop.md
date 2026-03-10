# SOP: Issue Detection

## Purpose
Scan parsed log entries for known error patterns and produce structured issue objects.

## Pattern Registry

Each pattern rule has:
```json
{
  "category": "crash",
  "severity": "critical",
  "confidence": "high",
  "title": "FATAL EXCEPTION in {tag}",
  "patterns": ["FATAL EXCEPTION"],
  "grouping": "stack-trace"
}
```

### Detection Rules

| # | Category | Patterns (any match) | Severity | Confidence | Grouping |
|---|---|---|---|---|---|
| 1 | `crash` | `FATAL EXCEPTION` | critical | high | stack-trace |
| 2 | `crash` | `java.lang.\w+Exception`, `Process:.*PID:` | high | high | stack-trace |
| 3 | `anr` | `am_anr`, `ANR in` | critical | high | timestamp-window |
| 4 | `anr` | `Input dispatching timed out` | high | high | single |
| 5 | `permission` | `Permission Denial`, `SecurityException` | high | high | single |
| 6 | `permission` | `requires.*permission` | medium | medium | single |
| 7 | `binder` | `DeadObjectException`, `TransactionTooLargeException` | high | high | single |
| 8 | `binder` | `Binder transaction failed` | medium | medium | single |
| 9 | `audio_focus` | `AUDIOFOCUS_LOSS`, `requestAudioFocus failed` | medium | medium | single |
| 10 | `audio_focus` | `AudioFocus.*denied` | medium | low | single |
| 11 | `service` | `Unable to start service`, `Service not registered` | medium | high | single |
| 12 | `service` | `bindService failed` | medium | medium | single |
| 13 | `system` | `Watchdog.*killing`, `lowmemorykiller` | critical | high | single |
| 14 | `system` | `System server crash` | critical | high | stack-trace |

## Grouping Strategies

### `stack-trace`
When a trigger line is found (e.g. `FATAL EXCEPTION`), collect all subsequent lines until:
- A blank line, OR
- A new logcat entry with a different PID/TID, OR
- More than 50 continuation lines (cap)

All collected lines become `relatedLines` for the issue.

### `timestamp-window`
Group entries with the same pattern within a 2-second window into a single issue.
Count as `occurrences`.

### `single`
Each matching line is its own issue. If the exact same message repeats, increment `occurrences` and update `lastTimestamp`.

## ID Assignment
Issues are assigned IDs sequentially: `issue-001`, `issue-002`, etc.

## Possible Cause Generation
Each pattern rule includes a static `possibleCause` template.
Variables like `{tag}`, `{message}`, `{exceptionType}` are interpolated from the matched entry.

**Rule: Never invent causes beyond the template. If no template fits, set `possibleCause` to `"Requires manual investigation."`**

## Output
Array of Detected Issue objects, ordered by first appearance in the log.
