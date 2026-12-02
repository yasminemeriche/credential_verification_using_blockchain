import { useIssuer } from "../../context/IssuerContext.jsx";
import {
  CHAIN_ID,
  CONTRACT_ADDRESS,
  NETWORK_NAME,
  RPC_URL
} from "../../config/chain.js";
import {
  DefinitionList,
  Mono,
  Notice,
  PageHeader,
  Panel,
  RoleBadge
} from "../../components/issuer/ui.jsx";
import { describeRole } from "../../utils/issuer_permissions.js";

const STATUS_LABELS = {
  loading: "Loading",
  unavailable: "Service unavailable",
  disconnected: "Not connected",
  "wrong-network": "Wrong network",
  "no-contract": "No contract at the address",
  error: "Read error",
  ready: "Connected"
};

const yesNo = (value) => (value == null ? "—" : value ? "Yes" : "No");

export default function SettingsPage() {
  const { mode, status, account, chainId, roles, contractInfo, error, service, busy } = useIssuer();
  const isMock = mode === "mock";

  return (
    <>
      <PageHeader eyebrow="Settings" title="Network and wallet" description="What this dashboard is connected to." />

      {isMock && (
        <Notice tone="mock" title="Mock mode">
          <p>
            Data is simulated in this browser tab. No blockchain or wallet is
            contacted, and a page refresh resets everything. Set{" "}
            <code>VITE_ISSUER_SERVICE=real</code> in <code>frontend/.env</code> for the blockchain.
          </p>
        </Notice>
      )}

      <Panel title="Wallet">
        <DefinitionList
          rows={[
            ["Service", isMock ? <RoleBadge key="m" tone="mock">Mock (simulated)</RoleBadge> : "Blockchain (MetaMask)"],
            ["Status", STATUS_LABELS[status] ?? status],
            ["Account", account ? <Mono key="a" value={account} /> : "—"],
            ["Role", describeRole(roles)],
            ["Contract owner", yesNo(roles?.isOwner)],
            ["Authorized issuer", yesNo(roles?.isAuthorizedIssuer)]
          ]}
        />
        {error && <p className="ia-field-error">{error.message}</p>}
      </Panel>

      <Panel title="Network and contract">
        <DefinitionList
          rows={[
            ["Network", isMock ? "Simulated" : NETWORK_NAME],
            ["Expected chain ID", CHAIN_ID],
            ["Wallet chain ID", chainId != null ? `${chainId}${isMock ? " (simulated)" : ""}` : "—"],
            [
              isMock ? "Mock contract address" : "Contract address",
              contractInfo ? <Mono key="c" value={contractInfo.address} /> : "—"
            ],
            ["Contract code found", isMock ? "Not applicable (mock)" : yesNo(contractInfo?.hasCode)],
            ["Contract owner", contractInfo ? <Mono key="o" value={contractInfo.owner} /> : "—"],
            ["Title limit", contractInfo ? `${contractInfo.maxTitleBytes} UTF-8 bytes` : "—"]
          ]}
        />
      </Panel>

      <Panel title="Configured deployment" description="From src/config/chain.js, shared with the verification page.">
        <DefinitionList
          rows={[
            ["Contract address", <Mono key="c" value={CONTRACT_ADDRESS} />],
            ["RPC URL (verification page)", <code key="r" className="ia-mono">{RPC_URL}</code>],
            ["Chain ID", CHAIN_ID]
          ]}
        />
        {isMock && <p className="ia-hint">In mock mode this address is not contacted.</p>}
      </Panel>

      {isMock && service?.mockControls && (
        <Panel title="Mock data">
          <p className="ia-muted">Restore the original sample credentials and issuers.</p>
          <button
            type="button"
            className="ia-button ia-button--secondary"
            disabled={busy}
            onClick={() => service.mockControls.reset()}
          >
            Reset mock data
          </button>
        </Panel>
      )}
    </>
  );
}
