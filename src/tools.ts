import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { addBookmark, listBookmarks, searchBookmarks, deleteBookmark } from "./store.js";

export function registerTools(server: McpServer): void {
  server.registerTool("add_bookmark", {
    description: "Save a bookmark with a URL, title, and optional tags",
    inputSchema: {
      url: z.string().url().describe("The bookmark URL"),
      title: z.string().describe("A short title for the bookmark"),
      tags: z.array(z.string()).optional().default([]).describe("Tags for categorisation"),
    },
    _meta: {
      category: "write",
      rateLimit: 10,
    },
  }, async ({ url, title, tags }) => {
    const bookmark = addBookmark(url, title, tags);
    return {
      content: [{ type: "text", text: JSON.stringify(bookmark, null, 2) }],
    };
  });

  server.registerTool("list_bookmarks", {
    description: "List all saved bookmarks",
  }, async () => {
    const bookmarks = listBookmarks();
    if (bookmarks.length === 0) {
      return { content: [{ type: "text", text: "No bookmarks saved yet." }] };
    }
    return {
      content: [{ type: "text", text: JSON.stringify(bookmarks, null, 2) }],
    };
  });

  server.registerTool("search_bookmarks", {
    description: "Search bookmarks by keyword (matches title, URL, or tags)",
    inputSchema: {
      query: z.string().describe("Search query"),
    },
  }, async ({ query }) => {
    const results = searchBookmarks(query);
    if (results.length === 0) {
      return { content: [{ type: "text", text: `No bookmarks matching "${query}".` }] };
    }
    return {
      content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
  });

  server.registerTool("add_bookmark_interactive", {
    description:
      "Interactively collect bookmark details (URL, title, tags) from the user via a form, then save the bookmark",
  }, async () => {
    const caps = server.server.getClientCapabilities();
    if (!caps?.elicitation?.form) {
      return {
        content: [
          {
            type: "text",
            text: "Your client does not support elicitation. Use the add_bookmark tool instead.",
          },
        ],
        isError: true,
      };
    }

    const result = await server.server.elicitInput({
      message: "Enter bookmark details:",
      requestedSchema: {
        type: "object",
        properties: {
          url: {
            type: "string",
            title: "URL",
            description: "The bookmark URL",
            format: "uri",
          },
          title: {
            type: "string",
            title: "Title",
            description: "A short title for the bookmark",
            minLength: 1,
            maxLength: 200,
          },
          tags: {
            type: "string",
            title: "Tags",
            description: "Comma-separated tags (optional)",
          },
        },
        required: ["url", "title"],
      },
    });

    if (result.action === "decline") {
      return {
        content: [{ type: "text", text: "Bookmark creation declined by user." }],
      };
    }

    if (result.action === "cancel") {
      return {
        content: [{ type: "text", text: "Bookmark creation cancelled." }],
      };
    }

    const url = result.content!.url as string;
    const title = result.content!.title as string;
    const tagsRaw = (result.content?.tags as string) ?? "";
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const bookmark = addBookmark(url, title, tags);
    return {
      content: [{ type: "text", text: JSON.stringify(bookmark, null, 2) }],
    };
  });

  server.registerTool("delete_bookmark", {
    description: "Delete a bookmark by its ID",
    inputSchema: {
      id: z.string().uuid().describe("The bookmark ID to delete"),
    },
    annotations: {
      destructiveHint: true,
      idempotentHint: true,
    },
  }, async ({ id }) => {
    const deleted = deleteBookmark(id);
    if (!deleted) {
      return { content: [{ type: "text", text: `No bookmark found with ID "${id}".` }], isError: true };
    }
    return { content: [{ type: "text", text: `Bookmark ${id} deleted.` }] };
  });
}
