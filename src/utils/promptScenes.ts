/**
 * Utilities for the optional Generate Prompt feature, individual scene management,
 * and deterministic scene division.
 */

export interface PromptScene {
  id: string;
  part: number;
  label: string;
  content: string;
  char_count: number;
}

export interface GeneratePromptConfig {
  enabled: boolean;
  entry_mode: 'complete' | 'individual';
  prompt: string;
  num_scenes: number;
  scenes: PromptScene[];
  has_individual_scenes: boolean;
}

/**
 * Deterministically divides a prewritten prompt into a specified number of parts (scenes).
 *
 * Rules:
 * 1. Preserves the original text, order, and meaningful line breaks.
 * 2. Never divides in the middle of words or breaks sentences abruptly when possible.
 * 3. Does not invent, rewrite, or omit any prompt content.
 * 4. Labels each part cleanly ("Part 1", "Part 2", ...).
 */
export function dividePromptIntoScenes(
  rawPrompt: string,
  requestedScenes: number = 1
): PromptScene[] {
  const text = (rawPrompt || '').trim();
  const numScenes = Math.max(1, Math.min(20, Math.floor(requestedScenes || 1)));

  // If prompt is empty or only 1 scene requested, return single part
  if (!text || numScenes <= 1) {
    return [
      {
        id: 'scene-1',
        part: 1,
        label: 'Part 1',
        content: text,
        char_count: text.length,
      },
    ];
  }

  // Check if the prompt already contains explicit scene / part indicators
  // matching the requested count (e.g. "[Scene 1]", "Part 1:", "1.", etc.)
  const explicitMarkerRegex = /(?:^|\n+)(?:(?:\[?(?:Scene|Part|Shot|Prompt|Section)\s*(\d+)\]?)|(?:(\d+)[\.:\)])\s*)/gi;
  const matches = Array.from(text.matchAll(explicitMarkerRegex));

  if (matches.length === numScenes) {
    const parts: string[] = [];
    for (let i = 0; i < matches.length; i++) {
      const startIndex = matches[i].index! + matches[i][0].length;
      const endIndex = i < matches.length - 1 ? matches[i + 1].index! : text.length;
      const sectionContent = text.slice(startIndex, endIndex).trim();
      parts.push(sectionContent);
    }

    if (parts.length === numScenes && parts.every((p) => p.length > 0)) {
      return parts.map((content, idx) => ({
        id: `scene-${idx + 1}`,
        part: idx + 1,
        label: `Part ${idx + 1}`,
        content,
        char_count: content.length,
      }));
    }
  }

  // Structural boundary division:
  // Split into atomic units using the best natural boundary available
  // 1. Paragraph breaks (\n\n+)
  // 2. Single line breaks (\n+)
  // 3. Sentences ([.!?]\s+)
  // 4. Words (\s+)
  let units: string[] = [];

  const paragraphs = text.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length >= numScenes) {
    units = paragraphs;
  } else {
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    if (lines.length >= numScenes) {
      units = lines;
    } else {
      const sentences = text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (sentences.length >= numScenes) {
        units = sentences;
      } else {
        units = text.split(/\s+/).filter(Boolean);
      }
    }
  }

  // Calculate target character length per scene
  const totalLength = units.reduce((acc, u) => acc + u.length, 0);
  const targetLen = Math.ceil(totalLength / numScenes);

  const scenes: PromptScene[] = [];
  let currentChunk: string[] = [];
  let currentLen = 0;
  let unitIndex = 0;

  for (let s = 1; s <= numScenes; s++) {
    if (s === numScenes) {
      while (unitIndex < units.length) {
        currentChunk.push(units[unitIndex]);
        unitIndex++;
      }
      const finalContent = currentChunk.join('\n\n').trim();
      scenes.push({
        id: `scene-${s}`,
        part: s,
        label: `Part ${s}`,
        content: finalContent,
        char_count: finalContent.length,
      });
      break;
    }

    const remainingScenes = numScenes - s;
    while (unitIndex < units.length) {
      const remainingUnits = units.length - unitIndex;
      if (remainingUnits <= remainingScenes && currentChunk.length > 0) {
        break;
      }

      const nextUnit = units[unitIndex];
      const nextLen = currentLen + nextUnit.length;

      if (currentChunk.length > 0 && nextLen > targetLen && Math.abs(currentLen - targetLen) < Math.abs(nextLen - targetLen)) {
        break;
      }

      currentChunk.push(nextUnit);
      currentLen += nextUnit.length;
      unitIndex++;

      if (currentLen >= targetLen) {
        break;
      }
    }

    const sceneContent = currentChunk.join('\n\n').trim();
    scenes.push({
      id: `scene-${s}`,
      part: s,
      label: `Part ${s}`,
      content: sceneContent,
      char_count: sceneContent.length,
    });

    currentChunk = [];
    currentLen = 0;
  }

  return scenes;
}

