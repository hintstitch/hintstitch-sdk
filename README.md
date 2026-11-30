# Hintstitch SDK

The Hintstitch SDK adds a feedback widget to your React or TypeScript application. Review submitted screenshots and comments in the built-in inbox of [Hintstitch Server](https://github.com/hintstitch/hintstitch).

## Install in a React app

Install the React adapter in your application. It includes the browser widget as a dependency.

```sh
npm install @hintstitch/react@0.1.0
```

The [release archive installation](https://hintstitch.github.io/hintstitch/react.html) is also available.

Add the launcher to a client component. Replace `atlas` with the project ID from Hintstitch Server.

```tsx
import { useFeedback } from "@hintstitch/react";

export function FeedbackButton() {
  const { open } = useFeedback({ projectId: "atlas" });
  return <button type="button" data-hintstitch-ignore="" onClick={open}>Give feedback</button>;
}
```

Serve your app over HTTPS. In the Hintstitch Server web interface, set the project origin to the exact origin of this app. Configure your application's reverse proxy to forward `/feedback/*` to Hintstitch, including the visitor's original origin. The default SDK endpoint is `/feedback/v1`. [Server deployment and proxy setup](https://github.com/hintstitch/hintstitch/blob/main/docs/deployment.md)

## Browser integration

```ts
import { createFeedback } from "@hintstitch/browser";

const widget = createFeedback({ projectId: "atlas" });
const open = () => widget.open(button);
button.addEventListener("click", open);
// On teardown:
button.removeEventListener("click", open);
widget.destroy();
```

## Development

Run `npm ci && npm run build` to build both packages and the checkout example.

After email verification, the launcher expands into a toolbar. Select element outlines the target and opens a comment at the click. Comment places the same editor anywhere on the page. Click a numbered pin to edit its text. Draw adds freehand ink over the live page. **Send & chat with AI** captures the current viewport and shows the annotated PNG, page path, viewport size and notes. The visitor can add a general comment before sending. Inputs, editable areas, embedded frames and media surfaces are masked in the rendered copy. Mark additional sensitive content using `data-hintstitch-private`. The host application controls which ordinary page text is sensitive. Unsupported rendering and cross-origin resources can affect fidelity. The visitor can remove the entire image and submit text. Image and comment drafts are kept in memory until confirmation or widget destruction.

After confirmation the widget starts an AI conversation about the submitted report, using the server’s configured vision model. Visitors can reply, reopen the widget on the same page, or start new feedback. The server stores completed turns alongside the report.

Hintstitch Server owns the [HTTP contract](https://github.com/hintstitch/hintstitch/blob/main/api/openapi.yaml). SDK and server release versions are independent. License: Apache-2.0.
