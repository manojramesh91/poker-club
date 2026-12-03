# Poker Club (Hold'em + Omaha)

Players only need the website address and their code.

## Free setup (no credit card): GitHub + Upstash + Render
1. GitHub: create a repository, upload server.js, package.json, index.html, README.md (the files, not a folder).
2. Upstash (upstash.com): create a free Redis database. Copy its REST URL and REST TOKEN.
   Do NOT add a payment method there: that moves the database to a paid plan.
3. Render (render.com): New > Web Service > pick your repository.
   Runtime Node, Build command `npm install`, Start command `npm start`, Instance type Free.
   Environment variables: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (from step 2).
4. Open the https://...onrender.com address when it says Live.

Free Render sleeps after 15 minutes of no visitors, so the first visit afterwards takes about a minute.
Players, chips, chat and history are kept in Upstash. A running game is not: after a sleep or restart
the admin presses Start game again.

## Run on your own computer
    npm install
    npm start        # http://localhost:3000   (data saved in data.json)

## First use
1. Type an admin code under "Admin only" and press Enter. The first one entered becomes the admin code.
2. Admin tab: add players (name + chips). Each gets a code, shown once.
3. Pick game, blinds, seconds per action, then Start game. Keep the admin page open while playing.
