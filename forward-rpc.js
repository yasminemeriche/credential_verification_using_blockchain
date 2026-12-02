// Run on a TEAMMATE's laptop (not on the host):
//
//   node scripts/forward-rpc.js <HOST_IP>
//
// It listens on 127.0.0.1:8545 and forwards every connection to the shared
// node at <HOST_IP>:8545. Apps whose configuration uses http://127.0.0.1:8545
// then read the team's shared chain without any change to their code.
// Keep the terminal open; Ctrl+C stops it. Plain Node.js, nothing to install.
//
// Optional: node scripts/forward-rpc.js <HOST_IP> [hostPort=8545] [localPort=8545]

const net = require("net");

const [hostIp, hostPortArg, localPortArg] = process.argv.slice(2);
if (!hostIp) {
  console.error("Usage: node scripts/forward-rpc.js <HOST_IP> [hostPort] [localPort]");
  process.exit(1);
}
const hostPort = Number(hostPortArg || 8545);
const localPort = Number(localPortArg || 8545);

const server = net.createServer((client) => {
  const upstream = net.connect(hostPort, hostIp);
  client.pipe(upstream).pipe(client);
  const close = () => { client.destroy(); upstream.destroy(); };
  client.on("error", close);
  upstream.on("error", (e) => { console.error(`Cannot reach ${hostIp}:${hostPort} (${e.code})`); close(); });
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error(`Port ${localPort} is already in use on this laptop. Is a local Hardhat node running? Stop it first.`);
  } else console.error(e.message);
  process.exit(1);
});

server.listen(localPort, "127.0.0.1", async () => {
  console.log(`Forwarding 127.0.0.1:${localPort}  ->  ${hostIp}:${hostPort}`);
  try {
    const res = await fetch(`http://127.0.0.1:${localPort}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
    });
    const { result } = await res.json();
    console.log(result === "0x7a69"
      ? "Shared node reached (chain ID 31337). Keep this terminal open."
      : `Node answered with chain ID ${result}, expected 0x7a69 (31337).`);
  } catch {
    console.log(`Could not reach the shared node yet. Check HOST_IP, the hotspot and the host's firewall.`);
  }
});
