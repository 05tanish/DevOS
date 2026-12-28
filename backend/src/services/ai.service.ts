import { env } from '../config/env';
import { fetchAiWithResilience } from '../utils/aiHttp';

/**
 * AI Research Service
 * Integrates with OpenAI API for intelligent content generation
 */

export interface ResearchResult {
  beginnerExplanation: string;
  interviewNotes: string;
  productionNotes: string;
  resourceLinks: string[];
  keyConcepts: string[];
}

export const aiService = {
  /**
   * Research a technical topic using AI
   */
  async researchTopic(query: string): Promise<ResearchResult> {
    // Check if OpenAI API key is configured
    if (!env.OPENAI_API_KEY) {
      console.warn('⚠️ OPENAI_API_KEY not configured, using fallback responses');
      return this.getFallbackResearch(query);
    }

    try {
      const prompt = this.buildResearchPrompt(query);
      
      const response = await fetchAiWithResilience(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: env.OPENAI_MODEL || 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content: 'You are a technical research assistant helping developers learn new technologies. Provide clear, concise, and accurate information.',
              },
              {
                role: 'user',
                content: prompt,
              },
            ],
            temperature: 0.7,
            max_tokens: 1500,
          }),
        },
        { provider: 'openai:research', timeoutMs: 20_000, maxRetries: 1 }
      );

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.statusText}`);
      }

      const data: any = await response.json();
      const content = data.choices[0]?.message?.content || '';
      
      return this.parseAIResponse(content, query);
    } catch (error) {
      console.error('AI research provider failed.');
      return this.getFallbackResearch(query);
    }
  },

  /**
   * Build a structured prompt for AI research
   */
  buildResearchPrompt(query: string): string {
    return `Research the following technical topic: "${query}"

Please provide a comprehensive but concise response in the following format:

## Beginner Explanation
[Explain what it is, why it matters, and basic use cases in 2-3 paragraphs]

## Interview Focus
[Key points developers should know for interviews, common questions, and important concepts]

## Production Tips
[Best practices, common pitfalls, performance considerations, and real-world usage]

## Key Concepts
[List 3-5 core concepts or terms, comma-separated]

## Resources
[2-3 recommended learning resources with URLs]

Keep each section concise and practical.`;
  },

  /**
   * Parse AI response into structured format
   */
  parseAIResponse(content: string, query: string): ResearchResult {
    const sections = {
      beginnerExplanation: '',
      interviewNotes: '',
      productionNotes: '',
      resourceLinks: [] as string[],
      keyConcepts: [] as string[],
    };

    try {
      // Split by markdown headers
      const beginnerMatch = content.match(/## Beginner Explanation\s*\n([\s\S]*?)(?=\n##|$)/i);
      const interviewMatch = content.match(/## Interview Focus\s*\n([\s\S]*?)(?=\n##|$)/i);
      const productionMatch = content.match(/## Production Tips\s*\n([\s\S]*?)(?=\n##|$)/i);
      const conceptsMatch = content.match(/## Key Concepts\s*\n([\s\S]*?)(?=\n##|$)/i);
      const resourcesMatch = content.match(/## Resources\s*\n([\s\S]*?)(?=\n##|$)/i);

      sections.beginnerExplanation = beginnerMatch?.[1]?.trim() || `Research topic: ${query}`;
      sections.interviewNotes = interviewMatch?.[1]?.trim() || 'Focus on core concepts and practical applications.';
      sections.productionNotes = productionMatch?.[1]?.trim() || 'Follow best practices and test thoroughly.';
      
      // Parse concepts (comma-separated list)
      const conceptsText = conceptsMatch?.[1]?.trim() || '';
      sections.keyConcepts = conceptsText.split(',').map(c => c.trim()).filter(Boolean).slice(0, 5);
      
      // Parse resources (look for URLs)
      const resourcesText = resourcesMatch?.[1] || '';
      const urlRegex = /https?:\/\/[^\s\)]+/g;
      sections.resourceLinks = (resourcesText.match(urlRegex) || []).slice(0, 3);

      return sections;
    } catch {
      console.error('AI research response could not be parsed.');
      return this.getFallbackResearch(query);
    }
  },

  /**
   * Fallback research when AI is not available
   */
  getFallbackResearch(query: string): ResearchResult {
    return {
      beginnerExplanation: `${query} is a technology used in software development. To learn more, search the official documentation and try building small projects.`,
      interviewNotes: `For interviews, focus on: What is ${query}? When to use it? Key features and trade-offs. Common use cases.`,
      productionNotes: `Best practices: Read official docs, follow community standards, test thoroughly, monitor performance.`,
      resourceLinks: [
        `https://www.google.com/search?q=${encodeURIComponent(query)}+tutorial`,
        `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}+explained`,
      ],
      keyConcepts: ['basics', 'implementation', 'best-practices'],
    };
  },

  /**
   * Generic text generation with bounded timeouts, retries, and Gemini -> OpenAI fallback.
   */
  async generateContent(prompt: string): Promise<string> {
    if (!env.GEMINI_API_KEY && !env.OPENAI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    if (env.GEMINI_API_KEY) {
      const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
      try {
        const response = await fetchAiWithResilience(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.7 },
            }),
          },
          { provider: `gemini:${model}`, timeoutMs: 20_000, maxRetries: 1 }
        );

        const result: any = await response.json();
        const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      } catch (err) {
        if (!env.OPENAI_API_KEY) throw err;
        console.warn('Gemini content generation failed; falling back to OpenAI.');
      }
    }

    if (env.OPENAI_API_KEY) {
      const model = env.OPENAI_MODEL || 'gpt-4o-mini';
      const response = await fetchAiWithResilience(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7,
            max_tokens: 2048,
          }),
        },
        { provider: `openai:${model}`, timeoutMs: 20_000, maxRetries: 1 }
      );
      const data: any = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new Error('Empty response from OpenAI');
      return text;
    }

    throw new Error('No AI provider succeeded');
  }
};
