import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { configuredProviders, createChatPlanner } from "./ai-providers";

test("chat planner falls back to Groq and uses it for the next stage", async context => {
  const providers = configuredProviders({ OPENROUTER_API_KEY: "test-openrouter", GROQ_API_KEY: "test-groq" });
  const requests: string[] = [];
  context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    requests.push(url);
    const headers = new Headers(init.headers);
    const body = JSON.parse(String(init.body));
    assert.equal(body.response_format.type, "json_object");
    if (url === providers[0].url) {
      assert.equal(headers.get("authorization"), "Bearer test-openrouter");
      return new Response(null, { status: 429 });
    }
    assert.equal(headers.get("authorization"), "Bearer test-groq");
    return Response.json({ choices: [{ message: { content: '{"result":"Ready"}' } }] });
  });
  const ask = createChatPlanner(providers, new AbortController().signal);
  const schema = z.object({ result: z.string() });
  const failures: string[] = [];
  const onFailure = (name: string) => failures.push(name);
  assert.deepEqual(await ask("Draft", {}, schema, onFailure), { result: "Ready" });
  assert.deepEqual(await ask("Review", {}, schema, onFailure), { result: "Ready" });
  assert.deepEqual(requests, [providers[0].url, providers[1].url, providers[1].url]);
  assert.deepEqual(failures, ["OpenRouter"]);
});

test("chat planner rejects output that fails the plan schema", async context => {
  const providers = configuredProviders({ GROQ_API_KEY: "test-groq" });
  context.mock.method(globalThis, "fetch", async () => (
    Response.json({ choices: [{ message: { content: '{"result":42}' } }] })
  ));
  const ask = createChatPlanner(providers, new AbortController().signal);
  await assert.rejects(ask("Review", {}, z.object({ result: z.string() }), () => {}), z.ZodError);
});
