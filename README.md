# Kureita AI Backend

AI-powered video generation backend for Remotion Studio using OpenAI GPT-4.

## Features

- 🎬 Generates Remotion component code from natural language
- 💬 Maintains conversation context
- 🔌 WebSocket communication with Remotion Studio
- 🤖 Powered by GPT-4o-mini

## Prerequisites

- Node.js 18+ or Bun
- OpenAI API key

## Setup

1. **Install dependencies:**

```bash
bun install
# or
npm install
```

2. **Create `.env` file:**

```bash
cp .env.example .env
```

3. **Add your OpenAI API key to `.env`:**

```env
OPENAI_API_KEY=your_api_key_here
```

## Running

### Development (with auto-reload):
```bash
bun run dev
# or
npm run dev
```

### Production:
```bash
bun run start
# or
npm start
```

The server will start on **port 8000** and wait for connections from Remotion Studio.

## How It Works

1. **Studio sends chat message** → Backend receives via WebSocket
2. **LLM analyzes the request** → Determines if code generation is needed
3. **Generate Remotion code** → Creates valid TypeScript/React components
4. **Send back to Studio** → Studio writes file and hot-reloads

### Message Flow

**From Studio:**
```json
{
  "type": "chat",
  "message": "Create a video with text 'Hello World' that fades in"
}
```

**To Studio (Code Generation):**
```json
{
  "type": "code-generation",
  "code": "import React from 'react'...",
  "prompt": "Create a video with text 'Hello World' that fades in",
  "projectName": "hello-world"
}
```

**To Studio (Chat Response):**
```json
{
  "type": "response",
  "content": "I created a fade-in animation for your text..."
}
```

## Supported Prompts

### Text Animations
- "Create a video with text 'Hello World' that fades in"
- "Show 'Welcome' text with a bounce effect"
- "Animate the title 'My Company' sliding in from the left"

### Shape Animations
- "Animate a blue circle moving from left to right"
- "Create a rotating red square"
- "Show multiple circles appearing with staggered timing"

### Combined
- "Create a video with 'Hello' text at the top and a spinning circle below"

## Configuration

### Model Selection

The backend uses `gpt-4o-mini` by default. You can change this in `src/llm-agent.ts`:

```typescript
model: 'gpt-4o-mini', // or 'gpt-4', 'gpt-3.5-turbo'
```

### Port

Change the port in `src/server.ts`:

```typescript
const PORT = 8000; // Change to your desired port
```

Don't forget to update the Remotion Studio WebSocket URL as well!

## Development

### Project Structure

```
kureita-ai-backend/
├── src/
│   ├── server.ts       # WebSocket server
│   └── llm-agent.ts    # OpenAI integration & code generation
├── package.json
├── README.md
├── .env                # Environment variables (create this)
└── tsconfig.json
```

### Adding New Features

To add new animation patterns or capabilities:

1. Update the system prompt in `src/llm-agent.ts`
2. Add examples to the prompt
3. Test with various user inputs

## Troubleshooting

### "Connection refused"
- Make sure the backend is running on port 8000
- Check if the port is already in use
- Verify firewall settings

### "OpenAI API error"
- Check your API key in `.env`
- Verify you have API credits
- Check OpenAI service status

### "Generated code has errors"
- The LLM might generate invalid code occasionally
- User can manually edit the generated file
- Consider adding more examples to the system prompt

### "No response from LLM"
- Check your internet connection
- Verify OpenAI API key permissions
- Look at console logs for errors

## API Rate Limits

OpenAI has rate limits. If you're getting rate limit errors:

1. Add a delay between requests
2. Implement request queuing
3. Upgrade your OpenAI plan
4. Cache common responses

## Production Deployment

For production use:

1. **Use environment variables for all secrets**
2. **Add request rate limiting**
3. **Implement proper error handling**
4. **Add logging and monitoring**
5. **Consider using a Redis store for conversation history**
6. **Set up HTTPS for WebSocket (wss://)**

### Example Production Setup

```bash
# Install PM2 for process management
npm install -g pm2

# Start the backend
pm2 start src/server.ts --name kureita-ai-backend

# Monitor
pm2 logs kureita-ai-backend
```

## Testing

Test the backend independently:

```bash
# In one terminal, start the backend
bun run dev

# In another terminal, use wscat to test
npm install -g wscat
wscat -c ws://localhost:8000

# Send a test message
{"type":"chat","message":"Create a video with text Hello"}
```

## Security Considerations

- ⚠️ **Never expose your OpenAI API key**
- 🔒 Add authentication for production use
- 🛡️ Validate and sanitize all inputs
- 📊 Monitor API usage and costs
- 🚫 Implement rate limiting per user

## Integration with Remotion Studio

This backend is designed to work with the Remotion Studio integration. Make sure:

1. Remotion Studio is configured to connect to `ws://localhost:8000`
2. The `websocket-ai.ts` handler is set up properly
3. The `ai-projects` folder structure exists

See the Remotion repo's `AI_SYSTEM_QUICKSTART.md` for full integration details.

## License

MIT

## Support

For issues or questions:
- Check the console logs
- Review the Remotion integration docs
- Verify your OpenAI API configuration

---

**Built with ❤️ for Kureita AI Video Studio**
