const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const { GoogleGenerativeAI } = require("@google/generative-ai");

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

function safeParseJSON(text) {
  try {
    const cleanText = text.replace(/```json|```/g, "").trim();
    return JSON.parse(cleanText);
  } catch (err) {
    throw new Error("AI response was not valid JSON format.");
  }
}

app.post("/generate", async (req, res) => {
  try {
    const { content, language } = req.body;

    if (!content || !language) {
      return res.status(400).json({ error: "Content and language are required." });
    }

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash", 
      generationConfig: {
        maxOutputTokens: 1000,
        temperature: 0.1, // Keep low for grounded output
        responseMimeType: "application/json"
      }
    });

    // PROMPT ENGINEERING: Added language detection and strict English-only requirement
    const prompt = `
      STEP 1: Detect the language of the "Input Content".
      STEP 2: If the language is NOT English, return exactly this JSON: {"error": "please provide content in english"}.
      STEP 3: If it IS English, proceed to localize it into ${language} following these rules:
      
      - Rewrite professionally in ${language}. Meaning must stay identical. No new facts.
      - SEO TITLE: Localized to ${language}, max 12 words.
      - URL SLUG: Lowercase, hyphen-separated, Latin characters only (phonetic transliteration for Hindi/Gujarati).
      - TAGS: 3-7 relevant tags in ${language}.

      Input Content: "${content}"

      Return ONLY valid JSON matching this schema:
      {
        "title": "string",
        "slug": "string",
        "content": "string",
        "tags": ["string"],
        "error": null
      }
    `;

    const result = await model.generateContent(prompt);
    const response = safeParseJSON(result.response.text());

    // Check if the AI returned the language error
    if (response.error) {
      return res.status(400).json({ error: response.error });
    }

    res.json(response);

  } catch (err) {
    console.error("Server Error:", err.message);
    res.status(500).json({ error: "An error occurred while processing your request." });
  }
});

app.listen(5000, () => console.log("Server running on http://localhost:5000"));