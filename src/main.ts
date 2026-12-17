import {
  createCircle,
  decodeCircle,
  encodeCircle,
  loadChecks,
  memberCheckRequest,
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

const CHECK_MEMBER_TIMEOUT_MS = 60_000;

const memberCouldNotCheck: CheckResult = {
  type: "verdict",
  verdict: {
    kind: "CHECK AGAIN",
    reasons: ["Could not check. Something went wrong on this phone. This is not marked not paid."],
    explorer: null,
  },
};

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
  try {
    app!.innerHTML = renderApp(model());
  } catch {
    memberBusy.clear();
    checkBusy = false;
    notice = "Could not update the screen. Try again.";
    app!.innerHTML = renderApp(model());
  }
}

async function runWithTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T | "timeout"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function syncAjoDraftFrom(form: HTMLFormElement): void {
  const data = new FormData(form);
  const chain = String(data.get("chain") ?? "celo") as ChainName;
  let token = String(data.get("token") ?? "USDC") as TokenId;
  if (!tokenOn(chain, token)) token = "USDC";
  draft.name = String(data.get("name") ?? "");
  draft.amount = String(data.get("amount") ?? "");
  draft.chain = chain;
  draft.token = token;
  draft.collector = String(data.get("collector") ?? "");
  draft.names = String(data.get("names") ?? "");
}

function startMemberCheck(code: string, memberName: string, tx: string): void {
  const key = `${code}:${memberName}`;
  if (memberBusy.has(key)) return;
  const circle = decodeCircle(code);
  if (!circle) return;

  memberTx.set(key, tx);
  memberBusy.add(key);
  memberResult.set(key, null);
  notice = null;
  draw();

  void (async () => {
    try {
      const outcome = await runWithTimeout(
        checkPayment(memberCheckRequest(circle, tx)),
        CHECK_MEMBER_TIMEOUT_MS,
      );
      const result =
        outcome === "timeout"
          ? memberCouldNotCheck
          : outcome;
      memberResult.set(key, result);
      if (result.type === "verdict") {
        saveCheck(store.storage, code, memberName, {
          tx,
          kind: result.verdict.kind,
          reasons: result.verdict.reasons,
          at: new Date().toISOString(),
        });
      }
    } catch {
      memberResult.set(key, memberCouldNotCheck);
    } finally {
      memberBusy.delete(key);
      draw();
    }
  })();
}

function onSubmit(event: Event): void {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();

  if (form.id === "check-form") {
    if (checkBusy) return;
    const data = new FormData(form);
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
        checkResult = memberCouldNotCheck;
      } finally {
        checkBusy = false;
        draw();
      }
    })();
    return;
  }

  if (form.id === "ajo-form") {
    syncAjoDraftFrom(form);
    if (!tokenOn(draft.chain, draft.token)) draft.token = "USDC";
    const made = createCircle(draft);
    if (!made.ok) {
      draftMessage = made.message;
      draw();
      return;
    }
    draftMessage = null;
    const encoded = encodeCircle(made.circle);
    location.hash = `#ajo/${encodeURIComponent(encoded)}`;
    return;
  }

  if (!form.classList.contains("member-form")) return;
  const current = route();
  if (current.name !== "board") return;
  const circle = decodeCircle(current.code);
  if (!circle) return;
  const index = Number(form.dataset.index ?? "-1");
  const name = circle.members[index];
  if (!name) return;
  const tx = form.querySelector("input")?.value ?? "";
  startMemberCheck(current.code, name, tx);
}

function onInput(event: Event): void {
  const form = (event.target as HTMLElement | null)?.closest("#ajo-form");
  if (!(form instanceof HTMLFormElement)) return;
  syncAjoDraftFrom(form);
}

function onChange(event: Event): void {
  const form = (event.target as HTMLElement | null)?.closest("#ajo-form");
  if (!(form instanceof HTMLFormElement)) return;
  syncAjoDraftFrom(form);
  draw();
}

function onClick(event: Event): void {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id !== "copy-link") return;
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
}

app.addEventListener("submit", onSubmit);
app.addEventListener("input", onInput);
app.addEventListener("change", onChange);
app.addEventListener("click", onClick);

window.addEventListener("hashchange", () => {
  notice = null;
  draw();
});

draw();