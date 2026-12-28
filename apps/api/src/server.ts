import { createApp } from "./app.js";

const { app, config } = createApp();

const server = app.listen(config.port, () => {
  console.log(`InsureCore API listening on port ${config.port} (${config.nodeEnv})`);
});

function shutdown(signal: string) {
  console.log(`Received ${signal}. Closing InsureCore API gracefully...`);
  server.close(() => {
    console.log("HTTP server closed.");
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
