import {
  createCircle,
  decodeCircle,
  encodeCircle,
  loadChecks,
  pickMemberResult,
  saveCheck,
  type StorageLike,
} from "./ajo";
import { checkPayment, type CheckResult } from "./check";
import type { ChainName, TokenId } from "./tokens";
import { tokenOn } from "./tokens";
import {
  renderApp,
  type AjoDraft,
  type CheckFields,
  type MemberView,
  type ViewModel,
} from "./view";
import "./styles.css";

const app = document.querySelector("#app");
if (!app) throw new Error("missing app");

const checkFields: CheckFields = { tx: "", recipient: "", amount: "", token: "USDC" };
let checkBusy = false;
let checkResult: CheckResult | null = null;

const draft: AjoDraft = {
  name: "",
  amount: "",
  token: "cUSD",
  chain: "celo",
  collector: "",
  names: "",
};
let draftMessage: string | null = null;

const memberTx = new Map<string, string>();
const memberBusy = new Set<string>();
const memberResult = new Map<string, CheckResult | null>();
let notice: string | null = null;

function browserStorage(): { storage: StorageLike; persistent: boolean } {
  try {
    localStorage.setItem("paycheck:probe", "1");
    localStorage.removeItem("paycheck:probe");
    return { storage: localStorage, persistent: true };
  } catch {
    const map = new Map<string, string>();
    return {
      persistent: false,
      storage: {
        getItem: (key) => map.get(key) ?? null,
        setItem: (key, value) => {
          map.set(key, value);
        },
      },
    };
  }
}

const store = browserStorage();

type Route =
  | { name: "check" }
  | { name: "new" }
  | { name: "bad" }
  | { name: "board"; code: string };

function route(): Route {
  const hash = location.hash;
  if (hash === "" || hash === "#" || hash === "#check") return { name: "check" };
  if (hash === "#ajo") return { name: "new" };
  if (hash.startsWith("#ajo/")) {
    try {
      const code = decodeURIComponent(hash.slice("#ajo/".length));
      if (!code || !decodeCircle(code)) return { name: "bad" };
      return { name: "board", code };
    } catch {
      return { name: "bad" };
    }
  }
  return { name: "check" };
}

function model(): ViewModel {
  const current = route();
  if (current.name === "check") {
    return { screen: "check", fields: checkFields, busy: checkBusy, result: checkResult };
  }
  if (current.name === "new") return { screen: "ajo-new", draft, message: draftMessage };
  if (current.name === "bad") return { screen: "ajo-bad" };
  const circle = decodeCircle(current.code);
  if (!circle) return { screen: "ajo-bad" };
  const saved = loadChecks(store.storage, current.code);
  const members: MemberView[] = circle.members.map((name) => {
    const key = `${current.code}:${name}`;
    const prior = saved[name];
    const savedResult: CheckResult | null = prior
      ? { type: "verdict", verdict: { kind: prior.kind, reasons: prior.reasons, explorer: null } }
      : null;
    return {
      name,
      tx: memberTx.get(key) ?? prior?.tx ?? "",
      busy: memberBusy.has(key),
      result: pickMemberResult(memberResult, key, savedResult),
    };
  });
  const shareUrl = `${location.origin}${location.pathname}${location.search}#ajo/${encodeURIComponent(current.code)}`;
  return {
    screen: "ajo",
    circle,
    shareUrl,
    persistent: store.persistent,
    notice,
    members,
  };
}

function draw(): void {
  app!.innerHTML = renderApp(model());
  bind();
}

