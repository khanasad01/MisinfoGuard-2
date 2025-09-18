import { createTool } from "@mastra/core/tools";
import type { IMastraLogger } from "@mastra/core/logger";
import { z } from "zod";

const sendTelegramMessage = async ({
  chatId,
  message,
  parseMode = "Markdown",
  logger,
}: {
  chatId: string;
  message: string;
  parseMode?: "Markdown" | "HTML";
  logger?: IMastraLogger;
}): Promise<void> => {
  logger?.info("📤 [Telegram Response] Sending message", {
    chatId,
    messageLength: message.length,
    parseMode,
  });

  try {
    const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: parseMode,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      logger?.error("❌ [Telegram Response] Failed to send message", {
        status: response.status,
        statusText: response.statusText,
        errorData,
      });
      throw new Error(`Failed to send Telegram message: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    logger?.info("✅ [Telegram Response] Message sent successfully", {
      messageId: result.result?.message_id,
      chatId,
    });
  } catch (error) {
    logger?.error("❌ [Telegram Response] Error sending message", { error: String(error) });
    throw new Error(`Telegram API error: ${error}`);
  }
};

export const telegramResponseTool = createTool({
  id: "telegram-response-tool",
  description: "Sends formatted messages to Telegram users with misinformation analysis results",
  inputSchema: z.object({
    chatId: z.string().describe("Telegram chat ID to send the message to"),
    analysisResult: z.object({
      status: z.enum(["safe", "unverified", "fake"]).describe("Analysis result status"),
      confidence: z.number().min(0).max(100).describe("Confidence score"),
      why_card: z.string().describe("Explanation of the analysis"),
      flag_color: z.enum(["🟢", "🟡", "🔴"]).describe("Color-coded flag"),
      recommendation: z.string().describe("Action recommendation"),
    }).describe("Misinformation analysis result to format and send"),
    originalContent: z.string().describe("Original content that was analyzed"),
    includeComplaintOption: z.boolean().default(false).describe("Whether to include NCRP complaint generation option for fake content"),
  }),
  outputSchema: z.object({
    success: z.boolean().describe("Whether the message was sent successfully"),
    messageId: z.string().optional().describe("Telegram message ID if successful"),
  }),
  execute: async ({ context: { chatId, analysisResult, originalContent, includeComplaintOption }, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [Telegram Response Tool] Starting execution", {
      chatId,
      status: analysisResult.status,
      includeComplaintOption,
    });

    const currentTime = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    // Format the analysis result message
    let message = `
${analysisResult.flag_color} **TECHGINI ANALYSIS REPORT**

**STATUS:** ${analysisResult.status.toUpperCase()} (${analysisResult.confidence}% confidence)

**WHY CARD:**
${analysisResult.why_card}

**RECOMMENDATION:** 
${analysisResult.recommendation}

**ANALYZED BY:** Gemini AI + Fact-Check Database
**TIME:** ${currentTime}

---
प्रामाणिक जानकारी के लिए PIB Fact Check भी देखें: @PIBFactCheck`;

    // Add complaint generation option for fake content
    if (includeComplaintOption && analysisResult.status === "fake") {
      message += `

🚨 **IMPORTANT:** This content has been identified as fake news. You can generate an NCRP complaint to report this misinformation to authorities.

**To generate complaint:** Send me the message "generate complaint" and I'll create a formal complaint for cybercrime.gov.in`;
    }

    // Add usage tips
    message += `

**Need another analysis?** Just send me any suspicious content and I'll analyze it immediately!

🇮🇳 *Fighting misinformation, one analysis at a time.*`;

    try {
      await sendTelegramMessage({
        chatId,
        message,
        parseMode: "Markdown",
        logger,
      });

      logger?.info("✅ [Telegram Response Tool] Completed successfully", { chatId, status: analysisResult.status });

      return {
        success: true,
        messageId: "sent", // Telegram API returns message ID but we'll keep it simple
      };
    } catch (error) {
      logger?.error("❌ [Telegram Response Tool] Failed to send message", { error: String(error) });
      return {
        success: false,
      };
    }
  },
});