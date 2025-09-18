import { createTool } from "@mastra/core/tools";
import type { IMastraLogger } from "@mastra/core/logger";
import { z } from "zod";

// NCRP Complaint Template
const NCRP_TEMPLATE = `
**CYBER CRIME COMPLAINT - MISINFORMATION/FAKE NEWS**

**COMPLAINANT DETAILS:**
Name: [Your Full Name]
Mobile: [Your Mobile Number]  
Email: [Your Email ID]
Address: [Your Complete Address]

**INCIDENT DETAILS:**
Date of Incident: {date}
Platform: {platform}
Category: Misinformation/Fake News/Cyber Defamation

**DESCRIPTION:**
I received/encountered misinformation content through {platform}. The content has been analyzed using AI fact-checking tools and found to be {status} with {confidence}% confidence.

**CONTENT DETAILS:**
Original Content: "{content}"

**AI ANALYSIS REPORT:**
Status: {status}
Confidence Level: {confidence}%
Reason: {why_card}
Sources Verified: {sources}

**EVIDENCE:**
Screenshots and chat forwarding details attached.
Content spreader details: [If known]

**REQUEST:**
I request FIR registration and appropriate action against the source/spreader of this misinformation under:
- Section 66D of IT Act 2000 (Cheating by personation using computers)
- Section 79 of IT Act 2000 (Intermediary liability)
- IPC sections for defamation/public mischief as applicable

**DECLARATION:**
I hereby declare that the above information is true and correct to the best of my knowledge.

Date: {date}
Complainant Signature: [Your Name]

---
**NOTE:** Copy this text and paste it on https://cybercrime.gov.in
Fill in your personal details where indicated with [brackets].
`;

const generateNcrpComplaint = async ({
  content,
  analysisResult,
  platform = "Telegram/WhatsApp Forward",
  logger,
}: {
  content: string;
  analysisResult: {
    status: string;
    confidence: number;
    why_card: string;
    sources_checked: string[];
  };
  platform?: string;
  logger?: IMastraLogger;
}): Promise<string> => {
  logger?.info("📄 [NCRP Complaint] Generating complaint", {
    contentLength: content.length,
    status: analysisResult.status,
    platform,
  });

  const currentDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  // Truncate content if too long
  const truncatedContent = content.length > 200 ? content.substring(0, 200) + "..." : content;

  const complaint = NCRP_TEMPLATE
    .replace(/{date}/g, currentDate)
    .replace(/{platform}/g, platform)
    .replace(/{content}/g, truncatedContent)
    .replace(/{status}/g, analysisResult.status.toUpperCase())
    .replace(/{confidence}/g, String(analysisResult.confidence))
    .replace(/{why_card}/g, analysisResult.why_card)
    .replace(/{sources}/g, analysisResult.sources_checked.join(", "));

  logger?.info("✅ [NCRP Complaint] Complaint generated successfully", {
    complaintLength: complaint.length,
    date: currentDate,
  });

  return complaint;
};

export const ncrpComplaintTool = createTool({
  id: "ncrp-complaint-tool",
  description: "Generates a formal NCRP (National Cyber Crime Reporting Portal) complaint for misinformation and fake news cases",
  inputSchema: z.object({
    content: z.string().describe("The misinformation content to report"),
    analysisResult: z.object({
      status: z.string().describe("Analysis status (safe/unverified/fake)"),
      confidence: z.number().describe("Confidence percentage"),
      why_card: z.string().describe("Explanation of the analysis"),
      sources_checked: z.array(z.string()).describe("Sources used for verification"),
    }).describe("Analysis result from misinformation detection"),
    platform: z.string().default("Telegram/WhatsApp Forward").describe("Platform where misinformation was encountered"),
  }),
  outputSchema: z.object({
    complaint: z.string().describe("Formatted NCRP complaint ready for submission"),
    instructions: z.string().describe("Instructions for filing the complaint"),
  }),
  execute: async ({ context: { content, analysisResult, platform }, mastra }) => {
    const logger = mastra?.getLogger();
    logger?.info("🔧 [NCRP Complaint Tool] Starting execution", {
      contentLength: content.length,
      status: analysisResult.status,
      platform,
    });

    const complaint = await generateNcrpComplaint({
      content,
      analysisResult,
      platform,
      logger,
    });

    const instructions = `
**Next Steps to File Your Complaint:**
1. Copy the above complaint text
2. Visit: https://cybercrime.gov.in
3. Register an account if you don't have one
4. Click "File a Complaint"
5. Paste the complaint text in the description field
6. Fill in your personal details where indicated with [brackets]
7. Attach screenshots as evidence
8. Submit the complaint

**Important:** Keep the complaint reference number for tracking purposes.
`;

    logger?.info("✅ [NCRP Complaint Tool] Completed successfully", {
      complaintLength: complaint.length,
      instructionsLength: instructions.length,
    });

    return {
      complaint,
      instructions,
    };
  },
});