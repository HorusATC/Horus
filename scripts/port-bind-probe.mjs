#!/usr/bin/env node
// Bind-probe for port_in_use when lsof/ss/netstat are all absent.
// Exit 0 = in use, 1 = free. Only EADDRINUSE means in use; missing address
// families (EADDRNOTAVAIL / EAFNOSUPPORT / EINVAL) are skipped.
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FAMILY_SKIP = new Set(["EADDRNOTAVAIL", "EAFNOSUPPORT", "EINVAL"]);

export function classifyBindError(err) {
  const code = err?.code;
  if (code === "EADDRINUSE") return "in-use";
  if (FAMILY_SKIP.has(code)) return "skip-family";
  // Unknown bind failures are treated as in-use so we never stomp a listener.
  return "in-use";
}

export async function probePort(port, { tryListen } = {}) {
  const listen =
    tryListen ??
    ((family, host) =>
      new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once("error", reject);
        server.listen({ port, host, ipv6Only: family === 6 }, () => {
          server.close((closeErr) => (closeErr ? reject(closeErr) : resolve()));
        });
      }));

  for (const [family, host] of [
    [4, "127.0.0.1"],
    [6, "::1"],
  ]) {
    try {
      await listen(family, host);
    } catch (err) {
      if (classifyBindError(err) === "in-use") return true;
    }
  }
  return false;
}

const invokedAsCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedAsCli) {
  const port = Number(process.argv[2]);
  if (!Number.isInteger(port) || port <= 0) {
    console.error("usage: node scripts/port-bind-probe.mjs <port>");
    process.exit(2);
  }
  process.exit((await probePort(port)) ? 0 : 1);
}
