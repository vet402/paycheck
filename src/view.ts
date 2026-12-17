import { CHAINS, TOKEN_LABEL, tokenOn, type ChainName, type TokenId } from "./tokens";
import type { Circle } from "./ajo";
import { escapeHtml, safeHttpUrl } from "./html";
import type { CheckResult } from "./check";

export type CheckFields = {
  tx: string;
  recipient: string;
  amount: string;
  token: TokenId;
};

export type AjoDraft = {
  name: string;
  amount: string;
  token: TokenId;
  chain: ChainName;
  collector: string;
  names: string;
};

export type MemberView = {
  name: string;
  tx: string;
  busy: boolean;
  result: CheckResult | null;
};

export type ViewModel =
  | { screen: "check"; fields: CheckFields; busy: boolean; result: CheckResult | null }
  | { screen: "ajo-new"; draft: AjoDraft; message: string | null }
  | { screen: "ajo-bad" }
  | {
      screen: "ajo";
      circle: Circle;
      shareUrl: string;
      persistent: boolean;
      notice: string | null;
      members: MemberView[];
    };

function options(selected: string, values: { value: string; label: string }[]): string {
  return values
    .map(
      (item) =>
        `<option value="${escapeHtml(item.value)}"${item.value === selected ? " selected" : ""}>${escapeHtml(item.label)}</option>`,
    )
    .join("");
}

function tokenOptions(chain: ChainName | null, selected: TokenId): string {
  const ids: TokenId[] = ["USDC", "USDT", "cUSD"];
  const values = ids
    .filter((id) => (chain ? tokenOn(chain, id) : true))
    .map((id) => ({ value: id, label: TOKEN_LABEL[id] }));
  return options(selected, values);
}

function resultBlock(result: CheckResult | null): string {
  if (!result) return "";
  if (result.type === "input") {
    return `<p class="note" role="status">${escapeHtml(result.message)}</p>`;
  }
  const { verdict } = result;
  const link = safeHttpUrl(verdict.explorer);
  const lines = Array.isArray(verdict.reasons) ? verdict.reasons : [];
  const reasons = lines.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("");
  const explorer = link ? `<p><a href="${escapeHtml(link)}">Open the transaction</a></p>` : "";
  return `<section class="stamp" data-verdict="${escapeHtml(verdict.kind)}" role="status">
    <h2>${escapeHtml(verdict.kind)}</h2>
    <ul>${reasons}</ul>
    ${explorer}
  </section>`;
}

function shell(active: "check" | "ajo", main: string): string {
  return `<header class="top">
    <p class="brand">Paycheck</p>
    <nav>
      <a href="#check"${active === "check" ? ' aria-current="page"' : ""}>Check</a>
      <a href="#ajo"${active === "ajo" ? ' aria-current="page"' : ""}>Ajo</a>
    </nav>
  </header>
  <main>${main}</main>
  <footer>
    <p>Paycheck only reads public chains. It does not connect a wallet or sign anything.</p>
    <p>Checks use <a href="https://vet402.com/mcp">vet402 check_payment_proof</a>, the <a href="https://forno.celo.org">Celo RPC</a>, and the <a href="https://mainnet.base.org">Base RPC</a>. Built with Vite.</p>
  </footer>`;
}

function checkScreen(model: Extract<ViewModel, { screen: "check" }>): string {
  const fields = model.fields;
  return shell(
    "check",
    `<h1>Did the money arrive?</h1>
    <p class="lede">Paste the payment link and the address that should receive it.</p>
    <form id="check-form">
      <label for="tx">Transaction code or link</label>
      <input id="tx" name="tx" autocomplete="off" inputmode="url" placeholder="0x… or a CeloScan / BaseScan link" value="${escapeHtml(fields.tx)}" ${model.busy ? "disabled" : ""}>
      <label for="recipient">Receiving address</label>
      <input id="recipient" name="recipient" autocomplete="off" spellcheck="false" placeholder="0x…" value="${escapeHtml(fields.recipient)}" ${model.busy ? "disabled" : ""}>
      <label for="amount">Amount you expected</label>
      <input id="amount" name="amount" inputmode="decimal" placeholder="10.00" value="${escapeHtml(fields.amount)}" ${model.busy ? "disabled" : ""}>
      <label for="token">Token</label>
      <select id="token" name="token" ${model.busy ? "disabled" : ""}>
        ${tokenOptions(null, fields.token)}
      </select>
      <p class="hint">USDT and cUSD are on Celo. USDC is on Celo and Base.</p>
      <button type="submit" ${model.busy ? "disabled" : ""}>${model.busy ? "Checking…" : "Check"}</button>
    </form>
    ${resultBlock(model.result)}`,
  );
}

