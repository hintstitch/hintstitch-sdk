# Hintstitch SDK

A browser SDK for collecting visual feedback inside an existing web app. Visitors can point to an element, draw on the page or capture a short sequence, then review their report before sending it.

**Project stage:** design. Package directories describe the intended integration. No package has been released.

| Package | Purpose |
| --- | --- |
| [Browser](packages/browser/README.md) | Framework-independent widget, capture tools and HTTP client |
| [React](packages/react/README.md) | React bindings for the browser widget |

An integration supplies a project ID, endpoint and feedback button. The widget opens on demand. The browser package owns verification, capture, review and submission. See the [package decision](docs/adr/0001-browser-and-adapters.md) and [API compatibility policy](docs/api-compatibility.md).

## Contributing and license

Read [CONTRIBUTING.md](CONTRIBUTING.md) before proposing a change. Report vulnerabilities through [SECURITY.md](SECURITY.md). The SDK is licensed under [Apache-2.0](LICENSE).
