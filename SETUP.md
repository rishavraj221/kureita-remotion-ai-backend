# Setup Guide

## Quick Setup

### 1. Install Dependencies

```bash
bun install
```

or with npm:

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory:

```bash
touch .env
```

Add your OpenAI API key:

```env
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxx
```

### 3. Get Your OpenAI API Key

1. Go to [platform.openai.com](https://platform.openai.com/)
2. Sign in or create an account
3. Navigate to API Keys section
4. Create a new API key
5. Copy the key and paste it in your `.env` file

### 4. Start the Server

Development mode (with auto-reload):
```bash
bun run dev
```

Production mode:
```bash
bun run start
```

You should see:
```
🚀 Kureita AI Backend starting...
📡 Listening for Studio connections on port 8000
✨ Kureita AI Backend is running and listening for connections!
```

### 5. Test the Connection

Open another terminal and test with `wscat`:

```bash
# Install wscat globally (one time)
npm install -g wscat

# Connect to the backend
wscat -c ws://localhost:8000

# Send a test message
{"type":"chat","message":"Hello!"}
```

You should receive a response!

### 6. Connect to Remotion Studio

1. Start your Remotion Studio
2. The chat panel should show a green dot (connected)
3. Try a prompt like: "Create a video with text 'Hello World' that fades in"

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | ✅ Yes | - | Your OpenAI API key |
| `OPENAI_MODEL` | ❌ No | `gpt-4o-mini` | OpenAI model to use |
| `PORT` | ❌ No | `8000` | Server port |

## Troubleshooting

### "Error: OpenAI API key not found"

**Solution:** Make sure you have a `.env` file with `OPENAI_API_KEY` set.

```bash
# Check if .env exists
ls -la | grep .env

# If not, create it
echo "OPENAI_API_KEY=your_key_here" > .env
```

### "Address already in use"

**Solution:** Port 8000 is already taken. Either:

1. Kill the process using port 8000:
```bash
# Find the process
lsof -i :8000

# Kill it
kill -9 <PID>
```

2. Or change the port in `src/server.ts`

### "Connection refused from Remotion Studio"

**Solution:** Make sure the backend is running before starting Remotion Studio.

```bash
# Terminal 1: Start backend
cd kureita-ai-backend
bun run dev

# Terminal 2: Start Remotion
cd ../remotion
bun install
turbo run make
# Then open Studio
```

### "Rate limit exceeded"

**Solution:** You've hit OpenAI's rate limit. Either:

1. Wait a minute and try again
2. Upgrade your OpenAI plan
3. Use a different API key

## Testing Without Remotion

You can test the backend independently using a Node.js script:

Create `test-client.js`:

```javascript
import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8000');

ws.on('open', () => {
  console.log('✅ Connected to backend');
  
  // Send a test message
  ws.send(JSON.stringify({
    type: 'chat',
    message: 'Create a video with text "Test" that fades in'
  }));
});

ws.on('message', (data) => {
  const message = JSON.parse(data.toString());
  console.log('📨 Received:', message);
  
  if (message.type === 'code-generation') {
    console.log('\n🎨 Generated Code:\n', message.code);
  }
});

ws.on('error', (error) => {
  console.error('❌ Error:', error);
});
```

Run it:
```bash
node test-client.js
```

## Next Steps

Once your backend is running:

1. ✅ Start Remotion Studio
2. ✅ Open the AI chat panel (right side)
3. ✅ Type a prompt like "Create a video with text 'Hello' that fades in"
4. ✅ Wait for the LLM to generate code
5. ✅ Switch to the "ai-project" composition in the sidebar
6. ✅ See your generated video!

## Advanced Configuration

### Using a Different Model

Edit `src/llm-agent.ts`:

```typescript
model: 'gpt-4', // or 'gpt-3.5-turbo', 'gpt-4-turbo'
```

### Changing the Port

Edit `src/server.ts`:

```typescript
const PORT = 3001; // Your desired port
```

Also update Remotion Studio's WebSocket URL in:
`remotion/packages/studio-server/src/websocket-ai.ts`:

```typescript
const AI_BACKEND_WS_URL = 'ws://localhost:3001';
```

### Adding Authentication

For production, add authentication:

```typescript
wss.on('connection', (ws, req) => {
  const token = req.headers['authorization'];
  
  if (token !== process.env.AUTH_TOKEN) {
    ws.close(1008, 'Unauthorized');
    return;
  }
  
  // Continue with connection...
});
```

## Production Checklist

Before deploying to production:

- [ ] Set `OPENAI_API_KEY` as an environment variable (not in code)
- [ ] Add authentication/authorization
- [ ] Implement rate limiting
- [ ] Add request logging
- [ ] Set up error monitoring (Sentry, etc.)
- [ ] Use WSS (WebSocket Secure) instead of WS
- [ ] Add health check endpoint
- [ ] Configure CORS properly
- [ ] Set up CI/CD pipeline
- [ ] Document API for team members

## Monitoring

Add simple logging:

```typescript
// In src/server.ts
let requestCount = 0;

ws.on('message', async (data) => {
  requestCount++;
  console.log(`📊 Total requests: ${requestCount}`);
  // ... rest of handler
});
```

## Cost Management

OpenAI API costs money. To manage costs:

1. **Monitor usage:** Check [platform.openai.com/usage](https://platform.openai.com/usage)
2. **Set limits:** Set monthly spending limits in OpenAI dashboard
3. **Cache responses:** Cache common prompts
4. **Use cheaper models:** Use `gpt-3.5-turbo` for simpler tasks

## Support

If you need help:

1. Check the console logs
2. Review the README.md
3. Test with `wscat` to isolate issues
4. Verify your OpenAI API key is valid

---

**Happy video generating! 🎬**