/**
 * Combines an ordered list of individual scenes into a single prompt text.
 */
export function combineScenesIntoPrompt(scenes: PromptScene[]): string {
  if (!scenes || scenes.length === 0) return '';
  return scenes
    .map((s) => s.content.trim())
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Extracts GeneratePromptConfig from target_audience or post metadata.
 * Robust against stringified JSON, direct objects, and nested generate_prompt keys.
 */
export function parseGeneratePromptConfig(targetAudience: any, post?: any): GeneratePromptConfig {
  // Check direct post row columns first (as stored in Supabase)
  const directPrompt =
    typeof post?.generate_prompt === 'string' && post.generate_prompt.trim()
      ? post.generate_prompt.trim()
      : typeof post?.prompt === 'string' && post.prompt.trim()
      ? post.prompt.trim()
      : '';

  const directEnabled =
    post?.generate_prompt_enabled !== undefined && post?.generate_prompt_enabled !== null
      ? Boolean(post.generate_prompt_enabled)
      : undefined;

  const directNumScenes =
    typeof post?.scene_count === 'number' && post.scene_count > 0
      ? post.scene_count
      : Array.isArray(post?.scenes) && post.scenes.length > 0
      ? post.scenes.length
      : undefined;

  let directScenes: PromptScene[] = [];
  if (Array.isArray(post?.scenes) && post.scenes.length > 0) {
    directScenes = post.scenes.map((s: any, idx: number) => {
      if (typeof s === 'string') {
        return {
          id: `scene-${idx + 1}`,
          part: idx + 1,
          label: `Part ${idx + 1}`,
          content: s,
          char_count: s.length,
        };
      }
      return {
        id: s.id || `scene-${idx + 1}`,
        part: typeof s.part === 'number' ? s.part : idx + 1,
        label: typeof s.label === 'string' && s.label.trim() ? s.label.trim() : `Part ${idx + 1}`,
        content: typeof s.content === 'string' ? s.content : typeof s.prompt === 'string' ? s.prompt : '',
        char_count: typeof s.content === 'string' ? s.content.length : 0,
      };
    });
  }

  // Fallback to targetAudience if direct columns are not present
  let parsed: any = targetAudience;
  if (typeof targetAudience === 'string') {
    try {
      parsed = JSON.parse(targetAudience);
    } catch {
      parsed = {};
    }
  }

  const data = (typeof parsed === 'object' && parsed !== null)
    ? (parsed.generate_prompt || parsed)
    : {};

  const rawPrompt =
    directPrompt ||
    (typeof data.prompt === 'string'
      ? data.prompt
      : typeof parsed?.prompt === 'string'
      ? parsed.prompt
      : '');

  const numScenes =
    directNumScenes ||
    (typeof data.num_scenes === 'number' && data.num_scenes > 0
      ? data.num_scenes
      : typeof parsed?.num_scenes === 'number' && parsed.num_scenes > 0
      ? parsed.num_scenes
      : 1);

  const isExplicitlyEnabled =
    directEnabled !== undefined
      ? directEnabled
      : data.enabled !== undefined
      ? Boolean(data.enabled)
      : parsed?.prompt_enabled !== undefined
      ? Boolean(parsed.prompt_enabled)
      : parsed?.enabled !== undefined
      ? Boolean(parsed.enabled)
      : false;

  const rawScenes =
    directScenes.length > 0
      ? directScenes
      : Array.isArray(data.scenes) && data.scenes.length > 0
      ? data.scenes
      : Array.isArray(parsed?.scenes) && parsed.scenes.length > 0
      ? parsed.scenes
      : Array.isArray(parsed?.parts) && parsed.parts.length > 0
      ? parsed.parts
      : [];

  let parsedScenes: PromptScene[] = [];
  if (rawScenes.length > 0) {
    parsedScenes = rawScenes.map((s: any, idx: number) => {
      if (typeof s === 'string') {
        return {
          id: `scene-${idx + 1}`,
          part: idx + 1,
          label: `Part ${idx + 1}`,
          content: s,
          char_count: s.length,
        };
      }
      return {
        id: s.id || `scene-${idx + 1}`,
        part: typeof s.part === 'number' ? s.part : idx + 1,
        label: typeof s.label === 'string' && s.label.trim() ? s.label.trim() : `Part ${idx + 1}`,
        content: typeof s.content === 'string' ? s.content : typeof s.prompt === 'string' ? s.prompt : '',
        char_count: typeof s.content === 'string' ? s.content.length : 0,
      };
    });
  } else if (rawPrompt.trim()) {
    parsedScenes = dividePromptIntoScenes(rawPrompt, numScenes);
  }

  const hasIndividualScenes = Boolean(
    directScenes.length > 0 ||
      data.has_individual_scenes ||
      data.entry_mode === 'individual' ||
      parsed?.has_individual_scenes ||
      parsedScenes.length > 0
  );

  const hasPromptContent =
    rawPrompt.trim().length > 0 || parsedScenes.some((s) => s.content.trim().length > 0);

  const config: GeneratePromptConfig = {
    enabled: Boolean(isExplicitlyEnabled && hasPromptContent),
    entry_mode: hasIndividualScenes ? 'individual' : 'complete',
    prompt: rawPrompt || combineScenesIntoPrompt(parsedScenes),
    num_scenes: parsedScenes.length > 0 ? parsedScenes.length : numScenes,
    scenes: parsedScenes,
    has_individual_scenes: hasIndividualScenes,
  };

  return config;
}

/**
 * Serializes GeneratePromptConfig for storage into target_audience (JSONB).
 * Produces a clean object representation.
 */
export function serializeGeneratePromptConfig(config: GeneratePromptConfig): any {
  if (!config.enabled) {
    return {
      enabled: false,
      entry_mode: 'complete',
      prompt: '',
      num_scenes: 1,
      has_individual_scenes: false,
      scenes: [],
    };
  }

  let finalPrompt = (config.prompt || '').trim();
  let finalScenes: PromptScene[] = [];
  const entryMode = config.entry_mode || 'complete';
  const hasIndividualScenes = entryMode === 'individual' || Boolean(config.has_individual_scenes);

  if (Array.isArray(config.scenes) && config.scenes.length > 0 && config.scenes.some((s) => s.content.trim())) {
    finalScenes = config.scenes.map((s, idx) => ({
      id: s.id || `scene-${idx + 1}`,
      part: idx + 1,
      label: s.label?.trim() || `Part ${idx + 1}`,
      content: s.content || '',
      char_count: (s.content || '').length,
    }));
    if (!finalPrompt.trim()) {
      finalPrompt = combineScenesIntoPrompt(finalScenes);
    }
  } else {
    const numScenes = Math.max(1, Math.min(20, config.num_scenes || 1));
    finalScenes = dividePromptIntoScenes(finalPrompt, numScenes);
  }

  if (!finalPrompt.trim() && finalScenes.every((s) => !s.content.trim())) {
    return {
      enabled: false,
      entry_mode: 'complete',
      prompt: '',
      num_scenes: 1,
      has_individual_scenes: false,
      scenes: [],
    };
  }

  const payload = {
    enabled: true,
    entry_mode: entryMode,
    prompt: finalPrompt,
    num_scenes: finalScenes.length,
    has_individual_scenes: hasIndividualScenes,
    scenes: finalScenes,
    generate_prompt: {
      enabled: true,
      entry_mode: entryMode,
      prompt: finalPrompt,
      num_scenes: finalScenes.length,
      has_individual_scenes: hasIndividualScenes,
      scenes: finalScenes,
    },
  };

  return payload;
}

/**
 * Safely extracts genuine "Who It's For" bullet items (List of strings) from target_audience.
 * Explicitly ignores metadata objects and JSON keys like code_blocks, link_info, generate_prompt, etc.
 */
export function extractAudienceItems(targetAudience: any): string[] {
  if (!targetAudience) return [];
  let parsed: any = targetAudience;
  if (typeof targetAudience === 'string') {
    try {
      parsed = JSON.parse(targetAudience);
    } catch {
      return [];
    }
  }

  // If target_audience is already a pure array of strings
  if (Array.isArray(parsed)) {
    return parsed.filter(
      (item): item is string =>
        typeof item === 'string' &&
        item.trim().length > 0 &&
        !item.trim().startsWith('{') &&
        !item.trim().startsWith('[')
    );
  }

  if (typeof parsed === 'object' && parsed !== null) {
    // If it has a designated items or who_its_for or audience array
    const candidates = parsed.items || parsed.who_its_for || parsed.audience;
    if (Array.isArray(candidates)) {
      return candidates.filter(
        (item): item is string =>
          typeof item === 'string' &&
          item.trim().length > 0 &&
          !item.trim().startsWith('{') &&
          !item.trim().startsWith('[')
      );
    }

    // Check numeric keys "0", "1", ... from object spread of former arrays
    const numericKeys = Object.keys(parsed)
      .filter((k) => /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b));

    if (numericKeys.length > 0) {
      const result: string[] = [];
      for (const k of numericKeys) {
        const val = parsed[k];
        if (
          typeof val === 'string' &&
          val.trim().length > 0 &&
          !val.trim().startsWith('{') &&
          !val.trim().startsWith('[')
        ) {
          result.push(val.trim());
        }
      }
      if (result.length > 0) return result;
    }
  }

  return [];
}

