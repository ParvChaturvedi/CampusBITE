# Swiggy Fit

Local React and Express application for Swiggy Food menu search and nutrition comparisons. Groups and diary are unfinished. Checkout supports cash on delivery and UPI where offered.

## Nutrition references

The Discover results bundle loads a local extract from the [Indian Nutrient Databank](https://www.anuvaad.org.in/indian-nutrient-databank/) using the [published workbook](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-/blob/main/INDB.xlsx). Each row of client/src/utils/indb.json contains the recipe code, name, kcal, protein, carbohydrate and fat in grams per 100 g, rounded to three decimals. These are recipe estimates. They cannot verify restaurant ingredients or allergens.

The browser matches menu names and selected aliases, scales explicit gram weights and ranks only the loaded results. Protein value requires a listed weight and positive menu price and excludes customizable dishes. Run node --test in client/ to check these rules.

## Local setup

Use Node 24. From the repository root, start Express in one terminal.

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

Review Swiggy's permissions before continuing. Enter your mobile number and OTP only on Swiggy's site. After consent, save or restore your preferences to open Home. The backend uses get_addresses and search_menu for discovery. Meal details can update a real empty Swiggy cart using update_food_cart. Checkout uses get_food_cart for review and revalidation, then place_food_order only after explicit confirmation of the order and payment method. One dish with the same choices for each portion is supported. Select variants on Meal Details. Adding the dish changes the real cart. The cart then shows valid_addons for this selection. Apply extras to refresh the bill before confirming cash payment. Missing IDs, incompatible variants and unverifiable prices can prevent checkout. Confirmation tickets expire after two minutes and are held in one server process. Use a single server instance for local development.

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

The current OAuth flow is for local development. Deployment requires an approved HTTPS callback, a deployed API with matching origin and proxy configuration, secure cookies and a persistent session store. The static frontend alone cannot serve these requests.

## UPI checkout

Use the Swiggy login and an active UPI app. No separate UPI credentials are configured in this project. The server uses the cart payment options or get_payment_options. Choose an offered UPI app or QR and confirm the amount and address. This starts a real transaction. Approve only in the UPI app. The client renders QR codes locally. The payment page checks check_payment_status and only calls confirm_order after terminal success without automatic confirmation. Return to /payment in the same signed-in session to check a pending attempt. Check Swiggy Orders before retrying an uncertain transaction.