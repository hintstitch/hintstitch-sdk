# Hintstitch SDK

A framework-independent feedback widget and React adapter for Hintstitch. Install the workspace with `npm ci` and build both packages and the checkout example with `npm run build`. The server repository's Compose stack consumes this checkout as a named build context.

```ts
import { createFeedback } from "@hintstitch/browser";

const widget = createFeedback({ projectId: "atlas", endpoint: "/feedback/v1" });
button.addEventListener("click", widget.open);
// During teardown:
button.removeEventListener("click", widget.open);
widget.destroy();
```

In React, call `useFeedback({projectId: "atlas"})` from `@hintstitch/react` and bind `open` to a button. The hook removes its widget and listeners on unmount. Configure the project origin and the same-origin HTTPS proxy in the server installation.

The visitor verifies an email address, selects an optional element, captures and annotates the viewport, reviews the final PNG and sends a comment. Inputs, editable areas, embedded frames and media surfaces are masked in the rendered copy. Mark additional sensitive content using `data-hintstitch-private`. The host application controls which ordinary page text is sensitive. Unsupported rendering and cross-origin resources can affect fidelity. The visitor can remove the entire image and submit text. Image and comment drafts are kept in memory until confirmation or widget destruction.

The server owns the [HTTP contract](../hintstitch/api/openapi.yaml). SDK and server release versions are independent. License: Apache-2.0.
