# Runbook: failed executions

Use this runbook when a workflow run ends in **Failed**.

## Triage

1. Open the workflow's example screen and find the run.
2. Click the red or amber step in **Run state → Steps** to jump to it on the canvas.
3. Read the error, then **Retry step** or **Skip step** in the action card.

## Common errors

| Error | Likely cause | Fix |
| --- | --- | --- |
| `429 Too Many Requests` | Rate limit on an API | Add retries with backoff |
| `ETIMEDOUT` | Slow upstream | Raise the step timeout |
| `Invalid JSON` | Model returned prose | Ask for JSON in the prompt |

## Retry policy

```yaml
retries:
  maxAttempts: 3
  backoff: exponential
  initialDelay: 500ms
```

## Escalate

- [ ] Post in `#workflow-incidents` with the run id
- [ ] Page on-call if more than **10%** of runs fail in an hour
