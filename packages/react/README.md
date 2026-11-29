# React adapter

`useFeedback({projectId, endpoint?})` returns stable `open` and `close` handlers. Render a normal accessible button and bind its click handler to `open`. The hook creates its browser widget in an effect and destroys it during cleanup, including React Strict Mode remounts. The checkout demo uses this API.
