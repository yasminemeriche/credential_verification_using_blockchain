export const shortAddress = (address) =>
  `${address.slice(0, 6)}…${address.slice(-4)}`;

export const formatDate = (unix) =>
  new Date(unix * 1000).toLocaleString("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "UTC"
  }) + " UTC";