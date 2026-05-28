# Game Deal Finder

A Node.js web app that finds current PC game deals by chaining two external APIs together — built with zero frameworks, zero dependencies.

## What It Does

1. User enters a video game name
2. Server validates the game using the **Twitch API**
3. Server fetches current PC deals using the **CheapShark API**
4. Results are displayed with sale price, normal price, savings %, and deal rating

## Technical Highlights

- **Pure Node.js** — only core modules: `http`, `https`, `fs`, `url`, `querystring`
- **OAuth 2.0 Client Credentials** — dynamically fetches and manages Twitch access tokens
- **Token Caching** — saves the Twitch token to disk with expiry tracking, skips the token request on subsequent searches
- **Synchronous API chaining** — CheapShark is only called after Twitch fully responds, enforced through nested callbacks
- **No async/await, no fetch, no Promises, no npm packages**

## APIs Used

| API | Purpose | Auth |
|---|---|---|
| [Twitch Helix API](https://dev.twitch.tv/docs/api/) | Game identification and validation | OAuth 2.0 Client Credentials |
| [CheapShark API](https://www.cheapshark.com/api) | PC game deal aggregation | None required |

## How to Run

**1. Clone the repo**
```bash
git clone https://github.com/12sandesh12/game-deal-finder.git
cd game-deal-finder
```

**2. Add your Twitch credentials**

Create a Twitch developer account at https://dev.twitch.tv and register an app to get your Client ID and Client Secret.

Open `server.js` and add your credentials:
```javascript
const TWITCH_CLIENT_ID = "your_client_id_here".trim();
const TWITCH_CLIENT_SECRET = "your_client_secret_here".trim();
```

**3. Run the server**
```bash
node server.js
```

**4. Open the app**

Go to http://localhost:3000 in your browser.

## Project Structure

```
game-deal-finder/
├── server.js        # Main server — routing, API calls, caching, HTML responses
├── style.css        # Stylesheet
├── .gitignore       # Excludes cache file and system files
└── README.md
```

## How the API Chain Works

```
User submits game name
        ↓
Server checks twitch-token-cache.json
        ↓ (cache miss or expired)
POST https://id.twitch.tv/oauth2/token
        ↓ (token saved to cache)
GET https://api.twitch.tv/helix/games?name={game}
        ↓ (inside Twitch callback)
GET https://www.cheapshark.com/api/1.0/deals?title={game}
        ↓ (inside CheapShark callback)
Server sends final HTML response to user
```

CheapShark cannot be called before Twitch responds — guaranteed by nested callbacks.

## Author

**Sandesh Khatri**  
GitHub: [@12sandesh12](https://github.com/12sandesh12)