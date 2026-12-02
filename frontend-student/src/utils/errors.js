// Turns wallet, network and contract errors into a message for the student.
export function describeError(error) {
  const code = error?.code ?? error?.info?.error?.code;

  switch (code) {
    case "NO_WALLET":
      return "MetaMask is not installed. Please install it first.";
    case "WRONG_NETWORK":
    case "NO_CONTRACT":
    case "NO_ADDRESS":
      return error.message;
    case 4001:
    case "ACTION_REJECTED":
      return "You rejected the request in MetaMask.";
    case -32002:
      return "MetaMask already has a request waiting. Open MetaMask to answer it.";
    default:
      break;
  }

  if (/ECONNREFUSED|Failed to fetch|NETWORK_ERROR|could not coalesce/i.test(String(error?.message))) {
    return "The blockchain node could not be reached. Check that it is running and that MetaMask uses it.";
  }

  return "Could not read the blockchain. Please try again.";
}
