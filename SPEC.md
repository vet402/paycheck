# Zura Hack: Beta Edition entry — "Paycheck" (working name)

Hackathon: https://www.zura.com.ng/hackathon/beta-edition  (track: Fintech and payments)
Deadline: Sun 20 Dec 2026 23:59 WAT (= 2026-12-20 22:59 UTC). All code must be written during the event (from 2026-12-17). Repo must be public.
Judging: Impact, Execution (working demo), Design (easy, pleasant), Pitch — 25% each.

## Problem (real, Nigeria)
Vendors and ajo/esusu groups get fake "I have paid" proof: edited screenshots, fake alerts, and for stablecoins, transfers of look-alike tokens named "USDC" from a fake contract, or transfers to a different address.

## Product
A mobile-first static web app. Nobody connects a wallet. Nothing is signed. It only reads public chains.

1. Check a payment (main screen)
   - Inputs: tx hash OR explorer link (celoscan / basescan, auto-detect network), my receiving address, expected amount, token (USDC, USDT, cUSD where they exist on that chain).
   - Output: one big verdict (PAID / NOT PAID / CHECK AGAIN) and a short list of plain-English reasons:
     tx exists and confirmed · token is the official contract (not a look-alike) · sent to your address · amount at least what you expected · when it happened.
   - Sources: call vet402 `check_payment_proof` (free, read-only, no key) at the hosted MCP endpoint https://vet402.com/mcp (streamable HTTP JSON-RPC, tools/call). Cross-check by reading the tx receipt's ERC-20 Transfer logs from a public RPC (Celo https://forno.celo.org, Base https://mainnet.base.org). If they disagree, show CHECK AGAIN, never PAID.
   - Official token contract addresses: hard-code per chain WITH a source URL comment for each (Circle / Tether / Celo docs). Verify each address on-chain (symbol(), decimals()) in a test.
2. Ajo circle
   - Create a circle: name, contribution amount, token, chain, collector address, member names. Encoded entirely in the URL fragment (no backend) so it can be shared on WhatsApp.
   - Each member pastes their tx; the board shows who is verified for this round, using the same check as (1). Keep state in localStorage.
3. Credits section in the README and in the app footer: vet402 check_payment_proof, public RPCs, any libraries.

## Constraints
- Static site (plain HTML/TS + Vite or no build), deployable to GitHub Pages. No backend, no secrets, no API keys, no analytics.
- Works on a cheap Android phone on slow data: small bundle, no heavy UI framework required.
- English UI, short sentences, no jargon on the main screen.
- Handle errors: unsupported network, tx not found yet (pending), RPC down (say "could not check", never "not paid").

## Done when
- `npm test` passes, including a test against a REAL Celo mainnet USDC or USDT transfer tx (find one via RPC logs) that yields PAID for the right recipient/amount and NOT PAID for a wrong recipient.
- `npm run build` produces a static dist/ that works when opened via a local static server (verify with a headless check or curl of the built index).
- README: problem, how it works, how to run, credits. No "we" (use "I" or the product name).
