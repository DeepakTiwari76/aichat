import { useState, useRef, useEffect } from "react";
import { Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult:
    | ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => any)
    | null;
  onend: ((this: SpeechRecognition, ev: Event) => any) | null;
  onerror: ((this: SpeechRecognition, ev: any) => any) | null;
  start(): void;
  stop(): void;
}

// Utility function to detect language from text
const detectLanguageFromText = (text: string): "hi-IN" | "en-US" => {
  // Check for Hindi characters (Devanagari script)
  const hindiPattern = /[\u0900-\u097F]/;
  // Check for common Hindi words in Roman script
  const hindiRomanPattern =
    /(kya|hai|hain|aap|main|mera|meri|kaise|kahan|kab|kyun|namaskar|namaste|dhanyawad|shukriya)/i;

  // Check for transliterated English words in Devanagari script
  const transliteratedEnglishPattern =
    /(व्हाट|इस|योर|नेम|हाउ|आर|यू|व्हेयर|व्हेन|व्हाइ|थैंक|यू|गुड|मॉर्निंग|इवनिंग|नाइट|हैलो|बाय|ओके|यस|नो|कैन|यू|हेल्प|मी|आई|वांट|टू|नो|अबाउट|टेल|मी|डू|यू|नो|कैन|यू|एक्सप्लेन)/i;

  // Common English words in Devanagari
  const englishWordsInHindi =
    /(हैलो|बाय|ओके|यस|नो|थैंक|यू|सॉरी|प्लीज|एक्सक्यूज|मी|हेल्प|वांट|नो|टेल|एक्सप्लेन)/i;

  // If it contains transliterated English or common English words in Hindi script, treat as English
  if (
    transliteratedEnglishPattern.test(text) ||
    englishWordsInHindi.test(text)
  ) {
    return "en-US";
  }

  // If it contains Hindi words in Roman script, treat as Hindi
  if (hindiRomanPattern.test(text)) {
    return "hi-IN";
  }

  // If it contains Hindi script but not transliterated English, treat as Hindi
  if (hindiPattern.test(text)) {
    return "hi-IN";
  }

  return "en-US";
};