/**
 * Strips any previously embedded Generate Prompt HTML containers, prompt boxes,
 * and duplicate scene cards from article body HTML so prompt text never leaks into article text.
 */
export function stripGeneratePromptSection(contentHtml: string): string {
  if (!contentHtml) return '';
  let cleaned = contentHtml;

  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(cleaned, 'text/html');

      // 1. Remove explicit prompt containers
      doc.querySelectorAll(
        '.article-generate-prompt-container, [data-generate-prompt], .generate-prompt-scenes, .prompt-box-main, .prompt-scene-item'
      ).forEach((el) => el.remove());

      // 2. Remove pre elements marked as prompt-box
      doc.querySelectorAll('pre.prompt-box').forEach((el) => el.remove());

      cleaned = doc.body.innerHTML;
    } catch {
      // Fallback to regex below
    }
  }

  // Regex fallbacks
  cleaned = cleaned
    .replace(/<div[^>]*data-generate-prompt="true"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*class="[^"]*article-generate-prompt-container[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*class="[^"]*generate-prompt-scenes[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*class="[^"]*prompt-box-main[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<pre[^>]*class="[^"]*prompt-box[^"]*"[^>]*>[\s\S]*?<\/pre>/gi, '');

  return cleaned.trim();
}

/**
 * Attaches an optional, beautifully styled Generate Prompt section at the end of the article HTML.
 * If disabled or unconfigured, returns the clean content without any empty containers or reserved space.
 */
