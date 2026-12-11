# SignalR end-to-end test

Requires Node.js 22 or newer and the .NET 10 SDK. Install the client dependencies with
`npm ci`, then point the test at a checkout of the .NET repository:

```sh
BITFLOW_E2E_SERVER_PROJECT=/absolute/path/to/Xpleria.BitFlow/test/Xpleria.BitFlow.E2EServer/Xpleria.BitFlow.E2EServer.csproj npm run test:e2e
```

The suite starts Kestrel on an ephemeral loopback port, uses two real WebSocket
connections, and terminates the server process tree afterward. It is separate from
`npm test` and skips with a message if the environment variable is unset. The CI
job remains disabled until the .NET repository is available on GitHub; update the
checkout repository/ref and enable the job when it is.
