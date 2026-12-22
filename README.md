# Swiggy Fit

React and Express fitness companion for Swiggy Food. It provides preference-based meal discovery, nutrition estimates, a meal diary, delivery history and tracking, group challenges, and checkout with payment methods Swiggy offers. Order and payment data come from the signed-in Swiggy Food MCP session; this app does not create a parallel order ledger.

## Nutrition references

The Discover results bundle loads a local extract from the [Indian Nutrient Databank](https://www.anuvaad.org.in/indian-nutrient-databank/) using the [published workbook](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-/blob/main/INDB.xlsx). Each row of client/src/utils/indb.json contains the recipe code, name, kcal, protein, carbohydrate and fat in grams per 100 g, rounded to three decimals. These are recipe estimates. They cannot verify restaurant ingredients or allergens.

The browser matches menu names and selected aliases, scales explicit gram weights and ranks only the loaded results. Protein value requires a listed weight and positive menu price and excludes customizable dishes. Run node --test in client/ to check these rules.

## Local setup

Use Node 24. After cloning, copy `server/.env.example` to `server/.env` if you do not already have one. Supply the Atlas URI and two separate random session secrets. To generate each secret locally, run `node -p "require('node:crypto').randomBytes(32).toString('hex')"` separately. Keep the values on the server. Gemini is optional for meal discovery. To enable AI estimates, set `AI_PROVIDER=gemini` and supply `GEMINI_API_KEY`.

From the repository root, start Express in one terminal.

```powershell
cd server
npm.cmd ci
npm.cmd run dev
```

Start Vite in a second terminal from the repository root.

```powershell
cd client
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173/onboarding and select Connect Swiggy. Keep both processes running. Use localhost exactly because the OAuth callback is http://localhost:5173/api/swiggy/callback. Vite forwards /api to Express on 127.0.0.1:5000.

## Authorization

Review Swiggy's permissions before continuing. Enter your mobile number and OTP only on Swiggy's site. After consent, save or restore your preferences to open Home. The backend uses `get_addresses` and `search_menu` for discovery.

## Cart and checkout

Adding a dish updates the real Swiggy cart. Dishes from the same restaurant can share a cart. A repeat selection with matching options and quantity opens review. When switching restaurants, the user must confirm removal of the existing items. Clearing and adding are separate operations, so the old cart may be cleared even if the new dish cannot be added.

Choose variants on Meal Details and extras on Cart. Swiggy Fit reads the live bill after changes and rechecks the delivery address, item identities, customizations, quantities, charges and selected payment option before placement. Each review lasts two minutes. Refresh the bill if the review expires. The Cart shortcut recovers the selection from the current signed-in session.

## Campus features

Together lets two people coordinate a public meeting spot with a 30-minute invite. Each person orders and pays separately. League uses weekly diary entries to award challenge points. Joining a campus code shares your nickname and score with that group. Leaving removes the listing. Weekly scoring resets on Monday in India.

## Personalized Home

Opening Home, saving preferences, choosing an address or pressing Refresh calls `POST /api/swiggy/home`. Express reads the session's profile from Atlas and checks the latest Swiggy address list. A single saved address can be used automatically. With multiple addresses, choose one first. Home and Discover remember confirmed choices in the current session. If a selected address disappears, Home asks again.

The server sends up to two meal searches and one snack search through one authenticated Swiggy Food MCP connection. It sends search terms, an address ID and the offset. The fitness profile stays in the app. Results cover the first page of each search. Home removes duplicate items, dishes marked out of stock, unpriced dishes, items above the budget and known diet or keyword conflicts. It shows up to six meals and five snacks. Fees and add-ons are separate.

Home uses the same goal ranking as Discover. Optional targets apply only to fixed portions with known weights. Nutrition comes from published data or recipe estimates. If Gemini is enabled in Discover, Home can also reuse cached matches without spending API quota. AI-only ranges do not affect nutrition ranking. Keyword filters cannot guarantee allergen safety.

Run `node --test` in both server and client to check the recommendation rules.

## Atlas storage

Set MONGODB_URI in server/.env and use distinct, stable random secrets for SESSION_SECRET and SESSION_ENCRYPTION_KEY. Keep this file private. The database is campusbite. Changing either secret invalidates existing sessions.

The sessions collection stores encrypted session contents with a one-hour cookie lifetime. Disconnect clears the session. Profiles are stored separately in profiles. Save the private recovery code from Home in a password manager before disconnecting. To restore preferences after signing back in, select Restore a saved profile on the first onboarding screen. Anyone with a valid login and that code can access and change the profile. Profiles are not linked to a verified Swiggy identity.

Successful Gemini results are cached for 30 days in nutritionCache. GET /api/health checks Express only.

## Deployment

For a container deployment use the repository root as the build context and the included Dockerfile. Run one Express instance because checkout and replacement confirmations use short-lived in-memory tickets. Inject the settings in server/.env.example through your host, overriding NODE_ENV with production and CLIENT_ORIGIN with your public HTTPS origin. Configure Atlas access for the server's outbound IP. Use /api/ready for readiness (includes a database ping) and /api/health for liveness. The image includes the compiled site and the shared nutrition utilities. No separate Vite service is required.

Build the frontend from `client` with `npm run build`, then run the Express server from `server` with `npm start`; in production Express serves `client/dist` and the API from one origin. Set `NODE_ENV=production`, `PORT`, `CLIENT_ORIGIN` to the public HTTPS origin, `TRUST_PROXY_HOPS` to the actual reverse-proxy hop count, `MONGODB_URI`, `SESSION_SECRET`, and `SESSION_ENCRYPTION_KEY`. Use strong independent secrets and TLS at the proxy. The MongoDB session store must be persistent and shared by all application instances. Set the production Swiggy OAuth callback to `https://<your-origin>/api/swiggy/callback` and obtain Swiggy's approval for production use before public launch; local OAuth registration is not production approval. Add monitoring for health, MCP failures, OAuth expiry, and rate limiting without logging access tokens, order IDs, addresses, or order payloads. `GET /api/health` currently checks server liveness only, not Atlas or Swiggy availability.

## UPI checkout

Cancel payment in Swiggy Fit removes the QR or app link from the current session. It cannot invalidate a copied QR, reverse an approved bank transaction, or cancel a Swiggy order. The payment page checks for late approval while the payment window remains open. After timeout, use Check payment status. A stopped or expired attempt allows browsing and cart edits, while new order submission waits for a definitive result. Session recovery lasts only as long as the encrypted Atlas session. Check Swiggy Orders and your bank if the session expires.

Use the Swiggy login and an active UPI app. No separate UPI credentials are configured in this project. The server uses the cart payment options or get_payment_options. Choose an offered UPI app or QR and confirm the amount and address. This starts a real transaction. Approve only in the UPI app. The client renders QR codes locally. The payment page checks check_payment_status and only calls confirm_order after terminal success without automatic confirmation. Return to /payment in the same signed-in session to check a pending attempt. Check Swiggy Orders before retrying an uncertain transaction.

## Order history and tracking

The Orders tab reads up to 15 recent orders from `get_food_orders`. Swiggy requires a saved address ID for the location context of this call, even though the returned history covers the account's addresses. When there is more than one saved address, choose one. Details are fetched on demand with `get_food_order_details`; tracking uses `get_food_delivery_status` when available and follows its requested polling interval. If live tracking is unavailable, the app falls back to `track_food_order` and leaves refresh manual. Delivered order items can be sent to the diary, where the person confirms the eaten portion and date. Nutrition is not treated as a Swiggy purchase fact and extras or recipe changes may make it inaccurate.

The server keeps order IDs in the signed-in session and only returns selected display fields. It does not store order history in Atlas or expose another user's orders. Disconnecting or losing the Swiggy session means reconnecting before viewing history. Swiggy remains the source of truth for orders, delivery updates, final charges, and refunds. This is a companion app MVP; embedding it inside the Swiggy app requires Swiggy's separate partner approval and integration process.
