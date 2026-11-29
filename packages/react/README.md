# React adapter

The adapter will connect React mount and unmount events to the browser widget and expose the action that opens it. It delegates capture, session management and submission to the browser package. Repeated mounts must release listeners and avoid duplicate widgets.
