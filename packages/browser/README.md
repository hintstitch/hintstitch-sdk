# Browser widget

Call `createFeedback({projectId, endpoint?})` after the document body is available. The default endpoint is `/feedback/v1`. The returned instance exposes `open()`, `close()` and `destroy()`. The native dialog supports Tab navigation and Escape. Choosing Select element closes the dialog for one selection. Escape cancels selection. The draft remains available when the dialog is reopened.

Use `data-hintstitch-private` for sensitive regions and `data-hintstitch-ignore` for controls to omit entirely. The browser masks standard inputs, editable content and embedded media automatically. Only the reviewed PNG is submitted. See the workspace README for integration and lifecycle examples.

After successful verification, or on opening with a valid session, a floating toolbar appears at the bottom of the page. Choose Select element, Draw or Comment. Each action automatically captures the masked viewport when it needs a screenshot. Draw opens the image at viewport size with the pen color in the toolbar. The review dialog opens for the chosen action. Back to tools preserves the current draft.
