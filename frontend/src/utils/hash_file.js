
import { keccak256 } from "ethers";

export async function hashFile(file) {
  return keccak256(new Uint8Array(await file.arrayBuffer()));
}
