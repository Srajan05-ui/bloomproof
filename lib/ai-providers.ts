import { z } from "zod";

export function configuredProviders(env: Record<string, string | undefined>) {
  const providers = [
    {
      name: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: env.OPENROUTER_API_KEY?.trim(),
      model: env.OPENROUTER_MODEL?.trim() || "openai/gpt-oss-20b",
      tokenLimit: { max_tokens: 6000 },
    },
    {
      name: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: env.GROQ_API_KEY?.trim(),
      model: env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
      tokenLimit: { max_completion_tokens: 6000 },
    },
  ];
  return providers.filter(provider => Boolean(provider.key));
}

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

export function createChatPlanner(providers: ReturnType<typeof configuredProviders>, signal: AbortSignal) {
  let preferred = 0;

  return async function ask<T>(
    instruction: string,
    input: object,
    schema: z.ZodType<T>,
    onFailure: (provider: string, error: unknown) => void,
  ): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt < providers.length; attempt += 1) {
      signal.throwIfAborted();
      const index = (preferred + attempt) % providers.length;
      const provider = providers[index];
      try {
        const response = await fetch(provider.url, {
          method: "POST",
          headers: { Authorization: "Bearer " + provider.key, "Content-Type": "application/json" },
          signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
          body: JSON.stringify({
            model: provider.model,
            response_format: { type: "json_object" },
            ...provider.tokenLimit,
            messages: [
              { role: "system", content: instruction + " Return only a JSON object matching this schema: " + JSON.stringify(z.toJSONSchema(schema, { target: "draft-7", io: "input" })) },
              { role: "user", content: JSON.stringify(input) },
            ],
          }),
        });
        if (!response.ok) throw Object.assign(new Error("AI provider rejected the request."), { status: response.status });
        const completion = completionSchema.parse(await response.json());
        const result = schema.parse(JSON.parse(completion.choices[0].message.content));
        preferred = index;
        return result;
      } catch (error) {
        signal.throwIfAborted();
        onFailure(provider.name, error);
        lastError = error;
      }
    }
    throw lastError ?? new Error("AI generation is not configured.");
  };
}
