# 🛒 Shopping Copilot Chrome Extension

An **agent-based AI shopping assistant** that lives straight in your Chrome Side Panel. Navigating to any major shopping page, the Shopping Copilot uses a sophisticated but lightweight ReAct (Reasoning and Acting) loop powered natively by Gemini APIs to automatically extract the context of the page, search the web for competitor prices, and formulate a detailed markdown comparison.

<div align="center">
  <img src="https://img.shields.io/badge/Manifest_V3-Ready-success?style=for-the-badge&logo=googlechrome" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Gemini_API-Integrated-blue?style=for-the-badge&logo=googlebard" alt="Gemini API" />
</div>

## ✨ Features

- **🛍️ Contextual Web Scraping**: Automatically identifies product titles, pricing details, and spec bullets from the active browser tab without heavy third-party SDKs. 
- **🌐 Autonomous Web Search**: Empowers the AI agent with a native `searchWeb` tool, allowing it to leverage DuckDuckGo HTML fallbacks to scour multiple competitors for better deals entirely within the browser context.
- **🤖 Transparent ReAct AI**: Rather than standard black-box LLM processing, the extension provides deep logging into the AI’s iterative thoughts and steps. 
- **💾 Audit Logs & Export**: Inspect every prompt, tool execution step, and error natively in a dedicated "Logs" tab inside the side panel. With one click, download an audit file to a standardized `.txt` file onto your machine.
- **💅 Premium Glassmorphism UI**: High-end styling implementation integrating smooth CSS interactions inside a slick dark mode interface. 

---

## 🚀 Getting Started

Since this relies directly on Google's LLM ecosystem and side-loading capabilities, you will install this locally in developer mode.

### Prerequisites

- Google Chrome (Version 114 or higher for full Side Panel API capability)
- A [Google AI Studio API Key](https://aistudio.google.com/app/apikey) (Free)

### Installation

1. **Clone or Download** this repository to your local machine.
2. Open Google Chrome and navigate to `chrome://extensions/` in your address bar.
3. Toggle the **Developer mode** switch in the top right corner.
4. Click **Load unpacked** in the top left corner and select the folder containing this extension (`Session3`).
5. Pin the extension to your Chrome toolbar for easy access!

---

## 🛠️ Configuration & Usage

1. **Set your API Key:** Click the extension icon to force open the Side Panel. Navigate to the **Settings** tab and paste your Gemini API Key. Hit Save.
2. **Find a Product:** Head over to an e-commerce platform (e.g., Amazon, BestBuy, B&H Photo) and open a specific product detail page.
3. **Analyze:** Once the page loads, open the Side Panel and jump to the **Compare** tab. Click **"Analyze Current Page"**.
4. **View Execution:** Switch over to the **Logs** tab and watch the Agent initialize its tools, search the web, and synthesize the info in real-time. Wait for it to finish and then digest the clean Markdown comparison structure provided!

## 📂 Architecture Stack

- **Extension Schema**: Manifest V3 
- **LLM Integration**: Direct `fetch` implementation routing against `v1beta/models/gemini-3-flash-preview` 
- **Component Styling**: Vanilla CSS + Google Fonts ('Inter')
- **Script Security**: Promise-wrapped robust injection trapping `runtime.lastError`

## 📝 License

Distributed under the MIT License. Feel free to fork, build, and extend!
