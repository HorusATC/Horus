import {
  fetch,
  FormData,
  Headers,
  Request,
  Response,
} from "next/dist/compiled/@edge-runtime/primitives";

Object.assign(globalThis, { fetch, FormData, Headers, Request, Response });
