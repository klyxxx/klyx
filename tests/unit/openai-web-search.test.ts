import { describe, expect, it, vi } from "vitest";

import {
  assertKlyxOpenAiWebResearchConfigured,
  executeKlyxOpenAiWebSearch,
  parseKlyxOpenAiWebResearchResponse,
} from "@/lib/brain/research/openai-web-search";

const guardedResearchEnv = {
  KLYX_RESEARCH_WEB_SEARCH_ENABLED: "1",
  KLYX_EXTERNAL_COST_MODE: "guarded",
  KLYX_OPENAI_ENABLED: "1",
  KLYX_PROVIDER_OPENAI_ENABLED: "1",
  KLYX_PROVIDER_OPENAI_SPEND_CAP_CONFIRMED: "1",
  KLYX_PROVIDER_OPENAI_MONTHLY_BUDGET_MINOR: "500",
  OPENAI_API_KEY: "test-key-not-a-real-secret",
} as const;

const providerPayload = {
  id: "resp_test_123",
  output_text: "La documentation officielle confirme le comportement demandé. [source-1]",
  output: [
    {
      type: "web_search_call",
      action: {
        type: "search",
        sources: [
          { type: "url", url: "https://docs.example.org/guide", title: "Guide officiel" },
          { type: "url", url: "https://news.example.org/item#section", title: "Article" },
          { type: "url", url: "javascript:alert(1)", title: "Invalid" },
        ],
      },
    },
    {
      type: "message",
      content: [{
        type: "output_text",
        text: "La documentation officielle confirme le comportement demandé. [source-1]",
        annotations: [{
          type: "url_citation",
          url: "https://docs.example.org/guide",
          title: "Guide officiel",
        }],
      }],
    },
  ],
  usage: { input_tokens: 900, output_tokens: 220, total_tokens: 1120 },
};

describe("KLYX OpenAI web research adapter", () => {
  it("fails closed unless the research opt-in and existing guarded provider controls are configured", () => {
    expect(() => assertKlyxOpenAiWebResearchConfigured({
      KLYX_EXTERNAL_COST_MODE: "guarded",
      OPENAI_API_KEY: "test",
    })).toThrow("KLYX_RESEARCH_WEB_SEARCH_DISABLED");

    expect(() => assertKlyxOpenAiWebResearchConfigured({
      ...guardedResearchEnv,
      KLYX_EXTERNAL_COST_MODE: "zero",
    })).toThrow("KLYX_EXTERNAL_COST_BLOCKED:openai:ZERO_COST_BLOCK");

    expect(() => assertKlyxOpenAiWebResearchConfigured(guardedResearchEnv)).not.toThrow();
  });

  it("stores only provider-returned HTTP sources with retrieval time and no invented publication date", () => {
    const result = parseKlyxOpenAiWebResearchResponse(providerPayload, {
      query: "Comment fonctionne le dispositif ?",
      retrievedAt: "2026-12-16T12:00:00.000Z",
    });

    expect(result.summary).toContain("documentation officielle");
    expect(result.sources).toHaveLength(2);
    expect(result.sources[0]).toMatchObject({
      id: "source-1",
      title: "Guide officiel",
      url: "https://docs.example.org/guide",
      domain: "docs.example.org",
      publicationDate: null,
      retrievedAt: "2026-12-16T12:00:00.000Z",
    });
    expect(result.sources[1]).toMatchObject({
      id: "source-2",
      url: "https://news.example.org/item",
      publicationDate: null,
    });
    expect(result.usage).toMatchObject({
      inputTokens: 900,
      outputTokens: 220,
      totalTokens: 1120,
      webSearchCalls: 1,
      webSearchToolCostMicroUsd: 10_000,
      estimatedTotalCostMicroUsd: 10_000 + 900 * 8 + 220 * 40,
    });
  });

  it("rejects provider responses without usage counters instead of recording an understated cost", () => {
    expect(() => parseKlyxOpenAiWebResearchResponse({
      ...providerPayload,
      usage: { total_tokens: 1120 },
    }, {
      query: "test",
      retrievedAt: "2026-12-16T12:00:00.000Z",
    })).toThrow("KLYX_RESEARCH_USAGE_METRICS_MISSING");
  });

  it("rejects non-search web tool actions even if they contain source-shaped data", () => {
    expect(() => parseKlyxOpenAiWebResearchResponse({
      output_text: "Not a search",
      output: [{
        type: "web_search_call",
        action: {
          type: "open_page",
          sources: [{ type: "url", url: "https://example.org", title: "Example" }],
        },
      }],
    }, {
      query: "test",
      retrievedAt: "2026-12-16T12:00:00.000Z",
    })).toThrow("KLYX_RESEARCH_WEB_SEARCH_CALL_COUNT_INVALID");
  });

  it("rejects responses without exactly one web search call or verifiable sources", () => {
    expect(() => parseKlyxOpenAiWebResearchResponse({ output_text: "No search", output: [] }, {
      query: "test", retrievedAt: "2026-12-16T12:00:00.000Z",
    })).toThrow("KLYX_RESEARCH_WEB_SEARCH_CALL_COUNT_INVALID");

    expect(() => parseKlyxOpenAiWebResearchResponse({
      output_text: "No source list",
      output: [{ type: "web_search_call", action: { type: "search", sources: [] } }],
    }, { query: "test", retrievedAt: "2026-12-16T12:00:00.000Z" })).toThrow("KLYX_RESEARCH_WEB_SEARCH_SOURCES_MISSING");
  });

  it("forces one bounded Responses web-search call and requests the complete source list", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(providerPayload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));

    const result = await executeKlyxOpenAiWebSearch({ query: "  Compare deux approches documentées  " }, {
      env: guardedResearchEnv,
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => new Date("2026-12-16T12:00:00.000Z"),
    });

    expect(result.query).toBe("Compare deux approches documentées");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestOptions] = fetchMock.mock.calls[0] as unknown as [RequestInfo | URL, RequestInit];
    expect(String(requestUrl)).toBe("https://api.openai.com/v1/responses");
    const body = JSON.parse(String(requestOptions.body));
    expect(body).toMatchObject({
      model: "gpt-6.3-astra",
      store: false,
      max_output_tokens: 700,
      max_tool_calls: 1,
      tool_choice: "required",
      include: ["web_search_call.action.sources"],
      tools: [{ type: "web_search", external_web_access: true, search_context_size: "low" }],
    });
    expect(requestOptions.headers).toMatchObject({
      Authorization: "Bearer test-key-not-a-real-secret",
    });
  });

  it("rejects invalid queries before provider execution", async () => {
    const fetchMock = vi.fn();
    await expect(executeKlyxOpenAiWebSearch({ query: "   " }, {
      env: guardedResearchEnv,
      fetchImpl: fetchMock as unknown as typeof fetch,
    })).rejects.toThrow("KLYX_RESEARCH_QUERY_INVALID");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});