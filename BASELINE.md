# Productivity Dashboard — Baseline Report

**Investigated by:** Manus AI  
**Date:** 2026-08-20  
**Repository state:** Unmodified challenge source, before Phase 2 fixes

> This baseline was captured before changing application source code. The API measurements used an ephemeral MongoDB instance because MongoDB was not installed as a host service in the sandbox. Response times are single-request observations and should be treated as directional rather than production capacity results.

---

## API Performance

| Endpoint | HTTP Method | Response Time (ms) | Payload Size (KB) | Number of DB Queries (est.) | Notes / Suspicions |
|----------|-------------|--------------------|-------------------|-----------------------------|--------------------|
| `/api/tasks` | GET, empty database | 4.55 | 0.03 | 1 | Returns `404 No tasks found` instead of a successful empty collection response. |
| `/api/tasks` | POST | 15.91 | 0.10 | 1 issued, not awaited | Returns HTTP 200 instead of 201. The save promise is not awaited, so the response can race the database write. |
| `/api/tasks` | GET, one task | 10.33 | 0.24 | 2 | Performs one task query plus one notes query per task and embeds `notesHistory` in the listing payload. This is an N+1 pattern. |
| `/api/tasks/:id` | PUT | 6.01 | 0.19 | 1 read, 0 persisted writes | The response shows the updated in-memory document, but the controller never saves the mutation. |
| `/api/tasks/:id` | DELETE | 5.89 | 0.00 | 2 | Performs a lookup and delete, then sends a JSON body with HTTP 204, which has no-content semantics. |

The unmodified frontend production build completed successfully at **167.70 kB raw JavaScript and 54.63 kB gzip**. The Vite development index response was **200**, **564 bytes**, and **35.93 ms** in the local sandbox.

---

## Network Observations

The dashboard mounts `TaskStats`, whose fetch effect has no dependency array. Because the effect updates local state, each render schedules another fetch and another state update. The expected result is an unbounded stream of duplicate `GET /api/tasks` requests rather than one request on dashboard mount. This behavior is the primary cause of the reported browser freeze and explains why a prolonged browser-network capture would be unsafe and misleading.

- **Total requests on initial dashboard load:** 1 request starts immediately, then the missing dependency array creates a continuing request loop after each state update.
- **Duplicate requests:** Yes. `TaskStats` repeatedly requests `GET /api/tasks`; `TasksNotesPage` separately requests `GET /api/tasks` on its own mount.
- **Large payloads:** Yes. The task listing includes a complete `notesHistory` array for every task, even though the task list only renders title, description, and status.
- **Failed requests:** The empty task collection returns HTTP 404, so a normal empty dashboard is treated as an error condition.
- **Observed request payload:** The one-task API response measured 248 bytes and included the unnecessary `notesHistory: []` field; the payload grows with every task's note history.

---

## React Performance

React DevTools Profiler was not available in the isolated sandbox browser, so the render findings below combine the source-level render path with a repeatable timing benchmark of the deliberate synchronous workload. The benchmark executed the same **20,000,000 `Math.sqrt` iterations** performed by `TaskList` and took **41.36 ms** in Node.js on this environment; that work runs on the browser main thread on every `TaskList` render.

| Component Name | Average Render Time (ms) | Re-render Count (during 10s of use) | Notes / Suspicions |
|----------------|--------------------------|-------------------------------------|--------------------|
| `Dashboard` | Not isolated; parent render is short | Re-renders whenever child state updates | Its child `TaskStats` creates the render/fetch loop. |
| `TaskStats` | Not isolated; state update occurs after each fetch | Unbounded while mounted because `useEffect` has no dependency array | Every fetch calls `setStats` and `setLoading`, which schedules more effects. |
| `TaskList` | At least 41.36 ms for the deliberate loop, excluding React reconciliation | Re-renders on every `TasksNotesPage` state update, including each input keystroke | The synchronous `simulateHeavyLoad()` blocks the main thread. |
| `TaskItem` | Not isolated | Re-renders with the parent list | Click handlers are incorrectly bound, so the rendered controls do not invoke the intended callbacks. |

Additional correctness observations include direct mutation of the `tasks` array after creation, an omitted `preventDefault()` on the add-task form, and a stale interval closure that permanently captures the initial zero-length task array.

---

## Database Observations

- **Query issues:** `GET /api/tasks` performs one `Note.find()` for every task after the initial `Task.find()`. This scales as **1 + N** database queries and over-fetches full note histories for a listing endpoint.
- **Duplicate writes:** The schema has no uniqueness constraint on `title`, and the client does not disable or guard rapid submissions. Identical rapid submissions can therefore create duplicate documents.
- **Over-fetching:** The task list receives note histories and Mongoose metadata that it does not render.
- **Persistence correctness:** `createTask` does not await `task.save()`, while `updateTask` does not call `task.save()` at all. Both paths can report a task state that is not safely persisted.
- **Validation:** `status` has no enum constraint, so arbitrary status values can be written through the API.
- **Indexing:** The frequently filtered `status` field has no index.

---

## Key Problems Identified

1. **Unbounded dashboard request/render loop:** `TaskStats` fetches on every render and sets state from the fetch callback.
2. **Main-thread blocking and broken client state transitions:** `TaskList` executes a 20-million-iteration calculation on every render, while add, delete, and complete interactions have event/state-update defects.
3. **Unreliable and over-sized backend data flow:** task listing performs N+1 note queries and embeds unrelated note history; create/update/error paths do not reliably persist or report failures.

---

## Most Critical Bottleneck

> The most critical bottleneck is the missing `TaskStats` effect dependency array, because one dashboard mount turns a single task request into an unbounded request-and-render loop, while the task list independently adds at least 41.36 ms of synchronous main-thread work on every render.

---

## Measurement Limitations and Reproduction Notes

The measurements were collected against the repository's original code using Node.js 22.13.0, npm 10.9.2, the bundled dependency versions, an ephemeral MongoDB server, and a local Vite development server. No production database volume, network latency, browser extension profiler, or representative multi-thousand-task dataset was available. The limitations are recorded so that future measurements can be compared without implying false precision.
