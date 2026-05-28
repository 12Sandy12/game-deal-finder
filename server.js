const http = require("http");
const fs = require("fs");
const url = require("url");
const https = require("https");
const querystring = require("querystring");

/*
 Twitch credentials 
*/
const TWITCH_CLIENT_ID = "your_CLIENT_ID".trim();
const TWITCH_CLIENT_SECRET = "YOUR_CLIENT_SECRET".trim();

const PORT = 3000;
const TOKEN_CACHE_FILE = "twitch-token-cache.json";

/*
    This function makes text safe before printing it inside HTML.
*/
function escapeHtml(text) {
    if (text === undefined || text === null) {
        return "";
    }

    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/*
    Reads the cached Twitch OAuth token if it exists and is not expired.
*/
function getCachedTwitchToken(callback) {
    fs.readFile(TOKEN_CACHE_FILE, "utf8", function(err, data) {
        if (err) {
            callback(null, null);
            return;
        }

        let cachedData;

        try {
            cachedData = JSON.parse(data);
        } catch (error) {
            callback(null, null);
            return;
        }

        if (!cachedData.access_token || !cachedData.expires_at) {
            callback(null, null);
            return;
        }

        if (Date.now() < cachedData.expires_at) {
            console.log("Using cached Twitch token.");
            callback(null, cachedData.access_token);
        } else {
            console.log("Cached Twitch token expired.");
            callback(null, null);
        }
    });
}

/*
    Saves the Twitch OAuth token to a local cache file.
    The current request does not depend on this write finishing.
*/
function saveTwitchTokenToCache(tokenData) {
    const expiresInMilliseconds = tokenData.expires_in * 1000;

    const cacheData = {
        access_token: tokenData.access_token,
        expires_at: Date.now() + expiresInMilliseconds - 60000
    };

    fs.writeFile(TOKEN_CACHE_FILE, JSON.stringify(cacheData, null, 4), function(err) {
        if (err) {
            console.log("Could not save Twitch token cache.");
        } else {
            console.log("Twitch token saved to cache.");
        }
    });
}

/*
    API 1A:
    Get Twitch OAuth token using Client Credentials.
*/
function getTwitchToken(callback) {
    getCachedTwitchToken(function(cacheError, cachedToken) {
        if (cachedToken) {
            callback(null, cachedToken);
            return;
        }

        const postData = querystring.stringify({
            client_id: TWITCH_CLIENT_ID,
            client_secret: TWITCH_CLIENT_SECRET,
            grant_type: "client_credentials"
        });

        const options = {
            hostname: "id.twitch.tv",
            path: "/oauth2/token",
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Content-Length": Buffer.byteLength(postData)
            }
        };

        const request = https.request(options, function(apiResponse) {
            let body = "";

            apiResponse.on("data", function(chunk) {
                body += chunk;
            });

            apiResponse.on("end", function() {
                console.log("Twitch token status code:", apiResponse.statusCode);
                console.log("Twitch token response:", body);

                let parsedBody;

                try {
                    parsedBody = JSON.parse(body);
                } catch (error) {
                    callback("Twitch returned a non-JSON token response: " + escapeHtml(body), null);
                    return;
                }

                if (parsedBody.access_token) {
                    saveTwitchTokenToCache(parsedBody);
                    callback(null, parsedBody.access_token);
                } else {
                    callback(
                        "Twitch did not return an access token.<br><br>" +
                        "Status Code: " + apiResponse.statusCode + "<br><br>" +
                        "Response: <pre>" + escapeHtml(body) + "</pre>",
                        null
                    );
                }
            });
        });

        request.on("error", function(error) {
            callback("Twitch token request error: " + error.message, null);
        });

        request.write(postData);
        request.end();
    });
}