export function attachGeneratePromptToContent(
  contentHtml: string,
  config: GeneratePromptConfig
): string {
  const cleaned = stripGeneratePromptSection(contentHtml || '');

  if (!config.enabled) {
    return cleaned;
  }

  const promptText = (config.prompt || '').trim();
  const scenes = Array.isArray(config.scenes) && config.scenes.length > 0
    ? config.scenes
    : dividePromptIntoScenes(promptText, config.num_scenes || 1);

  if (!promptText && scenes.every((s) => !s.content.trim())) {
    return cleaned;
  }

  // Escape HTML helper
  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  // Render individual scene blocks if more than 1 scene exists
  const scenesHtml =
    scenes.length > 1
      ? `
    <div class="generate-prompt-scenes" style="margin-top: 18px; display: flex; flex-direction: column; gap: 14px;">
      <div style="font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A8; margin-bottom: 4px;">
        Scenes (${scenes.length} Parts)
      </div>
      ${scenes
        .map(
          (s) => `
        <div class="prompt-scene-item" data-scene-part="${s.part}" style="background-color: #0E1424; border: 1px solid #1E2638; border-radius: 12px; padding: 14px 16px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
            <span style="font-size: 12px; font-weight: 700; color: #00E5FF; text-transform: uppercase; letter-spacing: 0.05em;">
              ${escapeHtml(s.label)}
            </span>
            <span style="font-size: 11px; color: #5A6378; font-family: monospace;">
              ${s.content.length} chars
            </span>
          </div>
          <div style="font-family: 'JetBrains Mono', 'Roboto Mono', monospace; font-size: 14px; line-height: 1.6; color: #F3F4F6; white-space: pre-wrap; word-break: break-word;">
            ${escapeHtml(s.content)}
          </div>
        </div>
      `
        )
        .join('')}
    </div>
  `
      : '';

  // Render complete prompt container matching MixPrompt reference screenshots
  const promptBoxHtml = `
<div class="article-generate-prompt-container" data-generate-prompt="true" style="margin-top: 40px; margin-bottom: 24px; padding: 24px; border-radius: 18px; background: linear-gradient(180deg, #111728 0%, #0A0E1A 100%); border: 1px solid #1E2A4A; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; border-bottom: 1px solid #1E2638; padding-bottom: 14px;">
    <div style="display: flex; align-items: center; gap: 10px;">
      <span style="display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 8px; background: linear-gradient(135deg, #E040FB 0%, #00E5FF 100%); color: #FFFFFF; font-size: 16px;">
        ✨
      </span>
      <div>
        <h3 style="margin: 0; font-size: 17px; font-weight: 700; color: #FFFFFF; letter-spacing: -0.01em;">
          MixPrompt
        </h3>
        <span style="font-size: 12px; color: #8A93A8;">
          Prewritten Article Prompt • ${scenes.length} ${scenes.length === 1 ? 'Scene' : 'Scenes'}
        </span>
      </div>
    </div>
    <span style="font-size: 11px; font-weight: 700; color: #00E5FF; background-color: rgba(0, 229, 255, 0.1); border: 1px solid rgba(0, 229, 255, 0.3); padding: 4px 10px; border-radius: 20px; text-transform: uppercase;">
      All Scenes Ready
    </span>
  </div>

  <div class="prompt-box-main" style="background-color: #0E1424; border: 1px solid #1E2638; border-radius: 14px; padding: 18px; margin-bottom: 16px;">
    <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A8; margin-bottom: 8px;">
      Full Prompt
    </div>
    <div style="font-family: 'JetBrains Mono', 'Roboto Mono', monospace; font-size: 14.5px; line-height: 1.65; color: #FFFFFF; white-space: pre-wrap; word-break: break-word;">
      ${escapeHtml(promptText || combineScenesIntoPrompt(scenes))}
    </div>
  </div>

  ${scenesHtml}

  <div style="margin-top: 18px; padding-top: 14px; border-top: 1px solid #1E2638; display: flex; align-items: center; justify-content: flex-start;">
    <button type="button" class="prompt-copy-btn" data-copy-button="true" style="height: 42px; padding: 0 22px; border-radius: 12px; background: linear-gradient(90deg, #E040FB 0%, #00E5FF 100%); color: #0A0E1A; font-size: 14px; font-weight: 700; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 14px rgba(0, 229, 255, 0.25);">
      <span>✨ Copy Prompt</span>
    </button>
  </div>
</div>`.trim();

  return `${cleaned}\n\n${promptBoxHtml}`;
}
