import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { CHAIN_ID } from "../config/chain.js";
import { loadIssuerService } from "../services/issuer/index.js";
import { toIssuerError } from "../services/issuer/issuer_errors.js";
import { sameAddress } from "../utils/issuer_permissions.js";

const IssuerContext = createContext(null);

/*
  status:
    "loading"        service or session is being read
    "unavailable"    the service could not be created
    "disconnected"   no wallet connected
    "wrong-network"  wallet is on another chain
    "no-contract"    no contract at the configured address
    "error"          a read failed (for example, network offline)
    "ready"
*/
const INITIAL = {
  status: "loading",
  account: null,
  chainId: null,
  roles: null,
  contractInfo: null,
  error: null
};

export function IssuerProvider({ service: providedService, children }) {
  const [service, setService] = useState(providedService ?? null);
  const [session, setSession] = useState(INITIAL);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(0);
  const requestNumber = useRef(0);

  useEffect(() => {
    if (providedService) return;

    let active = true;
    loadIssuerService()
      .then((loaded) => active && setService(() => loaded))
      .catch((error) => {
        if (active) {
          setSession({ ...INITIAL, status: "unavailable", error: toIssuerError(error) });
        }
      });

    return () => {
      active = false;
    };
  }, [providedService]);

  // Reads the wallet, network, contract and roles. Only the newest request
  // updates the state, so a slow old answer can never overwrite a new one.
  const refresh = useCallback(async () => {
    if (!service) return;
    const request = ++requestNumber.current;
    const isCurrent = () => request === requestNumber.current;
    let current = null;

    try {
      current = await service.getSession();
      if (!isCurrent()) return;

      if (!current) {
        setSession({ ...INITIAL, status: "disconnected" });
        return;
      }

      if (Number(current.chainId) !== CHAIN_ID) {
        setSession({ ...INITIAL, status: "wrong-network", ...current });
        return;
      }

      const contractInfo = await service.getContractInfo();
      if (!isCurrent()) return;

      if (contractInfo.hasCode === false) {
        setSession({ ...INITIAL, status: "no-contract", ...current, contractInfo });
        return;
      }

      const [roles, issuers] = await Promise.all([
        service.getRoles(current.account),
        service.listIssuers()
      ]);
      if (!isCurrent()) return;

      // "Removed": not authorized now, but authorized at some point before.
      const isRemovedIssuer =
        !roles.isAuthorizedIssuer &&
        issuers.some((issuer) => sameAddress(issuer.address, current.account));

      setSession({
        status: "ready",
        ...current,
        contractInfo,
        roles: { ...roles, isRemovedIssuer },
        error: null
      });
    } catch (error) {
      // Never keep an earlier wallet's account or roles after a failed read.
      if (isCurrent()) {
        setSession({
          ...INITIAL,
          status: "error",
          account: current?.account ?? null,
          chainId: current?.chainId ?? null,
          error: toIssuerError(error)
        });
      }
    } finally {
      if (isCurrent()) setRevision((value) => value + 1);
    }
  }, [service]);

  useEffect(() => {
    if (!service) return undefined;
    refresh();
    return service.subscribe((event) => {
      // A different wallet or network: drop the old account and roles at
      // once, so nothing from the previous wallet stays on screen or usable.
      if (["account", "chain", "disconnect"].includes(event?.type)) {
        requestNumber.current += 1;
        setSession({ ...INITIAL, status: "loading" });
      }
      refresh();
    });
  }, [service, refresh]);

  const [connectError, setConnectError] = useState(null);
  const [connecting, setConnecting] = useState(false);

  const connect = useCallback(async () => {
    setConnectError(null);
    setConnecting(true);
    try {
      await service.connect();
    } catch (error) {
      setConnectError(toIssuerError(error));
    } finally {
      setConnecting(false);
      await refresh();
    }
  }, [service, refresh]);

  const disconnect = useCallback(async () => {
    await service.disconnect();
    await refresh();
  }, [service, refresh]);

  const beginTransaction = useCallback(() => setBusy((n) => n + 1), []);
  const endTransaction = useCallback(() => setBusy((n) => Math.max(0, n - 1)), []);

  const value = useMemo(
    () => ({
      service,
      mode: service?.mode ?? null,
      ...session,
      revision,
      busy: busy > 0,
      refresh,
      connect,
      connecting,
      connectError,
      disconnect,
      beginTransaction,
      endTransaction
    }),
    [service, session, revision, busy, refresh, connect, connecting, connectError, disconnect, beginTransaction, endTransaction]
  );

  return <IssuerContext.Provider value={value}>{children}</IssuerContext.Provider>;
}

export function useIssuer() {
  const value = useContext(IssuerContext);
  if (!value) throw new Error("useIssuer must be used inside IssuerProvider.");
  return value;
}

// Loads data with the service and reloads it after every refresh.
export function useIssuerData(load, dependencies = []) {
  const { service, revision, status } = useIssuer();
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!service || status !== "ready") return undefined;

    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));

    load(service)
      .then((data) => active && setState({ loading: false, data, error: null }))
      .catch(
        (error) =>
          active && setState({ loading: false, data: null, error: toIssuerError(error) })
      );

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, status, revision, attempt, ...dependencies]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

const IDLE = { state: "idle" };

// Runs one write transaction at a time and tracks its progress.
export function useTransaction() {
  const { service, refresh, beginTransaction, endTransaction } = useIssuer();
  const [transaction, setTransaction] = useState(IDLE);
  const running = useRef(false);

  const run = useCallback(
    async (action) => {
      if (running.current) return null;
      running.current = true;
      beginTransaction();
      setTransaction({ state: "checking" });

      try {
        const receipt = await action(service, (update) =>
          setTransaction((previous) => ({ ...previous, ...update }))
        );
        setTransaction({ state: "confirmed", ...receipt });
        await refresh();
        return receipt;
      } catch (rawError) {
        const error = toIssuerError(rawError);
        setTransaction((previous) => ({
          state: error.code === "USER_REJECTED" ? "rejected" : "failed",
          transactionHash: previous.transactionHash,
          error
        }));
        return null;
      } finally {
        running.current = false;
        endTransaction();
      }
    },
    [service, refresh, beginTransaction, endTransaction]
  );

  const reset = useCallback(() => setTransaction(IDLE), []);

  return {
    transaction,
    run,
    reset,
    running: !["idle", "confirmed", "rejected", "failed"].includes(transaction.state)
  };
}
