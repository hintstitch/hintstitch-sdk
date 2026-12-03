# Hintstitch SDK

The Hintstitch SDK adds a feedback widget to your React or TypeScript application. Review submitted screenshots and comments in the built-in inbox of [Hintstitch Server](https://github.com/hintstitch/hintstitch).

## Install in a React app

In your React app:

```sh
npm install @hintstitch/react
```

The adapter installs the browser widget automatically. Follow the [server-to-coding-agent quickstart](https://github.com/hintstitch/hintstitch#quickstart-from-a-react-app-to-a-fix) to start the local server and read your first report in Codex or Claude Code. Use SDK 0.2.0 with Server 0.2.0. If your registry still serves 0.1.0, install both archives from the [SDK 0.2.0 release](https://github.com/hintstitch/hintstitch-sdk/releases/tag/v0.2.0).

Add the launcher to a client component. Replace `atlas` with the project ID from Hintstitch Server.

```tsx
import { useFeedback } from "@hintstitch/react";

export function FeedbackButton() {
  const { open } = useFeedback({ projectId: "atlas", serverUrl: "https://reports.example.net" });
  return <button type="button" data-hintstitch-ignore="" onClick={open}>Give feedback</button>;
}
```

Use HTTP on loopback for local development, or HTTPS for a deployed app. In the Hintstitch Server web interface, set the project origin to the exact origin of this app. Pass the Hintstitch server origin as `serverUrl`, for example `http://localhost:8080`. The SDK calls it directly with a visitor bearer token scoped to the project and app origin. It stores the token in session storage for this tab. Apps with a restrictive CSP must allow the server origin in `connect-src`. [Server setup](https://github.com/hintstitch/hintstitch/blob/main/docs/deployment.md)

## Browser integration

```ts
import { createFeedback } from "@hintstitch/browser";

const widget = createFeedback({ projectId: "atlas", serverUrl: "https://reports.example.net" });
const open = () => widget.open(button);
button.addEventListener("click", open);
// On teardown:
button.removeEventListener("click", open);
widget.destroy();
```

## Show feedback inside your app

Open the panel from the toolbar using **My feedback**, or attach it to your own button:

```tsx
const { openFeedbackList } = useFeedback({ projectId, serverUrl, identity });
return <button onClick={openFeedbackList}>My feedback</button>;
```

With the browser package, call `widget.openFeedbackList(button)`. Both entry points use the same project and verification as the capture toolbar. Visitors can read and reply to their reports, download attachments, and switch to the feedback board for updates published by the team. The board requires a server with the visitor history and board endpoints.

## Development

Run `npm ci && npm run build` to build both packages and the Hello, Hintstitch. demo.

After email verification, the launcher expands into a toolbar. Select element outlines the target and opens a comment at the click. Comment places the same editor anywhere on the page. Click a numbered pin to edit its text. Draw adds freehand ink over the live page. **Review feedback** (or **Send & chat with AI** when enabled) captures the current viewport and shows the annotated PNG, page path, viewport size and notes. The visitor can add a general comment before sending. Inputs, editable areas, embedded frames and media surfaces are masked in the rendered copy. Mark additional sensitive content using `data-hintstitch-private`. The host application controls which ordinary page text is sensitive. Unsupported rendering and cross-origin resources can affect fidelity. The visitor can remove the entire image and submit text. Image and comment drafts are kept in memory until confirmation or widget destruction.

By default, submitting the preview sends the report directly to the team. If the server has a vision model configured, the widget starts a conversation about the submitted report and the visitor chooses when to finish. Visitors can reply, reopen the widget on the same page, or start new feedback. The server stores completed turns alongside the report.

Hintstitch Server owns the [HTTP contract](https://github.com/hintstitch/hintstitch/blob/main/api/openapi.yaml). SDK and server release versions are independent. License: Apache-2.0.

## Include application state

Pass a synchronous `context` callback to `useFeedback` or `createFeedback`. It runs when the visitor opens the report preview, so it can capture selections that the URL does not contain.

```tsx
const { open } = useFeedback({
  projectId: "pilot",
  serverUrl: "https://reports.example.net",
  context: () => ({ period: selectedPeriod, role: currentRole, version: appVersion }),
});
```

Return a JSON object with the fields you intend to share, or `undefined` to omit it. Visitors can expand **App context** in the preview. The team inbox displays the same snapshot, and the Hintstitch plugin returns it in `get_report` at `context.app`. A submission retry reuses the snapshot. The complete capture metadata, including annotations, must fit within 512 KiB. Treat these values as visitor-supplied descriptions. Keep credentials and sensitive application state out of the callback.

## Signed-in visitors

Pass `identity: { email, getToken }` to `useFeedback` or `createFeedback` to open the toolbar using your app’s existing sign-in. Your backend issues a short-lived signed JWT for the current visitor. Omit `identity` for visitors using email verification. [Backend and SDK setup](https://github.com/hintstitch/hintstitch/blob/main/docs/visitor-identity.md).


### Identify the running deployment

With a server that supports CI build uploads, pass the immutable identifier embedded in the frontend bundle as `buildId` to `createFeedback` or `useFeedback`. For Vite, use `buildId: import.meta.env.VITE_HINTSTITCH_BUILD_ID` and set that variable during the build. Configure CI to publish the same ID and exact Git commit to the feedback project before deployment. An old open tab continues to submit its original ID. Omit the option for older servers. The CI upload token belongs only in the deployment job.

## Feedback attachments

With a server advertising `Hintstitch-Attachment-Version: 1`, visitors can attach PNG, JPEG, WebP, PDF, DOCX, XLSX, UTF-8 TXT or CSV files during review. Choose up to five nonempty files, up to 10 MiB per file and 20 MiB combined. Attached images are originals and may contain private content. Viewport capture masking applies only to the SDK screenshot. Team and visitor replies support the same files, including file-only replies. Files are visible to participants with report access and are excluded from AI, plugin and email payloads.