export default function Index() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [response, setResponse] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [language, setLanguage] = useState<"hi-IN" | "en-US">("hi-IN");
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  useEffect(() => {
    if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();

      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.maxAlternatives = 3;

      recognitionRef.current.onresult = (event) => {
        let finalTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          // Detect language from user input and switch automatically
          const detectedLanguage = detectLanguageFromText(finalTranscript);
          if (detectedLanguage !== language) {
            setLanguage(detectedLanguage);
            console.log("Auto-switched language to:", detectedLanguage);
          }

          setTranscript(finalTranscript);
          handleSendMessage(finalTranscript);
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const handleSendMessage = async (message: string) => {
    setIsLoading(true);
    try {
      // Detect language on frontend too for consistency
      const detectedLang = detectLanguageFromText(message);
      console.log(
        `Frontend detected language: ${detectedLang} for message: "${message}"`,
      );

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          detectedLanguage: detectedLang,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.response) {
        setResponse(data.response);

        // Text-to-speech for response
        if ("speechSynthesis" in window && window.speechSynthesis) {
          const speakText = (text: string) => {
            // Validate text input
            if (!text || text.trim().length === 0) {
              console.warn("Empty text provided to TTS, skipping");
              return;
            }

            if (text.length > 1000) {
              console.warn("Text too long for TTS, truncating");
              text = text.substring(0, 1000) + "...";
            }

            // Cancel any ongoing speech
            speechSynthesis.cancel();

            const utterance = new SpeechSynthesisUtterance(text.trim());

            // Detect language and set appropriate voice
            const isHindi = /[\u0900-\u097F]/.test(text);

            // Get available voices
            let voices = speechSynthesis.getVoices();

            // Log available voices for debugging
            console.log(
              "Available voices:",
              voices.map((v) => ({ name: v.name, lang: v.lang })),
            );

            if (isHindi) {
              // Try multiple strategies to find Hindi voice
              let hindiVoice = voices.find((voice) => voice.lang === "hi-IN");
              if (!hindiVoice)
                hindiVoice = voices.find((voice) =>
                  voice.lang.startsWith("hi"),
                );
              if (!hindiVoice)
                hindiVoice = voices.find((voice) =>
                  voice.name.toLowerCase().includes("hindi"),
                );
              if (!hindiVoice)
                hindiVoice = voices.find((voice) =>
                  voice.name.toLowerCase().includes("indian"),
                );
              if (!hindiVoice)
                hindiVoice = voices.find((voice) => voice.lang.includes("IN"));

              if (hindiVoice && hindiVoice.localService !== false) {
                utterance.voice = hindiVoice;
                console.log(
                  "Using Hindi voice:",
                  hindiVoice.name,
                  hindiVoice.lang,
                  "localService:",
                  hindiVoice.localService,
                );
              } else if (hindiVoice) {
                console.warn(
                  "Hindi voice found but not local service, using anyway:",
                  hindiVoice.name,
                );
                utterance.voice = hindiVoice;
              } else {
                console.warn(
                  "No Hindi voice found, using default with hi-IN language",
                );
              }
              utterance.lang = "hi-IN";

              // Update language state to match detected language
              setLanguage("hi-IN");
            } else {
              // Find English voice
              let englishVoice = voices.find((voice) => voice.lang === "en-US");
              if (!englishVoice)
                englishVoice = voices.find((voice) =>
                  voice.lang.startsWith("en"),
                );
              if (!englishVoice)
                englishVoice = voices.find((voice) => voice.default);

              if (englishVoice && englishVoice.localService !== false) {
                utterance.voice = englishVoice;
                console.log(
                  "Using English voice:",
                  englishVoice.name,
                  englishVoice.lang,
                  "localService:",
                  englishVoice.localService,
                );
              } else if (englishVoice) {
                console.warn(
                  "English voice found but not local service, using anyway:",
                  englishVoice.name,
                );
                utterance.voice = englishVoice;
              } else {
                console.warn("No English voice found, using default");
              }
              utterance.lang = "en-US";

              // Update language state to match detected language
              setLanguage("en-US");
            }

            // Set speech parameters
            utterance.rate = 0.8;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;

            // Add comprehensive error handling
            utterance.onerror = (event: any) => {
              console.error("Speech synthesis error details:", {
                error: event.error,
                type: event.type,
                target: event.target,
                text: text.substring(0, 50) + "...",
                voice: utterance.voice?.name,
                lang: utterance.lang,
              });

              // Try fallback strategies
              if (
                event.error === "voice-unavailable" ||
                event.error === "language-unavailable"
              ) {
                console.log("Trying fallback voice...");

                // Clear the specific voice and try with just language
                const fallbackUtterance = new SpeechSynthesisUtterance(text);
                fallbackUtterance.lang = utterance.lang;
                fallbackUtterance.rate = 0.8;
                fallbackUtterance.pitch = 1.0;
                fallbackUtterance.volume = 1.0;

                fallbackUtterance.onerror = (fallbackEvent: any) => {
                  console.error(
                    "Fallback TTS also failed:",
                    fallbackEvent.error,
                  );

                  // Last resort: try with default browser settings
                  if (fallbackEvent.error !== "synthesis-failed") {
                    const defaultUtterance = new SpeechSynthesisUtterance(text);
                    speechSynthesis.speak(defaultUtterance);
                  }
                };

                speechSynthesis.speak(fallbackUtterance);
              }
            };

            utterance.onstart = () => {
              console.log("Speech synthesis started");
            };

            utterance.onend = () => {
              console.log("Speech synthesis completed successfully");
            };

            // Cancel any ongoing speech before starting new one
            speechSynthesis.cancel();

            // Check if speechSynthesis is in a valid state
            const safeSpeech = () => {
              if (speechSynthesis.speaking) {
                console.log("Speech still in progress, waiting...");
                setTimeout(safeSpeech, 100);
                return;
              }

              if (speechSynthesis.paused) {
                speechSynthesis.resume();
              }

              try {
                speechSynthesis.speak(utterance);
              } catch (error) {
                console.error("Error calling speechSynthesis.speak:", error);
              }
            };

            // Add a small delay to ensure cancellation is complete
            setTimeout(safeSpeech, 150);
          };

          // Handle voice loading
          if (speechSynthesis.getVoices().length === 0) {
            speechSynthesis.onvoiceschanged = () => {
              speakText(data.response);
            };
          } else {
            speakText(data.response);
          }
        }
      } else {
        setResponse("Sorry, I received an empty response. Please try again.");
      }
    } catch (error) {
      console.error("Error:", error);
      setResponse("Sorry, I encountered an error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      if (recognitionRef.current) {
        // Set language but also enable auto-detection
        recognitionRef.current.lang = language;

        // Add error handler to try alternate language if recognition fails
        recognitionRef.current.onerror = (event) => {
          console.log("Speech recognition error:", event.error);
          if (
            event.error === "no-speech" ||
            event.error === "language-not-supported"
          ) {
            const altLang = language === "hi-IN" ? "en-US" : "hi-IN";
            console.log("Trying alternate language:", altLang);
            recognitionRef.current!.lang = altLang;
          }
        };

        recognitionRef.current.start();
        setIsListening(true);
        setTranscript("");
        setResponse("");
      }
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="flex justify-between items-center p-6">
        <div className="flex items-center space-x-2">
          <div className="text-2xl font-bold text-foreground">REVOLT</div>
        </div>
        <div className="flex items-center space-x-4">
          {/* Language Toggle */}
          <Button
            variant="ghost"
            size="sm"
            className="text-sm px-3 py-1 border rounded-md"
            onClick={() =>
              setLanguage(language === "hi-IN" ? "en-US" : "hi-IN")
            }
          >
            {language === "hi-IN" ? "हिं" : "EN"}
          </Button>
          {/* Dark Mode Toggle */}
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full w-12 h-6 bg-gray-200 dark:bg-gray-700 relative"
            onClick={() => document.documentElement.classList.toggle("dark")}
          >
            <div className="w-4 h-4 bg-white rounded-full shadow-md transform transition-transform dark:translate-x-6"></div>
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 -mt-20">
        <div className="text-center max-w-2xl mx-auto">
          {/* Robot Avatar */}
          <div className="mb-8">
            <div className="w-24 h-24 mx-auto mb-6 relative">
              <div className="w-full h-full bg-revolt-green rounded-full flex items-center justify-center text-white text-4xl font-bold shadow-lg">
                🤖
              </div>
              <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-revolt-blue rounded-full flex items-center justify-center">
                <div className="w-3 h-3 bg-white rounded-full"></div>
              </div>
            </div>
          </div>

          {/* Title */}
          <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-12">
            Talk to Rev
          </h1>

          {/* Voice Button */}
          <div className="mb-8">
            <Button
              onClick={toggleListening}
              className={`w-20 h-20 rounded-full transition-all duration-300 shadow-lg hover:shadow-xl ${
                isListening
                  ? "bg-red-500 hover:bg-red-600 animate-pulse"
                  : "bg-revolt-blue hover:bg-blue-600"
              }`}
              disabled={isLoading}
            >
              {isListening ? (
                <MicOff className="w-8 h-8 text-white" />
              ) : (
                <Mic className="w-8 h-8 text-white" />
              )}
            </Button>
          </div>

          {/* Status and Transcript */}
          <div className="space-y-4 min-h-[120px]">
            {isListening && (
              <p className="text-gray-600 dark:text-gray-400 animate-pulse">
                Listening...
              </p>
            )}

            {transcript && (
              <div className="bg-gray-100 dark:bg-gray-800 rounded-lg p-4">
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                  You said:
                </p>
                <p className="text-foreground">{transcript}</p>
              </div>
            )}

            {isLoading && (
              <p className="text-gray-600 dark:text-gray-400 animate-pulse">
                Rev is thinking...
              </p>
            )}

            {response && (
              <div className="bg-revolt-blue/10 dark:bg-revolt-blue/20 rounded-lg p-4">
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                  Rev says:
                </p>
                <p className="text-foreground">{response}</p>
              </div>
            )}
          </div>

          {/* Voice Test Buttons */}
          <div className="flex space-x-4 mb-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const voices = speechSynthesis.getVoices();
                console.log(
                  "Available voices:",
                  voices.map((v) => ({ name: v.name, lang: v.lang })),
                );

                const testText =
                  language === "hi-IN"
                    ? "नमस्ते, मैं Rev हूं"
                    : "Hello, I am Rev";
                const utterance = new SpeechSynthesisUtterance(testText);

                if (language === "hi-IN") {
                  const hindiVoice = voices.find(
                    (v) => v.lang.includes("hi") || v.lang.includes("IN"),
                  );
                  if (hindiVoice) utterance.voice = hindiVoice;
                  utterance.lang = "hi-IN";
                } else {
                  const englishVoice = voices.find((v) =>
                    v.lang.includes("en"),
                  );
                  if (englishVoice) utterance.voice = englishVoice;
                  utterance.lang = "en-US";
                }

                speechSynthesis.speak(utterance);
              }}
            >
              Test Voice
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const voices = speechSynthesis.getVoices();
                alert(
                  `Available voices: ${voices.length}\n\nHindi voices: ${
                    voices
                      .filter(
                        (v) => v.lang.includes("hi") || v.lang.includes("IN"),
                      )
                      .map((v) => v.name)
                      .join(", ") || "None found"
                  }`,
                );
              }}
            >
              Show Voices
            </Button>
          </div>

          {/* Instructions */}
          <p className="text-gray-600 dark:text-gray-400 text-sm mt-8">
            {language === "hi-IN"
              ? "माइक्रोफोन बटन ��बाएं और Rev से बात करना शुरू करें, आपका Revolt Motors का AI असिस्टेंट"
              : "Click the microphone button and start talking to Rev, your AI assistant from Revolt Motors"}
          </p>
        </div>
      </main>
    </div>
  );
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}
