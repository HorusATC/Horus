export function getBackendBaseUrl() {
  const ip = process.env.BACKEND_SERVER_IP ?? "localhost";
  const port = process.env.BACKEND_SERVER_PORT ?? "8080";
  return `http://${ip}:${port}`;
}
