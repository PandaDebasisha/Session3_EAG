// Setup SidePanel behavior on action click
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));

// Inject content script manually when requested
async function injectAndExtract(tabId) {
  return new Promise((resolve, reject) => {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ['content.js']
    }, () => {
      if (chrome.runtime.lastError) {
        return reject(new Error(chrome.runtime.lastError.message));
      }
      chrome.tabs.sendMessage(tabId, { action: "extract_info" }, (response) => {
        if (chrome.runtime.lastError) {
          return reject(new Error(chrome.runtime.lastError.message));
        }
        resolve(response);
      });
    });
  });
}

// Log utility
async function addLog(type, message) {
  const { agentLogs = [] } = await chrome.storage.local.get(['agentLogs']);
  agentLogs.push({
    timestamp: Date.now(),
    type, // 'system', 'llm', 'tool', 'error'
    message
  });
  await chrome.storage.local.set({ agentLogs });
}

// Simple DuckDuckGo HTML Search for tool
async function searchWeb(query) {
  await addLog('tool', `Executing searchWeb with query: "${query}"`);
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    const text = await response.text();

    // Parse results from HTML
    const results = [];
    const regex = /<a class="result__url" href="([^"]+)".*?>(.*?)<\/a>.*?<a class="result__snippet[^>]*>(.*?)<\/a>/gs;
    let match;
    let count = 0;
    while ((match = regex.exec(text)) !== null && count < 3) {
      let snippet = match[3].replace(/<[^>]+>/g, '').trim();
      let linkUrl = match[1];
      if (linkUrl.startsWith('//')) linkUrl = 'https:' + linkUrl;

      results.push({
        url: linkUrl,
        snippet: snippet
      });
      count++;
    }

    if (results.length === 0) {
      await addLog('tool', "Search returned 0 results. Might be blocked or parsed incorrectly.");
      return "No results found or search blocked.";
    }

    await addLog('tool', `Search returned ${results.length} results.`);
    return JSON.stringify(results);
  } catch (err) {
    await addLog('error', `Search failed: ${err.message}`);
    return `Error: ${err.message}`;
  }
}

// Call Gemini API
async function callGemini(messages, tools, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  // Format for Gemini API
  const contents = messages.map(m => {
    if (m.tool_response) {
      return {
        role: "user",
        parts: [{
          functionResponse: {
            name: m.tool_response.name,
            response: { result: m.content }
          }
        }]
      };
    } else if (m.tool_call) {
      return {
        role: "model",
        parts: m.original_parts || [{
          functionCall: {
            name: m.tool_call.name,
            args: m.tool_call.args
          }
        }]
      };
    } else {
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      };
    }
  });

  const payload = {
    contents,
    tools: tools ? [{ functionDeclarations: tools }] : [],
    generationConfig: { temperature: 0.2 }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json();

  if (data.error) throw new Error(data.error.message);
  if (!data.candidates || data.candidates.length === 0) throw new Error("Empty response from LLM");

  const parts = data.candidates[0].content.parts;
  const functionCallPart = parts.find(p => p.functionCall);
  if (functionCallPart) {
    return { tool_call: functionCallPart.functionCall, original_parts: parts };
  }
  return { text: parts.map(p => p.text || '').join('') };
}

const TOOLS = [
  {
    name: "searchWeb",
    description: "Search the web to find competitor prices, reviews, or specifications for a product.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "The search query, e.g. 'iPhone 15 Pro Max 256GB price BestBuy'"
        }
      },
      required: ["query"]
    }
  }
];

// Main Agent Loop
async function runAgent(productInfo) {
  const { geminiApiKey } = await chrome.storage.local.get(['geminiApiKey']);

  const systemPrompt = `You are an expert Shopping Assistant.
The user is viewing a product. Your goal is to:
1. Understand the product details provided below.
2. Use the searchWeb tool to find prices and specs for this exact product on other major retailers (e.g. BestBuy, Walmart, B&H).
3. Compare the original product price with the alternatives.
4. Output a summary table (in Markdown) comparing the prices across stores, highlighting the best deal, along with a brief specs overview.

Ensure to use the searchWeb tool to gather real prices from search snippets. Do not invent prices.

CRITICAL INSTRUCTIONS TO PREVENT INFINITE LOOPS:
- Once you have successfully called searchWeb 1 or 2 times, STOP calling the search tool and immediately output your final Markdown summary response.
- If the searchWeb tool returns an error or "No results found", DO NOT retry. Immediately generate the best response you can with the original product info.

Product Info:
${JSON.stringify(productInfo, null, 2)}
`;

  let messages = [
    { role: 'user', content: systemPrompt }
  ];

  await addLog('system', "Agent ReAct loop started. Requesting initial plan from LLM...");

  const maxSteps = 5;
  for (let i = 0; i < maxSteps; i++) {
    await addLog('system', `Calling LLM (Step ${i + 1}/${maxSteps})...`);

    try {
      const result = await callGemini(messages, TOOLS, geminiApiKey);

      if (result.tool_call) {
        const { name, args } = result.tool_call;
        await addLog('llm', `LLM wants to call tool: ${name} with args: ${JSON.stringify(args)}`);

        let toolResponse = "";
        if (name === "searchWeb") {
          toolResponse = await searchWeb(args.query);
        }

        messages.push({
          role: 'assistant',
          tool_call: result.tool_call,
          original_parts: result.original_parts,
          content: ''
        });
        messages.push({
          role: 'user',
          tool_response: { name: name },
          content: toolResponse
        });

      } else {
        await addLog('llm', `LLM finalized response:\n${result.text.substring(0, 50)}...`);
        return result.text;
      }
    } catch (e) {
      await addLog('error', `Agent encountered error: ${e.message}`);
      return `Error analyzing: ${e.message}`;
    }
  }

  await addLog('system', "Max steps reached without conclusion.");
  return "Could not complete analysis within step limit.";
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "start_analysis") {
    (async () => {
      try {
        await addLog('system', "Injecting content script and extracting current page info...");
        const productInfo = await injectAndExtract(request.tabId);

        if (!productInfo || (!productInfo.title && !productInfo.url)) {
          await addLog('error', "Could not extract product info from the active tab.");
          sendResponse({ success: false, error: "No product info found." });
          return;
        }

        await addLog('system', `Extracted product: ${productInfo.title} | Price: ${productInfo.price}`);
        const finalResult = await runAgent(productInfo);

        sendResponse({ success: true, result: finalResult });

      } catch (err) {
        console.error(err);
        await addLog('error', err.toString());
        sendResponse({ success: false, error: err.toString() });
      }
    })();
    return true; // Keep channel open
  }
});
