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

After email verification, the launcher expands into a toolbar. Select element outlines the target and opens a comment at the click. Comment places the same editor anywhere on the page. Click a numbered pin to edit its text. Draw adds freehand ink over the live page. **Send & chat with AI** captures the current viewport and shows the annotated PNG, page path, viewport size and notes. The visitor can add a general comment before sending. Inputs, editable areas, embedded frames and media surfaces are masked in the rendered copy. Mark additional sensitive content using `data-hintstitch-private`. The host application controls which ordinary page text is sensitive. Unsupported rendering and cross-origin resources can affect fidelity. The visitor can remove the entire image and submit text. Image and comment drafts are kept in memory until confirmation or widget destruction.

After confirmation the widget starts an AI conversation about the submitted report, using the server’s configured vision model. Visitors can reply, reopen the widget on the same page, or start new feedback. The server stores completed turns alongside the report.

The server owns the [HTTP contract](../hintstitch/api/openapi.yaml). SDK and server release versions are independent. License: Apache-2.0.