/*
    API 1B:
    Search Twitch for the game the user entered.
*/
function searchTwitchGame(gameName, token, callback) {
    const encodedGameName = encodeURIComponent(gameName);

    const options = {
        hostname: "api.twitch.tv",
        path: "/helix/games?name=" + encodedGameName,
        method: "GET",
        headers: {
            "Client-Id": TWITCH_CLIENT_ID,
            "Authorization": "Bearer " + token
        }
    };

    const request = https.request(options, function(apiResponse) {
        let body = "";

        apiResponse.on("data", function(chunk) {
            body += chunk;
        });

        apiResponse.on("end", function() {
            console.log("Twitch game search status:", apiResponse.statusCode);
            console.log("Twitch game search response:", body);

            let parsedBody;

            try {
                parsedBody = JSON.parse(body);
            } catch (error) {
                callback("Twitch game search returned a non-JSON response.", null);
                return;
            }

            if (parsedBody.data && parsedBody.data.length > 0) {
                callback(null, parsedBody.data[0]);
            } else {
                callback("No game found on Twitch for: " + escapeHtml(gameName), null);
            }
        });
    });

    request.on("error", function(error) {
        callback("Twitch game search request error: " + error.message, null);
    });

    request.end();
}

/*
    API 2:
    Search CheapShark for game deals.
    This happens only after Twitch has identified the game.
*/
function searchCheapSharkDeals(gameName, callback) {
    const encodedGameName = encodeURIComponent(gameName);

    const options = {
        hostname: "www.cheapshark.com",
        path: "/api/1.0/deals?title=" + encodedGameName + "&pageSize=5",
        method: "GET",
        headers: {
            "User-Agent": "CS355-Game-Deal-Finder"
        }
    };

    const request = https.request(options, function(apiResponse) {
        let body = "";

        apiResponse.on("data", function(chunk) {
            body += chunk;
        });

        apiResponse.on("end", function() {
            console.log("CheapShark request path:", options.path);
            console.log("CheapShark status:", apiResponse.statusCode);
            console.log("CheapShark response:", body);

            let parsedBody;

            try {
                parsedBody = JSON.parse(body);
            } catch (error) {
                callback("CheapShark returned a non-JSON response: " + escapeHtml(body), null);
                return;
            }

            callback(null, parsedBody);
        });
    });

    request.on("error", function(error) {
        callback("CheapShark request error: " + error.message, null);
    });

    request.end();
}

