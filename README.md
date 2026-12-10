# SHERU AI — 200 Agent Video Studio

Approval-first Node.js starter for a YouTube video workflow.

## Included
- Dashboard with 10 manager teams and 200 configured specialist role slots.
- Topic-to-script-outline endpoint.
- Hindi, English, and bilingual workflow selection.
- Draft queue in the current browser session.
- Human approval boundary: nothing is uploaded or published.

## Important limitations
The 200 entries are configured workflow roles, not 200 independent AI models or paid agents running continuously. This starter does not yet render video/audio or connect to YouTube. Real generation requires an AI provider and media service; real YouTube upload requires Google OAuth consent and YouTube Data API setup. Keep credentials in hosting environment variables, never in source code.

## Run locally
```bash
npm install
npm start
```
Open http://localhost:3000

## Deploy on Render
1. Create a Web Service and connect this GitHub repository.
2. Runtime: Node. Build command: `npm install`. Start command: `npm start`.
3. Select a free instance if offered. Free instances may sleep when idle; availability and limits can change.
4. Deploy and open the generated service URL.

## API
- `GET /api/health`
- `GET /api/agents`
- `POST /api/generate` with JSON: `{"topic":"Chinese dumplings","format":"short","language":"Hindi","channel":"SHERU Ai"}`

Generated plans are drafts only. Publishing must be added later with OAuth and explicit review/approval.
