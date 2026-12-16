# ZhongWenHub — Antigravity Resume Prompt (`RESUME_PROMPT.md`)

Copy and paste this prompt into Antigravity on the new machine to resume immediately:

---

```text
We just transferred ZhongWenHub to this machine. Please read `AGENTS.md`, `HANDOVER.md`, and `MACHINE_HANDOFF.md` first.

Current state:
- Branch: `codex/sepay-live-fullstack` (synced from `origin/codex/sepay-live-fullstack`)
- Database: `ZhongWenHub_Dev` restored on `.\SQLEXPRESS`
- Uploads & `.env.local` restored from `ZhongWenHub_Transfer_Backup_20261216`

Before making any edits:
1. Verify `git status -sb` and confirm we are on `codex/sepay-live-fullstack`.
2. Verify Backend builds (`dotnet build Backend/ZhongWenHub.slnx` or `Backend/src/Api/ZhongWenHub.Api.csproj`) and Frontend builds (`cd Fontend; bun run build`).
3. Summarize the current state and ask what task on `codex/sepay-live-fullstack` (e.g., SePay live fullstack, Question Bank admin approval, or PR #60 review) we should continue next.
```