/*
    Homepage.
*/
function sendHomePage(res) {
    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Game Deal Finder</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
    <div class="container">
        <h1>Game Deal Finder</h1>

        <p class="subtitle">
            Discover great deals for your favorite games.
        </p>

        <form action="/search" method="GET" class="search-form">
            <label for="game">Enter a video game name:</label>

            <input
                type="text"
                id="game"
                name="game"
                placeholder="Example: Elden Ring"
                required
            >

            <button type="submit">Find Game Deals</button>
        </form>

        <div class="info-box">
            <p>
                This app uses the Twitch API to identify the game, then uses
                the CheapShark API to find current PC game deals.
            </p>
        </div>
    </div>
</body>
</html>
`;

    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(html);
}

/*
    Sends style.css to the browser.
*/
function sendStyleFile(res) {
    fs.readFile("style.css", function(err, data) {
        if (err) {
            res.writeHead(404, { "Content-Type": "text/plain" });
            res.end("CSS file not found.");
        } else {
            res.writeHead(200, { "Content-Type": "text/css" });
            res.end(data);
        }
    });
}

/*
    Main search route.

    Required synchronous API chain:

    User submits game name
        ↓
    Server gets Twitch OAuth token
        ↓
    Server searches Twitch for the game
        ↓
    Server uses the game search input to call CheapShark
        ↓
    Server sends final HTML response to user
*/
function sendSearchResults(req, res) {
    const parsedUrl = url.parse(req.url, true);
    const game = parsedUrl.query.game;

    if (!game || game.trim() === "") {
        sendErrorPage(res, 404,"Missing Game Name", "Please enter a video game name.");
        return;
    }

    getTwitchToken(function(tokenError, token) {
        if (tokenError) {
            sendErrorPage(res, 404,"Twitch Token Error", tokenError);
            return;
        }

        searchTwitchGame(game, token, function(gameError, gameData) {
            if (gameError) {
                sendErrorPage(res,404 ,"Game Not Found", gameError);
                return;
            }

            searchCheapSharkDeals(game, function(dealError, deals) {
                if (dealError) {
                    sendErrorPage(res, 500,"CheapShark Deal Error", dealError);
                    return;
                }

                sendResultsPage(res, game, gameData, deals);
            });
        });
    });
}

/*
    Final result page.
*/
function sendResultsPage(res, searchedGame, gameData, deals) {
    let dealsHtml = "";

    if (!deals || deals.length === 0) {
        dealsHtml = `
        <div class="deal-card">
            <h3>No CheapShark deal results found</h3>
            <p>
                Twitch identified the game successfully, but CheapShark did not
                return deal data through the API for this search.
            </p>
            <p>
                Try another spelling or search for a different game title.
            </p>
        </div>
        `;
    } else {
        for (let i = 0; i < deals.length; i++) {
            let savings = Number(deals[i].savings);

            if (isNaN(savings)) {
                savings = 0;
            }

            dealsHtml += `
            <div class="deal-card">
                <h3>${i + 1}. ${escapeHtml(deals[i].title)}</h3>
                <p><strong>Sale Price:</strong> $${escapeHtml(deals[i].salePrice)}</p>
                <p><strong>Normal Price:</strong> $${escapeHtml(deals[i].normalPrice)}</p>
                <p><strong>Savings:</strong> ${savings.toFixed(2)}%</p>
                <p><strong>Store ID:</strong> ${escapeHtml(deals[i].storeID)}</p>
                <p><strong>Deal Rating:</strong> ${escapeHtml(deals[i].dealRating)}</p>
            </div>
            `;
        }
    }

    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Game Deals Result</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
    <div class="container">
        <h1>Game Deal Finder Results</h1>

        <p>You searched for:</p>
        <h2>${escapeHtml(searchedGame)}</h2>

        <div class="info-box">
            <p><strong>Twitch Game Name:</strong> ${escapeHtml(gameData.name)}</p>
            <p><strong>Twitch Game ID:</strong> ${escapeHtml(gameData.id)}</p>
        </div>

        <h2>CheapShark Deal Results</h2>

        ${dealsHtml}

        <div class="info-box">
            <p><strong>API Sequence:</strong></p>
            <p>1. Twitch OAuth token request</p>
            <p>2. Twitch game search request</p>
            <p>3. CheapShark deals request</p>
        </div>

        <a href="/">Search Again</a>
    </div>
</body>
</html>
`);
}

/*
    General error page.
*/
function sendErrorPage(res, statusCode, title, message) {
    res.writeHead(statusCode, { "Content-Type": "text/html" });
    res.end(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
    <div class="container">
        <h1>${escapeHtml(title)}</h1>
        <p>${message}</p>
        <a href="/">Back to Home</a>
    </div>
</body>
</html>
`);
}

/*
    404 page.
*/
function sendNotFound(res) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>404 Not Found</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
    <div class="container">
        <h1>404 - Page Not Found</h1>
        <p>The page you requested does not exist.</p>
        <a href="/">Back to Home</a>
    </div>
</body>
</html>
`);
}

/*
    Main server and routes.
*/
const server = http.createServer(function(req, res) {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (pathname === "/") {
        sendHomePage(res);
    } else if (pathname === "/style.css") {
        sendStyleFile(res);
    } else if (pathname === "/search") {
        sendSearchResults(req, res);
    } else if (pathname === "/favicon.ico") {
        res.writeHead(204);
        res.end();
    } else {
        sendNotFound(res);
    }
});

server.listen(PORT, function() {
    console.log("Server is running at http://localhost:" + PORT);
});