import { createServer } from "node:http";
import app from "./app.mjs";

const hostname = "127.0.0.1";
const port = Number(process.env.PORT ?? 3000);
const base = "http://" + hostname + ":" + port;
const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(base);
    const path = (incoming.url ?? "/").split("?");
    url.pathname = path.shift();
    if (path.length) url.search = path.join("?");
    const response = await app.fetch(new Request(url, { method: incoming.method }));
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end("Server error");
  }
});
server.listen(port, hostname, () => console.log("おはこ帖: " + base));
