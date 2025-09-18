import { createStep, createWorkflow } from "../inngest";
import { z } from "zod";
import { techginiAgent } from "../agents/techginiAgent";

const step1 = createStep({
  id: "use-techgini-agent",
  description: "Process user message with Techgini misinformation detection agent",
  inputSchema: z.object({
    message: z.string().describe("Raw Telegram message from user"),
    threadId: z.string().describe("Thread ID for conversation memory"),
    chatId: z.string().describe("Telegram chat ID"),
  }),
  outputSchema: z.object({
    response: z.string().describe("Agent's response with analysis results"),
    chatId: z.string().describe("Chat ID passed through for next step"),
  }),
  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🤖 [Techgini Workflow - Step 1] Starting agent processing", {
      messageLength: inputData.message.length,
      threadId: inputData.threadId,
    });

    try {
      const { text } = await techginiAgent.generate([
        { role: "user", content: inputData.message }
      ], {
        resourceId: "bot",
        threadId: inputData.threadId,
        maxSteps: 5, // Allow multiple tool calls for complex analysis
      });

      logger?.info("✅ [Techgini Workflow - Step 1] Agent processing completed", {
        responseLength: text.length,
        threadId: inputData.threadId,
      });

      // Pass through chatId from input
      return { response: text, chatId: inputData.chatId };
    } catch (error) {
      logger?.error("❌ [Techgini Workflow - Step 1] Agent processing failed", {
        error: String(error),
        threadId: inputData.threadId,
      });
      
      // Return a user-friendly error message
      return {
        response: `❌ **तकनीकी समस्या / Technical Problem**

Sorry, मुझे आपके message को analyze करने में कुछ problem आई है।

**कृपया यह करें / Please try:**
• अपना message दोबारा भेजें
• कुछ देर बाद try करें
• छोटा message भेजें

**Manual Verification:**
• PIB Fact Check: @PIBFactCheck
• NCRP Portal: cybercrime.gov.in

मैं जल्दी ही वापस काम करने लगूंगा! 🙏`,
        chatId: inputData.chatId
      };
    }
  }
});

const step2 = createStep({
  id: "send-telegram-reply",
  description: "Send the agent's response back to Telegram user",
  inputSchema: z.object({
    response: z.string().describe("Agent's response to send"),
    chatId: z.string().describe("Telegram chat ID to send message to"),
  }),
  outputSchema: z.object({
    sent: z.boolean().describe("Whether the message was sent successfully"),
  }),
  execute: async ({ inputData, mastra }) => {
    const logger = mastra?.getLogger();
    const { response, chatId } = inputData;
    logger?.info("📤 [Techgini Workflow - Step 2] Sending response to Telegram", {
      chatId,
      responseLength: response.length,
    });

    try {
      const telegramResponse = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: response,
          parse_mode: "Markdown",
        }),
      });

      if (!telegramResponse.ok) {
        const errorData = await telegramResponse.text();
        logger?.error("❌ [Techgini Workflow - Step 2] Failed to send Telegram message", {
          status: telegramResponse.status,
          statusText: telegramResponse.statusText,
          errorData,
        });
        return { sent: false };
      }

      const result = await telegramResponse.json();
      logger?.info("✅ [Techgini Workflow - Step 2] Message sent successfully", {
        messageId: result.result?.message_id,
        chatId,
      });

      return { sent: true };
    } catch (error) {
      logger?.error("❌ [Techgini Workflow - Step 2] Error sending message", {
        error: String(error),
        chatId,
      });
      return { sent: false };
    }
  }
});

export const techginiWorkflow = createWorkflow({
  id: "techgini-workflow",
  description: "Techgini misinformation detection workflow for Telegram bot",
  inputSchema: z.object({
    message: z.string().describe("Telegram message content"),
    threadId: z.string().describe("Thread ID for conversation memory"),
    chatId: z.string().describe("Telegram chat ID for response"),
  }),
  outputSchema: z.object({
    sent: z.boolean().describe("Whether response was sent successfully"),
  }),
})
  .then(step1)
  .then(step2)
  .commit();