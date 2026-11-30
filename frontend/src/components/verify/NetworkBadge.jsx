import { useEffect, useState } from "react";
import { JsonRpcProvider } from "ethers";

import {
  RPC_URL,
  CHAIN_ID,
  NETWORK_NAME,
  CONTRACT_ADDRESS
} from "../../config/chain.js";

import { shortAddress } from "../../utils/format.js";

export default function NetworkBadge() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const provider = new JsonRpcProvider(RPC_URL);
    let active = true;

    provider.getNetwork()
      .then((network) => {
        if (active) {
          setConnected(Number(network.chainId) === CHAIN_ID);
        }
      })
      .catch(() => {
        if (active) setConnected(false);
      });

    return () => {
      active = false;
      provider.destroy();
    };
  }, []);

  return (
    <div className="network-badge">
      <span
        className={`network-badge__dot ${
          connected ? "connected" : "disconnected"
        }`}
      />

      <div className="network-badge__info">
        <span className="network-badge__name">
          {NETWORK_NAME}
        </span>

        <span className="network-badge__address">
          {shortAddress(CONTRACT_ADDRESS)}
        </span>
      </div>
    </div>
  );
}
