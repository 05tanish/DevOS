# DevOS AI Assistant & Voice Interface

## Architecture

- **Backend**: `backend/src/modules/assistant/` (`assistant.registry.ts`, `assistant.service.ts`, `assistant.controller.ts`, `assistant.routes.ts`)
- **Frontend**: [AssistantDrawer.tsx](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/components/assistant/AssistantDrawer.tsx), [VoiceInputButton.tsx](file:///Users/tanishjain/carrer/mainprojects/personalplace/frontend/src/components/assistant/VoiceInputButton.tsx)

## Allowlisted Action Registry

The assistant cannot execute raw SQL, shell commands, code, or arbitrary HTTP calls. It can only invoke tools in `ASSISTANT_TOOLS`:

| Tool | Risk Level | Confirmation Required | Underlying Service |
|---|---|---|---|
| `list_tasks` | `READ` | No | `plannerService.getTasks` |
| `create_task` | `WRITE_LOW` | No | `plannerService.createTask` |
| `update_task` | `WRITE_LOW` | No | `plannerService.updateTask` |
| `delete_task` | `WRITE_HIGH` | **Yes** | `plannerService.deleteTask` |
| `list_jobs` | `READ` | No | `jobsService.list` |
| `create_job_draft` | `WRITE_LOW` | No | `jobsService.create` |
| `update_job_stage` | `WRITE_HIGH` | **Yes** | `jobsService.update` |
| `get_dsa_revisions` | `READ` | No | `dsaService.getDueRevisions` |
| `complete_dsa_revision` | `WRITE_LOW` | No | `dsaService.completeRevision` |
| `create_note` | `WRITE_LOW` | No | `notesService.create` |
| `create_reminder` | `WRITE_LOW` | No | `remindersService.create` |
| `get_dashboard_summary` | `READ` | No | `dashboardService.getStats` |
| `search_workspace` | `READ` | No | Scoped Prisma search (`take: 5` per type) |

## Safety, Idempotency & Hinglish Support

- Supports natural English and Hinglish commands (e.g., `"Kal mujhe company ko follow-up karna hai"`).
- When neither `GEMINI_API_KEY` nor `OPENAI_API_KEY` is configured, a deterministic local intent matcher handles structured queries/commands honestly without fabricating LLM output.
- High-risk writes create an `AssistantAction` in `PENDING_CONFIRMATION` state with a unique `idempotencyKey`, requiring an explicit user `CONFIRM` / `REJECT` decision via `POST /api/assistant/actions/:actionId/resolve`.
- Every tool execution and rejection is logged to `AuditEvent`.

## Voice Input & Output

- Push-to-talk via browser `SpeechRecognition` / `webkitSpeechRecognition` (`en-IN`, `hi-IN`, `en-US`).
- Never auto-starts on page load and never listens continuously in the background.
- Transcripts populate the editable input box before submission so users can review/correct Hinglish recognition before executing any tool.
- Optional text-to-speech (`speechSynthesis`) includes an explicit mute/stop toggle.
