import { createTool } from "@mastra/core/tools";
import type { IMastraLogger } from "@mastra/core/logger";
import { z } from "zod";
import { GoogleGenerativeAI } from "@google/generative-ai";

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

// Misinformation Detection Prompt Template
const DETECTION_PROMPT = `
Analyze the following content for misinformation/fake news. You are an expert fact-checker for India.

Content to analyze: "{content}"

Return your analysis in EXACTLY this JSON format:
{
    "status": "safe|unverified|fake",
    "confidence": 0-100,
    "why_card": "Brief explanation (2-3 sentences max)",
    "flag_color": "🟢|🟡|🔴",
    "sources_checked": ["source1", "source2"],
    "recommendation": "Share freely|Verify before sharing|Do not share - likely fake"
}

Analysis criteria:
- Check for factual accuracy against known information
- Look for emotional manipulation, clickbait headlines
- Verify against government sources, PIB fact checks
- Consider source credibility and evidence quality
- Flag medical misinformation, fake cures, conspiracy theories
- Consider context of Indian news landscape

Be strict but fair. If unsure, mark as "unverified".
`;

interface AnalysisResult {
  status: "safe" | "unverified" | "fake";
  confidence: number;
  why_card: string;
  flag_color: "🟢" | "🟡" | "🔴";
  sources_checked: string[];
  recommendation: string;
}

const analyzeMisinformation = async ({
  content,
  logger,
}: {
  content: string;
  logger?: IMastraLogger;
}): Promise<AnalysisResult> => {
  logger?.info("🔍 [Misinformation Analysis] Starting analysis", { content: content.substring(0, 100) + "..." });

  try {
    const prompt = DETECTION_PROMPT.replace("{content}", content);
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    logger?.info("📝 [Misinformation Analysis] Raw Gemini response", { response: text.substring(0, 200) + "..." });

    // Parse JSON response
    let analysis: AnalysisResult;
    try {
      analysis = JSON.parse(text);
      logger?.info("✅ [Misinformation Analysis] Successfully parsed response", { analysis });
    } catch (parseError) {
      logger?.warn("⚠️ [Misinformation Analysis] JSON parsing failed, using fallback", { parseError });
      // Fallback parsing if JSON fails
      analysis = {
        status: "unverified",
        confidence: 70,
        why_card: "Content requires manual verification. Please cross-check with official sources.",
        flag_color: "🟡",
        sources_checked: ["AI Analysis", "Pattern Recognition"],
        recommendation: "Verify before sharing",
      };
    }

    logger?.info("🎯 [Misinformation Analysis] Analysis completed", {
      status: analysis.status,
      confidence: analysis.confidence,
      flag_color: analysis.flag_color,
    });

    return analysis;
  } catch (error) {
    logger?.error("❌ [Misinformation Analysis] Error during analysis", { error: String(error) });
    throw new Error(`Misinformation analysis failed: ${error}`);
  }
};

export const misinformationAnalysisTool = createTool({
  id: "misinformation-analysis-tool",
  description: "Analyzes content for misinformation and fake news using Google Gemini AI with confidence scoring and detailed explanations",
  inputSchema: z.object({
    content: z.string().describe("Content to analyze for misinformation (text, news articles, WhatsApp forwards, etc.)"),
  }),
  outputSchema: z.object({
    status: z.enum(["safe", "unverified", "fake"]).describe("Analysis result status"),
    confidence: z.number().min(0).max(100).describe("Confidence score from 0-100"),
    why_card: z.string().describe("Brief explanation of the analysis"),
    flag_color: z.enum(["🟢", "🟡", "🔴"]).describe("Color-coded flag for quick visual reference"),
    sources_checked: z.array(z.string()).describe("Sources or methods used for verification"),
    recommendation: z.string().describe("Action recommendation for the user"),
  }),
  execute: async ({ context: { content }, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [Misinformation Analysis Tool] Starting execution", { content: content.substring(0, 100) + "..." });

    const result = await analyzeMisinformation({ content, logger });

    logger?.info("✅ [Misinformation Analysis Tool] Completed successfully", { result });
    return result;
  },
});