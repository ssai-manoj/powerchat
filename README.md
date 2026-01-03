# PowerChat 🔌⚡

A browser extension that analyzes webpage content and provides AI-powered Q&A through a sleek glassmorphism chat interface.

![PowerChat](icons/icon-128.png)

## Features

- 🔍 **Page Context Awareness** - Understands the current webpage content
- 💬 **Premium UI** - Glassmorphism design with floating capsule input
- ⚙️ **Configurable** - bring your own API Key (OpenAI / Gemini)
- 🖱️ **Interactive** - Draggable trigger button and resizable chat window
- 🌐 **Cross-Browser** - Works on Chrome and Firefox

## Installation

### Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the `powerchat` folder
5. The extension icon will appear in your toolbar

### Firefox

1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on...**
3. Navigate to the `powerchat` folder and select `manifest-firefox.json`
4. The extension will be loaded temporarily (until Firefox restarts)

> **Note:** For permanent Firefox installation, the extension needs to be signed by Mozilla.

## Configuration

1. Click the PowerChat icon in your browser toolbar (or right-click → Options)
2. Select your AI provider (OpenAI or Google Gemini)
3. Enter your API key:
   - **OpenAI**: Get from [OpenAI Dashboard](https://platform.openai.com/api-keys)
   - **Gemini**: Get from [Google AI Studio](https://aistudio.google.com/app/apikey)
4. Choose your preferred model
5. Click **Save Settings**

## Usage

1. Visit any webpage
2. Click the **?** button (you can drag this button anywhere!)
3. Ask questions about the page or anything else
4. Resize the window using the top-left corner handle if needed

## File Structure

```
powerchat/
├── manifest.json           # Chrome manifest (Manifest V3)
├── manifest-firefox.json   # Firefox manifest
├── background/
│   └── service-worker.js   # API communication & storage
├── content/
│   ├── content.js          # Chat UI & user interaction
│   ├── extractor.js        # Page content extraction
│   └── styles.css          # Dark glassmorphism theme
├── options/
│   ├── options.html        # Settings page
│   ├── options.js          # Settings logic
│   └── options.css         # Settings styling
└── icons/
    ├── icon-16.png
    ├── icon-48.png
    └── icon-128.png
```

## Tech Stack

- **Manifest V3** - Modern extension architecture
- **Vanilla JavaScript** - No frameworks, minimal footprint
- **CSS Variables** - Easy theming and customization
- **Chrome Storage API** - Secure settings persistence

## Future Improvements

- [ ] Persistent chat history
- [ ] Custom system prompts
- [ ] Keyboard shortcuts
- [ ] Export conversations
- [ ] Multiple chat sessions

## License

MIT License - Feel free to modify and use!

---

Made with ❤️ using AI assistance