function ajoNewScreen(model: Extract<ViewModel, { screen: "ajo-new" }>): string {
  const draft = model.draft;
  const note = model.message ? `<p class="note" role="status">${escapeHtml(model.message)}</p>` : "";
  return shell(
    "ajo",
    `<h1>Start an ajo circle</h1>
    <p class="lede">The link holds the circle. This phone remembers who has paid.</p>
    <form id="ajo-form">
      <label for="circle-name">Circle name</label>
      <input id="circle-name" name="name" value="${escapeHtml(draft.name)}" required>
      <label for="circle-amount">Each person pays</label>
      <input id="circle-amount" name="amount" inputmode="decimal" value="${escapeHtml(draft.amount)}" placeholder="5000">
      <label for="circle-chain">Network</label>
      <select id="circle-chain" name="chain">
        ${options(draft.chain, [
          { value: "celo", label: "Celo" },
          { value: "base", label: "Base" },
        ])}
      </select>
      <label for="circle-token">Token</label>
      <select id="circle-token" name="token">
        ${tokenOptions(draft.chain, draft.token)}
      </select>
      <label for="circle-collector">Collector address</label>
      <input id="circle-collector" name="collector" spellcheck="false" placeholder="0x…" value="${escapeHtml(draft.collector)}">
      <label for="circle-members">Member names</label>
      <textarea id="circle-members" name="names" rows="4" placeholder="Ada&#10;Bola&#10;Chidi">${escapeHtml(draft.names)}</textarea>
      <p class="hint">One name on each line.</p>
      ${note}
      <button type="submit">Create link</button>
    </form>`,
  );
}

function ajoBoard(model: Extract<ViewModel, { screen: "ajo" }>): string {
  const circle = model.circle;
  const wa = `https://wa.me/?text=${encodeURIComponent(`Paycheck circle "${circle.name}": ${model.shareUrl}`)}`;
  const saveNote = model.persistent ? "" : `<p class="note">This phone will forget checks when you close the page.</p>`;
  const notice = model.notice ? `<p class="note" role="status">${escapeHtml(model.notice)}</p>` : "";
  const members = model.members
    .map((member, index) => {
      return `<section class="member">
        <h3>${escapeHtml(member.name)}</h3>
        <form class="member-form" data-index="${index}">
          <label for="member-tx-${index}">Transaction code or link</label>
          <input id="member-tx-${index}" value="${escapeHtml(member.tx)}" ${member.busy ? "disabled" : ""}>
          <button type="submit" ${member.busy ? "disabled" : ""}>${member.busy ? "Checking…" : "Check"}</button>
        </form>
        ${resultBlock(member.result)}
      </section>`;
    })
    .join("");
  return shell(
    "ajo",
    `<h1>${escapeHtml(circle.name)}</h1>
    <p class="lede">Each person pays ${escapeHtml(circle.amount)} ${escapeHtml(TOKEN_LABEL[circle.token])} on ${escapeHtml(CHAINS[circle.chain].label)} to ${escapeHtml(circle.collector)}.</p>
    ${saveNote}
    ${notice}
    <div class="share">
      <a class="button" href="${escapeHtml(wa)}">Share on WhatsApp</a>
      <button type="button" id="copy-link">Copy link</button>
    </div>
    ${members}`,
  );
}

export function renderApp(model: ViewModel): string {
  if (model.screen === "check") return checkScreen(model);
  if (model.screen === "ajo-new") return ajoNewScreen(model);
  if (model.screen === "ajo-bad") {
    return shell("ajo", `<h1>This circle link is not valid.</h1><p class="lede"><a href="#ajo">Start a new circle</a>.</p>`);
  }
  return ajoBoard(model);
}
