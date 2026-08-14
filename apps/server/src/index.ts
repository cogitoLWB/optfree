import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { resolve } from "node:path";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 8921);
const host = process.env.HOST || "0.0.0.0";
const certDir = resolve(process.env.CERT_DIR || "certs");

const server = createServer(
  {
    key: readFileSync(resolve(certDir, "localhost.key")),
    cert: readFileSync(resolve(certDir, "localhost.crt")),
    minVersion: "TLSv1.2",
  },
  createApp(),
);

server.listen(port, host, () => {
  console.log(`OptFree listening on https://localhost:${port}`);
});
