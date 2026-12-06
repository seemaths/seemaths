# Exercise cleanup

Use local fixtures for automated tests and previews whenever possible. If a task creates an exercise on the live SeeMaths site, keep its assignment ID and private management credential for cleanup. Delete each exercise created for the task through its management endpoint as soon as verification finishes, including after failures. Verify that the exercise is gone from the live list before reporting completion.

Keep exercises the user asked to retain or receive as deliverables. Scope cleanup to the IDs created by the task. If the creation route does not provide a way to delete the exercise, use a local fixture or arrange cleanup before creating it live.

# Collaborative browser preview

Use `scripts/preview-local.py` for the visible localhost editing session. Refresh the served build after UI changes. Verify the changed control or artwork in the embedded tab the user is watching. The editing server serves uncached files, retires the old offline worker and refreshes the page when the build revision changes. Run offline-cache tests on a separate origin with the normal service worker.
