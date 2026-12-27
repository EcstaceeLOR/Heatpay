import { BaseError, type Address, type Hex } from "viem";
import { expect, it, vi } from "vitest";
import { MOST_AN_HOUR, sendGas, type FeeWallet } from "./sendGas";

const OURS = "0x1111111111111111111111111111111111111111" as Address;
const THEIRS = "0x2222222222222222222222222222222222222222" as Address;
const NEEDED = 10n ** 16n;

function setup({ theirs = 0n, ours = 10n ** 17n, before = 5, now = 5 } = {}) {
  return {
    address: OURS,
    blockNumber: vi.fn(async () => 1_000n),
    balance: vi.fn(async (address: Address) => (address === OURS ? ours : theirs)),
    sent: vi.fn(async (_: Address, block?: bigint) => (block === undefined ? now : before)),
    send: vi.fn(async () => "0xabc" as Hex),
    confirm: vi.fn(async () => true),
    sleep: vi.fn(async () => {}),
  } satisfies FeeWallet;
}
const refusal = (details: string) => new BaseError("Could not send.", { details });

it("sends only what is missing", async () => {
  const wallet = setup({ theirs: 4n * 10n ** 15n });
  await sendGas(wallet, THEIRS, NEEDED);
  expect(wallet.send).toHaveBeenCalledExactlyOnceWith(THEIRS, 6n * 10n ** 15n);
});

it("sends nothing to a wallet that has enough", async () => {
  const wallet = setup({ theirs: NEEDED });
  await sendGas(wallet, THEIRS, NEEDED);
  expect(wallet.send).not.toHaveBeenCalled();
});

it("stops at the hourly limit, counted on the network", async () => {
  await sendGas(setup({ now: 5 + MOST_AN_HOUR - 1 }), THEIRS, NEEDED);
  const full = setup({ now: 5 + MOST_AN_HOUR });
  await expect(sendGas(full, THEIRS, NEEDED)).rejects.toMatchObject({ status: 429 });
  expect(full.sent).toHaveBeenCalledWith(OURS, 700n);
  expect(full.send).not.toHaveBeenCalled();
});

it("says so when the fee wallet is empty", async () => {
  await expect(sendGas(setup({ ours: NEEDED }), THEIRS, NEEDED)).rejects.toMatchObject({ status: 503 });
});

it("tries again when another server took its place in the queue", async () => {
  const wallet = setup();
  wallet.send.mockRejectedValueOnce(refusal("nonce too low")).mockRejectedValueOnce(refusal("replacement transaction underpriced"));
  await sendGas(wallet, THEIRS, NEEDED);
  expect(wallet.send).toHaveBeenCalledTimes(3);
});

it("never sends twice when the payment might have gone through", async () => {
  const lost = setup();
  lost.send.mockRejectedValueOnce(refusal("The request took too long to respond."));
  await expect(sendGas(lost, THEIRS, NEEDED)).rejects.toThrow();
  expect(lost.send).toHaveBeenCalledTimes(1);

  const failed = setup();
  failed.confirm.mockResolvedValueOnce(false);
  await expect(sendGas(failed, THEIRS, NEEDED)).rejects.toThrow("failed");
  expect(failed.send).toHaveBeenCalledTimes(1);
});
