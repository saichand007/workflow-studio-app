# Node reference

Every node has a **title**, a **description**, and a short **meta** line shown in its footer.

## Triggers

| Node | Starts when | Key settings |
| --- | --- | --- |
| Webhook | An HTTP request arrives | Method, path, authentication |
| Schedule | A cron expression matches | Cron, time zone |
| Email | A message lands in a mailbox | Mailbox, filters |

## AI steps

The **LLM Prompt** node sends a prompt to a model and returns its answer.

```json
{
  "model": "claude-sonnet-4-5",
  "temperature": 0.2,
  "system": "You are a B2B lead-qualification analyst.",
  "output": "json"
}
```

The **AI Agent** node lets a model call tools until it reaches a goal.

## Router

A router sends data down **one** branch. Branches are checked top to bottom and the first match wins.

```ts
// pseudo-code of how a router picks a branch
const branch = branches.find((b) => evaluate(b.rule, input)) ?? branches.at(-1);
```

## Limits

- Max **200** nodes per workflow
- Max **10 MB** payload per step
- Steps time out after **5 minutes**
