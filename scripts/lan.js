const os = require("os");

// Returns the IPv4 addresses of this laptop on the local network (Wi-Fi / hotspot / Ethernet).
function lanAddresses() {
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === "IPv4" && !a.internal) out.push({ name, address: a.address });
    }
  }
  // Prefer typical home/hotspot ranges first.
  const score = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : ip.startsWith("172.") ? 2 : 3);
  return out.sort((x, y) => score(x.address) - score(y.address));
}

function primaryLanIp() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  const list = lanAddresses();
  return list.length ? list[0].address : "127.0.0.1";
}

module.exports = { lanAddresses, primaryLanIp };
