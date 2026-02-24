import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import { registerTools } from "./tools.js";

const DEBUG = true

function log(direction: "\u2190" | "\u2192", message: JSONRPCMessage) {
  if (!DEBUG) return;
  const label = direction === "\u2190" ? "CLIENT \u2192 SERVER" : "SERVER \u2192 CLIENT";
  console.error(`\n[${label}] ${JSON.stringify(message, null, 2)}`);
}

/**
 * Wraps a transport to log every JSON-RPC message in both directions.
 * <- = incoming (client to server), -> = outgoing (server to client)
 */
export function withLogging(transport: Transport): Transport {
  const originalSend = transport.send.bind(transport);

  transport.send = async (message, options) => {
    log("\u2192", message);
    return originalSend(message, options);
  };

  const originalOnMessage = transport.onmessage;
  transport.onmessage = (message, extra) => {
    log("\u2190", message);
    originalOnMessage?.(message, extra);
  };

  return transport;
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: "bookmark-server",
    version: "0.1.0",
  });
  registerTools(server);
  return server;
}

export { DEBUG };
