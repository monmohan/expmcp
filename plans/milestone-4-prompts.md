# Milestone 3: Prompts

**Goal**: Create reusable prompt templates that act like slash commands.

## Steps

1. Create `src/prompts.ts` — define and register:
   - `summarize-bookmarks` — generates a prompt asking the LLM to categorize and summarize all bookmarks
   - `research-topic` — takes a `topic` argument, generates a prompt that references existing bookmarks and asks for new recommendations
2. Use `PromptMessage` format with roles
3. Embed resource references within prompts where appropriate
4. Wire into `src/index.ts`

## Key Concepts to Observe

- Prompts as user-controlled workflows (vs tools which are model-controlled)
- Prompt arguments and how they're filled in
- The `PromptMessage` format with roles
- How prompts can embed resource references
- `prompts/list` and `prompts/get` protocol messages

## Verification

- Use the prompts from Claude Code and see how they shape the conversation
- Test with and without arguments
- Observe how prompt content differs from direct tool invocation
