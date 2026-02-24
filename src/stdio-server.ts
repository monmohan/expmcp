import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, withLogging, DEBUG } from "./server.js";

async function main() {
  const server = createServer();
  const transport = withLogging(new StdioServerTransport());
  await server.connect(transport);
  console.error("Bookmark MCP server running on stdio");
  if (DEBUG) console.error("(debug logging enabled — set MCP_DEBUG=0 to disable)");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
