import { TextDecoder, TextEncoder } from "node:util";
import {
  clearImmediate as nodeClearImmediate,
  setImmediate as nodeSetImmediate,
} from "node:timers";

Object.assign(globalThis, {
  TextDecoder: globalThis.TextDecoder ?? TextDecoder,
  TextEncoder: globalThis.TextEncoder ?? TextEncoder,
  setImmediate: globalThis.setImmediate ?? nodeSetImmediate,
  clearImmediate: globalThis.clearImmediate ?? nodeClearImmediate,
});
