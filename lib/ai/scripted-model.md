# Scripted AI (tests only)

Set `CHAT_SCRIPTED_AI=1` and every chat model is replaced by
[scripted-model.ts](scripted-model.ts). Nothing is sent to Groq or Gemini. It is
refused on any Vercel deployment. The provider's API key must still be set, to
any value.

Without a script the reply repeats the user messages the model received. With
one, write `[script]` in a message followed by a JSON list. Each entry is one
model call; after a `tool` entry the tool really runs and the next entry follows.

| Field     | Effect                                              |
| --------- | --------------------------------------------------- |
| `text`    | Text to stream                                      |
| `tool`    | Tool to call, with `input` as its arguments         |
| `delayMs` | Wait before this step                               |
| `error`   | `429`, `400`, or `"drop"` (the connection is lost)  |
| `retryAfter`, `times` | Ask for a wait of this many seconds, this many times, then go ahead |
| `on`      | Fail only for this model; `elsewhere: 400` makes the others refuse |

Example: create a section, then hit a rate limit.

```
Set up work [script] [{"tool":"create_section","input":{"name":"Work"}},{"error":429}]
```
