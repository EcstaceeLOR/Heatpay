import { createWalletClient, custom, type Address, type EIP1193Provider } from "viem";
import { bittensorTestnet as chain } from "./chain.ts";
import { codesIn, PlainError } from "./explainError.ts";

/** A wallet app in this browser, such as MetaMask. */
export type FoundWallet = { id: string; name: string; provider: EIP1193Provider };
export type OwnWallet = { address: Address; provider: EIP1193Provider };

const NONE: FoundWallet[] = [];
let found = NONE;

export const foundWallets = () => found;
export const noWallets = () => NONE;

/** Ask the wallets in this browser to introduce themselves, and listen for any that wake up later. */
export function onFoundWallets(changed: () => void): () => void {
  const add = (wallet: FoundWallet) => {
    if (found.some(({ id }) => id === wallet.id)) return;
    found = [...found.filter(({ id }) => id !== "ethereum"), wallet];
    changed();
  };
  const announced = (event: Event) => {
    const { info, provider } = (event as CustomEvent<{ info: { rdns: string; name: string }; provider: EIP1193Provider }>).detail;
    add({ id: info.rdns, name: info.name, provider });
  };
  window.addEventListener("eip6963:announceProvider", announced);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  // Older wallets only leave themselves here.
  const timer = setTimeout(() => {
    const { ethereum } = window as { ethereum?: EIP1193Provider };
    if (ethereum && found.length === 0) add({ id: "ethereum", name: "Your wallet", provider: ethereum });
  }, 500);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("eip6963:announceProvider", announced);
  };
}

/** Connect a wallet and put it on the test network. The person says yes to both in the wallet itself. */
export async function connectOwnWallet({ provider }: FoundWallet): Promise<OwnWallet> {
  const wallet = createWalletClient({ chain, transport: custom(provider) });
  const [address] = await wallet.requestAddresses();
  if (!address) throw new PlainError("Your wallet did not share an address. Unlock it and try again.");
  await goToTestNetwork(provider);
  return { address, provider };
}

/**
 * Which addresses a wallet lets us see. This is only for finding its funds, so it may stay on any network.
 * `choose` asks the person to pick again, in wallets that can.
 */
export async function askAddresses({ provider }: FoundWallet, choose: boolean): Promise<Address[]> {
  const wallet = createWalletClient({ transport: custom(provider) });
  if (choose) {
    await wallet.requestPermissions({ eth_accounts: {} }).catch((error: unknown) => {
      if (codesIn(error).includes(4001)) throw error;
    });
  }
  const addresses = await wallet.requestAddresses();
  if (addresses.length === 0) throw new PlainError("Your wallet did not share an address. Unlock it and try again.");
  return [...addresses];
}

export async function goToTestNetwork(provider: EIP1193Provider): Promise<void> {
  const wallet = createWalletClient({ chain, transport: custom(provider) });
  if ((await wallet.getChainId()) === chain.id) return;
  try {
    await wallet.switchChain({ id: chain.id });
  } catch (error) {
    if (codesIn(error).includes(4001)) throw error;
    await wallet.addChain({ chain }); // the wallet does not know this network yet
  }
  if ((await wallet.getChainId()) !== chain.id) await wallet.switchChain({ id: chain.id });
}

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
