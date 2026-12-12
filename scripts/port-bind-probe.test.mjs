// node --test scripts/port-bind-probe.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyBindError, probePort } from "./port-bind-probe.mjs";

test("EADDRINUSE is in use; missing IPv6 family is skipped", () => {
  assert.equal(classifyBindError({ code: "EADDRINUSE" }), "in-use");
  assert.equal(classifyBindError({ code: "EADDRNOTAVAIL" }), "skip-family");
  assert.equal(classifyBindError({ code: "EAFNOSUPPORT" }), "skip-family");
  assert.equal(classifyBindError({ code: "EINVAL" }), "skip-family");
});

test("probe reports free when every family binds or is unavailable", async () => {
  const calls = [];
  const used = await probePort(9, {
    tryListen: async (family, host) => {
      calls.push([family, host]);
      if (family === 6) {
        const err = new Error("no ipv6");
        err.code = "EADDRNOTAVAIL";
        throw err;
      }
    },
  });
  assert.equal(used, false);
  assert.deepEqual(calls, [
    [4, "127.0.0.1"],
    [6, "::1"],
  ]);
});

test("probe reports in use when IPv4 bind hits EADDRINUSE", async () => {
  const used = await probePort(9, {
    tryListen: async (family) => {
      if (family === 4) {
        const err = new Error("busy");
        err.code = "EADDRINUSE";
        throw err;
      }
    },
  });
  assert.equal(used, true);
});

test("probe still reports free when only IPv6 is unsupported", async () => {
  const used = await probePort(9, {
    tryListen: async (family) => {
      if (family === 6) {
        const err = new Error("no family");
        err.code = "EAFNOSUPPORT";
        throw err;
      }
    },
  });
  assert.equal(used, false);
});