function bind(): void {
  const checkForm = document.querySelector<HTMLFormElement>("#check-form");
  checkForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (checkBusy) return;
    const data = new FormData(checkForm);
    checkFields.tx = String(data.get("tx") ?? "");
    checkFields.recipient = String(data.get("recipient") ?? "");
    checkFields.amount = String(data.get("amount") ?? "");
    checkFields.token = String(data.get("token") ?? "USDC") as TokenId;
    checkBusy = true;
    checkResult = null;
    draw();
    void (async () => {
      try {
        checkResult = await checkPayment({
          txInput: checkFields.tx,
          recipient: checkFields.recipient,
          expectedAmount: checkFields.amount,
          token: checkFields.token,
        });
      } catch {
        checkResult = {
          type: "verdict",
          verdict: {
            kind: "CHECK AGAIN",
            reasons: ["Could not check. Something went wrong on this phone. This is not marked not paid."],
            explorer: null,
          },
        };
      } finally {
        checkBusy = false;
        draw();
      }
    })();
  });

  const ajoForm = document.querySelector<HTMLFormElement>("#ajo-form");
  ajoForm?.addEventListener("input", () => {
    const data = new FormData(ajoForm);
    const chain = String(data.get("chain") ?? "celo") as ChainName;
    let token = String(data.get("token") ?? "USDC") as TokenId;
    if (!tokenOn(chain, token)) token = "USDC";
    draft.name = String(data.get("name") ?? "");
    draft.amount = String(data.get("amount") ?? "");
    draft.chain = chain;
    draft.token = token;
    draft.collector = String(data.get("collector") ?? "");
    draft.names = String(data.get("names") ?? "");
  });
  ajoForm?.addEventListener("change", () => {
    draw();
  });
  ajoForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(ajoForm);
    draft.name = String(data.get("name") ?? "");
    draft.amount = String(data.get("amount") ?? "");
    draft.chain = String(data.get("chain") ?? "celo") as ChainName;
    draft.token = String(data.get("token") ?? "USDC") as TokenId;
    draft.collector = String(data.get("collector") ?? "");
    draft.names = String(data.get("names") ?? "");
    if (!tokenOn(draft.chain, draft.token)) draft.token = "USDC";
    const made = createCircle(draft);
    if (!made.ok) {
      draftMessage = made.message;
      draw();
      return;
    }
    draftMessage = null;
    const code = encodeCircle(made.circle);
    location.hash = `#ajo/${encodeURIComponent(code)}`;
  });

  for (const form of document.querySelectorAll<HTMLFormElement>(".member-form")) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const current = route();
      if (current.name !== "board") return;
      const circle = decodeCircle(current.code);
      if (!circle) return;
      const index = Number(form.dataset.index ?? "-1");
      const name = circle.members[index];
      if (!name) return;
      const key = `${current.code}:${name}`;
      if (memberBusy.has(key)) return;
      const input = form.querySelector("input");
      const tx = input?.value ?? "";
      memberTx.set(key, tx);
      memberBusy.add(key);
      memberResult.set(key, null);
      notice = null;
      draw();
      void (async () => {
        try {
          const result = await checkPayment({
            txInput: tx,
            recipient: circle.collector,
            expectedAmount: circle.amount,
            token: circle.token,
            network: circle.chain,
          });
          memberResult.set(key, result);
          if (result.type === "verdict") {
            saveCheck(store.storage, current.code, name, {
              tx,
              kind: result.verdict.kind,
              reasons: result.verdict.reasons,
              at: new Date().toISOString(),
            });
          }
        } catch {
          memberResult.set(key, {
            type: "verdict",
            verdict: {
              kind: "CHECK AGAIN",
              reasons: ["Could not check. Something went wrong on this phone. This is not marked not paid."],
              explorer: null,
            },
          });
        } finally {
          memberBusy.delete(key);
          draw();
        }
      })();
    });
  }

  document.querySelector("#copy-link")?.addEventListener("click", () => {
    const current = model();
    if (current.screen !== "ajo") return;
    const done = (ok: boolean) => {
      notice = ok ? "Link copied." : "Could not copy. Select the link from the address bar.";
      draw();
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(current.shareUrl).then(
        () => done(true),
        () => done(false),
      );
    } else {
      done(false);
    }
  });
}

window.addEventListener("hashchange", () => {
  notice = null;
  draw();
});

draw();
