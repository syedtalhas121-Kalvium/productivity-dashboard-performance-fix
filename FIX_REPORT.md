# Productivity Dashboard — Fix Report

**Author:** Manus AI  
**Date:** 2026-08-20  
**Baseline:** See [`BASELINE.md`](./BASELINE.md), captured before source changes.

This report documents the fixes applied after the baseline measurement. The implementation preserves the existing MERN structure while making each task operation explicit, validated, persisted, and safe for React rendering.

## Fix Summary

| Issue | File and line(s) | Root cause | Fix applied | Why it works |
|---|---|---|---|---|
| Dashboard request/render loop | `frontend/src/components/TaskStats.jsx:7-35` | The fetch effect had no dependency array, so every state update scheduled another fetch. | Added a bounded effect with `[refreshTrigger]`, an `isMounted` guard, response validation, and cleanup. | The default dashboard now fetches once per trigger instead of on every render, and unmounted requests cannot update state. |
| Add Task reloads the page | `frontend/src/pages/TasksNotesPage.jsx:33-36` | Form submission used the browser default navigation behavior. | Added `event.preventDefault()` and input validation. | The form remains in the single-page application and does not reload the document. |
| New task not rendered | `frontend/src/pages/TasksNotesPage.jsx:48-50` | The old code mutated `tasks` in place and passed the same array reference back to React. | Replaced mutation with `setTasks(previousTasks => [...previousTasks, data])` and cleared the input. | A new array reference guarantees React can detect the update and render the new task. |
| Duplicate rapid submissions | `frontend/src/pages/TasksNotesPage.jsx:10,38-56`; `backend/models/Task.js:3-20`; `backend/controllers/taskController.js:32-56` | The client allowed concurrent submissions and the schema had no unique title constraint. | Added an `isSubmitting` guard and disabled the button while posting; added `unique: true`, trimming, and a `409` duplicate response. | The UI prevents accidental double clicks and the database remains the final source of truth for uniqueness. |
| Mark Completed did nothing | `frontend/src/components/TaskItem.jsx:12-14`; `frontend/src/pages/TasksNotesPage.jsx:59-79`; `backend/routes/tasks.js:6` | The click handler returned the callback instead of invoking it, and the page had no toggle handler. | Passed `task._id` to `onToggleStatus`, implemented the handler, and added PATCH compatibility to the API route. | Clicking the control now sends the intended status transition and updates the matching task immutably. |
| Delete failed or crashed | `frontend/src/components/TaskItem.jsx:15-17`; `frontend/src/pages/TasksNotesPage.jsx:81-95`; `backend/controllers/taskController.js:94-108` | React passed the synthetic event instead of the task ID; the backend emitted a JSON body with HTTP 204. | Passed `task._id`, checked the response, removed the task from state, and returned a JSON `200` response after one delete query. | The client receives the expected identifier and parsable response, and the list updates without a reload. |
| Empty state displayed `0` | `frontend/src/components/TaskList.jsx:8-22` | `tasks.length && ...` evaluates to numeric `0` when the array is empty. | Changed the condition to `tasks.length > 0`. | React renders only the task list or the explicit “No tasks available.” message. |
| Task list froze on updates | `frontend/src/components/TaskList.jsx:3-25` | Every render executed a 20-million-iteration synchronous calculation on the browser main thread. | Removed the artificial `simulateHeavyLoad` calculation. | Keystrokes and task updates no longer pay the unnecessary blocking computation. |
| Auto-log always reported zero | `frontend/src/pages/TasksNotesPage.jsx:11-15,97-103` | The interval closure captured the initial empty `tasks` array. | Added `tasksRef` and synchronized it with current state; the interval reads `tasksRef.current`. | The interval remains stable while reading the latest task count. |
| Empty task list returned an error | `backend/controllers/taskController.js:5-28` | `GET /api/tasks` returned HTTP 404 when no documents existed. | Always return HTTP 200 with `{ success, count, tasks }`, including an empty array. | An empty collection is represented as a successful, predictable API response. |
| Task listing over-fetched notes and executed N+1 queries | `backend/controllers/taskController.js:11-25` | The controller fetched every task's notes in a loop and embedded `notesHistory` in the list response. | Removed note queries from the listing endpoint; selected only task fields, sorted results, and used `lean()`. | The list performs one task query and sends only fields required by the dashboard. Note retrieval remains available through the notes endpoints. |
| Create reported success before persistence | `backend/controllers/taskController.js:32-56` | `task.save()` was not awaited and the response used status 200. | Used awaited `Task.create`, validated title, returned 201, and converted duplicate/validation errors to 409/400. | The response is sent only after persistence succeeds and failure statuses are truthful. |
| Update was not persisted | `backend/controllers/taskController.js:61-89` | The controller mutated a Mongoose document in memory without calling `save()`. | Applied supplied fields, awaited `task.save()`, and handled duplicate and validation errors. | A subsequent GET observes the same updated status stored in the database. |
| Task status was unconstrained and unindexed | `backend/models/Task.js:12-18` | Status accepted arbitrary strings and had no index. | Added `enum: ['pending', 'completed']` and `index: true`. | Invalid statuses are rejected and common status filtering has an index available. |

## Verification Evidence

The corrected frontend production build completed successfully with Vite. The final build reported **168.72 kB raw JavaScript and 54.97 kB gzip**. Node syntax checks passed for the backend server, controller, model, and routes.

An integration harness ran the actual Express/Mongoose API against an ephemeral MongoDB instance and passed the following checks:

| Verification | Result |
|---|---|
| Empty `GET /api/tasks` returns HTTP 200 and an empty collection | Passed |
| Task creation returns HTTP 201 | Passed |
| Duplicate task title returns HTTP 409 | Passed |
| Empty title returns HTTP 400 | Passed |
| Task listing omits `notesHistory` | Passed |
| `PATCH /api/tasks/:id` marks a task completed | Passed |
| Updated status persists across a later GET | Passed |
| Delete returns parsable JSON with HTTP 200 | Passed |
| Deleted task disappears from a later GET | Passed |

The baseline's largest rendering workload—20 million square-root iterations on every list render—was removed rather than optimized because it was deliberate non-functional work. The request loop was also removed by bounding the statistics effect dependency list.

## Scope Notes

The separate notes controller and notes routes were left unchanged because the challenge's reported failures and instructor guide identify the task CRUD, task schema, and task-list/dashboard paths as the required scope. Notes remain accessible through their existing dedicated endpoints, while task listing no longer transfers their full history unnecessarily.
