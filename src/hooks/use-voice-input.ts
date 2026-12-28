import { useState, useCallback, useRef } from "react";

export interface VoiceResult {
  width?: number;
  height?: number;
  motor?: boolean;
  gearbox?: boolean;
  completeSize?: boolean;
  bearingRate?: number;
  rawText: string;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bfeet\b|\bfoot\b|\bft\b|\bफुट\b|\bफ़ुट\b|\bफीट\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseDimensions(text: string): VoiceResult {
  const raw = text;
  const lower = normalizeText(text);
  const result: VoiceResult = { rawText: raw };

  // 1. Extract width via keyword: "width 10" or "विड्थ 10"
  const widthKw = /(?:width|विड्थ|विड्त|विद्थ|चौड़ाई)\s*(\d+(?:\.\d+)?)/i;
  const wMatch = lower.match(widthKw);
  if (wMatch) result.width = parseFloat(wMatch[1]);

  // 2. Extract height via keyword: "height 8" or "हाइट 8"
  const heightKw = /(?:height|हाइट|हाईट|ऊंचाई|ऊँचाई)\s*(\d+(?:\.\d+)?)/i;
  const hMatch = lower.match(heightKw);
  if (hMatch) result.height = parseFloat(hMatch[1]);

  // 3. Fallback: pattern like "10 by 8", "10 x 8", "10 बाय 8"
  if (result.width === undefined || result.height === undefined) {
    const dimPattern = /(\d+(?:\.\d+)?)\s*(?:by|x|×|बाय|बाई|into|in to|इन टू|इंटू)\s*(\d+(?:\.\d+)?)/i;
    const match = lower.match(dimPattern);
    if (match) {
      if (result.width === undefined) result.width = parseFloat(match[1]);
      if (result.height === undefined) result.height = parseFloat(match[2]);
    }
  }

  // 4. Detect motor
  if (/without\s*motor|बिना\s*मोटर|no\s*motor|मोटर\s*नहीं|मोटर\s*मत/i.test(lower)) {
    result.motor = false;
  } else if (/motor|मोटर/i.test(lower)) {
    result.motor = true;
  }

  // 5. Detect gearbox
  if (/without\s*gearbox|बिना\s*गियरबॉक्स|no\s*gearbox/i.test(lower)) {
    result.gearbox = false;
  } else if (/gearbox|गियरबॉक्स|gear\s*box|गियर\s*बॉक्स|गियरबॉक्स\s*वाला/i.test(lower)) {
    result.gearbox = true;
  }

  // 6. Detect "complete size"
  if (/complete\s*size|कम्पलीट\s*साइज|कंप्लीट\s*साइज|पूरा\s*साइज/i.test(lower)) {
    result.completeSize = true;
  }

  // 7. Detect bearing rate
  const bearingMatch = lower.match(/bearing\s*rate\s*(\d+(?:\.\d+)?)/i);
  if (bearingMatch) {
    result.bearingRate = parseFloat(bearingMatch[1]);
  }

  return result;
}

export function useVoiceInput(onResult: (result: VoiceResult) => void) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState<VoiceResult | null>(null);
  const recognitionRef = useRef<any>(null);

  const startListening = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setTranscript("Speech recognition not supported");
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = "hi-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsListening(true);
      setTranscript("");
      setSummary(null);
    };

    recognition.onresult = (event: any) => {
      const text = Array.from(event.results)
        .map((r: any) => r[0].transcript)
        .join(" ");
      setTranscript(text);

      if (event.results[0].isFinal) {
        const parsed = parseDimensions(text);
        setSummary(parsed);
        onResult(parsed);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  }, [onResult]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  return { isListening, transcript, summary, startListening, stopListening };
}
