interface GeminiModelInfo {
  name: string;
  supportedGenerationMethods?: string[];
}

export async function fetchAvailableGeminiModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    if (!res.ok) {
      console.warn(`Notice: Unable to query available models (${res.status}). Falling back to defaults.`);
      return [];
    }
    const data = (await res.json()) as { models?: GeminiModelInfo[] };
    return (data.models ?? [])
      .filter(m => m.supportedGenerationMethods?.includes("generateContent"))
      .map(m => m.name.replace(/^models\//, ""));
  } catch (err) {
    console.warn("Notice: Network error querying Gemini models; falling back to defaults:", err);
    return [];
  }
}

function scoreModel(modelName: string, wantDeep: boolean): number {
  let score = 0;
  const lower = modelName.toLowerCase();

  // Exclude non-chat/non-text or specialized models
  if (
    lower.includes("embedding") ||
    lower.includes("aqa") ||
    lower.includes("imagen") ||
    lower.includes("tts") ||
    lower.includes("whisper") ||
    lower.includes("live") ||
    lower.includes("transcribe") ||
    lower.includes("image") ||
    lower.includes("omni") ||
    lower.includes("genie") ||
    lower.includes("lyria") ||
    lower.includes("decision") ||
    lower.includes("robotics") ||
    lower.includes("nano-banana") ||
    lower.includes("native-audio") ||
    lower.includes("computer-use") ||
    lower.includes("customtools")
  ) {
    return -1000;
  }

  const isDeepTier = lower.includes("carbon") || lower.includes("neon") || lower.includes("pro");
  const isGemini4Fast = lower.includes("helium") || lower.includes("hydrogen");
  const isFlash = lower.includes("flash");
  const isFastTier = isGemini4Fast || isFlash;

  if (wantDeep) {
    if (isDeepTier) score += 1000;
    else if (isGemini4Fast) score += 300;
    else if (isFlash) score += 200;
  } else {
    if (isFastTier) score += 1000;
    else if (isDeepTier) score += 200;
    if (lower.includes("lite")) score -= 50;
  }

  // Version weighting: e.g. gemini-4 -> 400, gemini-3.8 -> 380, gemini-2.5 -> 250
  const versionMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (versionMatch) {
    const major = parseInt(versionMatch[1], 10);
    const minor = versionMatch[2] ? parseInt(versionMatch[2], 10) : 0;
    score += major * 100 + minor * 10;
  } else if (lower.includes("helium")) {
    score += 400;
  }

  if (lower.includes("latest")) score += 15;
  if (lower.includes("stable")) score += 10;
  if (lower.includes("preview")) score -= 5;
  if (lower.includes("exp")) score -= 15;

  return score;
}

export async function resolveGeminiModelCandidates(
  apiKey: string,
  options: { deep?: boolean; explicitModel?: string }
): Promise<string[]> {
  const explicit = options.explicitModel?.trim();
  const wantDeep = Boolean(options.deep);

  const available = await fetchAvailableGeminiModels(apiKey);

  const fallbackList = wantDeep
    ? ["gemini-helium", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.6-flash"]
    : ["gemini-3.8-flash", "gemini-helium", "gemini-4-hydrogen", "gemini-3.6-flash"];

  let candidates: string[] = [];

  if (available.length > 0) {
    const ranked = [...available]
      .filter(m => scoreModel(m, wantDeep) > -500)
      .sort((a, b) => scoreModel(b, wantDeep) - scoreModel(a, wantDeep));
    const availableFallbacks = fallbackList.filter(m => available.includes(m));
    candidates = [...ranked.slice(0, 3), ...availableFallbacks, ...ranked.slice(3)];
  } else {
    candidates = fallbackList;
  }

  // If user passed a specific explicit model other than 'auto', prepend it as primary candidate
  if (explicit && explicit.toLowerCase() !== "auto") {
    candidates = [explicit, ...candidates.filter(m => m !== explicit)];
  }

  // Deduplicate and return top 8 models (keeps top ranked plus free-tier fallbacks)
  const uniqueCandidates = Array.from(new Set(candidates)).slice(0, 8);
  console.warn(`Model rotation pool (${wantDeep ? "deep" : "standard"}):`, uniqueCandidates);
  return uniqueCandidates;
}

export async function resolveGeminiModel(
  apiKey: string,
  options: { deep?: boolean; explicitModel?: string }
): Promise<string> {
  const candidates = await resolveGeminiModelCandidates(apiKey, options);
  return candidates[0];
}
