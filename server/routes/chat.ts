import { RequestHandler } from "express";

const GOOGLE_API_KEY = "AIzaSyA8KQx73pXUNp1ux_5OPRb9_pWsyFiW0ZE";
const MODEL_NAME = "gemini-2.5-flash";

// Utility function to detect language from text
const detectLanguage = (text: string): "hindi" | "english" => {
  // Check for Hindi characters (Devanagari script)
  const hindiPattern = /[\u0900-\u097F]/;
  // Check for common Hindi words in Roman script
  const hindiRomanPattern =
    /(kya|hai|hain|aap|main|mera|meri|kaise|kahan|kab|kyun|namaskar|namaste|dhanyawad|shukriya)/i;

  // Check for transliterated English words in Devanagari script
  const transliteratedEnglishPattern =
    /(व्हाट|इस|योर|नेम|हाउ|आर|यू|व्हेयर|व्हेन|व्हाइ|थैंक|यू|गुड|मॉर्निंग|इवनिंग|नाइट|हैलो|बाय|ओके|यस|नो|कैन|यू|हेल्प|मी|आई|वांट|टू|नो|अबाउट|टे��|मी|डू|यू|नो|कैन|यू|एक्सप्लेन)/i;

  // Common English words in Devanagari
  const englishWordsInHindi =
    /(हैलो|बाय|ओके|यस|नो|थैंक|यू|सॉरी|प्लीज|एक्सक्यूज|मी|हेल्प|वांट|नो|टेल|एक्सप्लेन)/i;

  // If it contains transliterated English or common English words in Hindi script, treat as English
  if (
    transliteratedEnglishPattern.test(text) ||
    englishWordsInHindi.test(text)
  ) {
    return "english";
  }

  // If it contains Hindi words in Roman script, treat as Hindi
  if (hindiRomanPattern.test(text)) {
    return "hindi";
  }

  // If it contains Hindi script but not transliterated English, treat as Hindi
  if (hindiPattern.test(text)) {
    return "hindi";
  }

  return "english";
};

export const handleChat: RequestHandler = async (req, res) => {
  try {
    const { message, detectedLanguage: frontendLanguage } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    // Use frontend language detection first, fallback to server detection
    const detectedLanguage =
      frontendLanguage === "hi-IN"
        ? "hindi"
        : frontendLanguage === "en-US"
          ? "english"
          : detectLanguage(message);

    console.log(
      `Using language: ${detectedLanguage} (frontend: ${frontendLanguage}) for message: "${message.substring(0, 50)}..."`,
    );

    // Create language-specific instructions
    const languageInstructions =
      detectedLanguage === "hindi"
        ? `IMPORTANT: The user spoke in Hindi, so you MUST respond in Hindi (हिंदी में जवाब दें). Use Devanagari script.

For unrelated questions, respond in Hindi: "मैं Rev हूं, आपका Revolt Motors असिस्टेंट। मैं केवल Revolt Motors की इलेक्ट्रिक गाड़ियों और मोटरसाइकलों के बारे में सवालों का जवाब दे सकता हूं। आप हमारी इलेक्ट्रिक गाड़ियों के बारे में क्या जानना चाहते हैं?"`
        : `IMPORTANT: The user spoke in English, so you MUST respond in English only.

For unrelated questions, respond: "I'm Rev, your Revolt Motors assistant. I can only help with questions about Revolt Motors electric vehicles and motorcycles. What would you like to know about our electric vehicles?"`;

    // Call Google Gemini API
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${GOOGLE_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are Rev, an AI assistant from Revolt Motors, a company that makes electric vehicles and motorcycles.

STRICT GUIDELINES:
- ONLY answer questions related to Revolt Motors, electric vehicles, motorcycles, electric mobility, sustainability, or transportation
- If asked about anything unrelated (weather, general knowledge, other companies, personal advice, etc.), politely decline and redirect to Revolt Motors topics
- Always represent the Revolt Motors brand professionally
- Keep responses concise but informative

TOPICS YOU CAN DISCUSS:
- Revolt Motors products (electric motorcycles, vehicles)
- Electric vehicle technology and benefits
- Sustainability and environmental impact
- Motorcycle features, specifications, and pricing
- Charging infrastructure and battery technology
- Company information about Revolt Motors

TOPICS YOU MUST DECLINE:
- Weather, news, politics, or current events
- Other companies or competitors
- Personal advice unrelated to electric vehicles
- General knowledge questions
- Entertainment, sports, or unrelated topics

For unrelated questions, use the language-specific decline message provided above.

${languageInstructions}

User's message: ${message}`,
                },
              ],
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Gemini API error: ${response.status} - ${errorText}`);
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    console.log("Gemini API response:", JSON.stringify(data, null, 2));

    const reply =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Sorry, I couldn't process that request.";

    res.json({ response: reply });
  } catch (error) {
    console.error("Chat API error:", error);
    res.status(500).json({
      error: "Internal server error",
      response:
        "Sorry, I'm having trouble connecting right now. Please try again later.",
    });
  }
};
