# Paycheck

Paycheck checks that a stablecoin payment on Celo or Base really arrived. Vendors and ajo groups in Nigeria often get a screenshot, a fake debit alert, or a look-alike token named USDC from a contract that is not the official one. Paycheck reads the public chain and says PAID, NOT PAID, or CHECK AGAIN.

Nobody connects a wallet. Nothing is signed.

## How it works

Paste a transaction code or a CeloScan / BaseScan link, the address that should receive the money, the amount, and the token.

Paycheck asks vet402 `check_payment_proof` and reads the transaction receipt from a public RPC. It checks that:

- the transaction is confirmed
- the token is the official contract
- the money went to the address you typed
- the amount is at least what you expected

Paycheck says PAID only when both sources confirm the payment. If both sources see the transaction and it failed, it says NOT PAID. If one source cannot see the transaction yet, or the two disagree, it says CHECK AGAIN. If a source does not answer, it says it could not check. That is not the same as not paid. A transaction that is not on the chain yet gets the same treatment: check again, do not treat it as unpaid.

An ajo circle (name, amount, token, network, collector address, member names) lives in the link itself, so it can be shared on WhatsApp. Open the link, paste each member's transaction, and this phone remembers who is verified for the round.

### Official tokens

Paycheck only accepts these contracts. Each address was checked with `symbol()` and `decimals()` on mainnet.

| Network | In the app | Contract | On-chain symbol | Decimals | Source |
| --- | --- | --- | --- | --- | --- |
| Celo | USDC | `0xcebA9300f2b948710d2653dD7B07f33A8B32118C` | USDC | 6 | [Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) |
| Celo | USDT | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | USD₮ | 6 | [Tether](https://tether.to/en/supported-protocols/) |
| Celo | cUSD | `0x765DE816845861e75A25fCA122bb6898B8B1282a` | USDm | 18 | [Celo docs](https://docs.celo.org/build/tools/contracts/stablecoin-contracts) |
| Base | USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | USDC | 6 | [Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) |

Celo docs list the cUSD address as USDm (Mento). `name()` returns "Mento Dollar" and `symbol()` returns USDm. Paycheck keeps the name cUSD, because that is the name people still use for this contract.

Tether's supported-protocols page lists Celo and does not list Base. Paycheck does not treat bridged USDT on Base as official. cUSD is not on Base.

## How to run

```bash
npm install
npm test
npm run dev
npm run build
npm run preview
```

`npm test` reads Celo and Base mainnet. It needs a network connection. There is no API key.

`npm run dev` serves the app locally. `npm run build` writes a static site to `dist/`. Open that folder with any static file server. The built files use relative paths, so they can sit on GitHub Pages.

## Credits

- [vet402 check_payment_proof](https://vet402.com/mcp): read-only, no key
- Celo public RPC: https://forno.celo.org
- Base public RPC: https://mainnet.base.org
- [Vite](https://vite.dev) builds the static site
- [Vitest](https://vitest.dev) runs the tests
